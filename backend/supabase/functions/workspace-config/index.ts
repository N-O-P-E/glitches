// workspace-config/index.ts
//
// Returns the caller's full workspace context for the extension:
//   { workspace, role, integration, assignedProject, isOwner, isFrozen }
// or { workspace: null } if they're not in any workspace.
//
// Called by the extension to populate entitlement claims or on demand (e.g., after
// activating an invite, when the admin dashboard opens).

import { preflight } from '../_shared/cors.ts';
import { verifyGoogleAccessToken } from '../_shared/google.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { errorResponse, json } from '../_shared/http.ts';
import { getCallerMembership, isWorkspaceFrozen } from '../_shared/workspaces.ts';

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  try {
    const body = (await req.json().catch(() => null)) as { googleAccessToken?: string } | null;
    if (!body?.googleAccessToken) return json({ error: 'missing_fields' }, 400);

    const { email } = await verifyGoogleAccessToken(body.googleAccessToken);
    const supa = serviceClient();

    const ctx = await getCallerMembership(supa, email);
    if (!ctx) return json({ workspace: null });

    const { data: integration } = await supa
      .from('workspace_integrations')
      .select('*')
      .eq('workspace_id', ctx.workspace.id)
      .maybeSingle();

    return json({
      workspace: {
        id: ctx.workspace.id,
        name: ctx.workspace.name,
        plan_status: ctx.workspace.plan_status,
        seat_limit: ctx.workspace.seat_limit,
      },
      role: ctx.member.role,
      isOwner: ctx.workspace.owner_email === email,
      isFrozen: isWorkspaceFrozen(ctx.workspace),
      integration: integration
        ? { cloudId: integration.cloud_id, siteName: integration.site_name, siteUrl: integration.site_url }
        : null,
      assignedProject:
        ctx.member.role === 'client'
          ? {
              key: ctx.member.assigned_jira_project_key,
              name: ctx.member.assigned_jira_project_name,
            }
          : null,
    });
  } catch (err) {
    return errorResponse(err);
  }
});
