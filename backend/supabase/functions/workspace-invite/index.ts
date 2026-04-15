// workspace-invite/index.ts
//
// Admin generates a single invite link for a batch of emails.
// Input:  { googleAccessToken, workspaceId, role, allowedEmails, projectKey?, projectName? }
// Output: { ok, invite: { id, token, url, ... } }
//
// Invite URL structure:
//   https://visual-issue-reporter.studionope.nl/invite?token=<token>

import { preflight } from '../_shared/cors.ts';
import { verifyGoogleAccessToken } from '../_shared/google.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { errorResponse, json } from '../_shared/http.ts';
import {
  WorkspaceError,
  generateInviteToken,
  isWorkspaceFrozen,
  normalizeEmails,
  requireAdmin,
} from '../_shared/workspaces.ts';

const INVITE_BASE_URL = 'https://visual-issue-reporter.studionope.nl/invite';

interface Body {
  googleAccessToken?: string;
  workspaceId?: string;
  role?: 'employee' | 'client';
  allowedEmails?: string[];
  projectKey?: string;
  projectName?: string;
}

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  try {
    const body = (await req.json().catch(() => null)) as Body | null;
    if (!body?.googleAccessToken || !body.workspaceId || !body.role || !Array.isArray(body.allowedEmails)) {
      return json({ error: 'missing_fields' }, 400);
    }
    if (body.role !== 'employee' && body.role !== 'client') {
      return json({ error: 'invalid_role' }, 400);
    }
    if (body.role === 'client' && (!body.projectKey || !body.projectName)) {
      return json({ error: 'project_required_for_client' }, 400);
    }

    const { email } = await verifyGoogleAccessToken(body.googleAccessToken);
    const supa = serviceClient();

    const ctx = await requireAdmin(supa, email, body.workspaceId);
    if (isWorkspaceFrozen(ctx.workspace)) {
      throw new WorkspaceError('workspace_frozen', 402);
    }

    const emails = normalizeEmails(body.allowedEmails);
    if (emails.length === 0) throw new WorkspaceError('no_valid_emails', 400);

    const token = generateInviteToken();

    const { data: invite, error } = await supa
      .from('workspace_invites')
      .insert({
        workspace_id: body.workspaceId,
        token,
        role: body.role,
        assigned_jira_project_key: body.role === 'client' ? body.projectKey : null,
        assigned_jira_project_name: body.role === 'client' ? body.projectName : null,
        allowed_emails: emails,
        created_by_email: email,
      })
      .select('*')
      .single();
    if (error || !invite) throw new WorkspaceError('db_error', 500, error?.message ?? 'invite_insert_failed');

    return json({
      ok: true,
      invite: {
        id: invite.id,
        token: invite.token,
        url: `${INVITE_BASE_URL}?token=${encodeURIComponent(invite.token)}`,
        role: invite.role,
        projectKey: invite.assigned_jira_project_key,
        projectName: invite.assigned_jira_project_name,
        allowedEmails: invite.allowed_emails,
        createdAt: invite.created_at,
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
});
