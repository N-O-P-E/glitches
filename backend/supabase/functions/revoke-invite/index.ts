// revoke-invite/index.ts
// Admin revokes an unredeemed (or partially redeemed) invite link.
// Input:  { googleAccessToken, inviteId }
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
    const body = (await req.json().catch(() => null)) as { googleAccessToken?: string; inviteId?: string } | null;
    if (!body?.googleAccessToken || !body.inviteId) return json({ error: 'missing_fields' }, 400);

    const { email } = await verifyGoogleAccessToken(body.googleAccessToken);
    const supa = serviceClient();

    const { data: invite, error } = await supa
      .from('workspace_invites')
      .select('id, workspace_id, revoked_at')
      .eq('id', body.inviteId)
      .maybeSingle();
    if (error) throw new WorkspaceError('db_error', 500, error.message);
    if (!invite) throw new WorkspaceError('invite_not_found', 404);

    await requireAdmin(supa, email, invite.workspace_id);
    if (invite.revoked_at) return json({ ok: true }); // idempotent

    const { error: updErr } = await supa
      .from('workspace_invites')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', invite.id);
    if (updErr) throw new WorkspaceError('db_error', 500, updErr.message);

    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
});
