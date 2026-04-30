import { preflight, corsHeaders } from '../_shared/cors.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { signEntitlement } from '../_shared/jwt.ts';
import { normalizeLicenseKey } from '../_shared/license-key.ts';
import { resolveClaims } from './claims.ts';

const TOKEN_TTL_SECONDS = 24 * 60 * 60;
const DEVICE_CAP = 3;

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  let body: { email?: string; key?: string; deviceId?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  if (!body.email || !body.key || !body.deviceId) return json({ error: 'missing_fields' }, 400);

  const email = body.email.trim().toLowerCase();
  const key = normalizeLicenseKey(body.key);
  const deviceId = body.deviceId;

  const supa = serviceClient();

  // Rate-limit: cheap guard before expensive key lookup / email enumeration.
  // Intentionally does NOT write to activation_events for the 429 case —
  // otherwise a sustained attack would grow the table unbounded.
  const ipHash = await hashIp(req.headers.get('x-forwarded-for') ?? req.headers.get('cf-connecting-ip') ?? '');
  const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();

  const { count: ipCount } = await supa
    .from('activation_events')
    .select('*', { count: 'exact', head: true })
    .eq('ip_hash', ipHash)
    .gte('created_at', fiveMinAgo);
  if ((ipCount ?? 0) >= 60) return json({ error: 'rate_limited' }, 429);

  const { count: emailFailCount } = await supa
    .from('activation_events')
    .select('*', { count: 'exact', head: true })
    .eq('email', email)
    .eq('success', false)
    .gte('created_at', fiveMinAgo);
  if ((emailFailCount ?? 0) >= 10) return json({ error: 'rate_limited' }, 429);

  const { data: keyRow } = await supa
    .from('license_keys')
    .select('key, type, workspace_id, owner_email, revoked_at, seat_limit, claim_by, duration_days, access_expires_at')
    .eq('key', key)
    .maybeSingle();

  if (!keyRow) {
    await logEvent(supa, { email, key, deviceId, success: false, errorCode: 'invalid_key', req, ipHash });
    return json({ error: 'invalid_key' }, 401);
  }
  if (keyRow.revoked_at) {
    await logEvent(supa, { email, key, deviceId, success: false, errorCode: 'key_revoked', req, ipHash });
    return json({ error: 'key_revoked' }, 401);
  }
  // Promo keys can carry an access window (set on first claim from
  // duration_days). Once it's elapsed, no email can re-activate from a
  // new device — including the original claimer. Lifetime / solo /
  // workspace keys have no access_expires_at, so this is a no-op for
  // those types.
  if (keyRow.access_expires_at && new Date(keyRow.access_expires_at).getTime() < Date.now()) {
    await logEvent(supa, { email, key, deviceId, success: false, errorCode: 'key_expired', req, ipHash });
    return json({ error: 'key_expired' }, 401);
  }

  if (keyRow.type === 'solo' || keyRow.type === 'lifetime' || keyRow.type === 'promo') {
    // First-claim-wins for unbound promo / lifetime keys (admin minted
    // them via /admin without binding to an email): the activate-form is
    // the claim moment. Atomic UPDATE so two concurrent activations
    // can't both win — the second sees owner_email != email and gets
    // email_not_authorized like any other unauthorized email. Solo keys
    // are always pre-bound at issuance (Stripe webhook sets
    // owner_email), so this branch is unreachable for type=solo.
    if ((keyRow.type === 'promo' || keyRow.type === 'lifetime') && keyRow.owner_email === null) {
      if (keyRow.claim_by && new Date(keyRow.claim_by).getTime() < Date.now()) {
        await logEvent(supa, { email, key, deviceId, success: false, errorCode: 'claim_window_closed', req, ipHash });
        return json({ error: 'claim_window_closed' }, 403);
      }
      const nowIso = new Date().toISOString();
      const access_expires_at = keyRow.duration_days
        ? new Date(Date.now() + keyRow.duration_days * 86_400_000).toISOString()
        : null;
      // accounts.email FK on redeemed_email — make sure the row exists
      // before the update to avoid a foreign-key violation on first claim.
      await supa.from('accounts').upsert({ email });
      const { data: claimed } = await supa
        .from('license_keys')
        .update({ owner_email: email, redeemed_email: email, redeemed_at: nowIso, access_expires_at })
        .eq('key', key)
        .is('owner_email', null)
        .is('revoked_at', null)
        .select('owner_email')
        .maybeSingle();
      if (claimed) {
        // We won the race. Mutate keyRow so the equality check below
        // passes naturally without another round trip.
        keyRow.owner_email = email;
      }
      // If !claimed, another email won the race — fall through to the
      // email-match check below, which will return email_not_authorized.
    }
    if (keyRow.owner_email !== email) {
      await logEvent(supa, { email, key, deviceId, success: false, errorCode: 'email_not_authorized', req, ipHash });
      return json({ error: 'email_not_authorized' }, 403);
    }
  } else if (keyRow.type === 'workspace') {
    const { data: member } = await supa
      .from('workspace_members')
      .select('email, activated_at')
      .eq('workspace_id', keyRow.workspace_id)
      .eq('email', email)
      .maybeSingle();
    if (!member) {
      await logEvent(supa, { email, key, deviceId, success: false, errorCode: 'email_not_authorized', req, ipHash });
      return json({ error: 'email_not_authorized' }, 403);
    }
    if (!member.activated_at) {
      await supa
        .from('workspace_members')
        .update({ activated_at: new Date().toISOString() })
        .eq('workspace_id', keyRow.workspace_id)
        .eq('email', email);
    }
  } else {
    return json({ error: 'unknown_key_type' }, 500);
  }

  const { data: existingDevice } = await supa.from('devices').select('id').eq('id', deviceId).maybeSingle();
  if (existingDevice) {
    await supa.from('devices').update({ last_seen_at: new Date().toISOString() }).eq('id', deviceId);
  } else {
    const { count } = await supa.from('devices').select('*', { count: 'exact', head: true }).eq('account_email', email);
    if ((count ?? 0) >= DEVICE_CAP) {
      const { data: list } = await supa
        .from('devices')
        .select('id, label, last_seen_at')
        .eq('account_email', email)
        .order('last_seen_at', { ascending: true });
      await logEvent(supa, { email, key, deviceId, success: false, errorCode: 'device_limit_exceeded', req, ipHash });
      return json({ error: 'device_limit_exceeded', devices: list ?? [] }, 403);
    }
    const label = parseLabel(req.headers.get('user-agent') ?? 'unknown');
    await supa.from('devices').insert({ id: deviceId, account_email: email, label });
  }
  await supa.from('accounts').update({ last_seen_at: new Date().toISOString() }).eq('email', email);

  const claims = await resolveClaims(supa, { email, deviceId });
  const secret = Deno.env.get('ENTITLEMENT_JWT_SECRET');
  if (!secret) return json({ error: 'server_misconfig' }, 500);
  const token = await signEntitlement(claims, secret, TOKEN_TTL_SECONDS);

  await logEvent(supa, { email, key, deviceId, success: true, req, ipHash });
  return json({ token, claims, expiresIn: TOKEN_TTL_SECONDS });
});

async function logEvent(
  supa: ReturnType<typeof serviceClient>,
  args: {
    email: string;
    key?: string;
    deviceId?: string;
    success: boolean;
    errorCode?: string;
    req: Request;
    ipHash: string;
  },
) {
  await supa.from('activation_events').insert({
    email: args.email,
    key: args.key ?? null,
    device_id: args.deviceId ?? null,
    success: args.success,
    error_code: args.errorCode ?? null,
    ip_hash: args.ipHash,
    user_agent: args.req.headers.get('user-agent') ?? null,
  });
}

async function hashIp(ip: string): Promise<string> {
  const enc = new TextEncoder().encode(ip);
  const buf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

function parseLabel(ua: string): string {
  const os = /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Unknown';
  return `Chrome on ${os}`;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}
