// google.test.ts
import { assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { verifyGoogleAccessToken } from './google.ts';

const TEST_CLIENT_ID = '118446364649-test.apps.googleusercontent.com';

function stubEnv() {
  const original = Deno.env.get('GOOGLE_OAUTH_CLIENT_ID');
  Deno.env.set('GOOGLE_OAUTH_CLIENT_ID', TEST_CLIENT_ID);
  return () => {
    if (original === undefined) Deno.env.delete('GOOGLE_OAUTH_CLIENT_ID');
    else Deno.env.set('GOOGLE_OAUTH_CLIENT_ID', original);
  };
}

Deno.test('verifyGoogleAccessToken returns email when token audience matches', async () => {
  const restoreEnv = stubEnv();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url: string | URL) => {
    if (String(url).startsWith('https://www.googleapis.com/oauth2/v3/tokeninfo')) {
      return new Response(
        JSON.stringify({ aud: TEST_CLIENT_ID, email: 'user@example.com', email_verified: 'true', sub: '123' }),
        { status: 200 },
      );
    }
    throw new Error('unexpected url: ' + url);
  };
  try {
    const result = await verifyGoogleAccessToken('fake-access-token');
    assertEquals(result, { email: 'user@example.com', googleId: '123' });
  } finally {
    globalThis.fetch = originalFetch;
    restoreEnv();
  }
});

Deno.test('verifyGoogleAccessToken rejects token minted for a different OAuth client', async () => {
  const restoreEnv = stubEnv();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        aud: 'attacker-app.apps.googleusercontent.com',
        email: 'u@x',
        email_verified: 'true',
        sub: '1',
      }),
      { status: 200 },
    );
  try {
    await assertRejects(() => verifyGoogleAccessToken('t'), Error, 'Token audience mismatch');
  } finally {
    globalThis.fetch = originalFetch;
    restoreEnv();
  }
});

Deno.test('verifyGoogleAccessToken throws when Google rejects token', async () => {
  const restoreEnv = stubEnv();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('{"error":"invalid_token"}', { status: 401 });
  try {
    await assertRejects(() => verifyGoogleAccessToken('bad'), Error, 'Invalid Google access token');
  } finally {
    globalThis.fetch = originalFetch;
    restoreEnv();
  }
});

Deno.test('verifyGoogleAccessToken throws when email not verified', async () => {
  const restoreEnv = stubEnv();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ aud: TEST_CLIENT_ID, email: 'x@y.com', email_verified: 'false', sub: '1' }), {
      status: 200,
    });
  try {
    await assertRejects(() => verifyGoogleAccessToken('t'), Error, 'Email not verified');
  } finally {
    globalThis.fetch = originalFetch;
    restoreEnv();
  }
});

Deno.test('verifyGoogleAccessToken throws when server misconfigured', async () => {
  const original = Deno.env.get('GOOGLE_OAUTH_CLIENT_ID');
  Deno.env.delete('GOOGLE_OAUTH_CLIENT_ID');
  try {
    await assertRejects(() => verifyGoogleAccessToken('t'), Error, 'GOOGLE_OAUTH_CLIENT_ID not set');
  } finally {
    if (original !== undefined) Deno.env.set('GOOGLE_OAUTH_CLIENT_ID', original);
  }
});
