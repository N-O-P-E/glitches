// entitlement/index.ts
import { preflight, corsHeaders } from '../_shared/cors.ts';
import { verifyGoogleAccessToken } from '../_shared/google.ts';
import { signEntitlement, type EntitlementClaims } from '../_shared/jwt.ts';
import { serviceClient } from '../_shared/supabase.ts';

const TOKEN_TTL_SECONDS = 24 * 60 * 60;

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  let body: { googleAccessToken?: string; deviceId?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  if (!body.googleAccessToken || !body.deviceId) return json({ error: 'missing_fields' }, 400);

  let identity;
  try {
    identity = await verifyGoogleAccessToken(body.googleAccessToken);
  } catch (e) {
    return json({ error: 'google_auth_failed', message: String(e) }, 401);
  }

  const supa = serviceClient();
  await supa.from('accounts').upsert({ email: identity.email, last_seen_at: new Date().toISOString() });

  // Register this device (idempotent) with 3-device cap
  const userAgent = req.headers.get('user-agent') ?? 'unknown';
  const label = parseLabel(userAgent);
  const { data: existing } = await supa.from('devices').select('id').eq('id', body.deviceId).maybeSingle();

  if (existing) {
    await supa.from('devices').update({ last_seen_at: new Date().toISOString() }).eq('id', body.deviceId);
  } else {
    const { count } = await supa
      .from('devices')
      .select('*', { count: 'exact', head: true })
      .eq('account_email', identity.email);
    if ((count ?? 0) >= 3) {
      const { data: list } = await supa
        .from('devices')
        .select('id, label, last_seen_at')
        .eq('account_email', identity.email)
        .order('last_seen_at', { ascending: true });
      return json({ error: 'device_limit_exceeded', devices: list ?? [] }, 403);
    }
    await supa.from('devices').insert({ id: body.deviceId, account_email: identity.email, label });
  }

  // Look up best current subscription
  const { data: subs } = await supa
    .from('subscriptions')
    .select('status, current_period_end, trial_end, cancel_at_period_end')
    .eq('account_email', identity.email);

  const subStatus = resolveStatus(subs ?? []);

  // Check for redeemed license key
  const { data: redeemedKey } = await supa
    .from('license_keys')
    .select('key')
    .eq('redeemed_email', identity.email)
    .limit(1)
    .maybeSingle();

  const effectiveStatus = subStatus !== 'none' ? subStatus : redeemedKey ? 'active' : 'none';
  const effectivePlan = effectiveStatus === 'none' ? null : subStatus !== 'none' ? 'personal' : 'key';

  const claims: EntitlementClaims = {
    email: identity.email,
    status: effectiveStatus,
    plan: effectivePlan,
    deviceId: body.deviceId,
  };

  const secret = Deno.env.get('ENTITLEMENT_JWT_SECRET');
  if (!secret) return json({ error: 'server_misconfig' }, 500);
  const token = await signEntitlement(claims, secret, TOKEN_TTL_SECONDS);

  return json({ token, claims, expiresIn: TOKEN_TTL_SECONDS });
});

type SubRow = {
  status: string;
  current_period_end: string | null;
  trial_end: string | null;
  cancel_at_period_end: boolean;
};

function resolveStatus(subs: SubRow[]): EntitlementClaims['status'] {
  const now = Date.now();
  const active = subs.find(
    s =>
      (s.status === 'active' || s.status === 'trialing') &&
      s.current_period_end &&
      new Date(s.current_period_end).getTime() > now,
  );
  if (!active) return 'none';
  if (active.status === 'trialing') return 'trialing';
  return 'active';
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
