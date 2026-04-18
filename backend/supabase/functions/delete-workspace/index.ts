// delete-workspace/index.ts
// Owner soft-deletes the workspace. Confirmation requires typing the name.
// Input:  { googleAccessToken, workspaceId, confirmName }
// Output: { ok }

import { preflight } from '../_shared/cors.ts';
import { verifyGoogleAccessToken } from '../_shared/google.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { errorResponse, json } from '../_shared/http.ts';
import { WorkspaceError, requireOwner } from '../_shared/workspaces.ts';

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  try {
    const body = (await req.json().catch(() => null)) as {
      googleAccessToken?: string;
      workspaceId?: string;
      confirmName?: string;
    } | null;
    if (!body?.googleAccessToken || !body.workspaceId || !body.confirmName)
      return json({ error: 'missing_fields' }, 400);

    const { email } = await verifyGoogleAccessToken(body.googleAccessToken);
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
