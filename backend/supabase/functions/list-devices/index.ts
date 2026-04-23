// list-devices/index.ts
import { preflight, corsHeaders } from '../_shared/cors.ts';
import { requireJwtCaller } from '../_shared/auth.ts';
import { serviceClient } from '../_shared/supabase.ts';

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  let caller;
  try {
    caller = await requireJwtCaller(req);
  } catch (e) {
    return json({ error: 'unauthorized', detail: String(e) }, 401);
  }

  const { data } = await serviceClient()
    .from('devices')
    .select('id, label, last_seen_at')
    .eq('account_email', caller.email)
    .order('last_seen_at', { ascending: false });
  return json({ devices: data ?? [] });
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}
