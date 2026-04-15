// accept-invite/index.ts
//
// Client or employee activates an invite link.
// Input:  { googleAccessToken, token }
// Output: { ok, role, workspace, assignedProject? }
//
// Validation order:
//   1. invite exists, not revoked
//   2. caller's email (Google-verified, lowercased) in allowed_emails
//   3. caller not already consumed this invite
//   4. caller not already in a different workspace (single-workspace-per-user rule)
//   5. workspace not frozen (past grace / canceled)
//   6. seats available
// Then: atomic insert into workspace_members + append email to consumed_by_email.

import { preflight } from '../_shared/cors.ts';
import { verifyGoogleAccessToken } from '../_shared/google.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { errorResponse, json } from '../_shared/http.ts';
import { WorkspaceError, countSeats, getCallerMembership, isWorkspaceFrozen } from '../_shared/workspaces.ts';

interface Body {
  googleAccessToken?: string;
  token?: string;
}

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  try {
    const body = (await req.json().catch(() => null)) as Body | null;
    if (!body?.googleAccessToken || !body.token) return json({ error: 'missing_fields' }, 400);

    const { email } = await verifyGoogleAccessToken(body.googleAccessToken);
    const supa = serviceClient();

    // 1. Fetch invite
    const { data: invite, error: invErr } = await supa
      .from('workspace_invites')
      .select('*')
      .eq('token', body.token)
      .maybeSingle();
    if (invErr) throw new WorkspaceError('db_error', 500, invErr.message);
    if (!invite) throw new WorkspaceError('invite_not_found', 404);
    if (invite.revoked_at) throw new WorkspaceError('invite_revoked', 410);

    // 2. Email allowlist
    if (!invite.allowed_emails.includes(email)) {
      throw new WorkspaceError('email_not_allowed', 403);
    }

    // 3. Already consumed by this email
    if (invite.consumed_by_email.includes(email)) {
      throw new WorkspaceError('already_redeemed', 409);
    }

    // 4. Single-workspace-per-user rule
    const existing = await getCallerMembership(supa, email);
    if (existing) throw new WorkspaceError('already_in_workspace', 409);

    // 5. Workspace exists + not frozen
    const { data: workspace, error: wsErr } = await supa
      .from('workspaces')
      .select('*')
      .eq('id', invite.workspace_id)
      .is('deleted_at', null)
      .maybeSingle();
    if (wsErr) throw new WorkspaceError('db_error', 500, wsErr.message);
    if (!workspace) throw new WorkspaceError('workspace_not_found', 404);
    if (isWorkspaceFrozen(workspace)) throw new WorkspaceError('workspace_frozen', 402);

    // 6. Seat check (note: small race window between count and insert; see QUESTIONS.md)
    const used = await countSeats(supa, workspace.id);
    if (used >= workspace.seat_limit) throw new WorkspaceError('workspace_full', 402);

    await supa.from('accounts').upsert({ email });

    // Atomic insert + consumed_by_email append. Do the insert first; if it fails on
    // the unique(email) index we return already_in_workspace (covers TOCTOU race too).
    const { error: insertErr } = await supa.from('workspace_members').insert({
      workspace_id: workspace.id,
      email,
      role: invite.role,
      assigned_jira_project_key: invite.assigned_jira_project_key,
      assigned_jira_project_name: invite.assigned_jira_project_name,
    });
    if (insertErr) {
      if (insertErr.message.includes('workspace_members_one_workspace_per_email')) {
        throw new WorkspaceError('already_in_workspace', 409);
      }
      throw new WorkspaceError('db_error', 500, insertErr.message);
    }

    const { error: consumeErr } = await supa
      .from('workspace_invites')
      .update({ consumed_by_email: [...invite.consumed_by_email, email] })
      .eq('id', invite.id);
    if (consumeErr) {
      // Member row already exists; log but don't fail the redemption
      console.error('Failed to append consumed_by_email:', consumeErr.message);
    }

    const { data: integration } = await supa
      .from('workspace_integrations')
      .select('cloud_id, site_name, site_url')
      .eq('workspace_id', workspace.id)
      .maybeSingle();

    return json({
      ok: true,
      role: invite.role,
      workspace: { id: workspace.id, name: workspace.name, plan_status: workspace.plan_status },
      integration: integration
        ? { cloudId: integration.cloud_id, siteName: integration.site_name, siteUrl: integration.site_url }
        : null,
      assignedProject:
        invite.role === 'client'
          ? { key: invite.assigned_jira_project_key, name: invite.assigned_jira_project_name }
          : null,
    });
  } catch (err) {
    return errorResponse(err);
  }
});
