import 'webextension-polyfill';
import { uploadIssueScreenshots } from './issue-screenshots.js';
import {
  handleStartJiraOauth,
  handleSelectJiraSite,
  handleCheckJiraOauthStatus,
  handleDisconnectJiraOauth,
} from './jira-oauth.js';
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
  handleAppendCrossLinksToJiraIssue,
  handleFetchPageIssuesJira,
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
  handleAppendCrossLinksToProductiveTask,
  handleFetchPageIssuesProductive,
} from './productive.js';
import { fetchWorkspaceJiraProjects, relayWorkspaceApi } from './workspace.js';
import { Octokit } from '@octokit/rest';
import type {
  AppendCrossLinksToGithubIssueMessage,
  CheckTokenStatusResponse,
  CreateIssueMessage,
  FetchAssigneesMessage,
  FetchAssigneesResponse,
  FetchLabelsMessage,
  FetchLabelsResponse,
  FetchPageIssuesMessage,
  FetchPageIssuesResponse,
  FetchReposResponse,
  LinkedTracker,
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

/** True when the message originates from one of our own extension pages (side panel, options, popup,
 *  onboarding, welcome, activate, admin). Content scripts have `sender.origin`/`sender.url` set to
 *  the host page URL (http(s)://…); extension pages have them set to `chrome-extension://<id>`,
 *  which Chrome assigns and callers cannot spoof. `sender.id === chrome.runtime.id` is already
 *  verified by the caller — any `chrome-extension://` URL reaching us here is from *our* extension.
 *  Note: options/welcome/onboarding/admin open in real tabs so `sender.tab` IS defined for them;
 *  do not gate on `sender.tab === undefined`. */
const isFromExtensionPage = (sender: chrome.runtime.MessageSender): boolean => {
  const urlOrOrigin = sender.origin ?? sender.url ?? '';
  return urlOrOrigin.startsWith('chrome-extension://');
};

/** Message types that may only be invoked by extension pages. Content-script-safe types
 *  (BROWSER_METADATA, TOOL_SWITCHED, GET_HTML_SNIPPET, CAPTURE_COMPLETE) are handled elsewhere
 *  or fall through unhandled. */
const PRIVILEGED_MESSAGE_TYPES = new Set([
  'SIGN_OUT',
  'COMPLETE_ONBOARDING',
  'ACTIVATE_TOOL',
  'CREATE_ISSUE',
  'GET_CREATE_ISSUE_CAPABILITIES',
  'FETCH_PAGE_ISSUES',
  'FETCH_LABELS',
  'FETCH_ASSIGNEES',
  'FETCH_BRANCHES',
  'FETCH_REPOS',
  'OPEN_OPTIONS_PAGE',
  'VALIDATE_TOKEN',
  'REMOVE_TOKEN',
  'CHECK_TOKEN_STATUS',
  'REQUEST_CAPTURE',
  'CHECK_REPO_WORKFLOW',
  'CHECK_REPO_SECRET',
  'SHOW_ISSUES_PANEL',
  'UPDATE_ICON_THEME',
  'UPLOAD_VIDEO_ATTACHMENT',
  'START_JIRA_OAUTH',
  'SELECT_JIRA_SITE',
  'CHECK_JIRA_OAUTH_STATUS',
  'DISCONNECT_JIRA_OAUTH',
  'VALIDATE_JIRA_LICENSE',
  'VALIDATE_JIRA_TOKEN',
  'REMOVE_JIRA_TOKEN',
  'CHECK_JIRA_STATUS',
  'FETCH_JIRA_PROJECTS',
  'FETCH_JIRA_EPICS',
  'FETCH_JIRA_ISSUE_TYPES',
  'FETCH_JIRA_ASSIGNEES',
  'FETCH_JIRA_PRIORITIES',
  'CREATE_JIRA_EPIC',
  'CREATE_JIRA_ISSUE',
  'FETCH_JIRA_PROJECT_ISSUES',
  'ADD_JIRA_COMMENT',
  'VALIDATE_PRODUCTIVE_TOKEN',
  'REMOVE_PRODUCTIVE_TOKEN',
  'CHECK_PRODUCTIVE_STATUS',
  'FETCH_PRODUCTIVE_PROJECTS',
  'FETCH_PRODUCTIVE_TASK_LISTS',
  'FETCH_PRODUCTIVE_PEOPLE',
  'CREATE_PRODUCTIVE_TASK',
  'ATTACH_SCREENSHOT_TO_PRODUCTIVE_TASK',
  'WORKSPACE_API',
  'FETCH_WORKSPACE_JIRA_PROJECTS',
  'OPEN_ADMIN_DASHBOARD',
  'APPEND_CROSS_LINKS_TO_GITHUB_ISSUE',
  'APPEND_CROSS_LINKS_TO_JIRA_ISSUE',
  'APPEND_CROSS_LINKS_TO_PRODUCTIVE_TASK',
  'FETCH_PAGE_ISSUES_JIRA',
  'FETCH_PAGE_ISSUES_PRODUCTIVE',
]);

/** Replace triple-backticks with a visually-near-identical sequence that cannot close a markdown
 *  code fence, so untrusted strings embedded inside ``` fences cannot break out and inject markdown.
 *  Uses a zero-width space (U+200B) after the first backtick. */
const ZWSP = String.fromCharCode(0x200b);
const fenceSafe = (s: string): string => String(s).replace(/`{3,}/g, m => '`' + ZWSP + '`'.repeat(m.length - 1));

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

/** Overlay theme definitions for content-UI (keyed by resolved `data-theme` value).
 *  Kept in sync with packages/shared/lib/themes.css — every data-theme that can be
 *  applied at runtime has a matching overlay here, so the in-page overlay never
 *  falls back to a palette that clashes with the side panel. */
type OverlayTheme = {
  accent: string;
  accentLight: string;
  surface: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  drawDefault: string;
  textTertiary?: string;
  interactionHover?: string;
};

const OVERLAY_THEMES: Record<string, OverlayTheme> = {
  // ── Classic ──
  dark: {
    accent: '#0070f3',
    accentLight: 'rgba(0, 112, 243, 0.12)',
    surface: '#131313',
    textPrimary: '#ededed',
    textSecondary: '#888888',
    border: '#262626',
    drawDefault: '#000000',
    textTertiary: '#666666',
    interactionHover: 'rgba(255, 255, 255, 0.08)',
  },
  light: {
    accent: '#0070f3',
    accentLight: 'rgba(0, 112, 243, 0.1)',
    surface: '#f4f4f3',
    textPrimary: '#171717',
    textSecondary: '#525252',
    border: '#e5e5e5',
    drawDefault: '#FFFFFF',
    textTertiary: '#a3a3a3',
    interactionHover: 'rgba(0, 0, 0, 0.06)',
  },
  // ── Ask Phill ──
  'ask-phill-dark': {
    accent: '#f03a3f',
    accentLight: 'rgba(240, 58, 63, 0.15)',
    surface: '#141414',
    textPrimary: '#f4f2ef',
    textSecondary: '#c8c5c0',
    border: 'rgba(255,255,255,0.1)',
    drawDefault: '#FAF8F7',
    textTertiary: '#6a6762',
    interactionHover: 'rgba(255, 255, 255, 0.08)',
  },
  'ask-phill-light': {
    accent: '#e5202c',
    accentLight: 'rgba(229, 32, 44, 0.1)',
    surface: '#ffffff',
    textPrimary: '#0a0a0a',
    textSecondary: '#2a2824',
    border: 'rgba(20,18,14,0.14)',
    drawDefault: '#0a0a0a',
    textTertiary: '#635f55',
    interactionHover: 'rgba(0, 0, 0, 0.06)',
  },
  // ── Mission Control ──
  'mission-control-dark': {
    accent: '#5cead4',
    accentLight: 'rgba(92, 234, 212, 0.15)',
    surface: '#161c30',
    textPrimary: '#e6eeff',
    textSecondary: '#8c9bbd',
    border: 'rgba(120, 180, 230, 0.18)',
    drawDefault: '#e6eeff',
    textTertiary: '#5b6a8a',
    interactionHover: 'rgba(120, 200, 255, 0.1)',
  },
  'mission-control-light': {
    accent: '#0e8f87',
    accentLight: 'rgba(14, 143, 135, 0.1)',
    surface: '#e6e3d7',
    textPrimary: '#0f1828',
    textSecondary: '#425068',
    border: 'rgba(20, 40, 80, 0.18)',
    drawDefault: '#0f1828',
    textTertiary: '#7a8499',
    interactionHover: 'rgba(20, 40, 80, 0.08)',
  },
  // ── Field Manual ──
  'field-manual-dark': {
    accent: '#e8a33d',
    accentLight: 'rgba(232, 163, 61, 0.15)',
    surface: '#2a2420',
    textPrimary: '#f3ead8',
    textSecondary: '#b8a890',
    border: 'rgba(220, 190, 140, 0.18)',
    drawDefault: '#f3ead8',
    textTertiary: '#7a6b57',
    interactionHover: 'rgba(220, 190, 140, 0.08)',
  },
  'field-manual-light': {
    accent: '#b86e1d',
    accentLight: 'rgba(184, 110, 29, 0.1)',
    surface: '#ebe2cb',
    textPrimary: '#1a1410',
    textSecondary: '#5b4835',
    border: 'rgba(80, 50, 20, 0.18)',
    drawDefault: '#1a1410',
    textTertiary: '#8a7558',
    interactionHover: 'rgba(80, 50, 20, 0.08)',
  },
  // ── Observatory ──
  'observatory-dark': {
    accent: '#a78bfa',
    accentLight: 'rgba(167, 139, 250, 0.15)',
    surface: '#1b1b28',
    textPrimary: '#ececf5',
    textSecondary: '#8f8fa8',
    border: 'rgba(200, 200, 240, 0.12)',
    drawDefault: '#ececf5',
    textTertiary: '#5d5d74',
    interactionHover: 'rgba(200, 200, 240, 0.08)',
  },
  'observatory-light': {
    accent: '#7c3aed',
    accentLight: 'rgba(124, 58, 237, 0.1)',
    surface: '#ececf6',
    textPrimary: '#14141f',
    textSecondary: '#55556f',
    border: 'rgba(30, 20, 60, 0.14)',
    drawDefault: '#14141f',
    textTertiary: '#8888a3',
    interactionHover: 'rgba(30, 20, 60, 0.06)',
  },
  // ── Strix ──
  'strix-dark': {
    accent: '#ffdb32',
    accentLight: 'rgba(255, 219, 50, 0.15)',
    surface: '#141414',
    textPrimary: '#f5f5f5',
    textSecondary: '#a3a3a3',
    border: 'rgba(255, 219, 50, 0.22)',
    drawDefault: '#FFFFFF',
    textTertiary: '#666666',
    interactionHover: 'rgba(255, 255, 255, 0.08)',
  },
  'strix-light': {
    accent: '#d9a400',
    accentLight: 'rgba(217, 164, 0, 0.15)',
    surface: '#f7f3dc',
    textPrimary: '#1a1510',
    textSecondary: '#4a4330',
    border: 'rgba(50, 40, 10, 0.18)',
    drawDefault: '#1a1510',
    textTertiary: '#8a7a40',
    interactionHover: 'rgba(50, 40, 10, 0.08)',
  },
};

/** Default fallback — used when an unknown family is passed. */
const DEFAULT_OVERLAY_THEME_DARK = OVERLAY_THEMES.dark;
const DEFAULT_OVERLAY_THEME_LIGHT = OVERLAY_THEMES.light;

const isSystemLight = () => {
  try {
    return self.matchMedia?.('(prefers-color-scheme: light)').matches ?? false;
  } catch {
    return false;
  }
};

const resolveDataThemeForOverlay = (family?: string, mode?: string): string => {
  const resolvedMode = mode === 'auto' ? (isSystemLight() ? 'light' : 'dark') : (mode ?? 'dark');
  const fam = family ?? 'classic';
  return fam === 'classic' ? resolvedMode : `${fam}-${resolvedMode}`;
};

/** Resolve an overlay theme. Accepts either a pre-resolved data-theme string
 *  (e.g. "ask-phill-dark") or a family + mode pair from the side panel. */
const resolveOverlayTheme = (themeIdOrFamily?: string, baseTheme?: string): OverlayTheme => {
  // New path: family + mode
  if (themeIdOrFamily && OVERLAY_THEMES[resolveDataThemeForOverlay(themeIdOrFamily, baseTheme)]) {
    return OVERLAY_THEMES[resolveDataThemeForOverlay(themeIdOrFamily, baseTheme)];
  }
  // Back-compat: themeIdOrFamily is already a fully-resolved data-theme value
  if (themeIdOrFamily && OVERLAY_THEMES[themeIdOrFamily]) {
    return OVERLAY_THEMES[themeIdOrFamily];
  }
  // Back-compat: legacy `extensionTheme` values from the old model
  if (themeIdOrFamily === 'ask-phill') return OVERLAY_THEMES['ask-phill-dark'];
  if (themeIdOrFamily === 'strix') return OVERLAY_THEMES['strix-dark'];
  return baseTheme === 'light' ? DEFAULT_OVERLAY_THEME_LIGHT : DEFAULT_OVERLAY_THEME_DARK;
};

// The toolbar action now opens the popup (manifest `action.default_popup`).
// Explicitly turn the legacy "open side panel on action click" behavior off
// in case Chrome still has the previous true value persisted from an older
// install — otherwise users see the side panel open behind the popup.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(console.error);

const openOrFocusTab = async (relPath: string) => {
  const url = chrome.runtime.getURL(relPath);
  const existing = await chrome.tabs.query({ url: `${url}*` });
  if (existing.length > 0 && existing[0].id !== undefined) {
    await chrome.tabs.update(existing[0].id, { active: true });
    if (existing[0].windowId !== undefined) {
      await chrome.windows.update(existing[0].windowId, { focused: true });
    }
    return;
  }
  await chrome.tabs.create({ url });
};

chrome.action.onClicked.addListener(async () => {
  // Chrome has already opened the side panel for us (see
  // setPanelBehavior({ openPanelOnActionClick: true }) above). Our job here
  // is the inverse: if the user isn't in a state where the side panel is
  // useful, open the tab they actually need. The side panel itself will
  // render a brief "Redirecting…" if state is invalid, then close when they
  // move to the welcome/onboarding tab.
  const {
    'auth.email': email,
    'auth.key': key,
    onboardingCompleted,
    'auth.entitlementCache': cache,
  } = await chrome.storage.local.get(['auth.email', 'auth.key', 'onboardingCompleted', 'auth.entitlementCache']);

  if (!email || !key) {
    await openOrFocusTab('welcome/index.html');
    return;
  }

  const entitled =
    cache && cache.expiresAt > Date.now() && (cache.claims?.status === 'active' || cache.claims?.status === 'trialing');
  if (!entitled) {
    await openOrFocusTab('welcome/index.html');
    return;
  }

  const claims = cache?.claims;
  const needsWorkspaceSetup = claims?.is_workspace_owner && !claims?.workspace_site_url;
  if (needsWorkspaceSetup) {
    await openOrFocusTab('workspace-setup/index.html');
    return;
  }

  if (!onboardingCompleted) {
    await openOrFocusTab('onboarding/index.html');
    return;
  }

  // Fully onboarded: Chrome already opened the side panel. Nothing to do.
});

const isEntitled = async (): Promise<boolean> => {
  const { 'auth.entitlementCache': cache } = await chrome.storage.local.get('auth.entitlementCache');
  if (!cache) return false;
  if (cache.expiresAt < Date.now()) return false;
  const s = cache.claims?.status;
  return s === 'active' || s === 'trialing';
};

const OPTIONS_PAGE_URL = chrome.runtime.getURL('options/index.html');

const NON_PANEL_PAGES = [
  OPTIONS_PAGE_URL,
  chrome.runtime.getURL('welcome/index.html'),
  chrome.runtime.getURL('onboarding/index.html'),
  chrome.runtime.getURL('activate/index.html'),
  chrome.runtime.getURL('workspace-setup/index.html'),
];

const isNonPanelPage = (url?: string): boolean => {
  if (!url) return false;
  return NON_PANEL_PAGES.some(u => url.startsWith(u));
};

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

const SIDE_PANEL_PATH = 'side-panel/index.html';

// Tracks tabs we've explicitly setOptions-disabled (non-panel pages, sign-out
// teardown). Per-tab setOptions creates a per-tab override that decouples
// that tab's open/closed state from the rest of the window — so we ONLY do
// it when we actually need to override the global default. Most tabs stay
// untracked, which means closing the X header closes the panel for the
// entire window instead of leaving "ghost" open state on individual tabs.
// Lost on SW restart; the next tab activation/URL change reapplies state.
const explicitlyDisabledTabs = new Set<number>();

// The side panel is intentionally TAB-SCOPED: it lives on whichever tab the
// user opened it on, and switching tabs hides it. To get that behavior we
// keep the global default disabled and enable the panel per-tab only when
// the user opens it for that specific tab (see `enableSidePanelForTab`).
// Chrome auto-closes the panel when it switches to a tab that has it
// disabled, and re-shows it when switching back to a tab that still has
// `enabled: true` — which matches "persist on the tab it was opened on".
const setGlobalSidePanelState = async () => {
  try {
    await chrome.sidePanel.setOptions({ enabled: false, path: SIDE_PANEL_PATH });
  } catch {
    /* sidePanel API may be unavailable on certain Chrome builds */
  }
};

// Flip a single tab's side panel availability ON. Callers should follow up
// with `chrome.sidePanel.open({ tabId })` from a user gesture context.
const enableSidePanelForTab = async (tabId: number) => {
  try {
    await chrome.sidePanel.setOptions({ tabId, enabled: true, path: SIDE_PANEL_PATH });
    explicitlyDisabledTabs.delete(tabId);
  } catch {
    /* per-tab setOptions can fail on system tabs / non-panel URLs */
  }
};

const syncSidePanelVisibilityForTab = async (tabId: number, url?: string) => {
  try {
    if (isNonPanelPage(url)) {
      // Explicitly disable per-tab on welcome / onboarding / activate /
      // workspace-setup / options pages.
      await chrome.sidePanel.setOptions({ tabId, enabled: false, path: SIDE_PANEL_PATH });
      explicitlyDisabledTabs.add(tabId);
    }
    // We intentionally do NOT auto re-enable tabs that leave a non-panel
    // page: with the global default at `enabled: false`, the side panel
    // is now tab-scoped and only turns on for a tab when the user opens
    // it there (`enableSidePanelForTab`).
  } catch {
    // Ignore failures on unsupported/system tabs
  }
};

const openOrFocusOptionsPage = async (opts?: { section?: string; repo?: string }) => {
  const targetUrl = buildOptionsUrl(opts?.section, opts?.repo);
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const currentWindowId = activeTab?.windowId;

  // If the user triggered this from a Glitches extension tab (welcome,
  // onboarding, activate, workspace-setup), navigate that tab in place
  // instead of spawning a second extension tab next to it.
  if (activeTab?.id !== undefined && isNonPanelPage(activeTab.url)) {
    await chrome.tabs.update(activeTab.id, { url: targetUrl, active: true });
    if (activeTab.windowId !== undefined) {
      await chrome.windows.update(activeTab.windowId, { focused: true });
    }
    return;
  }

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

// Initialize side panel enabled/disabled state — set the global default first
// (covers all tabs that don't carry a per-tab override), then sweep open tabs
// to (dis)apply per-tab overrides only on the non-panel pages that need them.
void setGlobalSidePanelState();
void chrome.tabs.query({}).then(tabs => {
  tabs.forEach(tab => {
    if (tab.id !== undefined) {
      void syncSidePanelVisibilityForTab(tab.id, tab.url);
    }
  });
});

// Re-apply the global default whenever onboarding completion flips, so sign-
// out (which sets onboardingCompleted=false elsewhere) and sign-in stay in
// sync with the panel's enabled state.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && 'onboardingCompleted' in changes) {
    void setGlobalSidePanelState();
  }
});

chrome.tabs.onRemoved.addListener(tabId => {
  explicitlyDisabledTabs.delete(tabId);
});

// Clean up any leftover declarativeNetRequest session rules when service worker suspends
chrome.runtime.onSuspend.addListener(async () => {
  try {
    await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [POLICY_RULE_ID, CONFIRM_RULE_ID] });
  } catch {
    // Permission may not be granted — ignore
  }
});

chrome.runtime.onInstalled.addListener(details => {
  if (details.reason === 'install') {
    void chrome.tabs.create({ url: chrome.runtime.getURL('welcome/index.html') });
  }
});

// Set uninstall feedback URL
chrome.runtime.setUninstallURL('https://glitches.studionope.nl/uninstall-feedback');

chrome.runtime.onMessage.addListener(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (message: { type: string; payload?: any }, sender, sendResponse: (response: any) => void) => {
    // Only accept messages from our own extension
    if (sender.id !== chrome.runtime.id) return false;

    // Gate privileged handlers to extension-page senders. Content scripts have `sender.url`/
    // `sender.origin` set to the host page URL; extension pages have them set to
    // chrome-extension://<id>, which Chrome assigns and callers cannot spoof.
    if (PRIVILEGED_MESSAGE_TYPES.has(message.type) && !isFromExtensionPage(sender)) {
      sendResponse({ success: false, error: 'unauthorized' });
      return false;
    }

    if (message.type === 'SIGN_OUT') {
      // AccountCard has already wiped auth storage by the time we get
      // here. Three steps: (1) hard-close any currently-open side-panel
      // window with chrome.sidePanel.close (Chrome 141+), one call per
      // window; (2) disable the panel globally + per-tab so the icon
      // can't reopen it until next sign-in; (3) respond.
      //
      // sidePanel.close is the only API that actually closes an open
      // panel — setOptions({enabled:false}) only blocks future opens.
      // Older Chrome builds without close() fall through the typed
      // feature-detect and get the setOptions-only path.
      void (async () => {
        try {
          const canClose = typeof (chrome.sidePanel as { close?: unknown }).close === 'function';
          if (canClose) {
            const windows = await chrome.windows.getAll();
            await Promise.all(
              windows
                .filter(w => w.id !== undefined)
                .map(w =>
                  (chrome.sidePanel as unknown as { close: (o: { windowId: number }) => Promise<void> })
                    .close({ windowId: w.id! })
                    .catch(() => {}),
                ),
            );
          }
          await chrome.sidePanel.setOptions({ enabled: false, path: SIDE_PANEL_PATH });
          const allTabs = await chrome.tabs.query({});
          await Promise.all(
            allTabs
              .filter(t => t.id !== undefined)
              .map(t => {
                explicitlyDisabledTabs.add(t.id!);
                return chrome.sidePanel
                  .setOptions({ tabId: t.id!, enabled: false, path: SIDE_PANEL_PATH })
                  .catch(() => {});
              }),
          );
        } catch {
          /* best-effort; sign-out still succeeds */
        }
        sendResponse({ success: true });
      })();
      return true;
    }
    if (message.type === 'COMPLETE_ONBOARDING') {
      // Last step of the welcome-flow v2 onboarding tour. The onboarding tab
      // calls window.close() right after this message, so we need to pick
      // the *next* tab to host the side panel — not the onboarding tab
      // itself (which is about to disappear) and not any other
      // chrome-extension:// page the user might have open.
      void (async () => {
        const tabs = await chrome.tabs.query({ currentWindow: true });
        const onboardingTabId = sender.tab?.id;
        const candidate =
          tabs.find(t => t.id !== onboardingTabId && t.url && /^https?:\/\//.test(t.url)) ??
          tabs.find(t => t.id !== onboardingTabId);
        if (candidate?.id !== undefined) {
          // `sidePanel.open()` silently fails if the panel isn't already
          // enabled for the target tab. `syncSidePanelVisibilityForTab`
          // normally handles that via onActivated/onUpdated, but there's
          // a race on the annotation-only exit — the user clicks Continue,
          // finish() races to window.close(), and Chrome hasn't fired the
          // activation listener for the candidate tab yet. Enable
          // explicitly here so open() always has a live panel to target.
          await enableSidePanelForTab(candidate.id);
          await chrome.tabs.update(candidate.id, { active: true }).catch(() => {});
          await chrome.sidePanel.open({ tabId: candidate.id }).catch(() => {});
        }
        sendResponse({ success: true });
      })();
      return true;
    }
    if (message.type === 'ACTIVATE_TOOL') {
      isEntitled().then(async entitled => {
        if (!entitled) {
          // Open side panel so the user sees the paywall instead of activating the tool
          if (sender.tab?.id !== undefined) {
            await enableSidePanelForTab(sender.tab.id);
            chrome.sidePanel.open({ tabId: sender.tab.id }).catch(() => {});
          }
          sendResponse({ success: false, error: 'Subscription required.' });
          return;
        }
        handleStartReport(message.payload.tool, sendResponse);
      });
      return true;
    }
    if (message.type === 'GET_CREATE_ISSUE_CAPABILITIES') {
      sendResponse({ success: true, extraScreenshotsVersion: 1 });
      return false;
    }
    if (message.type === 'CREATE_ISSUE') {
      handleCreateIssue(message, sendResponse);
      return true;
    }
    if (message.type === 'APPEND_CROSS_LINKS_TO_GITHUB_ISSUE') {
      void handleAppendCrossLinksToGithubIssue(message, sendResponse);
      return true;
    }
    if (message.type === 'FETCH_PAGE_ISSUES') {
      handleFetchPageIssues(message, sendResponse);
      return true;
    }
    if (message.type === 'FETCH_PAGE_ISSUES_JIRA') {
      void handleFetchPageIssuesJira(message, sendResponse);
      return true;
    }
    if (message.type === 'FETCH_PAGE_ISSUES_PRODUCTIVE') {
      void handleFetchPageIssuesProductive(message, sendResponse);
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
      // Payload shape (new): { family, mode }. Also accept legacy { theme } for back-compat.
      const payload = (message.payload ?? {}) as { family?: string; mode?: string; theme?: string };
      const family = payload.family ?? payload.theme ?? 'classic';
      updateIconForTheme(family);
      // Forward overlay theme to active tab's content-UI
      chrome.storage.local.get(['theme']).then(result => {
        const mode = payload.mode ?? (result.theme as string | undefined);
        const overlayTheme = resolveOverlayTheme(family, mode);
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
    if (message.type === 'SELECT_JIRA_SITE') {
      void handleSelectJiraSite(message as { type: 'SELECT_JIRA_SITE'; payload: { cloudId: string } }, sendResponse);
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
    if (message.type === 'APPEND_CROSS_LINKS_TO_JIRA_ISSUE') {
      handleAppendCrossLinksToJiraIssue(message, sendResponse);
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
    if (message.type === 'SELECT_JIRA_SITE') {
      void handleSelectJiraSite(message as { type: 'SELECT_JIRA_SITE'; payload: { cloudId: string } }, sendResponse);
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
    if (message.type === 'APPEND_CROSS_LINKS_TO_PRODUCTIVE_TASK') {
      void handleAppendCrossLinksToProductiveTask(message, sendResponse);
      return true;
    }
    // --- B2B workspace ---
    if (message.type === 'WORKSPACE_API') {
      const m = message as unknown as { method: string; payload?: Record<string, unknown> };
      void relayWorkspaceApi(m.method as Parameters<typeof relayWorkspaceApi>[0], m.payload ?? {}).then(sendResponse);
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

// --- External messages from the marketing site ---
// Declared in manifest.externally_connectable.matches. The match pattern
// whitelists all paths on the marketing origin, so we additionally gate
// on the exact sender path here — a third-party script or stored XSS
// anywhere else on the domain must not be able to drive extension behavior.
const MARKETING_ORIGIN = 'https://glitches.studionope.nl';
const ALLOWED_EXTERNAL_PATHS = new Set(['/activate', '/activate.html', '/activate/', '/activate/index.html']);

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
  if (message?.type === 'OPEN_SIDE_PANEL') {
    void chrome.tabs.query({ active: true, currentWindow: true }).then(async ([tab]) => {
      if (tab?.id !== undefined) {
        await enableSidePanelForTab(tab.id);
        chrome.sidePanel.open({ tabId: tab.id }).catch(() => {});
      }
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
          // Scope to service-worker-initiated requests only (tabId === -1) so cross-tab XHRs
          // from other pages cannot pick up injected GitHub cookies during the upload window.
          tabIds: [chrome.tabs.TAB_ID_NONE],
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
    const { repositoryId, fileName, contentType, videoArrayBuffer } = message.payload;

    // Verify optional permissions are granted before using declarativeNetRequest
    const hasPerms = await chrome.permissions.contains({
      permissions: ['cookies'],
    });
    if (!hasPerms) {
      sendResponse({ success: false, error: 'MISSING_PERMISSIONS' });
      return;
    }

    // Read GitHub session cookies directly — the service worker is the privileged party here;
    // callers must not be able to supply the cookie header that gets injected via dNR.
    const cookies = await chrome.cookies.getAll({ url: 'https://github.com' });
    const cookieStr = cookies.map(c => `${c.name}=${c.value}`).join('; ');
    if (!cookieStr.includes('user_session')) {
      sendResponse({ success: false, error: 'No GitHub session — make sure you are logged into github.com' });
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

const WORKFLOW_VERSION_MARKER = '# auto-fix-workflow: v13';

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

    // Read theme for overlay (new model: themeFamily + mode; legacy fallback: extensionTheme)
    const {
      themeFamily,
      extensionTheme,
      theme: baseTheme,
    } = await chrome.storage.local.get(['themeFamily', 'extensionTheme', 'theme']);
    const family = (themeFamily as string | undefined) ?? (extensionTheme as string | undefined) ?? 'classic';
    const overlayTheme = resolveOverlayTheme(family, baseTheme as string | undefined);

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
    const repoConfig = message.payload.repo ? parseRepoName(message.payload.repo) : await getRepoConfig();
    if (!repoConfig) throw new Error('Invalid repository selected.');
    const { owner, repo } = repoConfig;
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
      videoDataUrl,
      videoMimeType,
      videoDurationMs,
    } = message.payload;

    const releaseId = await getOrCreateScreenshotRelease(octokit, owner, repo);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

    // Recording-only submissions don't carry a screenshot — skip the
    // release upload entirely and omit the Screenshot section from the
    // body. Same release is still used below for the video fallback path.
    let screenshotUrl: string | undefined;
    if (annotatedScreenshotDataUrl) {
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
      screenshotUrl = asset.data.browser_download_url;
    }

    const extraScreenshotsBody = await uploadIssueScreenshots(message.payload.extraScreenshots ?? [], async image => {
      const asset = await octokit.repos.uploadReleaseAsset({
        owner,
        repo,
        release_id: releaseId,
        name: image.name,
        // @ts-expect-error — Octokit types expect string but ArrayBuffer works at runtime
        data: dataUrlToArrayBuffer(image.dataUrl),
        headers: { 'content-type': image.contentType },
      });
      return asset.data.browser_download_url;
    });

    // Last-chance video upload: if the side panel couldn't produce a public
    // `videoUrl` (user-attachments needs a github.com session cookie, which
    // not every user has) but did hand us the raw bytes, push them to the
    // same release as the screenshot so the issue still gets a download
    // link instead of silently dropping the recording.
    let resolvedVideoUrl = videoUrl;
    if (!resolvedVideoUrl && videoDataUrl) {
      try {
        const videoExt = videoMimeType?.includes('mp4') ? 'mp4' : 'webm';
        const videoContentType = (videoMimeType?.split(';')[0] ?? `video/${videoExt}`).trim();
        const videoFilename = `recording-${timestamp}.${videoExt}`;
        const videoAsset = await octokit.repos.uploadReleaseAsset({
          owner,
          repo,
          release_id: releaseId,
          name: videoFilename,
          // @ts-expect-error — Octokit types expect string but ArrayBuffer works at runtime
          data: dataUrlToArrayBuffer(videoDataUrl),
          headers: { 'content-type': videoContentType },
        });
        resolvedVideoUrl = videoAsset.data.browser_download_url;
      } catch (videoErr) {
        // Non-fatal — issue still gets created without the video.
        console.warn('[VIR] Background video release upload failed:', videoErr);
      }
    }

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

    if (resolvedVideoUrl) {
      const durationSec = videoDurationMs ? Math.round(videoDurationMs / 1000) : 0;
      body += `## Recording${durationSec ? ` (${durationSec}s)` : ''}\n`;
      if (resolvedVideoUrl.includes('user-attachments/assets')) {
        // GitHub auto-embeds user-attachment URLs as inline video players
        body += `\n${resolvedVideoUrl}\n\n`;
      } else {
        // Release asset URL — provide download link
        body += `[▶ Watch recording${durationSec ? ` (${durationSec}s)` : ''}](${resolvedVideoUrl})\n\n`;
      }
    }
    if (screenshotUrl) {
      body += `## Screenshot\n![Screenshot](${screenshotUrl})\n\n`;
    }
    body += extraScreenshotsBody;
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
        body += `[${err.level}] ${time} — ${fenceSafe(err.message)}\n`;
      }
      body += `\`\`\`\n`;
    }

    if (htmlSnippet) {
      body += `\n## HTML Snippet\n\`\`\`html\n${fenceSafe(htmlSnippet)}\n\`\`\`\n`;
    }
    body += `\n---\n*Reported via [Glitches](https://github.com/N-O-P-E/glitches)*\n`;

    // Title is optional from the side panel — when the user leaves the field
    // blank we fall back to the start of the description, matching the Jira /
    // Productive create handlers. User-typed titles get the same 200-char cap
    // the other trackers use; auto-derived titles keep the legacy 80-char +
    // ellipsis truncation so existing issues stay visually consistent.
    const userProvidedTitle = message.payload.title?.trim();
    const title = userProvidedTitle
      ? userProvidedTitle.slice(0, 200)
      : `${description.slice(0, 80)}${description.length > 80 ? '...' : ''}`;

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
      extraScreenshotCount: message.payload.extraScreenshots?.length ?? 0,
      autoFixResult,
      autoFixError,
    });
  } catch (err) {
    await check401(err);
    const classified = classifyError(err);
    sendResponse({ success: false, error: classified.message });
  }
};

/**
 * Human label for a tracker shown in the cross-link footer. Falls back to
 * a sensible default when the side panel didn't supply one.
 */
const trackerPlatformLabel = (platform: LinkedTracker['platform']): string =>
  platform === 'github' ? 'GitHub' : platform === 'jira' ? 'Jira' : 'Productive';

const handleAppendCrossLinksToGithubIssue = async (
  message: AppendCrossLinksToGithubIssueMessage,
  sendResponse: (response: { success: boolean; error?: string }) => void,
): Promise<void> => {
  try {
    const { repo, issueNumber, links } = message.payload;
    if (!links?.length) {
      sendResponse({ success: true });
      return;
    }
    const [owner, repoName] = repo.split('/');
    if (!owner || !repoName) {
      sendResponse({ success: false, error: 'Invalid repo identifier' });
      return;
    }
    const octokit = await getOctokit();
    const { data: issue } = await octokit.issues.get({ owner, repo: repoName, issue_number: issueNumber });
    const items = links
      .map(l => `- **${trackerPlatformLabel(l.platform)}:** ${l.label ? `${l.label} — ` : ''}${l.url}`)
      .join('\n');
    const linkedSection = `## Linked tickets\n\n${items}\n\n`;
    const existingBody = issue.body ?? '';
    // Insert between Description and Details so cross-links sit alongside
    // the rest of the issue context. Falls back to appending if Details is
    // missing (very old issues, manual edits) so we never drop the links.
    const detailsMatch = /^## Details\b/m.exec(existingBody);
    const newBody = detailsMatch
      ? `${existingBody.slice(0, detailsMatch.index)}${linkedSection}${existingBody.slice(detailsMatch.index)}`
      : `${existingBody}\n\n---\n\n${linkedSection}`;
    await octokit.issues.update({ owner, repo: repoName, issue_number: issueNumber, body: newBody });
    sendResponse({ success: true });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to append cross-links' });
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

// Short-lived cache of search results keyed by normalized URL. GitHub's
// search API has a 30-req/min quota per authenticated user — navigation in
// SPA-heavy sites (X, Gmail) easily blows past that, spamming the error
// channel with 403s. Cache for 2 minutes.
const pageIssuesCache = new Map<string, { at: number; issues: PageIssue[] }>();
const PAGE_ISSUES_CACHE_TTL_MS = 2 * 60 * 1000;

// When GitHub returns 403 (abuse/rate limit), pause further search calls
// for this window so the user doesn't keep hammering the API. Reset on
// successful response.
let searchRateLimitedUntil = 0;
const SEARCH_RATE_LIMIT_COOLDOWN_MS = 60 * 1000;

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

    const cacheKeyFull = `${normalizedHostname}${normalizedPathname}`;

    // Return cached results if we've searched this URL recently. Keeps
    // tab-switching and SPA route changes cheap on the API quota.
    const cachedEntry = pageIssuesCache.get(cacheKeyFull);
    if (cachedEntry && Date.now() - cachedEntry.at < PAGE_ISSUES_CACHE_TTL_MS) {
      sendResponse({ success: true, issues: cachedEntry.issues });
      return;
    }

    // Honour the cooldown after a prior 403. Returning an empty list here
    // is the right UX — the side panel can always refresh manually — and
    // avoids burning through the small amount of quota that refills between
    // bursts.
    if (Date.now() < searchRateLimitedUntil) {
      sendResponse({ success: true, issues: [] });
      return;
    }

    // Search across all repositories the token can access.
    // Then do strict URL normalization matching below.
    // Glitches-created issues are tagged with the `visual-issue` label
    // (see issuesLabels above) — that's the canonical marker now that
    // the title no longer carries a `[Visual]` prefix.
    const query = `is:issue is:open label:visual-issue in:body "${searchNeedle}"`;
    let searchResult;
    try {
      searchResult = await octokit.search.issuesAndPullRequests({
        q: query,
        per_page: 100,
        sort: 'created',
        order: 'desc',
      });
    } catch (err) {
      const status = (err as { status?: number } | null | undefined)?.status;
      // 403 from search is almost always the rate limiter (abuse detection
      // or secondary rate limit). Treat as "no results" and back off;
      // do not surface as a user-visible error.
      if (status === 403 || status === 429) {
        searchRateLimitedUntil = Date.now() + SEARCH_RATE_LIMIT_COOLDOWN_MS;
        sendResponse({ success: true, issues: [] });
        return;
      }
      throw err;
    }
    // Clear cooldown on any successful response.
    searchRateLimitedUntil = 0;
    const issues = searchResult.data.items;

    const visualIssues = issues.filter(
      issue =>
        !issue.pull_request &&
        Array.isArray(issue.labels) &&
        issue.labels.some(l => (typeof l === 'string' ? l : l?.name) === 'visual-issue'),
    );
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
        platform: 'github' as const,
      };
    });

    // Merge any recently created issue that the API may not have indexed yet
    const cacheKey = `${normalizedHostname}:${normalizedPathname}`;
    const cached = recentIssuesCache.get(cacheKey);
    if (cached && !matched.some(i => i.number === cached.number)) {
      matched.unshift(cached);
    }

    pageIssuesCache.set(cacheKeyFull, { at: Date.now(), issues: matched });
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

const DEFAULT_ICON_PATHS = {
  '16': 'icon-16.png',
  '32': 'icon-32.png',
  '48': 'icon-48.png',
  '128': 'icon-128.png',
};

// Previously this function tinted every non-transparent pixel of the icon to
// a single RGB to "theme" the toolbar icon — which destroyed the silhouette
// and left users looking at a flat red/yellow square. Now we always ship the
// full-colour brand mark and let the theme manifest only affect the UI, not
// the toolbar icon. The `family` parameter is kept for signature stability
// with existing callers (UPDATE_ICON_THEME message + startup) but intentionally
// ignored.
const updateIconForTheme = async (family: string) => {
  void family;
  await chrome.action.setIcon({ path: DEFAULT_ICON_PATHS });
};

// Apply saved theme icon on startup (falls back through legacy key)
chrome.storage.local.get(['themeFamily', 'extensionTheme'], result => {
  const legacy = result.extensionTheme as string | undefined;
  const family =
    (result.themeFamily as string | undefined) ?? (legacy === 'ask-phill' || legacy === 'strix' ? legacy : 'classic');
  updateIconForTheme(family);
});

// Recording is now handled directly in the side panel via getDisplayMedia — no offscreen document needed.
