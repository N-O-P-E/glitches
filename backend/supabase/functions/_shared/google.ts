// google.ts
export type GoogleIdentity = { email: string; googleId: string };

export async function verifyGoogleAccessToken(accessToken: string): Promise<GoogleIdentity> {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error('Invalid Google access token');
  const body = (await res.json()) as { email?: string; email_verified?: boolean; sub?: string };
  if (!body.email || !body.sub) throw new Error('Google userinfo missing email or sub');
  if (!body.email_verified) throw new Error('Email not verified');
  return { email: body.email.toLowerCase(), googleId: body.sub };
}
