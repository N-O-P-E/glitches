// update-member/index.ts
// Admin changes another member's role and/or assigned project.
// Input:  { googleAccessToken, workspaceId, email, role?, projectKey?, projectName? }
// Output: { ok }
//
// Rules: cannot target the workspace owner (use transfer-ownership). Promoting
// to client requires project fields; demoting from client clears them.

import { preflight } from '../_shared/cors.ts';
import { verifyGoogleAccessToken } from '../_shared/google.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { errorResponse, json } from '../_shared/http.ts';
import { WorkspaceError, requireAdmin } from '../_shared/workspaces.ts';

interface Body {
  googleAccessToken?: string;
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
    const body = (await req.json().catch(() => null)) as Body | null;
    if (!body?.googleAccessToken || !body.workspaceId || !body.email) return json({ error: 'missing_fields' }, 400);

    const { email: callerEmail } = await verifyGoogleAccessToken(body.googleAccessToken);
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
