// workspace.ts — background-worker handlers for the B2B workspace system.
//
// Responsibilities:
//   - Proxy admin-dashboard API calls to Supabase edge functions, attaching
//     the caller's Google access token (so tokens don't leak into the admin
//     page's runtime context).
//   - Receive invite-activation handoff from the marketing /invite page via
//     externally_connectable.
//   - Fetch the admin's visible Jira project list for the invite form.

import type { WorkspaceApiMethod } from '@extension/shared';

const SUPABASE_BASE = 'https://hbieoplhrwygajqripla.supabase.co/functions/v1';

// Reads the entitlement JWT minted by the `activate` edge function. Under the
// email+key auth model this replaces the Google access token that was previously
// sent as `googleAccessToken` on workspace API calls. Edge functions verify the
// caller via the JWT; the `googleAccessToken` field name is kept for now to
// avoid a synchronized backend rename.
const getGoogleAccessToken = async (): Promise<string | undefined> => {
  const { 'auth.jwt': jwt } = await chrome.storage.local.get('auth.jwt');
  return typeof jwt === 'string' && jwt.length > 0 ? jwt : undefined;
};

export interface WorkspaceApiRelayResult {
  ok: boolean;
  status?: number;
  data?: unknown;
  error?: string;
  message?: string;
}

/** Proxy a workspace API call to the matching Supabase edge function. */
export const relayWorkspaceApi = async (
  method: WorkspaceApiMethod,
  payload: Record<string, unknown>,
): Promise<WorkspaceApiRelayResult> => {
  const googleAccessToken = await getGoogleAccessToken();
  if (!googleAccessToken) return { ok: false, error: 'not_signed_in' };

  try {
    const res = await fetch(`${SUPABASE_BASE}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...payload, googleAccessToken }),
    });
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: (body?.error as string) ?? 'request_failed',
        message: body?.message as string | undefined,
      };
    }
    return { ok: true, status: res.status, data: body };
  } catch (err) {
    return { ok: false, error: 'network_error', message: err instanceof Error ? err.message : String(err) };
  }
};

/** Activate an invite token. Called both by the admin page (redeem-key-style UX)
 *  and by the marketing /invite landing page via externally_connectable. */
export const activateInvite = async (
  token: string,
): Promise<{ ok: boolean; workspaceName?: string; role?: string; error?: string }> => {
  // Require sign-in before activation — the email on the invite allowlist must
  // match the caller's Google identity. Don't prompt interactively from external
  // message context — let the caller open the side panel to complete sign-in.
  const accessToken = await getGoogleAccessToken();
  if (!accessToken) return { ok: false, error: 'not_signed_in' };

  try {
    const res = await fetch(`${SUPABASE_BASE}/accept-invite`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ googleAccessToken: accessToken, token }),
    });
    const body = (await res.json().catch(() => null)) as {
      ok?: boolean;
      workspace?: { name?: string };
      role?: string;
      error?: string;
    } | null;

    if (!res.ok || !body?.ok) {
      return { ok: false, error: body?.error ?? 'request_failed' };
    }

    // Force a fresh entitlement on next check — claims have changed.
    await chrome.storage.local.remove(['auth.entitlementCache']);
    await chrome.storage.local.remove(['pendingInviteToken']);

    return { ok: true, workspaceName: body.workspace?.name, role: body.role };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'network_error' };
  }
};

/** Admin-only: fetch the Jira project list for a given cloudId, using the
 *  admin's local Jira OAuth token. Requires the Jira OAuth helpers from
 *  feature/jira-integration to be present (getValidJiraAccessToken). */
export const fetchWorkspaceJiraProjects = async (
  cloudId: string,
): Promise<{ ok: boolean; projects?: Array<{ key: string; name: string }>; error?: string }> => {
  try {
    const { jiraOauthAccessToken } = await chrome.storage.local.get('jiraOauthAccessToken');
    if (!jiraOauthAccessToken) return { ok: false, error: 'jira_not_connected' };

    const res = await fetch(`https://api.atlassian.com/ex/jira/${cloudId}/rest/api/3/project/search?maxResults=100`, {
      headers: { Authorization: `Bearer ${jiraOauthAccessToken}`, Accept: 'application/json' },
    });
    if (!res.ok) return { ok: false, error: `jira_${res.status}` };
    const body = (await res.json()) as { values?: Array<{ key: string; name: string }> };
    return { ok: true, projects: (body.values ?? []).map(p => ({ key: p.key, name: p.name })) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'network_error' };
  }
};
