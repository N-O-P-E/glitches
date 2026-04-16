// workspaceApi.ts — admin-dashboard client for the workspace edge functions.
//
// All calls are proxied through the background service worker (WORKSPACE_API
// message), which attaches the caller's Google access token. Keeps the access
// token out of the admin page's runtime context and means token refresh is
// centralized in one place.

import type {
  WorkspaceApiCallResponse,
  WorkspaceApiMethod,
  WorkspaceConfigResponse,
  WorkspaceInviteRow,
  WorkspaceMemberRow,
} from '@extension/shared';

const call = async <T>(method: WorkspaceApiMethod, payload: Record<string, unknown> = {}): Promise<T> => {
  const response: WorkspaceApiCallResponse<T> = await chrome.runtime.sendMessage({
    type: 'WORKSPACE_API',
    method,
    payload,
  });
  if (!response?.ok) {
    throw new Error(response?.error || response?.message || 'Workspace API call failed');
  }
  return response.data as T;
};

export const workspaceApi = {
  config: () => call<WorkspaceConfigResponse>('workspace-config'),

  create: (input: { name: string; cloudId: string; siteName: string; siteUrl: string }) =>
    call<{ ok: true; workspace: unknown }>('create-workspace', input),

  listMembers: (workspaceId: string) =>
    call<{ members: WorkspaceMemberRow[] }>('list-workspace-members', { workspaceId }),

  listInvites: (workspaceId: string) =>
    call<{ invites: WorkspaceInviteRow[] }>('list-workspace-invites', { workspaceId }),

  createInvite: (input: {
    workspaceId: string;
    role: 'employee' | 'client';
    allowedEmails: string[];
    projectKey?: string;
    projectName?: string;
  }) => call<{ ok: true; invite: WorkspaceInviteRow }>('workspace-invite', input),

  revokeInvite: (inviteId: string) => call<{ ok: true }>('revoke-invite', { inviteId }),

  updateMember: (input: {
    workspaceId: string;
    email: string;
    role?: 'admin' | 'employee' | 'client';
    projectKey?: string;
    projectName?: string;
  }) => call<{ ok: true }>('update-member', input),

  removeMember: (workspaceId: string, email: string) => call<{ ok: true }>('remove-member', { workspaceId, email }),

  connectJira: (input: { workspaceId: string; cloudId: string; siteName: string; siteUrl: string }) =>
    call<{ ok: true }>('connect-workspace-jira', input),

  disconnectJira: (workspaceId: string) => call<{ ok: true }>('disconnect-workspace-jira', { workspaceId }),

  transferOwnership: (workspaceId: string, newOwnerEmail: string) =>
    call<{ ok: true }>('transfer-ownership', { workspaceId, newOwnerEmail }),

  deleteWorkspace: (workspaceId: string, confirmName: string) =>
    call<{ ok: true }>('delete-workspace', { workspaceId, confirmName }),
};
