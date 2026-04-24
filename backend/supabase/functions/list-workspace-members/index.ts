// list-workspace-members/index.ts
// Admin fetches all members for the dashboard.
// Input:  { workspaceId }  (JWT in Authorization header)
// Output: { members: [{ email, role, assignedProject, joinedAt, activatedAt, isOwner }] }
//
// `activatedAt` is null for members who have been added to the allowlist but
// haven't redeemed their activation email yet — the UI uses this to render
// a "pending" state.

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

    const body = (await req.json().catch(() => null)) as { workspaceId?: string } | null;
    if (!body?.workspaceId) return json({ error: 'missing_fields' }, 400);

    const email = caller.email;
    const supa = serviceClient();

    const ctx = await requireAdmin(supa, email, body.workspaceId);

    const { data, error } = await supa
      .from('workspace_members')
      .select('email, role, assigned_jira_project_key, assigned_jira_project_name, joined_at, activated_at')
      .eq('workspace_id', body.workspaceId)
      .order('joined_at', { ascending: true });
    if (error) throw new WorkspaceError('db_error', 500, error.message);

    return json({
      members: (data ?? []).map(m => ({
        email: m.email,
        role: m.role,
        assignedProject: m.assigned_jira_project_key
          ? { key: m.assigned_jira_project_key, name: m.assigned_jira_project_name }
          : null,
        joinedAt: m.joined_at,
        activatedAt: m.activated_at,
        isOwner: m.email === ctx.workspace.owner_email,
      })),
    });
  } catch (err) {
    return errorResponse(err);
  }
});
