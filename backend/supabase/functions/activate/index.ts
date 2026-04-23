import { preflight, corsHeaders } from '../_shared/cors.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { signEntitlement, type EntitlementClaims } from '../_shared/jwt.ts';
import { normalizeLicenseKey } from '../_shared/license-key.ts';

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

  const { data: keyRow } = await supa
    .from('license_keys')
    .select('key, type, workspace_id, owner_email, revoked_at, seat_limit')
    .eq('key', key)
    .maybeSingle();

  if (!keyRow) {
    await logEvent(supa, { email, key, deviceId, success: false, errorCode: 'invalid_key', req });
    return json({ error: 'invalid_key' }, 401);
  }
  if (keyRow.revoked_at) {
    await logEvent(supa, { email, key, deviceId, success: false, errorCode: 'key_revoked', req });
    return json({ error: 'key_revoked' }, 401);
  }

  if (keyRow.type === 'solo' || keyRow.type === 'lifetime') {
    if (keyRow.owner_email !== email) {
      await logEvent(supa, { email, key, deviceId, success: false, errorCode: 'email_not_authorized', req });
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
      await logEvent(supa, { email, key, deviceId, success: false, errorCode: 'email_not_authorized', req });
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
      await logEvent(supa, { email, key, deviceId, success: false, errorCode: 'device_limit_exceeded', req });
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

  await logEvent(supa, { email, key, deviceId, success: true, req });
  return json({ token, claims, expiresIn: TOKEN_TTL_SECONDS });
});

// Task C will replace this stub
async function resolveClaims(
  _supa: ReturnType<typeof serviceClient>,
  { email, deviceId }: { email: string; deviceId: string },
): Promise<EntitlementClaims> {
  return {
    email,
    status: 'none',
    plan: null,
    deviceId,
    workspace_id: null,
    workspace_role: null,
    workspace_plan_status: null,
    workspace_cloud_id: null,
    workspace_site_name: null,
    workspace_site_url: null,
    assigned_jira_project_key: null,
    assigned_jira_project_name: null,
    is_workspace_owner: false,
  };
}

async function logEvent(
  supa: ReturnType<typeof serviceClient>,
  args: { email: string; key?: string; deviceId?: string; success: boolean; errorCode?: string; req: Request },
) {
  const ipHash = await hashIp(
    args.req.headers.get('x-forwarded-for') ?? args.req.headers.get('cf-connecting-ip') ?? '',
  );
  await supa.from('activation_events').insert({
    email: args.email,
    key: args.key ?? null,
    device_id: args.deviceId ?? null,
    success: args.success,
    error_code: args.errorCode ?? null,
    ip_hash: ipHash,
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
