// workspaceApi.ts — admin-dashboard client for the workspace edge functions.
//
// All calls are proxied through the background service worker (WORKSPACE_API
// message), which attaches the caller's entitlement JWT via the
// `Authorization: Bearer` header. Keeps the JWT out of the admin page's
// runtime context and means token refresh is centralized in one place.

import type { WorkspaceApiCallResponse, WorkspaceApiMethod, WorkspaceConfigResponse } from '@extension/shared';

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

  connectJira: (input: { workspaceId: string; cloudId: string; siteName: string; siteUrl: string }) =>
    call<{ ok: true }>('connect-workspace-jira', input),

  disconnectJira: (workspaceId: string) => call<{ ok: true }>('disconnect-workspace-jira', { workspaceId }),

  deleteWorkspace: (workspaceId: string, confirmName: string) =>
    call<{ ok: true }>('delete-workspace', { workspaceId, confirmName }),
};
