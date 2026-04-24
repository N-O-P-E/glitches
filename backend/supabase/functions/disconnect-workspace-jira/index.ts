// disconnect-workspace-jira/index.ts
// Admin disconnects the workspace's Jira. Members keep their local tokens
// but can't file new tickets until an admin reconnects.
// Input:  { workspaceId }  (JWT in Authorization header)
// Output: { ok }

import { preflight } from '../_shared/cors.ts';
import { requireJwtCaller } from '../_shared/auth.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { errorResponse, json } from '../_shared/http.ts';
import { WorkspaceError, requireAdmin } from '../_shared/workspaces.ts';

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  try {
    let caller;
    try {
      caller = await requireJwtCaller(req);
    } catch (e) {
      return json({ error: 'unauthorized', detail: String(e) }, 401);
    }

    const body = (await req.json().catch(() => null)) as {
      workspaceId?: string;
    } | null;
    if (!body?.workspaceId) return json({ error: 'missing_fields' }, 400);

    const email = caller.email;
    const supa = serviceClient();

    await requireAdmin(supa, email, body.workspaceId);

    const { error } = await supa.from('workspace_integrations').delete().eq('workspace_id', body.workspaceId);
    if (error) throw new WorkspaceError('db_error', 500, error.message);

    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
});
