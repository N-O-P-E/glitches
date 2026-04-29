// _shared/admin.ts
//
// Auth helper for /admin endpoints. Verifies a Google access token (the
// admin UI signs the user in via Google Identity Services and posts the
// access token in the request body) and confirms the verified email is in
// the SUPER_ADMIN_EMAILS allowlist. Throws on any failure — callers should
// catch and return a 401/403.
//
// Why a Google access token instead of an entitlement JWT? Admins use the
// browser, not the extension, so they don't have an entitlement JWT to
// hand. Going through /entitlement first would burn a device slot per
// admin browser and add a round trip. Direct token + allowlist is the same
// security posture (Google verifies the email, we authorize) without the
// device-cap entanglement.

import { verifyGoogleAccessToken } from './google.ts';

export async function requireSuperAdmin(googleAccessToken: string | undefined): Promise<{ email: string }> {
  if (!googleAccessToken) throw new Error('missing_google_token');

  const identity = await verifyGoogleAccessToken(googleAccessToken);
  const email = identity.email.toLowerCase();

  const allowlist = (Deno.env.get('SUPER_ADMIN_EMAILS') ?? '')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);

  if (!allowlist.includes(email)) throw new Error('forbidden');
  return { email };
}
