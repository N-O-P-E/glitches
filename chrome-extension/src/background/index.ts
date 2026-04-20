import 'webextension-polyfill';
import { handleGoogleSignIn, handleGoogleSignOut } from './google-oauth.js';
import { handleStartJiraOauth, handleCheckJiraOauthStatus, handleDisconnectJiraOauth } from './jira-oauth.js';
import {
  handleValidateJiraLicense,
  handleValidateJiraToken,
  handleRemoveJiraToken,
  handleCheckJiraStatus,
  handleFetchJiraProjects,
  handleFetchJiraEpics,
  handleFetchJiraIssueTypes,
  handleFetchJiraAssignees,
  handleFetchJiraPriorities,
  handleCreateJiraEpic,
  handleCreateJiraIssue,
  handleFetchJiraProjectIssues,
  handleAddJiraComment,
} from './jira.js';
import {
  handleValidateProductiveToken,
  handleRemoveProductiveToken,
  handleCheckProductiveStatus,
  handleFetchProductiveProjects,
  handleFetchProductiveTaskLists,
  handleFetchProductivePeople,
  handleCreateProductiveTask,
  handleAttachScreenshotToProductiveTask,
} from './productive.js';
import { activateInvite, fetchWorkspaceJiraProjects, relayWorkspaceApi } from './workspace.js';
import { Octokit } from '@octokit/rest';
import type {
  CheckTokenStatusResponse,
  CreateIssueMessage,
  FetchAssigneesMessage,
  FetchAssigneesResponse,
  FetchLabelsMessage,
  FetchLabelsResponse,
  FetchPageIssuesMessage,
  FetchPageIssuesResponse,
  FetchReposResponse,
  MessageResponse,
  PageIssue,
  ShowIssuesPanelMessage,
  ShowScreenshotMessage,
  ValidateTokenMessage,
  ValidateTokenResponse,
} from '@extension/shared';

// Rule IDs for declarativeNetRequest session rules (used in handleUploadVideoAttachment and onSuspend cleanup)
const POLICY_RULE_ID = 9990;
const CONFIRM_RULE_ID = 9991;

/** Fetch with AbortController timeout. Throws 'Request timed out' on timeout. */
const fetchWithTimeout = (url: string, options: RequestInit = {}, timeoutMs: number): Promise<Response> => {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(id));
};

const API_TIMEOUT = 30_000;
const UPLOAD_TIMEOUT = 300_000;
const TOKEN_TIMEOUT = 15_000;

/** Classify errors into user-friendly categories */
const classifyError = (err: unknown): { code: string; message: string } => {
  if (err instanceof DOMException && err.name === 'AbortError') {
    return { code: 'TIMEOUT', message: 'Request timed out — please try again.' };
  }
  if (err instanceof TypeError && (err.message.includes('Failed to fetch') || err.message.includes('NetworkError'))) {
    return { code: 'NETWORK', message: 'Network error — check your connection and try again.' };
  }
  const status = (err as { status?: number })?.status;
  if (status === 401) {
    return { code: 'AUTH', message: 'GitHub token expired — please enter a new token.' };
  }
  if (status === 403) {
    return { code: 'RATE_LIMIT', message: 'GitHub rate limit reached — try again in a few minutes.' };
  }
  if (status === 404) {
    return { code: 'NOT_FOUND', message: 'Resource not found — check your repository settings.' };
  }
  return {
    code: 'UNKNOWN',
    message: err instanceof Error ? err.message : 'Something went wrong.',
  };
};

/** Validates that a string matches the `owner/repo` format */
const REPO_NAME_REGEX = /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/;

const parseRepoName = (repo: string): { owner: string; repo: string } | null => {
  if (!REPO_NAME_REGEX.test(repo)) return null;
  const [owner, name] = repo.split('/');
  return { owner, repo: name };
};

/** Overlay theme definitions for content-UI (keyed by theme ID) */
const OVERLAY_THEMES: Record<
  string,
  {
    accent: string;
    accentLight: string;
    surface: string;
    textPrimary: string;
    textSecondary: string;
    border: string;
    drawDefault: string;
    textTertiary?: string;
    interactionHover?: string;
  }
> = {
  'ask-phill': {
    accent: '#D8CCB5',
    accentLight: 'rgba(216,204,181,0.2)',
    surface: '#1C1C1C',
    textPrimary: '#FAF8F7',
    textSecondary: 'rgba(250,248,247,0.5)',
    border: 'rgba(255,255,255,0.1)',
    drawDefault: '#FAF8F7',
    textTertiary: 'rgba(250,248,247,0.35)',
    interactionHover: 'rgba(255,255,255,0.08)',
  },
  strix: {
    accent: '#FFDB32',
    accentLight: 'rgba(255,219,50,0.15)',
    surface: '#222222',
    textPrimary: '#FFFFFF',
    textSecondary: 'rgba(255,255,255,0.55)',
    border: 'rgba(255,255,255,0.1)',
    drawDefault: '#FFFFFF',
    textTertiary: 'rgba(255,255,255,0.38)',
    interactionHover: 'rgba(255,255,255,0.08)',
  },
};

/** Default dark/light overlay — aligned with packages/shared `tokens.css` / side panel */
const DEFAULT_OVERLAY_THEME_DARK = {
  accent: '#5b6cf7',
  accentLight: 'rgba(91, 108, 247, 0.12)',
  surface: '#0a0a0a',
  textPrimary: '#ededed',
  textSecondary: '#888888',
  border: '#2c2c2c',
  drawDefault: '#000000',
  textTertiary: '#666666',
  interactionHover: 'rgba(255, 255, 255, 0.08)',
};

const DEFAULT_OVERLAY_THEME_LIGHT = {
  accent: '#5b6cf7',
  accentLight: 'rgba(0, 0, 0, 0.08)',
  surface: '#fafafa',
  textPrimary: '#171717',
  textSecondary: '#525252',
  border: '#e5e5e5',
  drawDefault: '#FFFFFF',
  textTertiary: '#a3a3a3',
  interactionHover: 'rgba(0, 0, 0, 0.06)',
};

const resolveOverlayTheme = (themeId?: string, baseTheme?: string) => {
  if (themeId && themeId !== 'default' && OVERLAY_THEMES[themeId]) {
    return OVERLAY_THEMES[themeId];
  }
  return baseTheme === 'light' ? DEFAULT_OVERLAY_THEME_LIGHT : DEFAULT_OVERLAY_THEME_DARK;
};

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);

const isEntitled = async (): Promise<boolean> => {
  const { 'auth.entitlementCache': cache } = await chrome.storage.local.get('auth.entitlementCache');
  if (!cache) return false;
  if (cache.expiresAt < Date.now()) return false;
  const s = cache.claims?.status;
  return s === 'active' || s === 'trialing';
};

const OPTIONS_PAGE_URL = chrome.runtime.getURL('options/index.html');
const isOptionsPageUrl = (url?: string) => Boolean(url && url.startsWith(OPTIONS_PAGE_URL));

const buildOptionsUrl = (section?: string, repo?: string) => {
  const url = new URL(OPTIONS_PAGE_URL);
  if (section) {
    url.searchParams.set('section', section);
  }
  if (repo) {
    url.searchParams.set('repo', repo);
  }
  return url.toString();
};

const syncSidePanelVisibilityForTab = async (tabId: number, url?: string) => {
  try {
    await chrome.sidePanel.setOptions({
      tabId,
      enabled: !isOptionsPageUrl(url),
      path: 'side-panel/index.html',
    });
  } catch {
    // Ignore failures on unsupported/system tabs
  }
};

const openOrFocusOptionsPage = async (opts?: { section?: string; repo?: string }) => {
  const targetUrl = buildOptionsUrl(opts?.section, opts?.repo);
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const currentWindowId = activeTab?.windowId;

  const existingOptionsTabs = await chrome.tabs.query({ url: `${OPTIONS_PAGE_URL}*` });

  if (existingOptionsTabs.length > 0) {
    const sameWindowTab =
      currentWindowId !== undefined ? existingOptionsTabs.find(tab => tab.windowId === currentWindowId) : undefined;
    const targetTab = sameWindowTab ?? existingOptionsTabs[0];

    if (targetTab.id !== undefined) {
      await chrome.tabs.update(targetTab.id, { url: targetUrl, active: true });
      if (targetTab.windowId !== undefined) {
        await chrome.windows.update(targetTab.windowId, { focused: true });
      }
    }
    return;
  }

  const newTab = await chrome.tabs.create({
    url: targetUrl,
    active: true,
    ...(currentWindowId !== undefined ? { windowId: currentWindowId } : {}),
  });
  if (newTab.windowId !== undefined) {
    await chrome.windows.update(newTab.windowId, { focused: true });
  }
};

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const tab = await chrome.tabs.get(tabId);
    await syncSidePanelVisibilityForTab(tabId, tab.url);
  } catch {
    // Ignore tab lookup failures
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url !== undefined) {
    void syncSidePanelVisibilityForTab(tabId, changeInfo.url ?? tab.url);
  }
});

// Initialize side panel enabled/disabled state for current tabs.
void chrome.tabs.query({}).then(tabs => {
  tabs.forEach(tab => {
    if (tab.id !== undefined) {
      void syncSidePanelVisibilityForTab(tab.id, tab.url);
    }
  });
});

// Clean up any leftover declarativeNetRequest session rules when service worker suspends
chrome.runtime.onSuspend.addListener(async () => {
  try {
    await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [POLICY_RULE_ID, CONFIRM_RULE_ID] });
  } catch {
    // Permission may not be granted — ignore
  }
});

// Onboarding is deferred until after Google sign-in — see handleGoogleSignIn
// in google-oauth.ts. Opening it on install means the user has to sign into
// Google in the side panel afterwards, which is the opposite of what we want:
// the paywall/entitlement gate is the first thing that matters.
chrome.runtime.onInstalled.addListener(details => {
  if (details.reason === 'install') {
    // No auto-tab; the extension icon flag in the toolbar signals installation.
  }
});

// Set uninstall feedback URL
chrome.runtime.setUninstallURL('https://visual-issue-reporter.studionope.nl/uninstall-feedback');

chrome.runtime.onMessage.addListener(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (message: { type: string; payload?: any }, sender, sendResponse: (response: any) => void) => {
    // Only accept messages from our own extension
    if (sender.id !== chrome.runtime.id) return false;

    if (message.type === 'ACTIVATE_TOOL') {
      isEntitled().then(entitled => {
        if (!entitled) {
          // Open side panel so the user sees the paywall instead of activating the tool
          if (sender.tab?.id !== undefined) {
            chrome.sidePanel.open({ tabId: sender.tab.id }).catch(() => {});
          }
          sendResponse({ success: false, error: 'Subscription required.' });
          return;
        }
        handleStartReport(message.payload.tool, sendResponse);
      });
      return true;
    }
    if (message.type === 'CREATE_ISSUE') {
      handleCreateIssue(message, sendResponse);
      return true;
    }
    if (message.type === 'FETCH_PAGE_ISSUES') {
      handleFetchPageIssues(message, sendResponse);
      return true;
    }
    if (message.type === 'FETCH_LABELS') {
      handleFetchLabels(message, sendResponse);
      return true;
    }
    if (message.type === 'FETCH_ASSIGNEES') {
      handleFetchAssignees(message, sendResponse);
      return true;
    }
    if (message.type === 'FETCH_BRANCHES') {
      handleFetchBranches(message, sendResponse);
      return true;
    }
    if (message.type === 'FETCH_REPOS') {
      handleFetchRepos(sendResponse);
      return true;
    }
    if (message.type === 'OPEN_OPTIONS_PAGE') {
      const p = message.payload as { section?: string; repo?: string } | undefined;
      openOrFocusOptionsPage(p ? { section: p.section, repo: p.repo } : undefined)
        .then(() => sendResponse({ success: true }))
        .catch(err => {
          const classified = classifyError(err);
          sendResponse({ success: false, error: classified.message });
        });
      return true;
    }
    if (message.type === 'VALIDATE_TOKEN') {
      handleValidateToken(message, sendResponse);
      return true;
    }
    if (message.type === 'REMOVE_TOKEN') {
      handleRemoveToken(sendResponse);
      return true;
    }
    if (message.type === 'CHECK_TOKEN_STATUS') {
      handleCheckTokenStatus(sendResponse);
      return true;
    }
    if (message.type === 'REQUEST_CAPTURE') {
      // Forward to the active tab's content-UI
      chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
        if (tab?.id) {
          chrome.tabs.sendMessage(tab.id, { type: 'REQUEST_CAPTURE' }).catch(() => {});
        }
      });
      return false;
    }
    if (message.type === 'CHECK_REPO_WORKFLOW') {
      handleCheckRepoWorkflow(message as { type: string; payload: { repo: string } }, sendResponse);
      return true;
    }
    if (message.type === 'CHECK_REPO_SECRET') {
      handleCheckRepoSecret(message as { type: string; payload: { repo: string; secretName: string } }, sendResponse);
      return true;
    }
    if (message.type === 'SHOW_ISSUES_PANEL') {
      handleShowIssuesPanel(message);
      return true;
    }
    if (message.type === 'UPDATE_ICON_THEME') {
      const themeId = message.payload?.theme as string;
      updateIconForTheme(themeId);
      // Forward overlay theme to active tab's content-UI
      chrome.storage.local.get(['theme']).then(result => {
        const baseTheme = result.theme as string | undefined;
        const overlayTheme = resolveOverlayTheme(themeId, baseTheme);
        chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
          if (tab?.id) {
            chrome.tabs.sendMessage(tab.id, { type: 'UPDATE_OVERLAY_THEME', payload: overlayTheme }).catch(() => {});
          }
        });
      });
      return false;
    }
    if (message.type === 'UPLOAD_VIDEO_ATTACHMENT') {
      handleUploadVideoAttachment(message as unknown as UploadVideoAttachmentMessage, sendResponse);
      return true;
    }
    if (message.type === 'START_JIRA_OAUTH') {
      void handleStartJiraOauth(sendResponse);
      return true;
    }
    if (message.type === 'CHECK_JIRA_OAUTH_STATUS') {
      void handleCheckJiraOauthStatus(sendResponse);
      return true;
    }
    if (message.type === 'DISCONNECT_JIRA_OAUTH') {
      void handleDisconnectJiraOauth(sendResponse);
      return true;
    }
    if (message.type === 'VALIDATE_JIRA_LICENSE') {
      handleValidateJiraLicense(message, sendResponse);
      return true;
    }
    if (message.type === 'VALIDATE_JIRA_TOKEN') {
      handleValidateJiraToken(message, sendResponse);
      return true;
    }
    if (message.type === 'REMOVE_JIRA_TOKEN') {
      handleRemoveJiraToken(sendResponse);
      return true;
    }
    if (message.type === 'CHECK_JIRA_STATUS') {
      handleCheckJiraStatus(sendResponse);
      return true;
    }
    if (message.type === 'FETCH_JIRA_PROJECTS') {
      handleFetchJiraProjects(sendResponse);
      return true;
    }
    if (message.type === 'FETCH_JIRA_EPICS') {
      handleFetchJiraEpics(message, sendResponse);
      return true;
    }
    if (message.type === 'FETCH_JIRA_ISSUE_TYPES') {
      handleFetchJiraIssueTypes(message, sendResponse);
      return true;
    }
    if (message.type === 'FETCH_JIRA_ASSIGNEES') {
      handleFetchJiraAssignees(message, sendResponse);
      return true;
    }
    if (message.type === 'FETCH_JIRA_PRIORITIES') {
      handleFetchJiraPriorities(message, sendResponse);
      return true;
    }
    if (message.type === 'CREATE_JIRA_EPIC') {
      handleCreateJiraEpic(message, sendResponse);
      return true;
    }
    if (message.type === 'CREATE_JIRA_ISSUE') {
      handleCreateJiraIssue(message, sendResponse);
      return true;
    }
    if (message.type === 'FETCH_JIRA_PROJECT_ISSUES') {
      handleFetchJiraProjectIssues(message, sendResponse);
      return true;
    }
    if (message.type === 'ADD_JIRA_COMMENT') {
      handleAddJiraComment(message, sendResponse);
      return true;
    }
    // --- Jira OAuth (from feature/jira-integration) ---
    if (message.type === 'START_JIRA_OAUTH') {
      void handleStartJiraOauth(sendResponse);
      return true;
    }
    if (message.type === 'CHECK_JIRA_OAUTH_STATUS') {
      void handleCheckJiraOauthStatus(sendResponse);
      return true;
    }
    if (message.type === 'DISCONNECT_JIRA_OAUTH') {
      void handleDisconnectJiraOauth(sendResponse);
      return true;
    }
    // --- Productive (from feature/jira-integration) ---
    if (message.type === 'VALIDATE_PRODUCTIVE_TOKEN') {
      void handleValidateProductiveToken(
        message as { type: 'VALIDATE_PRODUCTIVE_TOKEN'; payload: { apiToken: string; orgId: string } },
        sendResponse,
      );
      return true;
    }
    if (message.type === 'REMOVE_PRODUCTIVE_TOKEN') {
      void handleRemoveProductiveToken(sendResponse);
      return true;
    }
    if (message.type === 'CHECK_PRODUCTIVE_STATUS') {
      void handleCheckProductiveStatus(sendResponse);
      return true;
    }
    if (message.type === 'FETCH_PRODUCTIVE_PROJECTS') {
      void handleFetchProductiveProjects(sendResponse);
      return true;
    }
    if (message.type === 'FETCH_PRODUCTIVE_TASK_LISTS') {
      void handleFetchProductiveTaskLists(
        message as { type: 'FETCH_PRODUCTIVE_TASK_LISTS'; payload: { projectId: string } },
        sendResponse,
      );
      return true;
    }
    if (message.type === 'FETCH_PRODUCTIVE_PEOPLE') {
      void handleFetchProductivePeople(
        message as { type: 'FETCH_PRODUCTIVE_PEOPLE'; payload: { projectId: string } },
        sendResponse,
      );
      return true;
    }
    if (message.type === 'CREATE_PRODUCTIVE_TASK') {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      void handleCreateProductiveTask(message as any, sendResponse);
      return true;
    }
    if (message.type === 'ATTACH_SCREENSHOT_TO_PRODUCTIVE_TASK') {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      void handleAttachScreenshotToProductiveTask(message as any, sendResponse);
      return true;
    }
    // --- Google OAuth (replaces the deprecated chrome.identity.getAuthToken flow) ---
    if (message.type === 'GOOGLE_SIGN_IN') {
      const m = message as { type: 'GOOGLE_SIGN_IN'; interactive?: boolean };
      void handleGoogleSignIn(m.interactive ?? true, sendResponse);
      return true;
    }
    if (message.type === 'GOOGLE_SIGN_OUT') {
      void handleGoogleSignOut(sendResponse);
      return true;
    }
    // --- B2B workspace ---
    if (message.type === 'WORKSPACE_API') {
      const m = message as unknown as { method: string; payload?: Record<string, unknown> };
      void relayWorkspaceApi(m.method as Parameters<typeof relayWorkspaceApi>[0], m.payload ?? {}).then(sendResponse);
      return true;
    }
    if (message.type === 'ACCEPT_INVITE') {
      const m = message as unknown as { token: string };
      void activateInvite(m.token).then(sendResponse);
      return true;
    }
    if (message.type === 'FETCH_WORKSPACE_JIRA_PROJECTS') {
      const m = message as unknown as { cloudId: string };
      void fetchWorkspaceJiraProjects(m.cloudId).then(sendResponse);
      return true;
    }
    if (message.type === 'OPEN_ADMIN_DASHBOARD') {
      void chrome.tabs
        .create({ url: chrome.runtime.getURL('admin/index.html') })
        .then(() => sendResponse({ ok: true }));
      return true;
    }
    return false;
  },
);

// --- External messages from the marketing /invite landing page ---
// Declared in manifest.externally_connectable.matches. The match pattern
// whitelists all paths on the marketing origin, so we additionally gate
// on the exact sender path here — a third-party script or stored XSS
// anywhere else on the domain must not be able to drive workspace
// membership changes via `ACCEPT_INVITE_FROM_PAGE`.
const MARKETING_ORIGIN = 'https://visual-issue-reporter.studionope.nl';
const ALLOWED_EXTERNAL_PATHS = new Set(['/invite', '/invite.html', '/invite/', '/invite/index.html']);

const isAllowedExternalSender = (sender: chrome.runtime.MessageSender): boolean => {
  if (!sender.url) return false;
  try {
    const u = new URL(sender.url);
    return u.origin === MARKETING_ORIGIN && ALLOWED_EXTERNAL_PATHS.has(u.pathname);
  } catch {
    return false;
  }
};

chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
  if (!isAllowedExternalSender(sender)) {
    sendResponse({ ok: false, error: 'bad_sender' });
    return false;
  }
  if (message?.type === 'ACCEPT_INVITE_FROM_PAGE' && typeof message.token === 'string') {
    void activateInvite(message.token).then(result => {
      sendResponse({
        ok: result.ok,
        workspaceName: result.workspaceName,
        role: result.role,
        error: result.error,
      });
    });
    return true;
  }
  if (message?.type === 'OPEN_SIDE_PANEL') {
    void chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      if (tab?.id !== undefined) chrome.sidePanel.open({ tabId: tab.id }).catch(() => {});
      sendResponse({ ok: true });
    });
    return true;
  }
  sendResponse({ ok: false, error: 'unknown_message' });
  return false;
});

// --- Video attachment upload via GitHub user-content (renders inline in issues) ---

interface UploadVideoAttachmentMessage {
  type: 'UPLOAD_VIDEO_ATTACHMENT';
  payload: {
    repositoryId: number;
    fileName: string;
    contentType: string;
    videoArrayBuffer: ArrayBuffer;
    cookieStr: string;
  };
}

/** Inject forbidden headers via declarativeNetRequest session rules (fetch silently strips Cookie, Origin, Referer) */
const injectGitHubHeaders = async (ruleId: number, urlFilter: string, cookieStr: string) => {
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [ruleId],
    addRules: [
      {
        id: ruleId,
        priority: 1,
        action: {
          type: chrome.declarativeNetRequest.RuleActionType.MODIFY_HEADERS,
          requestHeaders: [
            { header: 'Cookie', operation: chrome.declarativeNetRequest.HeaderOperation.SET, value: cookieStr },
            {
              header: 'Origin',
              operation: chrome.declarativeNetRequest.HeaderOperation.SET,
              value: 'https://github.com',
            },
            {
              header: 'Referer',
              operation: chrome.declarativeNetRequest.HeaderOperation.SET,
              value: 'https://github.com/',
            },
            {
              header: 'GitHub-Verified-Fetch',
              operation: chrome.declarativeNetRequest.HeaderOperation.SET,
              value: 'true',
            },
            {
              header: 'X-Requested-With',
              operation: chrome.declarativeNetRequest.HeaderOperation.SET,
              value: 'XMLHttpRequest',
            },
          ],
        },
        condition: {
          urlFilter,
          resourceTypes: [chrome.declarativeNetRequest.ResourceType.XMLHTTPREQUEST],
        },
      },
    ],
  });
};

const removeHeaderRule = async (ruleId: number) => {
  await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [ruleId] });
};

const handleUploadVideoAttachment = async (
  message: UploadVideoAttachmentMessage,
  sendResponse: (response: { success: boolean; videoUrl?: string; error?: string }) => void,
) => {
  try {
    const { repositoryId, fileName, contentType, videoArrayBuffer, cookieStr } = message.payload;

    // Verify optional permissions are granted before using declarativeNetRequest
    const hasPerms = await chrome.permissions.contains({
      permissions: ['cookies'],
    });
    if (!hasPerms) {
      sendResponse({ success: false, error: 'Video upload permissions not granted' });
      return;
    }

    // Step 1: Request upload policy — inject Cookie via declarativeNetRequest
    await injectGitHubHeaders(POLICY_RULE_ID, '*://github.com/upload/policies/assets*', cookieStr);

    const formData = new FormData();
    formData.append('repository_id', String(repositoryId));
    formData.append('name', fileName);
    formData.append('size', String(videoArrayBuffer.byteLength));
    formData.append('content_type', contentType);

    const policyRes = await fetchWithTimeout(
      'https://github.com/upload/policies/assets',
      {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: formData,
      },
      UPLOAD_TIMEOUT,
    );

    await removeHeaderRule(POLICY_RULE_ID);

    if (!policyRes.ok) {
      const text = await policyRes.text();
      throw new Error(`Policy request failed: ${policyRes.status} ${text}`);
    }
    const policy = await policyRes.json();

    // Step 2: Upload file to S3 (no cookies needed — uses S3 pre-signed policy)
    const blob = new Blob([videoArrayBuffer], { type: contentType });
    const s3Form = new FormData();
    for (const [key, value] of Object.entries(policy.form as Record<string, string>)) {
      s3Form.append(key, value);
    }
    s3Form.append('file', blob, fileName);

    const s3Res = await fetchWithTimeout(policy.upload_url, { method: 'POST', body: s3Form }, UPLOAD_TIMEOUT);
    if (!s3Res.ok && s3Res.status !== 204 && s3Res.status !== 201) {
      throw new Error(`S3 upload failed: ${s3Res.status}`);
    }

    // Step 3: Confirm upload — inject Cookie again for github.com
    await injectGitHubHeaders(CONFIRM_RULE_ID, '*://github.com/upload/assets*', cookieStr);

    const confirmForm = new FormData();
    confirmForm.append('authenticity_token', policy.asset_upload_authenticity_token);

    await fetchWithTimeout(
      `https://github.com${policy.asset_upload_url}`,
      {
        method: 'PUT',
        headers: { Accept: 'application/json' },
        body: confirmForm,
      },
      UPLOAD_TIMEOUT,
    );

    await removeHeaderRule(CONFIRM_RULE_ID);

    sendResponse({ success: true, videoUrl: policy.asset.href });
  } catch (err) {
    // Clean up rules on error
    await removeHeaderRule(POLICY_RULE_ID).catch(() => {});
    await removeHeaderRule(CONFIRM_RULE_ID).catch(() => {});
    const classified = classifyError(err);
    sendResponse({ success: false, error: classified.message });
  }
};

/** Use raw fetch for existence checks to avoid Octokit throwing on 404 (which pollutes the service worker error log) */
const githubFetchStatus = async (path: string): Promise<number> => {
  const { githubPat } = await chrome.storage.local.get('githubPat');
  if (!githubPat) throw new Error('GitHub token not configured.');
  const res = await fetchWithTimeout(
    `https://api.github.com${path}`,
    {
      headers: { Authorization: `Bearer ${githubPat}`, Accept: 'application/vnd.github+json' },
    },
    API_TIMEOUT,
  );
  if (res.status === 401) {
    await chrome.storage.local.remove(['githubPat', 'githubPatUser']);
    chrome.runtime.sendMessage({ type: 'TOKEN_REVOKED' }).catch(() => {});
  }
  return res.status;
};

const WORKFLOW_VERSION_MARKER = '# visual-issue-reporter: v11';

const handleCheckRepoWorkflow = async (
  message: { type: string; payload: { repo: string } },
  sendResponse: (response: MessageResponse & { exists?: boolean; current?: boolean }) => void,
) => {
  try {
    const parsed = parseRepoName(message.payload.repo);
    if (!parsed) {
      sendResponse({ success: false, error: 'Invalid repo' });
      return;
    }
    const { githubPat } = await chrome.storage.local.get('githubPat');
    if (!githubPat) throw new Error('GitHub token not configured.');
    const res = await fetchWithTimeout(
      `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/contents/.github/workflows/visual-issue-claude-fix.yml`,
      { headers: { Authorization: `Bearer ${githubPat}`, Accept: 'application/vnd.github+json' } },
      API_TIMEOUT,
    );
    if (res.status === 401) {
      await chrome.storage.local.remove(['githubPat', 'githubPatUser']);
      chrome.runtime.sendMessage({ type: 'TOKEN_REVOKED' }).catch(() => {});
    }
    if (res.status === 404) {
      sendResponse({ success: true, exists: false });
      return;
    }
    if (res.status !== 200) {
      sendResponse({ success: true, exists: false });
      return;
    }
    const data = (await res.json()) as { content?: string };
    const content = data.content ? atob(data.content.replace(/\n/g, '')) : '';
    sendResponse({ success: true, exists: true, current: content.includes(WORKFLOW_VERSION_MARKER) });
  } catch (err) {
    const classified = classifyError(err);
    sendResponse({ success: false, error: classified.message });
  }
};

const handleCheckRepoSecret = async (
  message: { type: string; payload: { repo: string; secretName: string } },
  sendResponse: (response: MessageResponse & { exists?: boolean }) => void,
) => {
  try {
    const parsed = parseRepoName(message.payload.repo);
    if (!parsed) {
      sendResponse({ success: false, error: 'Invalid repo' });
      return;
    }
    const status = await githubFetchStatus(
      `/repos/${parsed.owner}/${parsed.repo}/actions/secrets/${message.payload.secretName}`,
    );
    sendResponse({ success: true, exists: status === 200 });
  } catch (err) {
    const classified = classifyError(err);
    sendResponse({ success: false, error: classified.message });
  }
};

const handleStartReport = async (tool: 'select' | 'pencil', sendResponse: (response: MessageResponse) => void) => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab?.id || !tab.url) {
      sendResponse({ success: false, error: 'No active tab found.' });
      return;
    }

    if (tab.url.startsWith('chrome://') || tab.url.startsWith('about://')) {
      sendResponse({ success: false, error: 'Cannot capture this page.' });
      return;
    }

    const screenshotDataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 80 });

    // Read theme for overlay
    const { extensionTheme, theme: baseTheme } = await chrome.storage.local.get(['extensionTheme', 'theme']);
    const themeId = extensionTheme as string | undefined;
    const overlayTheme = resolveOverlayTheme(themeId, baseTheme as string | undefined);

    const payload: ShowScreenshotMessage = {
      type: 'SHOW_SCREENSHOT',
      payload: { screenshotDataUrl, tool, theme: overlayTheme },
    };

    await chrome.tabs.sendMessage(tab.id, payload);
    // Also notify side panel that overlay is opening
    chrome.runtime.sendMessage({ type: 'OVERLAY_OPENED' }).catch(() => {});
    sendResponse({ success: true });
  } catch (err) {
    await check401(err);
    const classified = classifyError(err);
    sendResponse({ success: false, error: classified.message });
  }
};

const getOctokit = async (): Promise<Octokit> => {
  const { githubPat } = await chrome.storage.local.get('githubPat');
  if (!githubPat) {
    throw new Error('GitHub token not configured. Go to extension options to set it up.');
  }
  return new Octokit({
    auth: githubPat,
    request: { signal: AbortSignal.timeout(API_TIMEOUT) },
  });
};

/** Check if an API error is a 401 and auto-disconnect the token */
const check401 = async (err: unknown): Promise<void> => {
  const status = (err as { status?: number })?.status;
  if (status === 401) {
    await chrome.storage.local.remove(['githubPat', 'githubPatUser']);
    chrome.runtime.sendMessage({ type: 'TOKEN_REVOKED' }).catch(() => {});
  }
};

const getRepoConfig = async (): Promise<{ owner: string; repo: string }> => {
  const { selectedRepo } = await chrome.storage.local.get('selectedRepo');
  const parsed = selectedRepo ? parseRepoName(selectedRepo) : null;
  if (!parsed) {
    throw new Error('No repository selected. Go to extension options to configure.');
  }
  return parsed;
};

// In-memory cache of recently created issues so they appear immediately
// in fetch results even before GitHub's API has indexed them.
const MAX_CACHE_SIZE = 50;
const recentIssuesCache: Map<string, PageIssue> = new Map();

const handleValidateToken = async (
  message: ValidateTokenMessage,
  sendResponse: (response: ValidateTokenResponse) => void,
) => {
  try {
    const token = message.payload.token;
    if (!token || typeof token !== 'string') {
      sendResponse({ success: false, error: 'Invalid token' });
      return;
    }
    const response = await fetchWithTimeout(
      'https://api.github.com/user',
      {
        headers: { Authorization: `Bearer ${token}` },
      },
      TOKEN_TIMEOUT,
    );
    if (!response.ok) {
      sendResponse({ success: false, error: 'Invalid token — could not authenticate.' });
      return;
    }
    // Check scopes — classic tokens expose them via x-oauth-scopes header
    const scopes = response.headers.get('x-oauth-scopes') ?? '';
    const hasRepoScope = scopes.split(',').some(s => s.trim() === 'repo');
    // Fine-grained tokens don't return x-oauth-scopes, so we allow those through
    // (they'll fail at the API call level if permissions are missing)
    const isFineGrained = !scopes && token.startsWith('github_pat_');
    if (!hasRepoScope && !isFineGrained) {
      sendResponse({
        success: false,
        error: 'Token is missing the "repo" scope. Create a classic token with the repo scope.',
      });
      return;
    }
    const user = (await response.json()) as { login: string };
    await chrome.storage.local.set({ githubPat: token, githubPatUser: user.login });
    sendResponse({ success: true, login: user.login });
  } catch {
    sendResponse({ success: false, error: 'Token validation failed.' });
  }
};

const handleRemoveToken = async (sendResponse: (response: MessageResponse) => void) => {
  await chrome.storage.local.remove(['githubPat', 'githubPatUser', 'repoList', 'selectedRepo']);
  recentIssuesCache.clear();
  sendResponse({ success: true });
};

const handleCheckTokenStatus = async (sendResponse: (response: CheckTokenStatusResponse) => void) => {
  const { githubPat, githubPatUser } = await chrome.storage.local.get(['githubPat', 'githubPatUser']);
  if (!githubPat) {
    sendResponse({ connected: false });
    return;
  }
  // Verify the token still works and has the right scope
  try {
    const response = await fetchWithTimeout(
      'https://api.github.com/user',
      {
        headers: { Authorization: `Bearer ${githubPat}` },
      },
      TOKEN_TIMEOUT,
    );
    if (!response.ok) {
      // Token revoked or expired — clean up
      await chrome.storage.local.remove(['githubPat', 'githubPatUser']);
      sendResponse({ connected: false });
      return;
    }
    const scopes = response.headers.get('x-oauth-scopes') ?? '';
    const hasRepoScope = scopes.split(',').some(s => s.trim() === 'repo');
    const isFineGrained = !scopes && String(githubPat).startsWith('github_pat_');
    if (!hasRepoScope && !isFineGrained) {
      // Token is valid but missing required scope — clean up
      await chrome.storage.local.remove(['githubPat', 'githubPatUser']);
      sendResponse({ connected: false });
      return;
    }
    sendResponse({ connected: true, login: (githubPatUser as string) || undefined });
  } catch {
    // Network error — assume still valid to avoid disconnecting on transient failures
    sendResponse({ connected: !!githubPat, login: (githubPatUser as string) || undefined });
  }
};

const RELEASE_TAG = 'visual-issues';

const normalizeHostname = (hostname: string): string => hostname.toLowerCase().replace(/^www\./, '');

const normalizePathname = (pathname: string): string => {
  const trimmed = pathname.trim();
  if (!trimmed || trimmed === '/') return '/';
  const withoutTrailingSlash = trimmed.replace(/\/+$/, '');
  return withoutTrailingSlash || '/';
};

const extractIssuePageUrl = (body: string): string | null => {
  // Table format (current): | Page | [https://example.com](https://example.com) |
  const tableLinkMatch = body.match(/\|\s*Page\s*\|\s*\[([^\]]+)\]\([^)]+\)/);
  if (tableLinkMatch?.[1]) return tableLinkMatch[1];

  // Markdown bold format: - **Page:** [https://example.com/path](https://example.com/path)
  const markdownLinkMatch = body.match(/\*\*Page:\*\*\s*\[([^\]]+)\]\([^)]+\)/);
  if (markdownLinkMatch?.[1]) return markdownLinkMatch[1];

  // Legacy plain format: - **Page:** https://example.com/path
  const plainUrlMatch = body.match(/\*\*Page:\*\*\s*(https?:\/\/\S+)/);
  if (plainUrlMatch?.[1]) return plainUrlMatch[1];

  return null;
};

const getOrCreateScreenshotRelease = async (octokit: Octokit, owner: string, repo: string): Promise<number> => {
  // Use listReleases instead of getReleaseByTag to avoid noisy 404 errors
  const { data: releases } = await octokit.repos.listReleases({ owner, repo, per_page: 100 });
  const existing = releases.find(r => r.tag_name === RELEASE_TAG);
  if (existing) return existing.id;

  const { data } = await octokit.repos.createRelease({
    owner,
    repo,
    tag_name: RELEASE_TAG,
    name: 'Visual Issue Screenshots',
    body: 'Screenshots uploaded by Glitches. Do not delete this release.',
  });
  return data.id;
};

const dataUrlToArrayBuffer = (dataUrl: string): ArrayBuffer => {
  const marker = ';base64,';
  const idx = dataUrl.indexOf(marker);
  const base64 = idx !== -1 ? dataUrl.substring(idx + marker.length) : dataUrl;
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
};

const handleCreateIssue = async (message: CreateIssueMessage, sendResponse: (response: MessageResponse) => void) => {
  try {
    const octokit = await getOctokit();
    const { owner, repo } = await getRepoConfig();
    const {
      description,
      annotatedScreenshotDataUrl,
      region,
      pageUrl,
      viewportWidth,
      viewportHeight,
      htmlSnippet,
      labels: userLabels,
      assignee,
      branch,
      browserMetadata,
      autoFix,
      videoUrl,
      videoDurationMs,
    } = message.payload;

    const releaseId = await getOrCreateScreenshotRelease(octokit, owner, repo);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `issue-${timestamp}.jpg`;

    const asset = await octokit.repos.uploadReleaseAsset({
      owner,
      repo,
      release_id: releaseId,
      name: filename,
      // @ts-expect-error — Octokit types expect string but ArrayBuffer works at runtime
      data: dataUrlToArrayBuffer(annotatedScreenshotDataUrl),
      headers: { 'content-type': 'image/jpeg' },
    });

    const screenshotUrl = asset.data.browser_download_url;

    const pagePath = (() => {
      try {
        return new URL(pageUrl).pathname;
      } catch {
        return pageUrl;
      }
    })();

    const hostname = (() => {
      try {
        return new URL(pageUrl).hostname;
      } catch {
        return '';
      }
    })();

    let body = '';
    const tableCell = (value: string): string => value.replace(/\|/g, '\\|').replace(/\n/g, ' ');

    if (videoUrl) {
      const durationSec = videoDurationMs ? Math.round(videoDurationMs / 1000) : 0;
      body += `## Recording${durationSec ? ` (${durationSec}s)` : ''}\n`;
      if (videoUrl.includes('user-attachments/assets')) {
        // GitHub auto-embeds user-attachment URLs as inline video players
        body += `\n${videoUrl}\n\n`;
      } else {
        // Release asset URL — provide download link
        body += `[▶ Watch recording${durationSec ? ` (${durationSec}s)` : ''}](${videoUrl})\n\n`;
      }
    }
    body += `## Screenshot\n![Screenshot](${screenshotUrl})\n\n`;
    body += `## Description\n${description}\n\n`;
    body += `## Details\n`;
    body += `| Field | Value |\n`;
    body += `| --- | --- |\n`;
    body += `| Page | [${pageUrl}](${pageUrl}) |\n`;
    body += `| Viewport | ${viewportWidth} x ${viewportHeight} |\n`;
    if (branch) body += `| Target branch | ${tableCell(branch)} |\n`;
    if (region) {
      body += `| Region | x:${Math.round(region.x)}, y:${Math.round(region.y)}, width:${Math.round(region.width)}, height:${Math.round(region.height)} |\n`;
    }
    body += `\n`;

    const shopify = browserMetadata?.shopify;
    if (shopify) {
      body += `## Shopify Context\n`;
      body += `| Field | Value |\n`;
      body += `| --- | --- |\n`;
      body += `| Store | ${tableCell(`${shopify.storeName} (${shopify.storeHandle})`)} |\n`;
      body += `| Environment | ${tableCell(shopify.environment)} |\n`;
      if (shopify.template) body += `| Template | ${tableCell(shopify.template)} |\n`;
      if (shopify.themeName) body += `| Theme | ${tableCell(shopify.themeName)} |\n`;
      if (shopify.themeId) body += `| Theme ID | ${tableCell(shopify.themeId)} |\n`;
      if (shopify.editorUrl) body += `| Editor | [Open in Theme Editor](${shopify.editorUrl}) |\n`;
      if (shopify.locale) body += `| Locale | ${tableCell(shopify.locale)} |\n`;
      body += `\n`;
    }

    // Environment section
    if (browserMetadata) {
      body += `\n## Environment\n`;
      body += `| Field | Value |\n`;
      body += `| --- | --- |\n`;
      body += `| Browser | ${tableCell(`${browserMetadata.browser.name} ${browserMetadata.browser.version} (${browserMetadata.browser.engine})`)} |\n`;
      body += `| OS | ${tableCell(`${browserMetadata.os.name} ${browserMetadata.os.version}`)} |\n`;
      body += `| Device | ${tableCell(`${browserMetadata.device.type} (${browserMetadata.device.screenWidth}x${browserMetadata.device.screenHeight} @${browserMetadata.device.pixelRatio}x)`)} |\n`;
      body += `| Zoom | ${tableCell(`${browserMetadata.page.zoomLevel}%`)} |\n`;
      body += `| Color scheme | ${tableCell(browserMetadata.device.colorScheme)} |\n`;
      body += `| Page title | ${tableCell(browserMetadata.page.title)} |\n`;
      body += `| Language | ${tableCell(browserMetadata.page.language)} |\n`;
      body += `| Connection | ${tableCell(`${browserMetadata.network.online ? 'online' : 'offline'}${browserMetadata.network.connectionType ? ` (${browserMetadata.network.connectionType})` : ''}`)} |\n`;
      body += `\n`;
    }

    // Console Errors section
    if (browserMetadata?.consoleErrors && browserMetadata.consoleErrors.length > 0) {
      body += `\n## Console Errors\n\`\`\`log\n`;
      for (const err of browserMetadata.consoleErrors) {
        const time = new Date(err.timestamp).toLocaleTimeString();
        body += `[${err.level}] ${time} — ${err.message}\n`;
      }
      body += `\`\`\`\n`;
    }

    if (htmlSnippet) {
      body += `\n## HTML Snippet\n\`\`\`html\n${htmlSnippet}\n\`\`\`\n`;
    }
    body += `\n---\n*Reported via [Glitches](https://github.com/N-O-P-E/visual-issue-reporter)*\n`;

    const title = `[Visual] ${description.slice(0, 80)}${description.length > 80 ? '...' : ''}`;

    const issueLabels = ['visual-issue', ...(userLabels ?? [])];
    const issue = await octokit.issues.create({
      owner,
      repo,
      title,
      body,
      labels: issueLabels,
      ...(assignee ? { assignees: [assignee] } : {}),
    });

    // Cache the created issue so it appears immediately in fetch results
    const cacheKey = `${hostname}:${pagePath}`;
    if (recentIssuesCache.size >= MAX_CACHE_SIZE) {
      const oldestKey = recentIssuesCache.keys().next().value;
      if (oldestKey) recentIssuesCache.delete(oldestKey);
    }
    recentIssuesCache.set(cacheKey, {
      number: issue.data.number,
      title,
      state: 'open',
      html_url: issue.data.html_url,
      created_at: new Date().toISOString(),
      description: description.trim(),
      screenshot_url: screenshotUrl,
    });

    // Handle auto-fix with Claude
    let autoFixResult: AutoFixResult | undefined;
    let autoFixError: string | undefined;
    if (autoFix) {
      try {
        autoFixResult = await setupAutoFix(octokit, owner, repo, issue.data.number);
      } catch (autoFixErr) {
        console.error('Auto-fix setup failed:', autoFixErr);
        autoFixResult = 'failed';
        autoFixError = autoFixErr instanceof Error ? autoFixErr.message : String(autoFixErr);
      }
    }

    sendResponse({
      success: true,
      issueUrl: issue.data.html_url,
      issueNumber: issue.data.number,
      autoFixResult,
      autoFixError,
    });
  } catch (err) {
    await check401(err);
    const classified = classifyError(err);
    sendResponse({ success: false, error: classified.message });
  }
};

type AutoFixResult = 'triggered' | 'no-workflow' | 'failed';

const setupAutoFix = async (
  octokit: Octokit,
  owner: string,
  repo: string,
  issueNumber: number,
): Promise<AutoFixResult> => {
  // 1. Ensure the auto-fix label exists
  try {
    await octokit.issues.getLabel({ owner, repo, name: 'auto-fix' });
  } catch {
    await octokit.issues.createLabel({
      owner,
      repo,
      name: 'auto-fix',
      color: 'a78bfa',
      description: 'Auto-fix with Claude Code',
    });
  }

  // 2. Check if the workflow file exists
  let workflowExists = false;
  try {
    await octokit.repos.getContent({ owner, repo, path: '.github/workflows/visual-issue-claude-fix.yml' });
    workflowExists = true;
  } catch {
    // Not found
  }

  // If the workflow is not present, don't add the auto-fix label.
  // This keeps issues clean and avoids signaling that automation will run when it cannot.
  if (!workflowExists) {
    return 'no-workflow';
  }

  // 3. Add the auto-fix label to the issue
  await octokit.issues.addLabels({
    owner,
    repo,
    issue_number: issueNumber,
    labels: ['auto-fix'],
  });

  return 'triggered';
};

const handleFetchLabels = async (
  message: FetchLabelsMessage,
  sendResponse: (response: FetchLabelsResponse) => void,
) => {
  try {
    const parsed = parseRepoName(message.payload.repo);
    if (!parsed) {
      sendResponse({ success: false, error: 'Invalid repository name format.' });
      return;
    }
    const octokit = await getOctokit();
    const { data } = await octokit.issues.listLabelsForRepo({
      owner: parsed.owner,
      repo: parsed.repo,
      per_page: 100,
    });
    const hiddenLabels = ['visual-issue', 'auto-fix', 'from-extension'];
    sendResponse({
      success: true,
      labels: data.filter(l => !hiddenLabels.includes(l.name)).map(l => ({ name: l.name, color: l.color })),
    });
  } catch (err) {
    await check401(err);
    const classified = classifyError(err);
    sendResponse({ success: false, error: classified.message });
  }
};

const handleFetchBranches = async (
  message: { payload: { repo: string } },
  sendResponse: (response: {
    success: boolean;
    branches?: Array<{ name: string; default: boolean }>;
    error?: string;
  }) => void,
) => {
  try {
    const parsed = parseRepoName(message.payload.repo);
    if (!parsed) {
      sendResponse({ success: false, error: 'Invalid repository name format.' });
      return;
    }
    const octokit = await getOctokit();
    // Get default branch
    const { data: repoData } = await octokit.repos.get({ owner: parsed.owner, repo: parsed.repo });
    const defaultBranch = repoData.default_branch;
    // Fetch branches
    const { data } = await octokit.repos.listBranches({
      owner: parsed.owner,
      repo: parsed.repo,
      per_page: 100,
    });
    sendResponse({
      success: true,
      branches: data.map(b => ({ name: b.name, default: b.name === defaultBranch })),
    });
  } catch (err) {
    await check401(err);
    const classified = classifyError(err);
    sendResponse({ success: false, error: classified.message });
  }
};

const handleFetchRepos = async (sendResponse: (response: FetchReposResponse) => void) => {
  try {
    const octokit = await getOctokit();
    const repos: Array<{ full_name: string; description: string | null }> = [];
    // Fetch repos the user has access to (up to 200)
    for (let page = 1; page <= 2; page++) {
      const { data } = await octokit.repos.listForAuthenticatedUser({
        per_page: 100,
        sort: 'updated',
        direction: 'desc',
        page,
      });
      repos.push(...data.map(r => ({ full_name: r.full_name, description: r.description })));
      if (data.length < 100) break;
    }
    sendResponse({ success: true, repos });
  } catch (err) {
    await check401(err);
    const classified = classifyError(err);
    sendResponse({ success: false, error: classified.message });
  }
};

const handleFetchAssignees = async (
  message: FetchAssigneesMessage,
  sendResponse: (response: FetchAssigneesResponse) => void,
) => {
  try {
    const parsed = parseRepoName(message.payload.repo);
    if (!parsed) {
      sendResponse({ success: false, error: 'Invalid repository name format.' });
      return;
    }
    const octokit = await getOctokit();
    const { data } = await octokit.issues.listAssignees({
      owner: parsed.owner,
      repo: parsed.repo,
      per_page: 100,
    });
    sendResponse({
      success: true,
      assignees: data.map(a => ({ login: a.login, avatar_url: a.avatar_url ?? '' })),
    });
  } catch (err) {
    await check401(err);
    const classified = classifyError(err);
    sendResponse({ success: false, error: classified.message });
  }
};

const handleFetchPageIssues = async (
  message: FetchPageIssuesMessage,
  sendResponse: (response: FetchPageIssuesResponse) => void,
) => {
  try {
    const octokit = await getOctokit();

    let normalizedHostname = '';
    let normalizedPathname = '';
    let searchNeedle = '';
    try {
      const url = new URL(message.payload.pageUrl);
      normalizedHostname = normalizeHostname(url.hostname);
      normalizedPathname = normalizePathname(url.pathname);
      searchNeedle = `${normalizedHostname}${normalizedPathname}`;
    } catch {
      sendResponse({ success: false, error: 'Invalid page URL' });
      return;
    }

    // Search across all repositories the token can access.
    // Then do strict URL normalization matching below.
    const query = `is:issue is:open in:title "[Visual]" in:body "${searchNeedle}"`;
    const searchResult = await octokit.search.issuesAndPullRequests({
      q: query,
      per_page: 100,
      sort: 'created',
      order: 'desc',
    });
    const issues = searchResult.data.items;

    const visualIssues = issues.filter(issue => !issue.pull_request && issue.title.startsWith('[Visual]'));
    console.log(
      `[VIR] Fetching page issues: ${normalizedHostname}${normalizedPathname} — ${issues.length} total, ${visualIssues.length} visual`,
    );

    const filtered = visualIssues.filter(issue => {
      const body = issue.body ?? '';
      const extractedUrl = extractIssuePageUrl(body);
      if (!extractedUrl) return false;
      try {
        const issueUrl = new URL(extractedUrl);
        return (
          normalizeHostname(issueUrl.hostname) === normalizedHostname &&
          normalizePathname(issueUrl.pathname) === normalizedPathname
        );
      } catch {
        return false;
      }
    });

    // Parse issue metadata (raw URLs from body, not yet resolved)
    const matched: PageIssue[] = filtered.map(issue => {
      const body = issue.body ?? '';
      const descriptionMatch = body.match(/## Description\r?\n([\s\S]*?)(?:\r?\n##|\r?\n---|\s*$)/);
      const urlMatch = body.match(/!\[Screenshot]\(([^)]+)\)/);

      return {
        number: issue.number,
        title: issue.title,
        state: issue.state as 'open' | 'closed',
        html_url: issue.html_url,
        created_at: issue.created_at,
        author: issue.user?.login,
        author_avatar: issue.user?.avatar_url,
        description: descriptionMatch?.[1]?.trim(),
        screenshot_url: urlMatch?.[1],
        has_analysis: issue.labels?.some(
          (label: string | { name?: string }) => (typeof label === 'string' ? label : label?.name) === 'analyzed',
        ),
      };
    });

    // Merge any recently created issue that the API may not have indexed yet
    const cacheKey = `${normalizedHostname}:${normalizedPathname}`;
    const cached = recentIssuesCache.get(cacheKey);
    if (cached && !matched.some(i => i.number === cached.number)) {
      matched.unshift(cached);
    }

    sendResponse({ success: true, issues: matched });
  } catch (err) {
    await check401(err);
    const classified = classifyError(err);
    sendResponse({ success: false, error: classified.message });
  }
};

const handleShowIssuesPanel = async (message: ShowIssuesPanelMessage) => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      await chrome.tabs.sendMessage(tab.id, message);
    }
  } catch {
    // Content script may not be injected; silently ignore
  }
};

/** Theme icon colors — maps theme ID to the target tint color [r,g,b] */
const THEME_ICON_COLORS: Record<string, [number, number, number]> = {
  default: [139, 92, 246], // purple #8B5CF6
  'ask-phill': [222, 0, 21], // red #DE0015
  strix: [255, 219, 50], // yellow #FFDB32
};

const DEFAULT_ICON_PATHS = {
  '16': 'icon-16.png',
  '32': 'icon-32.png',
  '48': 'icon-48.png',
  '128': 'icon-128.png',
};

const updateIconForTheme = async (themeId: string) => {
  // Default theme = the full-color Glitches brand mark. Tinting every
  // non-transparent pixel to a single RGB would destroy the gradient, so
  // just hand Chrome the full icon set and let it pick per DPI.
  const targetColor = THEME_ICON_COLORS[themeId];
  if (themeId === 'default' || !targetColor) {
    await chrome.action.setIcon({ path: DEFAULT_ICON_PATHS });
    return;
  }

  // Branded themes (ask-phill, strix) still want a single-color accent —
  // tint the 128px source so the result looks right even on high-DPI.
  try {
    const response = await fetch(chrome.runtime.getURL('icon-128.png'));
    const blob = await response.blob();
    const bitmap = await createImageBitmap(blob);

    const canvas = new OffscreenCanvas(128, 128);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(bitmap, 0, 0, 128, 128);
    const imageData = ctx.getImageData(0, 0, 128, 128);
    const data = imageData.data;

    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 0) {
        data[i] = targetColor[0];
        data[i + 1] = targetColor[1];
        data[i + 2] = targetColor[2];
      }
    }

    ctx.putImageData(imageData, 0, 0);
    await chrome.action.setIcon({ imageData: imageData as unknown as ImageData });
  } catch {
    await chrome.action.setIcon({ path: DEFAULT_ICON_PATHS });
  }
};

// Apply saved theme icon on startup
chrome.storage.local.get('extensionTheme', result => {
  const theme = (result.extensionTheme as string) ?? 'default';
  updateIconForTheme(theme);
});

// Recording is now handled directly in the side panel via getDisplayMedia — no offscreen document needed.
