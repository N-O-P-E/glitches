// update-member/index.ts
// Admin changes another member's role and/or assigned project.
// Input:  { workspaceId, email, role?, projectKey?, projectName? }  (JWT in Authorization header)
// Output: { ok }
//
// Rules: cannot target the workspace owner (use transfer-ownership). Promoting
// to client requires project fields; demoting from client clears them.

import { preflight } from '../_shared/cors.ts';
import { requireJwtCaller } from '../_shared/auth.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { errorResponse, json } from '../_shared/http.ts';
import { WorkspaceError, requireAdmin } from '../_shared/workspaces.ts';

interface Body {
  workspaceId?: string;
  email?: string;
  role?: 'admin' | 'employee' | 'client';
  projectKey?: string | null;
  projectName?: string | null;
}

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

    const body = (await req.json().catch(() => null)) as Body | null;
    if (!body?.workspaceId || !body.email) return json({ error: 'missing_fields' }, 400);

    const callerEmail = caller.email;
    const supa = serviceClient();

    const ctx = await requireAdmin(supa, callerEmail, body.workspaceId);
    const targetEmail = body.email.toLowerCase();

    if (targetEmail === ctx.workspace.owner_email) {
      throw new WorkspaceError('cannot_modify_owner', 422);
    }

    const patch: Record<string, unknown> = {};
    if (body.role) {
      if (body.role === 'client') {
        if (!body.projectKey || !body.projectName) {
          throw new WorkspaceError('project_required_for_client', 400);
        }
        patch.role = 'client';
        patch.assigned_jira_project_key = body.projectKey;
        patch.assigned_jira_project_name = body.projectName;
      } else {
        patch.role = body.role;
        patch.assigned_jira_project_key = null;
        patch.assigned_jira_project_name = null;
      }
    } else if (body.projectKey && body.projectName) {
      // Just reassigning a client's project (no role change)
      patch.assigned_jira_project_key = body.projectKey;
      patch.assigned_jira_project_name = body.projectName;
    } else {
      return json({ error: 'nothing_to_update' }, 400);
    }

    const { error } = await supa
      .from('workspace_members')
      .update(patch)
      .eq('workspace_id', body.workspaceId)
      .eq('email', targetEmail);
    if (error) throw new WorkspaceError('db_error', 500, error.message);

    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
});
