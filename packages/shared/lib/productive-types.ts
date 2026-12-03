// packages/shared/lib/productive-types.ts
// Productive.io integration types
import type { BrowserMetadata } from './messages.js';

export interface ProductiveProject {
  id: string;
  name: string;
}

export interface ProductiveTaskList {
  id: string;
  name: string;
  projectId: string;
}

export interface ProductivePerson {
  id: string;
  displayName: string;
  email: string;
}

// --- Authentication ---

export interface ValidateProductiveTokenMessage {
  type: 'VALIDATE_PRODUCTIVE_TOKEN';
  payload: { apiToken: string; orgId: string };
}

export interface ValidateProductiveTokenResponse {
  success: boolean;
  displayName?: string;
  error?: string;
}

export interface RemoveProductiveTokenMessage {
  type: 'REMOVE_PRODUCTIVE_TOKEN';
}

export interface CheckProductiveStatusMessage {
  type: 'CHECK_PRODUCTIVE_STATUS';
}

export interface CheckProductiveStatusResponse {
  connected: boolean;
  displayName?: string;
}

// --- Data Fetching ---

export interface FetchProductiveProjectsMessage {
  type: 'FETCH_PRODUCTIVE_PROJECTS';
}

export interface FetchProductiveProjectsResponse {
  success: boolean;
  projects?: ProductiveProject[];
  error?: string;
}

export interface FetchProductiveTaskListsMessage {
  type: 'FETCH_PRODUCTIVE_TASK_LISTS';
  payload: { projectId: string };
}

export interface FetchProductiveTaskListsResponse {
  success: boolean;
  taskLists?: ProductiveTaskList[];
  error?: string;
}

export interface FetchProductivePeopleMessage {
  type: 'FETCH_PRODUCTIVE_PEOPLE';
  payload: { projectId: string };
}

export interface FetchProductivePeopleResponse {
  success: boolean;
  people?: ProductivePerson[];
  error?: string;
}

// --- Task Creation ---

export interface CreateProductiveTaskMessage {
  type: 'CREATE_PRODUCTIVE_TASK';
  payload: {
    projectId: string;
    taskListId: string;
    title: string;
    description: string;
    assigneeId?: string;
    pageUrl: string;
    viewportWidth: number;
    viewportHeight: number;
    region?: { x: number; y: number; width: number; height: number };
    htmlSnippet?: string;
    browserMetadata?: BrowserMetadata;
    videoUrl?: string;
    videoDurationMs?: number;
    /**
     * Raw video bytes as a data URL. Only used for tiny clips that fit
     * inside `chrome.runtime.sendMessage`'s ~32 MB structured-clone budget.
     * For real recordings the side panel uploads the blob directly to
     * Productive's S3 bucket and passes the resulting attachment id via
     * `preUploadedAttachmentIds` instead.
     */
    videoDataUrl?: string;
    /** Annotated screenshot data URL — auto-attached to the task after creation */
    screenshotDataUrl?: string;
    /**
     * Productive attachment ids the side panel uploaded directly (bypassing
     * the message channel). The background only needs to link them to the
     * created task, not re-upload the bytes. Used for screen recordings
     * which routinely exceed the runtime-message size limit.
     */
    preUploadedAttachmentIds?: string[];
  };
}

export interface CreateProductiveTaskResponse {
  success: boolean;
  taskUrl?: string;
  taskId?: string;
  error?: string;
  attachmentWarning?: string;
}

export type ProductiveMessage =
  | ValidateProductiveTokenMessage
  | RemoveProductiveTokenMessage
  | CheckProductiveStatusMessage
  | FetchProductiveProjectsMessage
  | FetchProductiveTaskListsMessage
  | FetchProductivePeopleMessage
  | CreateProductiveTaskMessage
  | AttachScreenshotToProductiveTaskMessage;

export interface AttachScreenshotToProductiveTaskMessage {
  type: 'ATTACH_SCREENSHOT_TO_PRODUCTIVE_TASK';
  payload: { taskId: string; screenshotDataUrl: string };
}

export interface AttachScreenshotToProductiveTaskResponse {
  success: boolean;
  error?: string;
}
