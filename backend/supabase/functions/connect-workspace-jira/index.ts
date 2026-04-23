// connect-workspace-jira/index.ts
// Admin stores / replaces the workspace's Jira site config after they OAuth.
// Tokens stay client-side — this only saves cloudId + display fields.
// Input:  { workspaceId, cloudId, siteName, siteUrl }  (JWT in Authorization header)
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
      cloudId?: string;
      siteName?: string;
      siteUrl?: string;
    } | null;
    if (!body?.workspaceId || !body.cloudId || !body.siteName || !body.siteUrl) {
      return json({ error: 'missing_fields' }, 400);
    }

    const email = caller.email;
    const supa = serviceClient();

    await requireAdmin(supa, email, body.workspaceId);

    const { error } = await supa.from('workspace_integrations').upsert(
      {
        workspace_id: body.workspaceId,
        cloud_id: body.cloudId,
        site_name: body.siteName,
        site_url: body.siteUrl,
        connected_by_email: email,
        connected_at: new Date().toISOString(),
      },
      { onConflict: 'workspace_id' },
    );
    if (error) throw new WorkspaceError('db_error', 500, error.message);

    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
});
