// Shared types for the B2B workspace system.
//
// Mirrors backend/supabase/functions/_shared/workspaces.ts — keep in sync.

export type WorkspaceRole = 'admin' | 'employee' | 'client';
export type WorkspacePlanStatus = 'trialing' | 'active' | 'past_due' | 'canceled';

export interface WorkspaceSummary {
  id: string;
  name: string;
  plan_status: WorkspacePlanStatus;
  seat_limit: number;
}

export interface WorkspaceIntegrationSummary {
  cloudId: string;
  siteName: string;
  siteUrl: string;
}

export interface AssignedJiraProject {
  key: string;
  name: string;
}

export interface WorkspaceMemberRow {
  email: string;
  role: WorkspaceRole;
  assignedProject: AssignedJiraProject | null;
  joinedAt: string;
  isOwner: boolean;
}

export interface WorkspaceInviteRow {
  id: string;
  token: string;
  url: string;
  role: 'employee' | 'client';
  projectKey: string | null;
  projectName: string | null;
  allowedEmails: string[];
  consumedByEmail: string[];
  createdAt: string;
  createdByEmail: string;
  revokedAt: string | null;
}

export interface WorkspaceConfigResponse {
  workspace: WorkspaceSummary | null;
  role?: WorkspaceRole;
  isOwner?: boolean;
  isFrozen?: boolean;
  integration?: WorkspaceIntegrationSummary | null;
  assignedProject?: AssignedJiraProject | null;
}

// --- Extension message types (background ↔ admin page / side panel / external page) ---

export interface AcceptInviteFromPageMessage {
  type: 'ACCEPT_INVITE_FROM_PAGE';
  token: string;
}

export interface AcceptInviteFromPageResponse {
  ok: boolean;
  workspaceName?: string;
  role?: WorkspaceRole;
  error?: string;
}

export interface OpenSidePanelMessage {
  type: 'OPEN_SIDE_PANEL';
}

// Admin page proxies all workspace edge-function calls through the background,
// which attaches the current Google access token.
export type WorkspaceApiMethod =
  | 'create-workspace'
  | 'workspace-config'
  | 'workspace-invite'
  | 'accept-invite'
  | 'revoke-invite'
  | 'list-workspace-members'
  | 'list-workspace-invites'
  | 'update-member'
  | 'remove-member'
  | 'connect-workspace-jira'
  | 'disconnect-workspace-jira'
  | 'transfer-ownership'
  | 'delete-workspace';

export interface WorkspaceApiCallMessage {
  type: 'WORKSPACE_API';
  method: WorkspaceApiMethod;
  payload: Record<string, unknown>;
}

export interface WorkspaceApiCallResponse<T = unknown> {
  ok: boolean;
  status?: number;
  data?: T;
  error?: string;
  message?: string;
}
