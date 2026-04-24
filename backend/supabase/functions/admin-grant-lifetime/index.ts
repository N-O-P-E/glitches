// backend/supabase/functions/admin-grant-lifetime/index.ts
//
// Super-admin-only endpoint to grant a lifetime license key to an arbitrary
// email. Caller must be authenticated (valid entitlement JWT) AND their email
// must be in the SUPER_ADMIN_EMAILS allowlist. Idempotent: if the target email
// already has an active lifetime key, that existing key is re-sent.
//
// Input:  { email, note? }  (JWT in Authorization header)
// Output: { ok: true, key } or { ok: true, key, warning: 'key_issued_but_email_failed' }

import { preflight, corsHeaders } from '../_shared/cors.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { requireJwtCaller } from '../_shared/auth.ts';
import { generateLicenseKey } from '../_shared/license-key.ts';
import { sendActivationEmail } from '../_shared/send-activation.ts';

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  let caller;
  try {
    caller = await requireJwtCaller(req);
  } catch (e) {
    return json({ error: 'unauthorized', detail: String(e) }, 401);
  }

  // `caller.email` is always lowercased upstream in activate/index.ts (line 23:
  // `const email = body.email.trim().toLowerCase()`). This allowlist check
  // relies on that invariant — if activate ever changes to preserve case, this
  // gate would silently misbehave.
  const allowlist = (Deno.env.get('SUPER_ADMIN_EMAILS') ?? '')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);
  if (!allowlist.includes(caller.email.toLowerCase())) return json({ error: 'forbidden' }, 403);

  let body: { email?: string; note?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  if (!body.email) return json({ error: 'missing_email' }, 400);
  const email = body.email.trim().toLowerCase();

  const supa = serviceClient();

  const { data: existing } = await supa
    .from('license_keys')
    .select('key')
    .eq('owner_email', email)
    .eq('type', 'lifetime')
    .is('revoked_at', null)
    .maybeSingle();

  let key = existing?.key;
  if (!key) {
    key = generateLicenseKey();
    await supa.from('accounts').upsert({ email });
    await supa.from('license_keys').insert({ key, type: 'lifetime', owner_email: email, note: body.note ?? null });
    await supa.from('accounts').update({ license_key: key }).eq('email', email);
  }

  try {
    await sendActivationEmail({ email, key, context: { type: 'lifetime' } });
  } catch (e) {
    console.error('send_activation_failed', email, e);
    return json({ ok: true, key, warning: 'key_issued_but_email_failed' });
  }
  return json({ ok: true, key });
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}
