// useWorkspaceRole.ts
//
// Reads the B2B workspace context from the cached entitlement JWT claims.
// Returns null when the user is a regular B2C user.

import { useEffect, useState } from 'react';
import type { Entitlement } from '../lib/backendClient';

interface WorkspaceRoleContext {
  role: 'admin' | 'employee' | 'client';
  workspaceId: string;
  cloudId: string | null;
  siteName: string | null;
  siteUrl: string | null;
  assignedProjectKey: string | null;
  assignedProjectName: string | null;
  planStatus: 'trialing' | 'active' | 'past_due' | 'canceled';
  isOwner: boolean;
}

interface Cache {
  token: string;
  claims: Entitlement;
  expiresAt: number;
}

const CACHE_KEY = 'auth.entitlementCache';

const fromClaims = (claims: Entitlement | undefined): WorkspaceRoleContext | null => {
  if (!claims?.workspace_id || !claims.workspace_role || !claims.workspace_plan_status) return null;
  return {
    role: claims.workspace_role,
    workspaceId: claims.workspace_id,
    cloudId: claims.workspace_cloud_id,
    siteName: claims.workspace_site_name,
    siteUrl: claims.workspace_site_url,
    assignedProjectKey: claims.assigned_jira_project_key,
    assignedProjectName: claims.assigned_jira_project_name,
    planStatus: claims.workspace_plan_status,
    isOwner: claims.is_workspace_owner,
  };
};

const useWorkspaceRole = (): WorkspaceRoleContext | null => {
  const [ctx, setCtx] = useState<WorkspaceRoleContext | null>(null);

  useEffect(() => {
    let mounted = true;
    void chrome.storage.local.get(CACHE_KEY).then(result => {
      if (!mounted) return;
      const cached = result[CACHE_KEY] as Cache | undefined;
      setCtx(fromClaims(cached?.claims));
    });

    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local' || !(CACHE_KEY in changes)) return;
      const cached = changes[CACHE_KEY].newValue as Cache | undefined;
      setCtx(fromClaims(cached?.claims));
    };
    chrome.storage.onChanged.addListener(listener);
    return () => {
      mounted = false;
      chrome.storage.onChanged.removeListener(listener);
    };
  }, []);

  return ctx;
};

export { useWorkspaceRole };
export type { WorkspaceRoleContext };
