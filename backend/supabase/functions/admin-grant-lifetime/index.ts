// backend/supabase/functions/admin-grant-lifetime/index.ts
//
// Super-admin-only endpoint to grant a lifetime license key to a specific
// email and email the activation link to them. Caller must be a super-admin
// (Google access token verified, email in SUPER_ADMIN_EMAILS). Idempotent:
// if the target email already has an active lifetime key, that key is
// re-sent rather than a new one being issued.
//
// Input:  { googleAccessToken, email, note? }
// Output: { ok: true, key } or { ok: true, key, warning: 'key_issued_but_email_failed' }

import { preflight, corsHeaders } from '../_shared/cors.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { requireSuperAdmin } from '../_shared/admin.ts';
import { generateLicenseKey } from '../_shared/license-key.ts';
import { sendActivationEmail } from '../_shared/send-activation.ts';

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  let body: { googleAccessToken?: string; email?: string; note?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  let admin;
  try {
    admin = await requireSuperAdmin(body.googleAccessToken);
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    const status = reason === 'forbidden' ? 403 : 401;
    return json({ error: reason }, status);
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
    await supa.from('license_keys').insert({
      key,
      type: 'lifetime',
      owner_email: email,
      note: body.note ?? null,
      issued_by: admin.email,
    });
    await supa.from('accounts').update({ license_key: key }).eq('email', email);
  }

  // Admin-initiated and synchronous: if the send fails, surface a warning so
  // the admin can re-click. (Unlike the Stripe webhook, there's no event to
  // auto-retry here.)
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
