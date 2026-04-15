// transfer-ownership/index.ts
// Current owner hands off to another admin in the same workspace.
// Input:  { googleAccessToken, workspaceId, newOwnerEmail }
// Output: { ok }

import { preflight } from '../_shared/cors.ts';
import { verifyGoogleAccessToken } from '../_shared/google.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { errorResponse, json } from '../_shared/http.ts';
import { WorkspaceError, requireOwner } from '../_shared/workspaces.ts';

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  try {
    const body = (await req.json().catch(() => null)) as {
      googleAccessToken?: string;
      workspaceId?: string;
      newOwnerEmail?: string;
    } | null;
    if (!body?.googleAccessToken || !body.workspaceId || !body.newOwnerEmail) {
      return json({ error: 'missing_fields' }, 400);
    }

    const { email } = await verifyGoogleAccessToken(body.googleAccessToken);
    const supa = serviceClient();

    await requireOwner(supa, email, body.workspaceId);
    const newOwner = body.newOwnerEmail.toLowerCase();

    // New owner must be an existing admin of the same workspace
    const { data: targetMember, error: memberErr } = await supa
      .from('workspace_members')
      .select('role')
      .eq('workspace_id', body.workspaceId)
      .eq('email', newOwner)
      .maybeSingle();
    if (memberErr) throw new WorkspaceError('db_error', 500, memberErr.message);
    if (!targetMember) throw new WorkspaceError('target_not_a_member', 404);
    if (targetMember.role !== 'admin') throw new WorkspaceError('target_not_admin', 422);

    const { error } = await supa.from('workspaces').update({ owner_email: newOwner }).eq('id', body.workspaceId);
    if (error) throw new WorkspaceError('db_error', 500, error.message);

    // NOTE: billing customer does NOT transfer automatically — handled manually
    // via support. See spec §4 and QUESTIONS.md.

    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
});
