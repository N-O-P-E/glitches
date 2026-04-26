// evict-device/index.ts
//
// Lets a user sign a device out *before* they have a JWT — i.e. when they're
// locked out of activation by the 3-device cap. Authenticates with the same
// (email, license key) pair the activate endpoint uses, so the caller has to
// own the key to delete devices on the account.
//
// Why this exists separately from `remove-device`: that endpoint requires a
// valid entitlement JWT, which is exactly what the user can't get when they're
// hitting `device_limit_exceeded`.

import { preflight, corsHeaders } from '../_shared/cors.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { normalizeLicenseKey } from '../_shared/license-key.ts';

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

  // Rate-limit per IP, mirroring activate's guard. Eviction is cheap on its own
  // but we don't want it to be an enumeration oracle for valid (email, key) pairs.
  const ipHash = await hashIp(req.headers.get('x-forwarded-for') ?? req.headers.get('cf-connecting-ip') ?? '');
  const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  const { count: ipCount } = await supa
    .from('activation_events')
    .select('*', { count: 'exact', head: true })
    .eq('ip_hash', ipHash)
    .gte('created_at', fiveMinAgo);
  if ((ipCount ?? 0) >= 60) return json({ error: 'rate_limited' }, 429);

  // Validate the (email, key) pair the same way activate does.
  const { data: keyRow } = await supa
    .from('license_keys')
    .select('key, type, workspace_id, owner_email, revoked_at')
    .eq('key', key)
    .maybeSingle();

  if (!keyRow || keyRow.revoked_at) return json({ error: 'invalid_key' }, 401);

  if (keyRow.type === 'solo' || keyRow.type === 'lifetime') {
    if (keyRow.owner_email !== email) return json({ error: 'email_not_authorized' }, 403);
  } else if (keyRow.type === 'workspace') {
    const { data: member } = await supa
      .from('workspace_members')
      .select('email')
      .eq('workspace_id', keyRow.workspace_id)
      .eq('email', email)
      .maybeSingle();
    if (!member) return json({ error: 'email_not_authorized' }, 403);
  } else {
    return json({ error: 'unknown_key_type' }, 500);
  }

  const { error } = await supa.from('devices').delete().match({ id: deviceId, account_email: email });
  if (error) return json({ error: 'delete_failed', message: error.message }, 500);

  // Return the refreshed device list so the client can update its UI without
  // a separate round-trip.
  const { data: list } = await supa
    .from('devices')
    .select('id, label, last_seen_at')
    .eq('account_email', email)
    .order('last_seen_at', { ascending: true });

  return json({ ok: true, devices: list ?? [] });
});

async function hashIp(ip: string): Promise<string> {
  const enc = new TextEncoder().encode(ip);
  const buf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}
