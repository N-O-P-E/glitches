// Jira OAuth 2.0 (3LO) with PKCE — runs in the background service worker.
//
// Why background-only: `chrome.identity.launchWebAuthFlow` is not available in
// side-panel contexts, and the popup it spawns can close a side panel anyway.
// UIs send START_JIRA_OAUTH and await the full round-trip.
//
// Storage keys written:
//   jiraOauthAccessToken  — bearer, ~1h lifetime
//   jiraOauthRefreshToken — rotating, ~90d lifetime
//   jiraOauthExpiresAt    — epoch ms
//   jiraCloudId           — site id for api.atlassian.com/ex/jira/{cloudId}
//   jiraCloudUrl          — base URL (for constructing browse links)
//   jiraCloudName         — display name
//   jiraOauthUser         — { accountId, displayName, email? } from /me
//
// Legacy keys (jiraDomain, jiraEmail, jiraToken) are cleared on successful connect.

import {
  JIRA_OAUTH_ACCESSIBLE_RESOURCES_URL,
  JIRA_OAUTH_API_BASE,
  JIRA_OAUTH_AUDIENCE,
  JIRA_OAUTH_AUTHORIZE_URL,
  JIRA_OAUTH_REFRESH_SKEW_MS,
  JIRA_OAUTH_SCOPE_STRING,
  JIRA_OAUTH_TOKEN_EXCHANGE_PROXY_URL,
} from '@extension/shared';
import type { CheckJiraOauthStatusResponse, StartJiraOauthResponse, MessageResponse } from '@extension/shared';

const CLIENT_ID = process.env.CEB_JIRA_OAUTH_CLIENT_ID ?? '';

interface AccessibleResource {
  id: string;
  url: string;
  name: string;
  scopes: string[];
  avatarUrl?: string;
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number; // seconds
  token_type: string;
  scope: string;
}

// --- PKCE helpers (Web Crypto, available in service workers) ---

const base64UrlEncode = (bytes: Uint8Array): string => {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const generateCodeVerifier = (): string => {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
};

const generateCodeChallenge = async (verifier: string): Promise<string> => {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64UrlEncode(new Uint8Array(hash));
};

const generateState = (): string => {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
};

// --- Refresh serialization: if multiple calls race, share one network call ---

let pendingRefresh: Promise<string> | null = null;

// ---------------------------------------------------------------------------
// Public: ensure we have a valid access token (used by jiraFetch in jira.ts)
// ---------------------------------------------------------------------------

const getValidJiraAccessToken = async (): Promise<{ accessToken: string; cloudId: string } | null> => {
  const { jiraOauthAccessToken, jiraOauthExpiresAt, jiraCloudId } = await chrome.storage.local.get([
    'jiraOauthAccessToken',
    'jiraOauthExpiresAt',
    'jiraCloudId',
  ]);
  if (!jiraOauthAccessToken || !jiraCloudId) return null;

  const expiresAt = typeof jiraOauthExpiresAt === 'number' ? jiraOauthExpiresAt : 0;
  if (Date.now() >= expiresAt - JIRA_OAUTH_REFRESH_SKEW_MS) {
    try {
      const refreshed = await refreshAccessToken();
      return { accessToken: refreshed, cloudId: jiraCloudId as string };
    } catch {
      return null;
    }
  }
  return { accessToken: jiraOauthAccessToken as string, cloudId: jiraCloudId as string };
};

const refreshAccessToken = async (): Promise<string> => {
  if (pendingRefresh) return pendingRefresh;
  pendingRefresh = (async () => {
    const { jiraOauthRefreshToken } = await chrome.storage.local.get('jiraOauthRefreshToken');
    if (!jiraOauthRefreshToken) throw new Error('No refresh token');

    // Proxied through Supabase — see JIRA_OAUTH_TOKEN_EXCHANGE_PROXY_URL
    // for why the extension can't call Atlassian directly.
    const res = await fetch(JIRA_OAUTH_TOKEN_EXCHANGE_PROXY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        grant_type: 'refresh_token',
        refresh_token: jiraOauthRefreshToken,
      }),
    });

    if (!res.ok) {
      // invalid_grant or similar — wipe tokens so UI shows re-auth
      await disconnectInternal();
      chrome.runtime.sendMessage({ type: 'JIRA_OAUTH_REVOKED' }).catch(() => {});
      throw new Error(`Refresh failed: ${res.status}`);
    }

    const tokens = (await res.json()) as TokenResponse;
    await chrome.storage.local.set({
      jiraOauthAccessToken: tokens.access_token,
      jiraOauthExpiresAt: Date.now() + tokens.expires_in * 1000,
      // refresh tokens rotate — only overwrite if a new one came back
      ...(tokens.refresh_token ? { jiraOauthRefreshToken: tokens.refresh_token } : {}),
    });
    return tokens.access_token;
  })();

  try {
    return await pendingRefresh;
  } finally {
    pendingRefresh = null;
  }
};

// ---------------------------------------------------------------------------
// START_JIRA_OAUTH — full handshake in one call
// ---------------------------------------------------------------------------

const handleStartJiraOauth = async (sendResponse: (response: StartJiraOauthResponse) => void): Promise<void> => {
  try {
    if (!CLIENT_ID) {
      sendResponse({ success: false, error: 'Jira OAuth client ID missing (CEB_JIRA_OAUTH_CLIENT_ID)' });
      return;
    }

    const verifier = generateCodeVerifier();
    const challenge = await generateCodeChallenge(verifier);
    const state = generateState();
    const redirectUri = chrome.identity.getRedirectURL();

    const authorizeUrl = new URL(JIRA_OAUTH_AUTHORIZE_URL);
    authorizeUrl.searchParams.set('audience', JIRA_OAUTH_AUDIENCE);
    authorizeUrl.searchParams.set('client_id', CLIENT_ID);
    authorizeUrl.searchParams.set('scope', JIRA_OAUTH_SCOPE_STRING);
    authorizeUrl.searchParams.set('redirect_uri', redirectUri);
    authorizeUrl.searchParams.set('state', state);
    authorizeUrl.searchParams.set('response_type', 'code');
    authorizeUrl.searchParams.set('prompt', 'consent');
    authorizeUrl.searchParams.set('code_challenge', challenge);
    authorizeUrl.searchParams.set('code_challenge_method', 'S256');

    const responseUrl = await chrome.identity.launchWebAuthFlow({
      url: authorizeUrl.toString(),
      interactive: true,
    });
    if (!responseUrl) {
      sendResponse({ success: false, error: 'No response from Atlassian' });
      return;
    }

    const parsed = new URL(responseUrl);
    const returnedState = parsed.searchParams.get('state');
    const code = parsed.searchParams.get('code');
    const errorParam = parsed.searchParams.get('error');
    if (errorParam) {
      sendResponse({ success: false, error: `Atlassian returned: ${errorParam}` });
      return;
    }
    if (!code || returnedState !== state) {
      sendResponse({ success: false, error: 'OAuth state mismatch' });
      return;
    }

    // Exchange code for tokens — proxied through Supabase so the Atlassian
    // client_secret never ships to the extension.
    const tokenRes = await fetch(JIRA_OAUTH_TOKEN_EXCHANGE_PROXY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
        code_verifier: verifier,
      }),
    });
    if (!tokenRes.ok) {
      const text = await tokenRes.text();
      sendResponse({ success: false, error: `Token exchange failed: ${tokenRes.status} ${text}` });
      return;
    }
    const tokens = (await tokenRes.json()) as TokenResponse;

    // Fetch accessible resources (Jira sites this user granted us)
    const resourcesRes = await fetch(JIRA_OAUTH_ACCESSIBLE_RESOURCES_URL, {
      headers: { Authorization: `Bearer ${tokens.access_token}`, Accept: 'application/json' },
    });
    if (!resourcesRes.ok) {
      sendResponse({ success: false, error: `Could not list Jira sites: ${resourcesRes.status}` });
      return;
    }
    const resources = (await resourcesRes.json()) as AccessibleResource[];
    if (!resources.length) {
      sendResponse({ success: false, error: 'No accessible Jira sites for this account' });
      return;
    }

    // v1: pick the first site. Multi-site picker lands in a later step.
    const site = resources[0];

    // Fetch current user for the "Connected as X" label
    let displayName: string | undefined;
    let accountId: string | undefined;
    try {
      const meRes = await fetch(`${JIRA_OAUTH_API_BASE}/${site.id}/rest/api/3/myself`, {
        headers: { Authorization: `Bearer ${tokens.access_token}`, Accept: 'application/json' },
      });
      if (meRes.ok) {
        const me = (await meRes.json()) as { displayName: string; accountId: string; emailAddress?: string };
        displayName = me.displayName;
        accountId = me.accountId;
      }
    } catch {
      // non-fatal — connection still works
    }

    await chrome.storage.local.set({
      jiraOauthAccessToken: tokens.access_token,
      jiraOauthRefreshToken: tokens.refresh_token,
      jiraOauthExpiresAt: Date.now() + tokens.expires_in * 1000,
      jiraCloudId: site.id,
      jiraCloudUrl: site.url,
      jiraCloudName: site.name,
      jiraOauthUser: { accountId, displayName },
    });

    // Clear legacy API-token credentials — OAuth is now the source of truth
    await chrome.storage.local.remove(['jiraDomain', 'jiraEmail', 'jiraToken']);

    sendResponse({
      success: true,
      displayName,
      site: { cloudId: site.id, name: site.name, url: site.url },
    });
  } catch (err) {
    sendResponse({
      success: false,
      error: err instanceof Error ? err.message : 'OAuth flow failed',
    });
  }
};

// ---------------------------------------------------------------------------
// CHECK_JIRA_OAUTH_STATUS
// ---------------------------------------------------------------------------

const handleCheckJiraOauthStatus = async (
  sendResponse: (response: CheckJiraOauthStatusResponse) => void,
): Promise<void> => {
  const { jiraOauthAccessToken, jiraCloudId, jiraCloudName, jiraCloudUrl, jiraOauthUser } =
    await chrome.storage.local.get([
      'jiraOauthAccessToken',
      'jiraCloudId',
      'jiraCloudName',
      'jiraCloudUrl',
      'jiraOauthUser',
    ]);

  if (!jiraOauthAccessToken || !jiraCloudId) {
    sendResponse({ connected: false });
    return;
  }

  sendResponse({
    connected: true,
    displayName: (jiraOauthUser as { displayName?: string } | undefined)?.displayName,
    site: {
      cloudId: jiraCloudId as string,
      name: (jiraCloudName as string) ?? '',
      url: (jiraCloudUrl as string) ?? '',
    },
  });
};

// ---------------------------------------------------------------------------
// DISCONNECT_JIRA_OAUTH
// ---------------------------------------------------------------------------

const disconnectInternal = async (): Promise<void> => {
  await chrome.storage.local.remove([
    'jiraOauthAccessToken',
    'jiraOauthRefreshToken',
    'jiraOauthExpiresAt',
    'jiraCloudId',
    'jiraCloudUrl',
    'jiraCloudName',
    'jiraOauthUser',
    // caches tied to the connection
    'jiraProjectList',
    'selectedJiraProject',
    'selectedJiraProjects',
  ]);
};

const handleDisconnectJiraOauth = async (sendResponse: (response: MessageResponse) => void): Promise<void> => {
  await disconnectInternal();
  sendResponse({ success: true });
};

export { getValidJiraAccessToken, handleStartJiraOauth, handleCheckJiraOauthStatus, handleDisconnectJiraOauth };
