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

// --- Authentication ---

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
  | CreateJiraEpicMessage
  | CreateJiraIssueMessage;
