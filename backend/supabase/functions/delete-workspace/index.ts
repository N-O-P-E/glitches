// delete-workspace/index.ts
// Owner soft-deletes the workspace. Confirmation requires typing the name.
// Input:  { workspaceId, confirmName }  (JWT in Authorization header)
// Output: { ok }

import { preflight } from '../_shared/cors.ts';
import { requireJwtCaller } from '../_shared/auth.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { errorResponse, json } from '../_shared/http.ts';
import { WorkspaceError, requireOwner } from '../_shared/workspaces.ts';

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
      confirmName?: string;
    } | null;
    if (!body?.workspaceId || !body.confirmName) return json({ error: 'missing_fields' }, 400);

    const email = caller.email;
    const supa = serviceClient();

    const ctx = await requireOwner(supa, email, body.workspaceId);
    if (body.confirmName.trim() !== ctx.workspace.name) {
      throw new WorkspaceError('name_mismatch', 422);
    }

    const { error } = await supa
      .from('workspaces')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', body.workspaceId);
    if (error) throw new WorkspaceError('db_error', 500, error.message);

    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
});
