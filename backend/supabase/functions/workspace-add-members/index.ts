// backend/supabase/functions/workspace-add-members/index.ts
//
// Workspace admin adds a batch of members (employees or clients) to their
// workspace. Each added member gets an activation email with the workspace's
// license key. Seat-limit-aware: members over the seat limit return
// status: 'seat_limit' rather than failing the whole batch.
//
// Input:  { workspaceId, members: [{ email, role, assignedJiraProjectKey?, assignedJiraProjectName? }] }
//         (JWT in Authorization header)
// Output: { results: ResultRow[], seatsUsed, seatLimit }

import { preflight, corsHeaders } from '../_shared/cors.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { requireJwtCaller } from '../_shared/auth.ts';
import { sendActivationEmail } from '../_shared/send-activation.ts';
import { requireAdmin, WorkspaceError } from '../_shared/workspaces.ts';

type Role = 'employee' | 'client';
interface MemberInput {
  email: string;
  role: Role;
  assignedJiraProjectKey?: string;
  assignedJiraProjectName?: string;
}
interface ResultRow {
  email: string;
  status: 'added' | 'already_member' | 'seat_limit' | 'invalid_role' | 'error';
  error?: string;
}

Deno.serve(async req => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  let caller;
  try {
    caller = await requireJwtCaller(req);
  } catch (e) {
    return json({ error: 'unauthorized', detail: String(e) }, 401);
  }

  let body: { workspaceId?: string; members?: MemberInput[] };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  if (!body.workspaceId || !Array.isArray(body.members) || body.members.length === 0) {
    return json({ error: 'missing_fields' }, 400);
  }

  const supa = serviceClient();

  // Re-check admin role at the DB layer. JWT claims are cached for 24h and a
  // demoted/removed admin would still present valid claims otherwise.
  try {
    await requireAdmin(supa, caller.email, body.workspaceId);
  } catch (e) {
    if (e instanceof WorkspaceError) return json({ error: e.code }, e.httpStatus);
    throw e;
  }

  const { data: ws } = await supa
    .from('workspaces')
    .select('id, seat_limit, name')
    .eq('id', body.workspaceId)
    .is('deleted_at', null)
    .single();
  if (!ws) return json({ error: 'workspace_not_found' }, 404);

  const { data: keyRow } = await supa
    .from('license_keys')
    .select('key')
    .eq('workspace_id', ws.id)
    .is('revoked_at', null)
    .maybeSingle();
  if (!keyRow) return json({ error: 'no_active_workspace_key' }, 500);

  const { count: currentCount } = await supa
    .from('workspace_members')
    .select('*', { count: 'exact', head: true })
    .eq('workspace_id', ws.id);
  let seatsUsed = currentCount ?? 0;

  const results: ResultRow[] = [];

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  for (const m of body.members) {
    const email = m.email.trim().toLowerCase();
    if (email.length > 254 || !EMAIL_RE.test(email)) {
      results.push({ email, status: 'error', error: 'invalid_email_format' });
      continue;
    }
    if (!email || (m.role !== 'employee' && m.role !== 'client')) {
      results.push({ email, status: 'invalid_role' });
      continue;
    }
    if (m.role === 'client' && !m.assignedJiraProjectKey) {
      results.push({ email, status: 'error', error: 'client_role_requires_jira_project' });
      continue;
    }

    const { data: exists } = await supa
      .from('workspace_members')
      .select('email')
      .eq('workspace_id', ws.id)
      .eq('email', email)
      .maybeSingle();
    if (exists) {
      results.push({ email, status: 'already_member' });
      continue;
    }
    if (seatsUsed >= ws.seat_limit) {
      results.push({ email, status: 'seat_limit' });
      continue;
    }

    await supa.from('accounts').upsert({ email });
    const { error: insertErr } = await supa.from('workspace_members').insert({
      workspace_id: ws.id,
      email,
      role: m.role,
      assigned_jira_project_key: m.assignedJiraProjectKey ?? null,
      assigned_jira_project_name: m.assignedJiraProjectName ?? null,
    });
    if (insertErr) {
      results.push({ email, status: 'error', error: insertErr.message });
      continue;
    }
    seatsUsed++;

    try {
      await sendActivationEmail({
        email,
        key: keyRow.key,
        context: { type: 'workspace_member', workspaceName: ws.name },
      });
      results.push({ email, status: 'added' });
    } catch (e) {
      results.push({ email, status: 'error', error: `email_failed: ${String(e)}` });
    }
  }

  return json({ results, seatsUsed, seatLimit: ws.seat_limit });
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}
