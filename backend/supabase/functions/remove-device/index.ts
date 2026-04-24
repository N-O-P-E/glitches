// remove-device/index.ts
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

  const body = (await req.json().catch(() => null)) as { deviceId?: string } | null;
  if (!body?.deviceId) return json({ error: 'missing_fields' }, 400);

  const supa = serviceClient();
  const { error } = await supa.from('devices').delete().match({ id: body.deviceId, account_email: caller.email });
  if (error) return json({ error: 'delete_failed', message: error.message }, 500);
  return json({ ok: true });
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}
