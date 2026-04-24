// remove-member/index.ts
// Admin removes a member from the workspace.
// Input:  { workspaceId, email }  (JWT in Authorization header)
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
      email?: string;
    } | null;
    if (!body?.workspaceId || !body.email) return json({ error: 'missing_fields' }, 400);

    const callerEmail = caller.email;
    const supa = serviceClient();

    const ctx = await requireAdmin(supa, callerEmail, body.workspaceId);
    const targetEmail = body.email.toLowerCase();

    if (targetEmail === ctx.workspace.owner_email) {
      throw new WorkspaceError('cannot_remove_owner', 422);
    }

    const { error } = await supa
      .from('workspace_members')
      .delete()
      .eq('workspace_id', body.workspaceId)
      .eq('email', targetEmail);
    if (error) throw new WorkspaceError('db_error', 500, error.message);

    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
});
