// redeem-key/index.ts
//
// First-claim-wins redemption of a license key. Verifies the caller via a
// Google access token (the extension already has one), then atomically
// claims the key for the verified email. The atomic UPDATE filters on
// redeemed_at/revoked_at/claim_by so concurrent redemptions can't both
// succeed, and expired-claim-window keys can't be claimed at all.
//
// For "promo" keys with a per-key duration, we lock in
// `access_expires_at = now() + duration_days * day` immediately after the
// claim. The brief gap between claim and expiry-lock is acceptable —
// entitlement falls back to "no expiry" only for sub-second window.

import { preflight, corsHeaders } from '../_shared/cors.ts';
import { verifyGoogleAccessToken } from '../_shared/google.ts';
import { serviceClient } from '../_shared/supabase.ts';

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const body = (await req.json().catch(() => null)) as { googleAccessToken?: string; key?: string } | null;
  if (!body?.googleAccessToken || !body.key) return json({ error: 'missing_fields' }, 400);

  let identity;
  try {
    identity = await verifyGoogleAccessToken(body.googleAccessToken);
  } catch (e) {
    return json({ error: 'google_auth_failed', message: String(e) }, 401);
  }

  const supa = serviceClient();
  const normalizedKey = body.key.trim().toUpperCase();
  const nowIso = new Date().toISOString();

  // Atomic claim: update only if not yet redeemed, not revoked, and either
  // there's no claim deadline or the deadline is still in the future.
  const { data, error } = await supa
    .from('license_keys')
    .update({ redeemed_at: nowIso, redeemed_email: identity.email })
    .is('redeemed_at', null)
    .is('revoked_at', null)
    .or(`claim_by.is.null,claim_by.gt.${nowIso}`)
    .eq('key', normalizedKey)
    .select('key, type, duration_days')
    .maybeSingle();

  if (error) return json({ error: 'db_error', message: error.message }, 500);
  if (!data) return json({ error: 'invalid_or_redeemed' }, 404);

  // For time-boxed promo keys, lock the access window in now. NULL
  // duration = lifetime access, no follow-up needed.
  if (data.duration_days) {
    const expiresAt = new Date(Date.now() + data.duration_days * 86_400_000).toISOString();
    await supa.from('license_keys').update({ access_expires_at: expiresAt }).eq('key', data.key);
  }

  await supa.from('accounts').upsert({ email: identity.email });
  return json({ ok: true, type: data.type });
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}
