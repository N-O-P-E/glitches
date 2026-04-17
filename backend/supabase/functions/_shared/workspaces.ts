// workspaces.ts — shared helpers for B2B workspace edge functions.
//
// Patterns:
//  - All functions use the service-role Supabase client (caller auth is done
//    upstream via verifyGoogleAccessToken).
//  - Errors throw `WorkspaceError` with an `.httpStatus` so handlers map them
//    to HTTP codes without repeating try/catch pyramids.

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

export const GRACE_PERIOD_MS = 7 * 24 * 60 * 60 * 1000;

export type WorkspaceRole = 'admin' | 'employee' | 'client';

export interface Workspace {
  id: string;
  name: string;
  owner_email: string;
  // 'agency' is legacy (pre-Solo/Team/Enterprise rename); kept readable so
  // existing workspaces continue to resolve.
  plan_tier: 'team' | 'enterprise' | 'agency';
  plan_status: 'trialing' | 'active' | 'past_due' | 'canceled';
  seat_limit: number;
  past_due_since: string | null;
  stripe_customer_id: string | null;
  created_at: string;
  deleted_at: string | null;
}

export interface WorkspaceMember {
  workspace_id: string;
  email: string;
  role: WorkspaceRole;
  assigned_jira_project_key: string | null;
  assigned_jira_project_name: string | null;
  joined_at: string;
}

export interface WorkspaceIntegration {
  workspace_id: string;
  cloud_id: string;
  site_name: string;
  site_url: string;
  connected_by_email: string;
  connected_at: string;
}

export class WorkspaceError extends Error {
  constructor(
    public code: string,
    public httpStatus: number,
    message?: string,
  ) {
    super(message ?? code);
  }
}

/** Lookup the caller's membership. Returns null if not in any workspace. */
export async function getCallerMembership(
  supa: SupabaseClient,
  email: string,
): Promise<{ workspace: Workspace; member: WorkspaceMember } | null> {
  const { data: member, error: memberErr } = await supa
    .from('workspace_members')
    .select('*')
    .eq('email', email)
    .maybeSingle();
  if (memberErr) throw new WorkspaceError('db_error', 500, memberErr.message);
  if (!member) return null;

  const { data: workspace, error: wsErr } = await supa
    .from('workspaces')
    .select('*')
    .eq('id', member.workspace_id)
    .is('deleted_at', null)
    .maybeSingle();
  if (wsErr) throw new WorkspaceError('db_error', 500, wsErr.message);
  if (!workspace) return null; // soft-deleted — treat as no membership

  return { workspace: workspace as Workspace, member: member as WorkspaceMember };
}

/** Throws 403 if caller isn't an admin in the given workspace. */
export async function requireAdmin(
  supa: SupabaseClient,
  email: string,
  workspaceId: string,
): Promise<{ workspace: Workspace; member: WorkspaceMember }> {
  const ctx = await getCallerMembership(supa, email);
  if (!ctx || ctx.workspace.id !== workspaceId) {
    throw new WorkspaceError('not_a_member', 403);
  }
  if (ctx.member.role !== 'admin') {
    throw new WorkspaceError('not_admin', 403);
  }
  return ctx;
}

/** Throws 403 if caller isn't the owner of the given workspace. */
export async function requireOwner(
  supa: SupabaseClient,
  email: string,
  workspaceId: string,
): Promise<{ workspace: Workspace; member: WorkspaceMember }> {
  const ctx = await requireAdmin(supa, email, workspaceId);
  if (ctx.workspace.owner_email !== email) {
    throw new WorkspaceError('not_owner', 403);
  }
  return ctx;
}

/** Count seats used = non-admin members. */
export async function countSeats(supa: SupabaseClient, workspaceId: string): Promise<number> {
  const { count, error } = await supa
    .from('workspace_members')
    .select('*', { count: 'exact', head: true })
    .eq('workspace_id', workspaceId)
    .neq('role', 'admin');
  if (error) throw new WorkspaceError('db_error', 500, error.message);
  return count ?? 0;
}

/** Billing freeze: past_due beyond 7-day grace OR canceled. */
export function isWorkspaceFrozen(ws: Workspace): boolean {
  if (ws.plan_status === 'canceled') return true;
  if (ws.plan_status === 'past_due') {
    if (!ws.past_due_since) return false;
    const since = new Date(ws.past_due_since).getTime();
    return Date.now() - since > GRACE_PERIOD_MS;
  }
  return false;
}

/** Normalize a list of email addresses: trim, lowercase, dedupe, drop empties. */
export function normalizeEmails(raw: string[]): string[] {
  const set = new Set<string>();
  for (const e of raw) {
    const v = e.trim().toLowerCase();
    if (v && v.includes('@')) set.add(v);
  }
  return [...set];
}

/** Cryptographically-random invite token (32 bytes, base64url, ~43 chars). */
export function generateInviteToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
