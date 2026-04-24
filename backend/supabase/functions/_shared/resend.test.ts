// backend/supabase/functions/_shared/resend.test.ts
import { assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { sendEmail } from './resend.ts';

Deno.test('sendEmail POSTs to Resend with bearer auth + JSON body', async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (url, init) => {
    calls.push({ url: String(url), init: init as RequestInit });
    return Promise.resolve(new Response(JSON.stringify({ id: 'abc123' }), { status: 200 }));
  };

  try {
    Deno.env.set('RESEND_API_KEY', 'test-key');
    const id = await sendEmail({
      from: 'Glitches <glitches@studionope.nl>',
      to: 'x@y.com',
      subject: 'Hello',
      html: '<p>Hi</p>',
      text: 'Hi',
    });
    assertEquals(id, 'abc123');
    assertEquals(calls[0].url, 'https://api.resend.com/emails');
    assertEquals(calls[0].init.method, 'POST');
    const headers = new Headers(calls[0].init.headers);
    assertEquals(headers.get('authorization'), 'Bearer test-key');
    assertEquals(headers.get('content-type'), 'application/json');
    const body = JSON.parse(calls[0].init.body as string);
    assertEquals(body.from, 'Glitches <glitches@studionope.nl>');
    assertEquals(body.to, 'x@y.com');
    assertEquals(body.subject, 'Hello');
  } finally {
    globalThis.fetch = originalFetch;
    Deno.env.delete('RESEND_API_KEY');
  }
});

Deno.test('sendEmail throws on non-2xx response', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = () => Promise.resolve(new Response('{"message":"nope"}', { status: 400 }));
  try {
    Deno.env.set('RESEND_API_KEY', 'test-key');
    await assertRejects(
      () =>
        sendEmail({
          from: 'a@b.com',
          to: 'c@d.com',
          subject: 's',
          html: '<p>h</p>',
          text: 'h',
        }),
      Error,
      'resend_error',
    );
  } finally {
    globalThis.fetch = originalFetch;
    Deno.env.delete('RESEND_API_KEY');
  }
});

Deno.test('sendEmail throws when RESEND_API_KEY is missing', async () => {
  Deno.env.delete('RESEND_API_KEY');
  await assertRejects(
    () =>
      sendEmail({
        from: 'a@b.com',
        to: 'c@d.com',
        subject: 's',
        html: '<p>h</p>',
        text: 'h',
      }),
    Error,
    'missing_resend_api_key',
  );
});
