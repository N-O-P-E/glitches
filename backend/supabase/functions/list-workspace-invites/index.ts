// list-workspace-invites/index.ts
// Admin fetches all invites (active + revoked) for the dashboard.
// Input:  { googleAccessToken, workspaceId }
// Output: { invites: [{ id, token, url, role, projectKey, projectName, allowedEmails,
//                       consumedByEmail, createdAt, revokedAt }] }

import { preflight } from '../_shared/cors.ts';
import { verifyGoogleAccessToken } from '../_shared/google.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { errorResponse, json } from '../_shared/http.ts';
import { WorkspaceError, requireAdmin } from '../_shared/workspaces.ts';

const INVITE_BASE_URL = 'https://visual-issue-reporter.studionope.nl/invite';

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  try {
    const body = (await req.json().catch(() => null)) as { googleAccessToken?: string; workspaceId?: string } | null;
    if (!body?.googleAccessToken || !body.workspaceId) return json({ error: 'missing_fields' }, 400);

    const { email } = await verifyGoogleAccessToken(body.googleAccessToken);
    const supa = serviceClient();

    await requireAdmin(supa, email, body.workspaceId);

    const { data, error } = await supa
      .from('workspace_invites')
      .select('*')
      .eq('workspace_id', body.workspaceId)
      .order('created_at', { ascending: false });
    if (error) throw new WorkspaceError('db_error', 500, error.message);

    return json({
      invites: (data ?? []).map(inv => ({
        id: inv.id,
        token: inv.token,
        url: `${INVITE_BASE_URL}?token=${encodeURIComponent(inv.token)}`,
        role: inv.role,
        projectKey: inv.assigned_jira_project_key,
        projectName: inv.assigned_jira_project_name,
        allowedEmails: inv.allowed_emails,
        consumedByEmail: inv.consumed_by_email,
        createdAt: inv.created_at,
        createdByEmail: inv.created_by_email,
        revokedAt: inv.revoked_at,
      })),
    });
  } catch (err) {
    return errorResponse(err);
  }
});
