// One-off bootstrap to mint NOPE- prefixed lifetime keys for the team.
// Deploy, invoke once with the shared secret, then delete.
import { preflight, corsHeaders } from '../_shared/cors.ts';
import { serviceClient } from '../_shared/supabase.ts';

const SAFE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function block(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return [...bytes].map(b => SAFE_ALPHABET[b % SAFE_ALPHABET.length]).join('');
}

function newKey(): string {
  return `NOPE-${block()}-${block()}-${block()}`;
}

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const sharedSecret = Deno.env.get('TEAM_BOOTSTRAP_SECRET');
  if (!sharedSecret) return json({ error: 'misconfigured' }, 500);
  if (req.headers.get('x-bootstrap-secret') !== sharedSecret) {
    return json({ error: 'forbidden' }, 403);
  }

  let body: { emails?: string[] };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  const emails = (body.emails ?? []).map(e => e.trim().toLowerCase()).filter(Boolean);
  if (emails.length === 0) return json({ error: 'missing_emails' }, 400);

  const supa = serviceClient();
  const results: Array<{ email: string; key: string; status: 'existing' | 'created' }> = [];

  for (const email of emails) {
    const { data: existing } = await supa
      .from('license_keys')
      .select('key')
      .eq('owner_email', email)
      .eq('type', 'lifetime')
      .is('revoked_at', null)
      .maybeSingle();

    if (existing?.key) {
      results.push({ email, key: existing.key, status: 'existing' });
      continue;
    }

    const key = newKey();
    await supa.from('accounts').upsert({ email });
    const { error: insertErr } = await supa
      .from('license_keys')
      .insert({ key, type: 'lifetime', owner_email: email, note: 'team super-admin (bootstrap)' });
    if (insertErr) {
      results.push({ email, key: '', status: 'created' });
      console.error('insert failed', email, insertErr);
      continue;
    }
    await supa.from('accounts').update({ license_key: key }).eq('email', email);
    results.push({ email, key, status: 'created' });
  }

  return json({ ok: true, results });
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}
