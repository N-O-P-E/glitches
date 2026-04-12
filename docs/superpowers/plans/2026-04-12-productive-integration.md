# Productive.io Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Productive.io as a third issue-reporting platform alongside GitHub and Jira — letting users file annotated visual bugs directly as Productive tasks with full browser context.

**Architecture:** Mirrors the existing Jira integration exactly: a `productive-types.ts` shared-types file, a `productive.ts` background handler with a `productiveFetch` helper, two side-panel picker components, a new tab in `PlatformTabs`, and wiring in `CreateIssueView` / `SidePanel` / `OptionsApp`. Productive uses a JSON:API envelope and requires `X-Auth-Token` + `X-Organization-Id` headers on every call; no OAuth, no screenshot attachments (API doesn't support it — the description includes all context as plain text).

**Tech Stack:** TypeScript, React 18, Chrome MV3 service worker, `chrome.storage.local`, Productive REST API v2 (`https://api.productive.io/api/v2/`)

---

## File Map

| Action | Path |
|--------|------|
| Create | `packages/shared/lib/productive-types.ts` |
| Create | `chrome-extension/src/background/productive.ts` |
| Create | `pages/side-panel/src/components/ProductiveProjectSelect.tsx` |
| Create | `pages/side-panel/src/components/ProductiveTaskListSelect.tsx` |
| Modify | `packages/shared/lib/messages.ts` — import `ProductiveMessage`, add to `ExtensionMessage` union |
| Modify | `chrome-extension/src/background/index.ts` — import + register all Productive handlers |
| Modify | `pages/side-panel/src/components/PlatformTabs.tsx` — add `productive` tab |
| Modify | `pages/side-panel/src/views/CreateIssueView.tsx` — add Productive state, effects, submit block, form section |
| Modify | `pages/side-panel/src/SidePanel.tsx` — add `productiveConnected` state + CHECK_PRODUCTIVE_STATUS call |
| Modify | `pages/options/src/OptionsApp.tsx` — add Productive connection card |

---

## Task 1: Shared Types

**Files:**
- Create: `packages/shared/lib/productive-types.ts`

- [ ] **Step 1: Create the file**

```typescript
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
  };
}

export interface CreateProductiveTaskResponse {
  success: boolean;
  taskUrl?: string;
  taskId?: string;
  error?: string;
}

export type ProductiveMessage =
  | ValidateProductiveTokenMessage
  | RemoveProductiveTokenMessage
  | CheckProductiveStatusMessage
  | FetchProductiveProjectsMessage
  | FetchProductiveTaskListsMessage
  | FetchProductivePeopleMessage
  | CreateProductiveTaskMessage;
```

- [ ] **Step 2: Add ProductiveMessage to `messages.ts`**

In `packages/shared/lib/messages.ts`, add the import at the top (line 1, after the existing JiraMessage import):

```typescript
import type { JiraMessage } from './jira-types.js';
import type { ProductiveMessage } from './productive-types.js';
```

Then update the `ExtensionMessage` union (currently ends with `| JiraMessage;`):

```typescript
export type ExtensionMessage =
  | StartReportMessage
  | ShowScreenshotMessage
  | CreateIssueMessage
  | GetHtmlSnippetMessage
  | FetchPageIssuesMessage
  | ShowIssuesPanelMessage
  | ActivateToolMessage
  | CaptureCompleteMessage
  | FetchLabelsMessage
  | FetchAssigneesMessage
  | FetchReposMessage
  | RequestCaptureMessage
  | ValidateTokenMessage
  | RemoveTokenMessage
  | CheckTokenStatusMessage
  | SaveAutoFixSettingsMessage
  | GetAutoFixSettingsMessage
  | EnsureAutoFixWorkflowMessage
  | StartRecordingMessage
  | StopRecordingMessage
  | RecordingCompleteMessage
  | RecordingStatusMessage
  | OffscreenReadyMessage
  | JiraMessage
  | ProductiveMessage;
```

- [ ] **Step 3: Export from shared index**

Check `packages/shared/lib/utils/index.ts` (or the shared package's barrel export file). If productive types need to be re-exported, add:

Open `packages/shared/lib/utils/index.ts`. If it exists and re-exports `jira-types`, add:
```typescript
export * from '../productive-types.js';
```

If the barrel is at a different path, follow the same pattern used for `jira-types.ts`.

- [ ] **Step 4: Verify types compile**

```bash
cd /Users/tijsinternet/Developer/worktrees/visual-issue-reporter/new-integrations
pnpm type-check
```

Expected: 0 errors (warnings OK).

- [ ] **Step 5: Commit**

```bash
git add packages/shared/lib/productive-types.ts packages/shared/lib/messages.ts
git commit -m "feat(types): add Productive.io shared types and message union"
```

---

## Task 2: Background Handler

**Files:**
- Create: `chrome-extension/src/background/productive.ts`

- [ ] **Step 1: Create the file with `productiveFetch` helper and all handlers**

```typescript
// chrome-extension/src/background/productive.ts
import type {
  CheckProductiveStatusResponse,
  CreateProductiveTaskMessage,
  CreateProductiveTaskResponse,
  FetchProductivePeopleMessage,
  FetchProductivePeopleResponse,
  FetchProductiveProjectsResponse,
  FetchProductiveTaskListsMessage,
  FetchProductiveTaskListsResponse,
  ValidateProductiveTokenMessage,
  ValidateProductiveTokenResponse,
  BrowserMetadata,
  MessageResponse,
} from '@extension/shared';

// ---------------------------------------------------------------------------
// productiveFetch helper
// ---------------------------------------------------------------------------

/** Read Productive credentials from storage and make an authenticated fetch */
const productiveFetch = async (path: string, options: RequestInit = {}): Promise<Response> => {
  const { productiveApiToken, productiveOrgId } = await chrome.storage.local.get([
    'productiveApiToken',
    'productiveOrgId',
  ]);

  if (!productiveApiToken || !productiveOrgId) {
    throw new Error('Productive credentials not configured.');
  }

  const headers = new Headers(options.headers);
  headers.set('X-Auth-Token', productiveApiToken as string);
  headers.set('X-Organization-Id', productiveOrgId as string);
  headers.set('Content-Type', 'application/vnd.api+json');
  headers.set('Accept', 'application/vnd.api+json');

  return fetch(`https://api.productive.io/api/v2${path}`, { ...options, headers });
};

// ---------------------------------------------------------------------------
// Description builder
// ---------------------------------------------------------------------------

/** Build a plain-text task description from the captured issue data */
const buildProductiveDescription = (payload: CreateProductiveTaskMessage['payload']): string => {
  const {
    description,
    region,
    pageUrl,
    viewportWidth,
    viewportHeight,
    htmlSnippet,
    browserMetadata,
    videoUrl,
    videoDurationMs,
  } = payload;

  const lines: string[] = [];

  if (videoUrl) {
    const durationSec = videoDurationMs ? Math.round(videoDurationMs / 1000) : 0;
    lines.push(`## Recording${durationSec ? ` (${durationSec}s)` : ''}`);
    lines.push(`Watch recording: ${videoUrl}`);
    lines.push('');
  }

  lines.push('## Description');
  lines.push(description);
  lines.push('');

  lines.push('## Details');
  lines.push(`- Page: ${pageUrl}`);
  lines.push(`- Viewport: ${viewportWidth} x ${viewportHeight}`);
  if (region) {
    lines.push(
      `- Region: x:${Math.round(region.x)}, y:${Math.round(region.y)}, width:${Math.round(region.width)}, height:${Math.round(region.height)}`,
    );
  }
  lines.push('');

  if (browserMetadata) {
    const meta: BrowserMetadata = browserMetadata;
    lines.push('## Environment');
    lines.push(`- Browser: ${meta.browser.name} ${meta.browser.version} (${meta.browser.engine})`);
    lines.push(`- OS: ${meta.os.name} ${meta.os.version}`);
    lines.push(
      `- Device: ${meta.device.type} (${meta.device.screenWidth}x${meta.device.screenHeight} @${meta.device.pixelRatio}x)`,
    );
    lines.push(`- Color Scheme: ${meta.device.colorScheme}`);
    lines.push(`- Language: ${meta.page.language}`);
    lines.push(
      `- Connection: ${meta.network.online ? 'online' : 'offline'}${meta.network.connectionType ? ` (${meta.network.connectionType})` : ''}`,
    );
    lines.push('');

    if (meta.shopify) {
      const sh = meta.shopify;
      lines.push('## Shopify Context');
      lines.push(`- Store: ${sh.storeName} (${sh.storeHandle})`);
      lines.push(`- Environment: ${sh.environment}`);
      if (sh.template) lines.push(`- Template: ${sh.template}`);
      if (sh.themeName) lines.push(`- Theme: ${sh.themeName}`);
      if (sh.themeId) lines.push(`- Theme ID: ${sh.themeId}`);
      if (sh.locale) lines.push(`- Locale: ${sh.locale}`);
      if (sh.editorUrl) lines.push(`- Editor: ${sh.editorUrl}`);
      lines.push('');
    }

    if (meta.consoleErrors && meta.consoleErrors.length > 0) {
      lines.push('## Console Errors');
      for (const e of meta.consoleErrors) {
        const time = new Date(e.timestamp).toLocaleTimeString();
        lines.push(`[${e.level}] ${time} — ${e.message}`);
      }
      lines.push('');
    }
  }

  if (htmlSnippet) {
    lines.push('## HTML Snippet');
    lines.push('```html');
    lines.push(htmlSnippet);
    lines.push('```');
    lines.push('');
  }

  lines.push('---');
  lines.push('Reported via Visual Issue Reporter (https://visual-issue-reporter.studionope.nl)');

  return lines.join('\n');
};

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

/** Validate a Productive API token and org ID by fetching /people/me */
export const handleValidateProductiveToken = async (
  message: ValidateProductiveTokenMessage,
  sendResponse: (response: ValidateProductiveTokenResponse) => void,
): Promise<void> => {
  try {
    const { apiToken, orgId } = message.payload;

    const res = await fetch('https://api.productive.io/api/v2/people/me', {
      headers: {
        'X-Auth-Token': apiToken,
        'X-Organization-Id': orgId,
        Accept: 'application/vnd.api+json',
      },
    });

    if (!res.ok) {
      sendResponse({ success: false, error: `Invalid credentials: ${res.status}` });
      return;
    }

    const data = (await res.json()) as {
      data?: { attributes?: { first_name?: string; last_name?: string; email?: string } };
    };
    const attrs = data?.data?.attributes;
    const displayName =
      attrs?.first_name && attrs?.last_name
        ? `${attrs.first_name} ${attrs.last_name}`
        : attrs?.email ?? 'Productive User';

    await chrome.storage.local.set({
      productiveApiToken: apiToken,
      productiveOrgId: orgId,
      productiveUser: displayName,
    });

    sendResponse({ success: true, displayName });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to validate token.' });
  }
};

/** Remove Productive credentials from storage */
export const handleRemoveProductiveToken = async (
  sendResponse: (response: MessageResponse) => void,
): Promise<void> => {
  await chrome.storage.local.remove([
    'productiveApiToken',
    'productiveOrgId',
    'productiveUser',
    'productiveProjectList',
    'selectedProductiveProject',
    'selectedProductiveTaskList',
  ]);
  sendResponse({ success: true });
};

/** Check whether Productive credentials are stored */
export const handleCheckProductiveStatus = async (
  sendResponse: (response: CheckProductiveStatusResponse) => void,
): Promise<void> => {
  const { productiveApiToken, productiveUser } = await chrome.storage.local.get([
    'productiveApiToken',
    'productiveUser',
  ]);

  if (!productiveApiToken) {
    sendResponse({ connected: false });
    return;
  }

  sendResponse({
    connected: true,
    displayName: (productiveUser as string) || undefined,
  });
};

/** Fetch all active Productive projects (up to 200) */
export const handleFetchProductiveProjects = async (
  sendResponse: (response: FetchProductiveProjectsResponse) => void,
): Promise<void> => {
  try {
    const res = await productiveFetch('/projects?filter[status]=1&page[size]=200&sort=name');
    if (!res.ok) {
      const text = await res.text();
      sendResponse({ success: false, error: `Failed to fetch projects: ${res.status} ${text}` });
      return;
    }
    const data = (await res.json()) as {
      data?: Array<{ id: string; attributes?: { name?: string } }>;
    };
    const projects = (data.data ?? []).map(p => ({
      id: p.id,
      name: p.attributes?.name ?? p.id,
    }));
    sendResponse({ success: true, projects });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to fetch projects.' });
  }
};

/** Fetch active task lists for a given project */
export const handleFetchProductiveTaskLists = async (
  message: FetchProductiveTaskListsMessage,
  sendResponse: (response: FetchProductiveTaskListsResponse) => void,
): Promise<void> => {
  try {
    const { projectId } = message.payload;
    const res = await productiveFetch(
      `/task_lists?filter[project_id]=${projectId}&filter[status]=1&page[size]=200`,
    );
    if (!res.ok) {
      const text = await res.text();
      sendResponse({ success: false, error: `Failed to fetch task lists: ${res.status} ${text}` });
      return;
    }
    const data = (await res.json()) as {
      data?: Array<{ id: string; attributes?: { name?: string } }>;
    };
    const taskLists = (data.data ?? []).map(tl => ({
      id: tl.id,
      name: tl.attributes?.name ?? tl.id,
      projectId,
    }));
    sendResponse({ success: true, taskLists });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to fetch task lists.' });
  }
};

/** Fetch active people in a project (for assignee picker) */
export const handleFetchProductivePeople = async (
  message: FetchProductivePeopleMessage,
  sendResponse: (response: FetchProductivePeopleResponse) => void,
): Promise<void> => {
  try {
    const { projectId } = message.payload;
    const res = await productiveFetch(
      `/people?filter[status]=1&filter[project_id]=${projectId}&page[size]=200`,
    );
    if (!res.ok) {
      const text = await res.text();
      sendResponse({ success: false, error: `Failed to fetch people: ${res.status} ${text}` });
      return;
    }
    const data = (await res.json()) as {
      data?: Array<{ id: string; attributes?: { first_name?: string; last_name?: string; email?: string } }>;
    };
    const people = (data.data ?? []).map(p => {
      const fn = p.attributes?.first_name ?? '';
      const ln = p.attributes?.last_name ?? '';
      return {
        id: p.id,
        displayName: `${fn} ${ln}`.trim() || p.attributes?.email ?? p.id,
        email: p.attributes?.email ?? '',
      };
    });
    sendResponse({ success: true, people });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to fetch people.' });
  }
};

/** Create a Productive task with full browser context in the description */
export const handleCreateProductiveTask = async (
  message: CreateProductiveTaskMessage,
  sendResponse: (response: CreateProductiveTaskResponse) => void,
): Promise<void> => {
  try {
    const { projectId, taskListId, title, assigneeId } = message.payload;

    const descriptionText = buildProductiveDescription(message.payload);

    const body: Record<string, unknown> = {
      data: {
        type: 'tasks',
        attributes: {
          title: `[Visual] ${title.slice(0, 200)}`,
          description: descriptionText,
        },
        relationships: {
          project: { data: { type: 'projects', id: projectId } },
          task_list: { data: { type: 'task_lists', id: taskListId } },
          ...(assigneeId
            ? { assignee: { data: { type: 'people', id: assigneeId } } }
            : {}),
        },
      },
    };

    const res = await productiveFetch('/tasks', {
      method: 'POST',
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text();
      sendResponse({ success: false, error: `Failed to create task: ${res.status} ${text}` });
      return;
    }

    const created = (await res.json()) as {
      data?: { id: string; attributes?: { title?: string } };
    };
    const taskId = created.data?.id;
    const { productiveOrgId } = await chrome.storage.local.get('productiveOrgId');
    const taskUrl = `https://app.productive.io/${productiveOrgId as string}/tasks/${taskId}`;

    sendResponse({ success: true, taskUrl, taskId });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to create task.' });
  }
};
```

- [ ] **Step 2: Verify the file compiles**

```bash
cd /Users/tijsinternet/Developer/worktrees/visual-issue-reporter/new-integrations
pnpm type-check
```

Expected: 0 errors.

- [ ] **Step 3: Commit**

```bash
git add chrome-extension/src/background/productive.ts
git commit -m "feat(background): add Productive.io background handler with productiveFetch, description builder, and all CRUD handlers"
```

---

## Task 3: Register Handlers in Background Index

**Files:**
- Modify: `chrome-extension/src/background/index.ts`

- [ ] **Step 1: Add imports at the top of `index.ts`**

Find the line:
```typescript
import {
  handleValidateJiraLicense,
```

Add after the entire Jira import block (after `handleCreateJiraIssue,`):
```typescript
import {
  handleValidateProductiveToken,
  handleRemoveProductiveToken,
  handleCheckProductiveStatus,
  handleFetchProductiveProjects,
  handleFetchProductiveTaskLists,
  handleFetchProductivePeople,
  handleCreateProductiveTask,
} from './productive.js';
```

- [ ] **Step 2: Register handlers in the message listener**

Find the section in `chrome.runtime.onMessage.addListener` that handles Jira messages (look for `case 'CHECK_JIRA_STATUS':` or `case 'VALIDATE_JIRA_TOKEN':`). Add the Productive cases directly after the last Jira case:

```typescript
case 'VALIDATE_PRODUCTIVE_TOKEN':
  void handleValidateProductiveToken(message, sendResponse);
  return true;

case 'REMOVE_PRODUCTIVE_TOKEN':
  void handleRemoveProductiveToken(sendResponse);
  return true;

case 'CHECK_PRODUCTIVE_STATUS':
  void handleCheckProductiveStatus(sendResponse);
  return true;

case 'FETCH_PRODUCTIVE_PROJECTS':
  void handleFetchProductiveProjects(sendResponse);
  return true;

case 'FETCH_PRODUCTIVE_TASK_LISTS':
  void handleFetchProductiveTaskLists(message, sendResponse);
  return true;

case 'FETCH_PRODUCTIVE_PEOPLE':
  void handleFetchProductivePeople(message, sendResponse);
  return true;

case 'CREATE_PRODUCTIVE_TASK':
  void handleCreateProductiveTask(message, sendResponse);
  return true;
```

- [ ] **Step 3: Verify build**

```bash
pnpm type-check
```

Expected: 0 errors.

- [ ] **Step 4: Commit**

```bash
git add chrome-extension/src/background/index.ts
git commit -m "feat(background): register Productive.io message handlers in service worker"
```

---

## Task 4: Picker Components

**Files:**
- Create: `pages/side-panel/src/components/ProductiveProjectSelect.tsx`
- Create: `pages/side-panel/src/components/ProductiveTaskListSelect.tsx`

- [ ] **Step 1: Create `ProductiveProjectSelect.tsx`**

```tsx
// pages/side-panel/src/components/ProductiveProjectSelect.tsx
import SearchableSelect from './SearchableSelect';
import { useState, useEffect, useRef } from 'react';
import type { ProductiveProject } from '@extension/shared';

interface ProductiveProjectSelectProps {
  selected: string;
  onChange: (projectId: string) => void;
}

export default function ProductiveProjectSelect({ selected, onChange }: ProductiveProjectSelectProps) {
  const [projects, setProjects] = useState<ProductiveProject[]>([]);
  const [loading, setLoading] = useState(true);
  const initialSelectedRef = useRef(selected);

  useEffect(() => {
    if (selected) {
      initialSelectedRef.current = selected;
    }
  }, [selected]);

  useEffect(() => {
    // Load cached projects first
    chrome.storage.local.get('productiveProjectList', result => {
      const cached: ProductiveProject[] | undefined = result.productiveProjectList;
      if (cached && cached.length > 0) {
        setProjects(cached);
        setLoading(false);
        if (!initialSelectedRef.current && !selected) {
          onChange(cached[0].id);
        }
      }
    });

    // Fetch fresh list
    chrome.runtime
      .sendMessage({ type: 'FETCH_PRODUCTIVE_PROJECTS' })
      .then((response: { success: boolean; projects?: ProductiveProject[] }) => {
        if (response?.success && response.projects && response.projects.length > 0) {
          setProjects(response.projects);
          chrome.storage.local.set({ productiveProjectList: response.projects });
          setLoading(false);
          if (!initialSelectedRef.current && !selected) {
            onChange(response.projects[0].id);
          }
        } else {
          setLoading(false);
        }
      })
      .catch(() => {
        setLoading(false);
      });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const options = projects.map(p => ({
    value: p.id,
    label: p.name,
  }));

  return (
    <SearchableSelect
      label="Project"
      value={selected}
      onChange={onChange}
      options={options}
      placeholder="Select a project"
      loading={loading && projects.length === 0}
    />
  );
}
```

- [ ] **Step 2: Create `ProductiveTaskListSelect.tsx`**

```tsx
// pages/side-panel/src/components/ProductiveTaskListSelect.tsx
import SearchableSelect from './SearchableSelect';
import { useState, useEffect } from 'react';
import type { ProductiveTaskList } from '@extension/shared';

interface ProductiveTaskListSelectProps {
  projectId: string;
  selected: string;
  onChange: (taskListId: string) => void;
}

export default function ProductiveTaskListSelect({ projectId, selected, onChange }: ProductiveTaskListSelectProps) {
  const [taskLists, setTaskLists] = useState<ProductiveTaskList[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!projectId) {
      setTaskLists([]);
      return;
    }
    setLoading(true);
    chrome.runtime
      .sendMessage({ type: 'FETCH_PRODUCTIVE_TASK_LISTS', payload: { projectId } })
      .then((response: { success: boolean; taskLists?: ProductiveTaskList[] }) => {
        if (response?.success && response.taskLists) {
          setTaskLists(response.taskLists);
          // Auto-select first if nothing is selected
          if (!selected && response.taskLists.length > 0) {
            onChange(response.taskLists[0].id);
          }
        }
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  const options = taskLists.map(tl => ({
    value: tl.id,
    label: tl.name,
  }));

  return (
    <SearchableSelect
      label="Task List"
      value={selected}
      onChange={onChange}
      options={options}
      placeholder={projectId ? 'Select a task list' : 'Select a project first'}
      loading={loading && taskLists.length === 0}
    />
  );
}
```

- [ ] **Step 3: Verify types**

```bash
pnpm type-check
```

Expected: 0 errors.

- [ ] **Step 4: Commit**

```bash
git add pages/side-panel/src/components/ProductiveProjectSelect.tsx pages/side-panel/src/components/ProductiveTaskListSelect.tsx
git commit -m "feat(side-panel): add ProductiveProjectSelect and ProductiveTaskListSelect picker components"
```

---

## Task 5: Add Productive Tab to PlatformTabs

**Files:**
- Modify: `pages/side-panel/src/components/PlatformTabs.tsx`

- [ ] **Step 1: Add the Productive icon SVG and extend the Platform type**

The file currently exports `export type Platform = 'github' | 'jira';` at the bottom and has a `tabs` array. Make the following changes:

Add after the `JiraIcon` component:

```tsx
const ProductiveIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm0 2.5a7.5 7.5 0 110 15 7.5 7.5 0 010-15zm0 2.5a5 5 0 100 10A5 5 0 0012 7zm0 2a3 3 0 110 6 3 3 0 010-6z" />
  </svg>
);
```

- [ ] **Step 2: Update the `Platform` type**

Change:
```typescript
export type Platform = 'github' | 'jira';
```
to:
```typescript
export type Platform = 'github' | 'jira' | 'productive';
```

- [ ] **Step 3: Update the `PlatformTabsProps` interface**

Change the interface from:
```typescript
interface PlatformTabsProps {
  githubSelected: boolean;
  jiraSelected: boolean;
  onToggleGithub: () => void;
  onToggleJira: () => void;
  githubConnected: boolean;
  jiraConnected: boolean;
}
```
to:
```typescript
interface PlatformTabsProps {
  githubSelected: boolean;
  jiraSelected: boolean;
  productiveSelected: boolean;
  onToggleGithub: () => void;
  onToggleJira: () => void;
  onToggleProductive: () => void;
  githubConnected: boolean;
  jiraConnected: boolean;
  productiveConnected: boolean;
}
```

- [ ] **Step 4: Update the `tabs` array and component body**

Replace the `tabs` array definition with:
```typescript
const tabs: {
  platform: Platform;
  label: string;
  Icon: () => JSX.Element;
  selectedKey: 'githubSelected' | 'jiraSelected' | 'productiveSelected';
  connectedKey: 'githubConnected' | 'jiraConnected' | 'productiveConnected';
  toggleKey: 'onToggleGithub' | 'onToggleJira' | 'onToggleProductive';
}[] = [
  {
    platform: 'github',
    label: 'GitHub',
    Icon: GitHubIcon,
    selectedKey: 'githubSelected',
    connectedKey: 'githubConnected',
    toggleKey: 'onToggleGithub',
  },
  {
    platform: 'jira',
    label: 'Jira',
    Icon: JiraIcon,
    selectedKey: 'jiraSelected',
    connectedKey: 'jiraConnected',
    toggleKey: 'onToggleJira',
  },
  {
    platform: 'productive',
    label: 'Productive',
    Icon: ProductiveIcon,
    selectedKey: 'productiveSelected',
    connectedKey: 'productiveConnected',
    toggleKey: 'onToggleProductive',
  },
];
```

Update the destructured props in the component function:
```typescript
const PlatformTabs = ({
  githubSelected,
  jiraSelected,
  productiveSelected,
  onToggleGithub,
  onToggleJira,
  onToggleProductive,
  githubConnected,
  jiraConnected,
  productiveConnected,
}: PlatformTabsProps) => {
  const state = {
    githubSelected,
    jiraSelected,
    productiveSelected,
    githubConnected,
    jiraConnected,
    productiveConnected,
    onToggleGithub,
    onToggleJira,
    onToggleProductive,
  };
```

- [ ] **Step 5: Verify types**

```bash
pnpm type-check
```

TypeScript will show errors in `CreateIssueView` because it passes `PlatformTabs` without the new props — that's expected and will be fixed in Task 6.

- [ ] **Step 6: Commit**

```bash
git add pages/side-panel/src/components/PlatformTabs.tsx
git commit -m "feat(side-panel): add Productive tab to PlatformTabs with icon and type extension"
```

---

## Task 6: Wire Productive into CreateIssueView

**Files:**
- Modify: `pages/side-panel/src/views/CreateIssueView.tsx`

- [ ] **Step 1: Add imports**

At the top of `CreateIssueView.tsx`, add:
```typescript
import ProductiveProjectSelect from '../components/ProductiveProjectSelect';
import ProductiveTaskListSelect from '../components/ProductiveTaskListSelect';
```

- [ ] **Step 2: Extend `CreateIssueViewProps`**

Change:
```typescript
interface CreateIssueViewProps {
  ...
  githubConnected?: boolean;
  jiraConnected?: boolean;
}
```
to:
```typescript
interface CreateIssueViewProps {
  ...
  githubConnected?: boolean;
  jiraConnected?: boolean;
  productiveConnected?: boolean;
}
```

- [ ] **Step 3: Add Productive state variables**

After the line `const [jiraPriorities, setJiraPriorities] = ...`, add:
```typescript
// Productive state
const [productiveSelected, setProductiveSelected] = useState(!!productiveConnected);
const [selectedProductiveProject, setSelectedProductiveProject] = useState('');
const [selectedProductiveTaskList, setSelectedProductiveTaskList] = useState('');
const [productivePeople, setProductivePeople] = useState<Array<{ id: string; displayName: string }>>([]);
const [selectedProductiveAssignee, setSelectedProductiveAssignee] = useState('');
```

- [ ] **Step 4: Restore Productive defaults on mount**

After the `useEffect` that loads Jira defaults (around line 134–139), add:
```typescript
// Load Productive defaults on mount
useEffect(() => {
  chrome.storage.local.get(['selectedProductiveProject', 'selectedProductiveTaskList'], result => {
    if (result.selectedProductiveProject) setSelectedProductiveProject(result.selectedProductiveProject as string);
    if (result.selectedProductiveTaskList) setSelectedProductiveTaskList(result.selectedProductiveTaskList as string);
  });
}, []);
```

- [ ] **Step 5: Fetch Productive people when project changes**

After the Jira assignees effect (around line 157–167), add:
```typescript
// Fetch Productive people when project changes
useEffect(() => {
  if (!selectedProductiveProject) return;
  chrome.runtime.sendMessage(
    { type: 'FETCH_PRODUCTIVE_PEOPLE', payload: { projectId: selectedProductiveProject } },
    (res: { success?: boolean; people?: Array<{ id: string; displayName: string }> } | undefined) => {
      if (res?.success && res.people) {
        setProductivePeople(res.people);
      }
    },
  );
}, [selectedProductiveProject]);
```

- [ ] **Step 6: Persist Productive project/task-list selections**

After the Jira project persistence (find where `selectedJiraProject` is saved to storage, typically in `onChange` of JiraProjectSelect), add equivalent persistence. Find the `handleSubmit` guard section and update the guard:

Change:
```typescript
if (githubSelected && !selectedRepo) return;
if (jiraSelected && !selectedJiraProject) return;
if (!githubSelected && !jiraSelected) return;
```
to:
```typescript
if (githubSelected && !selectedRepo) return;
if (jiraSelected && !selectedJiraProject) return;
if (productiveSelected && (!selectedProductiveProject || !selectedProductiveTaskList)) return;
if (!githubSelected && !jiraSelected && !productiveSelected) return;
```

- [ ] **Step 7: Add Productive submit block**

In `handleSubmit`, after the `if (jiraSelected) { ... }` block that ends with `promises.push(jiraPromise);`, add:

```typescript
if (productiveSelected) {
  const productivePromise = (async () => {
    const response = (await chrome.runtime.sendMessage({
      type: 'CREATE_PRODUCTIVE_TASK',
      payload: {
        projectId: selectedProductiveProject,
        taskListId: selectedProductiveTaskList,
        title: jiraTitle || description.slice(0, 80),
        description,
        assigneeId: selectedProductiveAssignee || undefined,
        pageUrl: data.pageUrl,
        viewportWidth: data.viewportWidth,
        viewportHeight: data.viewportHeight,
        region: data.region,
        htmlSnippet: data.htmlSnippet,
        browserMetadata: liveBrowserMetadata ?? undefined,
        videoUrl: recordingData?.videoUrl,
        videoDurationMs: recordingData?.durationMs,
      },
    })) as { success: boolean; taskUrl?: string; taskId?: string; error?: string };

    return {
      platform: 'productive' as const,
      success: !!response?.success,
      url: response?.taskUrl,
      error: response?.error,
    };
  })();
  promises.push(productivePromise);
}
```

- [ ] **Step 8: Update the error message for Productive in the results loop**

Find the line:
```typescript
errors.push(r.error || `Failed to create ${r.platform === 'jira' ? 'JIRA ticket' : 'GitHub issue'}`);
```

Replace with:
```typescript
const platformLabel =
  r.platform === 'jira' ? 'JIRA ticket' : r.platform === 'productive' ? 'Productive task' : 'GitHub issue';
errors.push(r.error || `Failed to create ${platformLabel}`);
```

- [ ] **Step 9: Pass new props to PlatformTabs**

Find the `<PlatformTabs` usage in the JSX and add the three new props:
```tsx
<PlatformTabs
  githubSelected={githubSelected}
  jiraSelected={jiraSelected}
  productiveSelected={productiveSelected}
  onToggleGithub={() => setGithubSelected(v => !v)}
  onToggleJira={() => setJiraSelected(v => !v)}
  onToggleProductive={() => setProductiveSelected(v => !v)}
  githubConnected={!!githubConnected}
  jiraConnected={!!jiraConnected}
  productiveConnected={!!productiveConnected}
/>
```

- [ ] **Step 10: Add Productive form section in the JSX**

Find the Jira form section (look for `{jiraSelected && (` in the JSX render). Add a Productive section directly after it:

```tsx
{productiveSelected && (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
    <ProductiveProjectSelect
      selected={selectedProductiveProject}
      onChange={id => {
        setSelectedProductiveProject(id);
        setSelectedProductiveTaskList('');
        chrome.storage.local.set({ selectedProductiveProject: id });
      }}
    />
    <ProductiveTaskListSelect
      projectId={selectedProductiveProject}
      selected={selectedProductiveTaskList}
      onChange={id => {
        setSelectedProductiveTaskList(id);
        chrome.storage.local.set({ selectedProductiveTaskList: id });
      }}
    />
    {productivePeople.length > 0 && (
      <AssigneeSelect
        assignees={productivePeople.map(p => ({ login: p.id, avatar_url: '' }))}
        selected={selectedProductiveAssignee}
        onChange={setSelectedProductiveAssignee}
        renderLabel={(a) => productivePeople.find(p => p.id === a.login)?.displayName ?? a.login}
      />
    )}
  </div>
)}
```

Note: If `AssigneeSelect` expects GitHub-style `{ login, avatar_url }` shape and doesn't accept a `renderLabel` prop, use a simple `<SearchableSelect>` directly instead:

```tsx
{productivePeople.length > 0 && (
  <SearchableSelect
    label="Assignee"
    value={selectedProductiveAssignee}
    onChange={setSelectedProductiveAssignee}
    options={[
      { value: '', label: 'No assignee' },
      ...productivePeople.map(p => ({ value: p.id, label: p.displayName })),
    ]}
    placeholder="Select assignee"
  />
)}
```

- [ ] **Step 11: Verify types**

```bash
pnpm type-check
```

Expected: 0 errors.

- [ ] **Step 12: Commit**

```bash
git add pages/side-panel/src/views/CreateIssueView.tsx
git commit -m "feat(side-panel): wire Productive.io into CreateIssueView — state, effects, submit, form section"
```

---

## Task 7: Add productiveConnected to SidePanel

**Files:**
- Modify: `pages/side-panel/src/SidePanel.tsx`

- [ ] **Step 1: Add state**

After `const [jiraConnected, setJiraConnected] = useState(false);`, add:
```typescript
const [productiveConnected, setProductiveConnected] = useState(false);
```

- [ ] **Step 2: Add status check**

In the two `useEffect` blocks that call `CHECK_JIRA_STATUS` (around lines 33–48), add to each:
```typescript
chrome.runtime.sendMessage({ type: 'CHECK_PRODUCTIVE_STATUS' }, (res: { connected: boolean } | undefined) => {
  if (res) setProductiveConnected(res.connected);
});
```

- [ ] **Step 3: Pass prop to CreateIssueView**

Find `<CreateIssueView` in the JSX and add:
```tsx
productiveConnected={productiveConnected}
```

- [ ] **Step 4: Update the "not connected" empty state guard**

Find:
```typescript
{view === 'home' && !githubConnected && !jiraConnected ? (
```
Change to:
```typescript
{view === 'home' && !githubConnected && !jiraConnected && !productiveConnected ? (
```

- [ ] **Step 5: Verify**

```bash
pnpm type-check
```

Expected: 0 errors.

- [ ] **Step 6: Commit**

```bash
git add pages/side-panel/src/SidePanel.tsx
git commit -m "feat(side-panel): add productiveConnected state and propagate to CreateIssueView"
```

---

## Task 8: Productive Connection Card in OptionsApp

**Files:**
- Modify: `pages/options/src/OptionsApp.tsx`

- [ ] **Step 1: Add Productive state variables**

Find the `const [githubConnected, setGithubConnected] = useState(false);` declaration area. Add:
```typescript
const [productiveConnected, setProductiveConnected] = useState(false);
const [productiveUser, setProductiveUser] = useState('');
const [productiveApiToken, setProductiveApiToken] = useState('');
const [productiveOrgId, setProductiveOrgId] = useState('');
const [productiveExpanded, setProductiveExpanded] = useState(false);
const [productiveTokenStatus, setProductiveTokenStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
const [productiveTokenError, setProductiveTokenError] = useState('');
```

- [ ] **Step 2: Load Productive settings in the storage `useEffect`**

In the `chrome.storage.local.get([...])` call, add to the key list:
```typescript
'productiveApiToken',
'productiveOrgId',
'productiveUser',
```

In the callback, after the Jira loading block, add:
```typescript
if (result.productiveApiToken) {
  setProductiveConnected(true);
  setProductiveUser((result.productiveUser as string) || '');
}
```

- [ ] **Step 3: Add a section ref**

After `const jiraRef = useRef<HTMLElement>(null);`, add:
```typescript
const productiveRef = useRef<HTMLElement>(null);
```

- [ ] **Step 4: Add connect handler**

After the Jira disconnect handler, add:
```typescript
const handleProductiveConnect = async () => {
  if (!productiveApiToken.trim() || !productiveOrgId.trim()) return;
  setProductiveTokenStatus('loading');
  setProductiveTokenError('');
  const res = (await chrome.runtime.sendMessage({
    type: 'VALIDATE_PRODUCTIVE_TOKEN',
    payload: { apiToken: productiveApiToken.trim(), orgId: productiveOrgId.trim() },
  })) as { success: boolean; displayName?: string; error?: string };

  if (res?.success) {
    setProductiveConnected(true);
    setProductiveUser(res.displayName ?? '');
    setProductiveExpanded(false);
    setProductiveTokenStatus('success');
  } else {
    setProductiveTokenStatus('error');
    setProductiveTokenError(res?.error ?? 'Invalid credentials');
  }
};

const handleProductiveDisconnect = async () => {
  await chrome.runtime.sendMessage({ type: 'REMOVE_PRODUCTIVE_TOKEN' });
  setProductiveConnected(false);
  setProductiveUser('');
  setProductiveApiToken('');
  setProductiveOrgId('');
  setProductiveTokenStatus('idle');
  setProductiveTokenError('');
};
```

- [ ] **Step 5: Add the ConnectionCard JSX**

Find the closing `</section>` of the Jira section and add a new Productive section directly after it (follow the same structure as the Jira section). You'll need a `ProductiveIcon` SVG inline — use the same one from `PlatformTabs.tsx`.

The card form (inside `ConnectionCard` children):
```tsx
<section ref={productiveRef}>
  <ConnectionCard
    name="Productive.io"
    description="File tasks directly in your Productive workspace"
    icon={<ProductiveIcon />}
    connected={productiveConnected}
    connectedUser={productiveUser || undefined}
    expanded={productiveExpanded}
    onToggleExpand={() => setProductiveExpanded(v => !v)}
    onDisconnect={handleProductiveDisconnect}>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div>
        <label style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
          API Token
        </label>
        <input
          type="password"
          value={productiveApiToken}
          onChange={e => setProductiveApiToken(e.target.value)}
          placeholder="your-productive-api-token"
          style={{
            width: '100%',
            padding: '8px 10px',
            borderRadius: 6,
            border: '1px solid var(--border-default)',
            background: 'var(--bg-primary)',
            color: 'var(--text-primary)',
            fontSize: 12,
            fontFamily: 'monospace',
            boxSizing: 'border-box',
          }}
        />
      </div>
      <div>
        <label style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
          Organization ID
        </label>
        <input
          type="text"
          value={productiveOrgId}
          onChange={e => setProductiveOrgId(e.target.value)}
          placeholder="12345"
          style={{
            width: '100%',
            padding: '8px 10px',
            borderRadius: 6,
            border: '1px solid var(--border-default)',
            background: 'var(--bg-primary)',
            color: 'var(--text-primary)',
            fontSize: 12,
            fontFamily: 'monospace',
            boxSizing: 'border-box',
          }}
        />
        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>
          Found in your Productive URL: app.productive.io/<strong>12345</strong>/...
        </div>
      </div>
      {productiveTokenError && (
        <div style={{ fontSize: 11, color: 'var(--status-error)' }}>{productiveTokenError}</div>
      )}
      <button
        onClick={handleProductiveConnect}
        disabled={productiveTokenStatus === 'loading' || !productiveApiToken.trim() || !productiveOrgId.trim()}
        style={{
          padding: '8px 16px',
          borderRadius: 6,
          border: 'none',
          background: 'var(--accent-primary)',
          color: '#fff',
          fontSize: 13,
          fontWeight: 600,
          cursor: productiveTokenStatus === 'loading' ? 'wait' : 'pointer',
          opacity: !productiveApiToken.trim() || !productiveOrgId.trim() ? 0.5 : 1,
          fontFamily: 'var(--font-body)',
        }}>
        {productiveTokenStatus === 'loading' ? 'Connecting…' : 'Connect'}
      </button>
    </div>
  </ConnectionCard>
</section>
```

- [ ] **Step 6: Verify types and lint**

```bash
pnpm type-check && pnpm lint
```

Expected: 0 errors.

- [ ] **Step 7: Final build check**

```bash
pnpm build
```

Expected: build succeeds.

- [ ] **Step 8: Commit**

```bash
git add pages/options/src/OptionsApp.tsx
git commit -m "feat(options): add Productive.io connection card with API token and org ID entry"
```

---

## Post-implementation Checklist

- [ ] Load `dist/` as unpacked extension in `chrome://extensions` → open the side panel
- [ ] Go to the extension options page → Productive section appears
- [ ] Enter a valid API token + org ID → "Connected as [name]" shows
- [ ] Open a new tab, activate the side panel → Productive tab is visible and enabled
- [ ] Select a project → task list auto-populates
- [ ] Capture a screenshot, fill description, submit → task appears in Productive with correct context
- [ ] Video URL (if recording was made and uploaded) appears in task description
- [ ] Disconnect from Productive → tab greys out, storage keys cleared

---

## Known Limitations (v1)

- **No screenshot attachment** — Productive's API v2 does not have a file-attachment endpoint. Screenshots are captured locally but not uploaded. The task description contains all other context (URL, environment, HTML snippet, console errors, video link if applicable).
- **No Productive tab in onboarding** — the onboarding wizard (`pages/onboarding/`) only covers GitHub and Jira; Productive setup goes through the options page.
