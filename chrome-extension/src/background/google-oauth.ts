// Google OAuth (implicit flow) — runs in the background service worker.
//
// Why background-only: `chrome.identity.launchWebAuthFlow` is not available
// in side-panel contexts, and the popup it spawns can close a side panel
// anyway. UIs send GOOGLE_SIGN_IN / GOOGLE_SIGN_OUT and await the result.
//
// Storage keys written (see GOOGLE_STORAGE_* in shared):
//   googleOauthAccessToken — bearer, ~1h lifetime
//   googleOauthExpiresAt   — epoch ms
//   auth.cachedEmail       — user email (reused by pre-existing code)

import {
  GOOGLE_OAUTH_AUTHORIZE_URL,
  GOOGLE_OAUTH_CLIENT_ID,
  GOOGLE_OAUTH_REFRESH_SKEW_MS,
  GOOGLE_OAUTH_REVOKE_URL,
  GOOGLE_OAUTH_SCOPE_STRING,
  GOOGLE_STORAGE_ACCESS_TOKEN,
  GOOGLE_STORAGE_EMAIL,
  GOOGLE_STORAGE_EXPIRES_AT,
  GOOGLE_USERINFO_URL,
} from '@extension/shared';

interface GoogleSignInMessage {
  type: 'GOOGLE_SIGN_IN';
  interactive?: boolean;
}

interface GoogleSignInResponse {
  success: boolean;
  email?: string;
  accessToken?: string;
  error?: string;
}

const base64UrlRandom = (bytes: number): string => {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  let binary = '';
  for (let i = 0; i < buf.length; i++) binary += String.fromCharCode(buf[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const parseFragment = (redirectUrl: string): URLSearchParams => {
  const hashIdx = redirectUrl.indexOf('#');
  return hashIdx >= 0 ? new URLSearchParams(redirectUrl.slice(hashIdx + 1)) : new URLSearchParams();
};

const readCachedToken = async (): Promise<{ token: string; email: string; expiresAt: number } | undefined> => {
  const stored = await chrome.storage.local.get([
    GOOGLE_STORAGE_ACCESS_TOKEN,
    GOOGLE_STORAGE_EXPIRES_AT,
    GOOGLE_STORAGE_EMAIL,
  ]);
  const token = stored[GOOGLE_STORAGE_ACCESS_TOKEN] as string | undefined;
  const expiresAt = stored[GOOGLE_STORAGE_EXPIRES_AT] as number | undefined;
  const email = stored[GOOGLE_STORAGE_EMAIL] as string | undefined;
  if (!token || !email || typeof expiresAt !== 'number') return undefined;
  if (Date.now() >= expiresAt - GOOGLE_OAUTH_REFRESH_SKEW_MS) return undefined;
  return { token, email, expiresAt };
};

const handleGoogleSignIn = async (
  interactive: boolean,
  sendResponse: (response: GoogleSignInResponse) => void,
): Promise<void> => {
  try {
    const cached = await readCachedToken();
    if (cached) {
      sendResponse({ success: true, email: cached.email, accessToken: cached.token });
      return;
    }

    if (!interactive) {
      sendResponse({ success: false, error: 'not_signed_in' });
      return;
    }

    const state = base64UrlRandom(16);
    const nonce = base64UrlRandom(16);
    const redirectUri = chrome.identity.getRedirectURL();

    const authorizeUrl = new URL(GOOGLE_OAUTH_AUTHORIZE_URL);
    authorizeUrl.searchParams.set('client_id', GOOGLE_OAUTH_CLIENT_ID);
    authorizeUrl.searchParams.set('response_type', 'token id_token');
    authorizeUrl.searchParams.set('redirect_uri', redirectUri);
    authorizeUrl.searchParams.set('scope', GOOGLE_OAUTH_SCOPE_STRING);
    authorizeUrl.searchParams.set('state', state);
    authorizeUrl.searchParams.set('nonce', nonce);
    authorizeUrl.searchParams.set('include_granted_scopes', 'true');
    authorizeUrl.searchParams.set('prompt', 'select_account');

    const responseUrl = await chrome.identity.launchWebAuthFlow({
      url: authorizeUrl.toString(),
      interactive: true,
    });
    if (!responseUrl) {
      sendResponse({ success: false, error: 'no_response' });
      return;
    }

    const params = parseFragment(responseUrl);
    const errorParam = params.get('error');
    if (errorParam) {
      sendResponse({ success: false, error: `google_${errorParam}` });
      return;
    }

    const accessToken = params.get('access_token');
    const expiresIn = parseInt(params.get('expires_in') ?? '3600', 10);
    const returnedState = params.get('state');
    if (!accessToken || returnedState !== state) {
      sendResponse({ success: false, error: 'state_mismatch' });
      return;
    }

    const userInfoRes = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!userInfoRes.ok) {
      sendResponse({ success: false, error: 'userinfo_failed' });
      return;
    }
    const { email } = (await userInfoRes.json()) as { email: string };
    if (!email) {
      sendResponse({ success: false, error: 'no_email' });
      return;
    }

    await chrome.storage.local.set({
      [GOOGLE_STORAGE_ACCESS_TOKEN]: accessToken,
      [GOOGLE_STORAGE_EXPIRES_AT]: Date.now() + expiresIn * 1000,
      [GOOGLE_STORAGE_EMAIL]: email,
    });

    // First-run onboarding: open the tab after a fresh interactive sign-in,
    // but only once — subsequent cached-token pickups must not re-launch it.
    // `interactive` is true exactly on the user-initiated "Continue with
    // Google" click, which is the right moment to kick off setup.
    const { onboardingCompleted } = await chrome.storage.local.get('onboardingCompleted');
    if (!onboardingCompleted) {
      const onboardingUrl = chrome.runtime.getURL('onboarding/index.html');
      const tabs = await chrome.tabs.query({});
      const already = tabs.some(t => t.url === onboardingUrl);
      if (!already) void chrome.tabs.create({ url: onboardingUrl });
    }

    sendResponse({ success: true, email, accessToken });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'unknown' });
  }
};

const handleGoogleSignOut = async (sendResponse: (r: { success: boolean }) => void): Promise<void> => {
  const stored = await chrome.storage.local.get(GOOGLE_STORAGE_ACCESS_TOKEN);
  const token = stored[GOOGLE_STORAGE_ACCESS_TOKEN] as string | undefined;
  if (token) {
    try {
      await fetch(`${GOOGLE_OAUTH_REVOKE_URL}?token=${encodeURIComponent(token)}`);
    } catch {
      // best-effort revoke
    }
  }
  await chrome.storage.local.remove([
    GOOGLE_STORAGE_ACCESS_TOKEN,
    GOOGLE_STORAGE_EXPIRES_AT,
    GOOGLE_STORAGE_EMAIL,
    'auth.entitlementCache',
    // Integration credentials are identity-scoped — leaking them across Google sign-ins
    // would let the next user inherit the previous user's Jira/GitHub/Productive access.
    'jiraDomain',
    'jiraEmail',
    'jiraToken',
    'jiraUser',
    'jiraLicenseKey',
    'jiraLicenseValid',
    'jiraOauthAccessToken',
    'jiraOauthRefreshToken',
    'jiraOauthExpiresAt',
    'jiraCloudId',
    'jiraCloudUrl',
    'jiraCloudName',
    'jiraOauthUser',
    'jiraProjectList',
    'selectedJiraProject',
    'selectedJiraProjects',
    'githubPat',
    'githubPatUser',
    'repoList',
    'selectedRepo',
    'productiveApiToken',
    'productiveOrgId',
    'productiveUser',
    'productiveProjectList',
    'selectedProductiveProject',
    'selectedProductiveTaskList',
  ]);
  sendResponse({ success: true });
};

/** Background-only helper: returns a valid cached token, or undefined. */
const getStoredGoogleAccessToken = async (): Promise<string | undefined> => {
  const cached = await readCachedToken();
  return cached?.token;
};

export { handleGoogleSignIn, handleGoogleSignOut, getStoredGoogleAccessToken };
export type { GoogleSignInMessage, GoogleSignInResponse };
