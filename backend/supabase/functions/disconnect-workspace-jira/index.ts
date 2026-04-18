// disconnect-workspace-jira/index.ts
// Admin disconnects the workspace's Jira. Members keep their local tokens
// but can't file new tickets until an admin reconnects.
// Input:  { googleAccessToken, workspaceId }
// Output: { ok }

import { preflight } from '../_shared/cors.ts';
import { verifyGoogleAccessToken } from '../_shared/google.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { errorResponse, json } from '../_shared/http.ts';
import { WorkspaceError, requireAdmin } from '../_shared/workspaces.ts';

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  try {
    const body = (await req.json().catch(() => null)) as {
      googleAccessToken?: string;
      workspaceId?: string;
    } | null;
    if (!body?.googleAccessToken || !body.workspaceId) return json({ error: 'missing_fields' }, 400);

    const { email } = await verifyGoogleAccessToken(body.googleAccessToken);
    const supa = serviceClient();

    await requireAdmin(supa, email, body.workspaceId);

    const { error } = await supa.from('workspace_integrations').delete().eq('workspace_id', body.workspaceId);
    if (error) throw new WorkspaceError('db_error', 500, error.message);

    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
});
