// JIRA Cloud integration types
import type { BrowserMetadata } from './messages.js';

export interface JiraProject {
  id: string;
  key: string;
  name: string;
}

export interface JiraEpic {
  id: string;
  key: string;
  summary: string;
}

export interface JiraIssueType {
  id: string;
  name: string;
  subtask: boolean;
}

// --- License ---

export interface ValidateJiraLicenseMessage {
  type: 'VALIDATE_JIRA_LICENSE';
  payload: { licenseKey: string };
}

export interface ValidateJiraLicenseResponse {
  success: boolean;
  valid?: boolean;
  feature?: string;
  error?: string;
}

// --- OAuth 2.0 (3LO) ---
//
// The OAuth handshake happens entirely in the background (service worker)
// because only that context can call `chrome.identity.launchWebAuthFlow`.
// The UI sends START_JIRA_OAUTH, the background runs the full flow and
// resolves when tokens are in storage — no intermediate code round-trip.

export interface StartJiraOauthMessage {
  type: 'START_JIRA_OAUTH';
}

export interface JiraSite {
  cloudId: string;
  name: string;
  url: string;
  avatarUrl?: string;
}

export interface StartJiraOauthResponse {
  success: boolean;
  displayName?: string;
  /** Set when exactly one accessible site was found and auto-selected. */
  site?: JiraSite;
  /** Set when multiple accessible sites were returned — the UI must ask the
   *  user which to use via SELECT_JIRA_SITE before the connection is usable. */
  sites?: JiraSite[];
  error?: string;
}

export interface SelectJiraSiteMessage {
  type: 'SELECT_JIRA_SITE';
  payload: { cloudId: string };
}

export interface SelectJiraSiteResponse {
  success: boolean;
  displayName?: string;
  site?: JiraSite;
  error?: string;
}

export interface CheckJiraOauthStatusMessage {
  type: 'CHECK_JIRA_OAUTH_STATUS';
}

export interface CheckJiraOauthStatusResponse {
  connected: boolean;
  displayName?: string;
  site?: { cloudId: string; name: string; url: string };
}

export interface DisconnectJiraOauthMessage {
  type: 'DISCONNECT_JIRA_OAUTH';
}

// --- Legacy Authentication (API token — being phased out in favor of OAuth) ---

export interface ValidateJiraTokenMessage {
  type: 'VALIDATE_JIRA_TOKEN';
  payload: { domain: string; email: string; token: string };
}

export interface ValidateJiraTokenResponse {
  success: boolean;
  displayName?: string;
  error?: string;
}

export interface RemoveJiraTokenMessage {
  type: 'REMOVE_JIRA_TOKEN';
}

export interface CheckJiraStatusMessage {
  type: 'CHECK_JIRA_STATUS';
}

export interface CheckJiraStatusResponse {
  connected: boolean;
  displayName?: string;
  licensed?: boolean;
}

// --- Data Fetching ---

export interface FetchJiraProjectsMessage {
  type: 'FETCH_JIRA_PROJECTS';
}

export interface FetchJiraProjectsResponse {
  success: boolean;
  projects?: JiraProject[];
  error?: string;
}

export interface FetchJiraEpicsMessage {
  type: 'FETCH_JIRA_EPICS';
  payload: { projectKey: string };
}

export interface FetchJiraEpicsResponse {
  success: boolean;
  epics?: JiraEpic[];
  error?: string;
}

export interface FetchJiraIssueTypesMessage {
  type: 'FETCH_JIRA_ISSUE_TYPES';
  payload: { projectKey: string };
}

export interface FetchJiraIssueTypesResponse {
  success: boolean;
  issueTypes?: JiraIssueType[];
  error?: string;
}

export interface FetchJiraAssigneesMessage {
  type: 'FETCH_JIRA_ASSIGNEES';
  payload: { projectKey: string };
}

export interface FetchJiraAssigneesResponse {
  success: boolean;
  assignees?: Array<{ accountId: string; displayName: string; avatarUrl?: string }>;
  error?: string;
}

export interface FetchJiraPrioritiesMessage {
  type: 'FETCH_JIRA_PRIORITIES';
  payload: { projectKey: string };
}

export interface FetchJiraPrioritiesResponse {
  success: boolean;
  priorities?: Array<{ id: string; name: string }>;
  error?: string;
}

// --- Issue Creation ---

export interface CreateJiraEpicMessage {
  type: 'CREATE_JIRA_EPIC';
  payload: { projectKey: string; epicName: string };
}

export interface CreateJiraEpicResponse {
  success: boolean;
  epic?: JiraEpic;
  error?: string;
}

export interface CreateJiraIssueMessage {
  type: 'CREATE_JIRA_ISSUE';
  payload: {
    projectKey: string;
    issueTypeId: string;
    epicKey?: string;
    assigneeAccountId?: string;
    priorityId?: string;
    summary: string;
    description: string;
    screenshotDataUrl: string;
    annotatedScreenshotDataUrl: string;
    region?: { x: number; y: number; width: number; height: number };
    pageUrl: string;
    viewportWidth: number;
    viewportHeight: number;
    htmlSnippet?: string;
    browserMetadata?: BrowserMetadata;
    videoUrl?: string;
    videoDataUrl?: string;
    videoDurationMs?: number;
  };
}

export interface CreateJiraIssueResponse {
  success: boolean;
  issueUrl?: string;
  issueKey?: string;
  error?: string;
}

// --- Comment on existing issue ---

export interface JiraIssueSummary {
  key: string;
  summary: string;
  issueType?: string;
}

export interface FetchJiraProjectIssuesMessage {
  type: 'FETCH_JIRA_PROJECT_ISSUES';
  payload: { projectKey: string; query?: string };
}

export interface FetchJiraProjectIssuesResponse {
  success: boolean;
  issues?: JiraIssueSummary[];
  error?: string;
}

export interface JiraMentionToken {
  accountId: string;
  displayName: string;
}

/** Segments that make up a comment body: plain text or a @mention token. */
export type JiraCommentSegment =
  | { type: 'text'; text: string }
  | { type: 'mention'; accountId: string; displayName: string };

export interface AddJiraCommentMessage {
  type: 'ADD_JIRA_COMMENT';
  payload: {
    issueKey: string;
    segments: JiraCommentSegment[];
    screenshotDataUrl?: string;
    annotatedScreenshotDataUrl?: string;
    videoDataUrl?: string;
    videoUrl?: string;
    videoDurationMs?: number;
    includeEnvironment?: boolean;
    pageUrl?: string;
    browserMetadata?: BrowserMetadata;
  };
}

export interface AddJiraCommentResponse {
  success: boolean;
  issueUrl?: string;
  commentUrl?: string;
  commentId?: string;
  error?: string;
}

export type JiraMessage =
  | ValidateJiraLicenseMessage
  | ValidateJiraTokenMessage
  | RemoveJiraTokenMessage
  | CheckJiraStatusMessage
  | FetchJiraProjectsMessage
  | FetchJiraEpicsMessage
  | FetchJiraIssueTypesMessage
  | FetchJiraAssigneesMessage
  | FetchJiraPrioritiesMessage
  | FetchJiraProjectIssuesMessage
  | CreateJiraEpicMessage
  | CreateJiraIssueMessage
  | AddJiraCommentMessage
  | SelectJiraSiteMessage;
