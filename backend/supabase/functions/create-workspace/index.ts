// backend/supabase/functions/create-workspace/index.ts
// Renamed semantically to "configure-workspace" — URL path stays /functions/v1/create-workspace
// for backward compat. Updates the placeholder workspace created by stripe-webhook.
//
// Input:  { name, cloudId, siteName, siteUrl }  (JWT in Authorization header)
// Output: { ok: true, workspace }

import { preflight } from '../_shared/cors.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { requireJwtCaller } from '../_shared/auth.ts';
import { errorResponse, json } from '../_shared/http.ts';
import { requireOwner, WorkspaceError } from '../_shared/workspaces.ts';

interface Body {
  name?: string;
  cloudId?: string;
  siteName?: string;
  siteUrl?: string;
}

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  try {
    const caller = await requireJwtCaller(req);
    if (!caller.workspace_id) {
      throw new WorkspaceError('forbidden', 403);
    }

    const body = (await req.json().catch(() => null)) as Body | null;
    if (!body?.name || !body.cloudId || !body.siteName || !body.siteUrl) {
      throw new WorkspaceError('missing_fields', 400);
    }

    const supa = serviceClient();

    // Re-check ownership at the DB layer. JWT claims are cached for 24h, so
    // `caller.is_workspace_owner` can't be trusted after role changes.
    await requireOwner(supa, caller.email, caller.workspace_id);

    const { data: integration } = await supa
      .from('workspace_integrations')
      .select('workspace_id')
      .eq('workspace_id', caller.workspace_id)
      .maybeSingle();
    if (integration) throw new WorkspaceError('already_configured', 409);

    const { data: ws, error: wsErr } = await supa
      .from('workspaces')
      .update({ name: body.name.trim().slice(0, 120) })
      .eq('id', caller.workspace_id)
      .select('*')
      .single();
    if (wsErr || !ws) throw new WorkspaceError('db_error', 500, wsErr?.message ?? 'workspace_update_failed');

    const { error: intErr } = await supa.from('workspace_integrations').insert({
      workspace_id: caller.workspace_id,
      cloud_id: body.cloudId,
      site_name: body.siteName,
      site_url: body.siteUrl,
      connected_by_email: caller.email,
    });
    if (intErr) throw new WorkspaceError('db_error', 500, intErr.message);

    return json({ ok: true, workspace: ws });
  } catch (err) {
    return errorResponse(err);
  }
});
