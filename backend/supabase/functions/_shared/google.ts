// google.ts
// Verifies Google-issued access tokens AND that they were minted for our
// extension's OAuth client, not some other app that happens to have
// been granted `email` scope by the same user.
//
// Why this matters: `userinfo` accepts ANY valid access token with email
// scope, regardless of which OAuth client issued it. Using userinfo for
// authentication is a textbook OAuth confused-deputy bug — an attacker
// who gets any user to sign into any random Google OAuth app can replay
// the resulting token against our backend to impersonate them. We must
// instead call `tokeninfo`, which returns the token's `aud` (client_id),
// and reject anything not matching our extension's client id.
//
// Env:
//   GOOGLE_OAUTH_CLIENT_ID — the OAuth client id(s) we accept tokens
//     from. Comma-separated for multi-client deploys (e.g. the extension
//     plus a separate Web client used by the marketing /admin page).
//     Each segment is trimmed; whitespace-only segments are ignored. A
//     single value behaves identically to the original single-client
//     behavior.

export type GoogleIdentity = { email: string; googleId: string };

const TOKENINFO_URL = 'https://www.googleapis.com/oauth2/v3/tokeninfo';

interface TokenInfo {
  azp?: string;
  aud?: string;
  sub?: string;
  scope?: string;
  exp?: string;
  expires_in?: string;
  email?: string;
  email_verified?: string | boolean;
  access_type?: string;
  error?: string;
  error_description?: string;
}

export async function verifyGoogleAccessToken(accessToken: string): Promise<GoogleIdentity> {
  const expectedClientIdRaw = Deno.env.get('GOOGLE_OAUTH_CLIENT_ID');
  if (!expectedClientIdRaw) throw new Error('Server misconfigured: GOOGLE_OAUTH_CLIENT_ID not set');
  const expectedClientIds = new Set(
    expectedClientIdRaw
      .split(',')
      .map(s => s.trim())
      .filter(Boolean),
  );
  if (expectedClientIds.size === 0) throw new Error('Server misconfigured: GOOGLE_OAUTH_CLIENT_ID empty');

  const res = await fetch(`${TOKENINFO_URL}?access_token=${encodeURIComponent(accessToken)}`);
  if (!res.ok) throw new Error('Invalid Google access token');

  const body = (await res.json()) as TokenInfo;
  if (body.error) throw new Error(`Google tokeninfo: ${body.error}`);

  // Audience check — the token must have been minted for one of our OAuth
  // clients (extension and/or marketing-site web client).
  if (!body.aud || !expectedClientIds.has(body.aud)) throw new Error('Token audience mismatch');

  // `email_verified` is serialized as a string ('true'/'false') by tokeninfo.
  const emailVerified = body.email_verified === true || body.email_verified === 'true';
  if (!body.email || !body.sub) throw new Error('Google tokeninfo missing email or sub');
  if (!emailVerified) throw new Error('Email not verified');

  return { email: body.email.toLowerCase(), googleId: body.sub };
}
