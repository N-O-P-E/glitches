// google.test.ts
import { assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { verifyGoogleAccessToken } from './google.ts';

Deno.test('verifyGoogleAccessToken returns email when Google accepts token', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url: string | URL) => {
    if (String(url).startsWith('https://www.googleapis.com/oauth2/v3/userinfo')) {
      return new Response(JSON.stringify({ email: 'user@example.com', email_verified: true, sub: '123' }), {
        status: 200,
      });
    }
    throw new Error('unexpected url: ' + url);
  };
  try {
    const result = await verifyGoogleAccessToken('fake-access-token');
    assertEquals(result, { email: 'user@example.com', googleId: '123' });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test('verifyGoogleAccessToken throws when Google rejects token', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('{"error":"invalid_token"}', { status: 401 });
  try {
    await assertRejects(() => verifyGoogleAccessToken('bad'), Error, 'Invalid Google access token');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test('verifyGoogleAccessToken throws when email not verified', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ email: 'x@y.com', email_verified: false, sub: '1' }), { status: 200 });
  try {
    await assertRejects(() => verifyGoogleAccessToken('t'), Error, 'Email not verified');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
