// redeem-key/index.ts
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

  // Atomic claim: update only if redeemed_at is null
  const { data, error } = await supa
    .from('license_keys')
    .update({ redeemed_at: new Date().toISOString(), redeemed_email: identity.email })
    .is('redeemed_at', null)
    .eq('key', normalizedKey)
    .select('key, type')
    .maybeSingle();

  if (error) return json({ error: 'db_error', message: error.message }, 500);
  if (!data) return json({ error: 'invalid_or_redeemed' }, 404);

  await supa.from('accounts').upsert({ email: identity.email });
  return json({ ok: true, type: data.type });
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}
