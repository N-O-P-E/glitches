// list-devices/index.ts
import { preflight, corsHeaders } from '../_shared/cors.ts';
import { verifyGoogleAccessToken } from '../_shared/google.ts';
import { serviceClient } from '../_shared/supabase.ts';

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const body = (await req.json().catch(() => null)) as { googleAccessToken?: string } | null;
  if (!body?.googleAccessToken) return json({ error: 'missing_fields' }, 400);
  let identity;
  try {
    identity = await verifyGoogleAccessToken(body.googleAccessToken);
  } catch (e) {
    return json({ error: 'google_auth_failed', message: String(e) }, 401);
  }
  const { data } = await serviceClient()
    .from('devices')
    .select('id, label, last_seen_at')
    .eq('account_email', identity.email)
    .order('last_seen_at', { ascending: false });
  return json({ devices: data ?? [] });
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}
