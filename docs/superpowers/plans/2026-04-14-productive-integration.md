# Productive.io Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Productive.io as a third issue-reporting platform alongside GitHub and Jira — letting users file annotated visual bugs as Productive tasks with full browser context.

**Architecture:** Mirrors the Jira integration exactly — shared types file, background handler with a `productiveFetch` helper, two side-panel picker components, a `ConnectorRow` + `connector-fields-group` block in `CreateIssueView` (NOT PlatformTabs — that component is unused), `recheckConnections` extension in `SidePanel`, and a dedicated `ProductiveCard.tsx` in the options page. Productive uses JSON:API v2 (`https://api.productive.io/api/v2/`) with `X-Auth-Token` + `X-Organization-Id` headers. No OAuth, no screenshot attachments — all context goes into the task description as markdown.

**Tech Stack:** TypeScript, React 18, Chrome MV3 service worker, `chrome.storage.local`, Productive REST API v2

---

## File Map

| Action | Path |
|--------|------|
| Create | `packages/shared/lib/productive-types.ts` |
| Modify | `packages/shared/index.mts` |
| Modify | `packages/shared/lib/messages.ts` |
| Create | `chrome-extension/src/background/productive.ts` |
| Modify | `chrome-extension/src/background/index.ts` |
| Create | `pages/side-panel/src/components/ProductiveProjectSelect.tsx` |
| Create | `pages/side-panel/src/components/ProductiveTaskListSelect.tsx` |
| Modify | `pages/side-panel/src/views/CreateIssueView.tsx` |
| Modify | `pages/side-panel/src/SidePanel.tsx` |
| Create | `pages/options/src/cards/ProductiveCard.tsx` |
| Modify | `pages/options/src/OptionsApp.tsx` |

---

## Task 1: Shared Types

**Files:**
- Create: `packages/shared/lib/productive-types.ts`
- Modify: `packages/shared/index.mts`
- Modify: `packages/shared/lib/messages.ts`

- [ ] **Step 1: Create `packages/shared/lib/productive-types.ts`**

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

- [ ] **Step 2: Export from shared barrel**

In `packages/shared/index.mts`, add after the existing jira-types export:

```typescript
export * from './lib/utils/index.js';
export * from './lib/messages.js';
export * from './lib/jira-types.js';
export * from './lib/productive-types.js';
```

- [ ] **Step 3: Add to `ExtensionMessage` union in `packages/shared/lib/messages.ts`**

At the top of `messages.ts` (after the existing JiraMessage import on line 1), add:

```typescript
import type { JiraMessage } from './jira-types.js';
import type { ProductiveMessage } from './productive-types.js';
```

Find the `ExtensionMessage` type (currently ends with `| JiraMessage;`). Replace it so it ends with:

```typescript
  | JiraMessage
  | ProductiveMessage;
```

- [ ] **Step 4: Verify types compile**

```bash
cd /Users/tijsinternet/Developer/studionope/visual-issue-reporter
pnpm type-check
```

Expected: 0 errors (pre-existing content-script warnings are OK).

- [ ] **Step 5: Commit**

```bash
git add packages/shared/lib/productive-types.ts packages/shared/index.mts packages/shared/lib/messages.ts
git commit -m "feat(types): add Productive.io shared types and extend ExtensionMessage union"
```

---

## Task 2: Background Handler

**Files:**
- Create: `chrome-extension/src/background/productive.ts`

- [ ] **Step 1: Create the handler file**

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
} from '@extension/shared';

// ---------------------------------------------------------------------------
// productiveFetch helper
// ---------------------------------------------------------------------------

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
  lines.push(`| Page | [${pageUrl}](${pageUrl}) |`);
  lines.push(`| Viewport | ${viewportWidth} × ${viewportHeight} |`);
  if (region) {
    lines.push(
      `| Region | x:${Math.round(region.x)}, y:${Math.round(region.y)}, ${Math.round(region.width)}×${Math.round(region.height)} |`,
    );
  }
  lines.push('');

  if (browserMetadata) {
    const meta: BrowserMetadata = browserMetadata;
    lines.push('## Environment');
    lines.push(`| Browser | ${meta.browser.name} ${meta.browser.version} |`);
    lines.push(`| OS | ${meta.os.name} ${meta.os.version} |`);
    lines.push(
      `| Screen | ${meta.device.screenWidth}×${meta.device.screenHeight} @${meta.device.pixelRatio}x |`,
    );
    lines.push(`| Color Scheme | ${meta.device.colorScheme} |`);
    lines.push('');

    if (meta.shopify) {
      const sh = meta.shopify;
      lines.push('## Shopify Context');
      lines.push(`| Store | ${sh.storeName} (${sh.storeHandle}) |`);
      lines.push(`| Environment | ${sh.environment} |`);
      if (sh.themeName) lines.push(`| Theme | ${sh.themeName} |`);
      if (sh.template) lines.push(`| Template | ${sh.template} |`);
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
  lines.push('*Reported via [Visual Issue Reporter](https://visual-issue-reporter.studionope.nl)*');

  return lines.join('\n');
};

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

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
      sendResponse({ success: false, error: `Invalid credentials (${res.status})` });
      return;
    }
    const data = (await res.json()) as {
      data?: { attributes?: { first_name?: string; last_name?: string; email?: string } };
    };
    const attrs = data?.data?.attributes;
    const displayName =
      attrs?.first_name && attrs?.last_name
        ? `${attrs.first_name} ${attrs.last_name}`
        : (attrs?.email ?? 'Productive User');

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

export const handleRemoveProductiveToken = async (
  sendResponse: (response: { success: boolean }) => void,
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
  sendResponse({ connected: true, displayName: (productiveUser as string) || undefined });
};

export const handleFetchProductiveProjects = async (
  sendResponse: (response: FetchProductiveProjectsResponse) => void,
): Promise<void> => {
  try {
    const res = await productiveFetch('/projects?filter[status]=1&page[size]=200&sort=name');
    if (!res.ok) {
      sendResponse({ success: false, error: `Failed to fetch projects: ${res.status}` });
      return;
    }
    const data = (await res.json()) as { data?: Array<{ id: string; attributes?: { name?: string } }> };
    const projects = (data.data ?? []).map(p => ({ id: p.id, name: p.attributes?.name ?? p.id }));
    sendResponse({ success: true, projects });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to fetch projects.' });
  }
};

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
      sendResponse({ success: false, error: `Failed to fetch task lists: ${res.status}` });
      return;
    }
    const data = (await res.json()) as { data?: Array<{ id: string; attributes?: { name?: string } }> };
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
      sendResponse({ success: false, error: `Failed to fetch people: ${res.status}` });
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
        displayName: `${fn} ${ln}`.trim() || (p.attributes?.email ?? p.id),
        email: p.attributes?.email ?? '',
      };
    });
    sendResponse({ success: true, people });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to fetch people.' });
  }
};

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
          ...(assigneeId ? { assignee: { data: { type: 'people', id: assigneeId } } } : {}),
        },
      },
    };

    const res = await productiveFetch('/tasks', { method: 'POST', body: JSON.stringify(body) });
    if (!res.ok) {
      const text = await res.text();
      sendResponse({ success: false, error: `Failed to create task: ${res.status} ${text}` });
      return;
    }

    const created = (await res.json()) as { data?: { id: string } };
    const taskId = created.data?.id;
    const { productiveOrgId } = await chrome.storage.local.get('productiveOrgId');
    const taskUrl = `https://app.productive.io/${productiveOrgId as string}/tasks/${taskId}`;

    sendResponse({ success: true, taskUrl, taskId });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to create task.' });
  }
};
```

- [ ] **Step 2: Verify compile**

```bash
pnpm type-check
```

Expected: 0 errors.

- [ ] **Step 3: Commit**

```bash
git add chrome-extension/src/background/productive.ts
git commit -m "feat(background): add Productive.io handler — productiveFetch, description builder, all CRUD handlers"
```

---

## Task 3: Register Handlers in Background Index

**Files:**
- Modify: `chrome-extension/src/background/index.ts`

- [ ] **Step 1: Add imports at the top of `index.ts`**

Find the Jira import block (lines 2–14):
```typescript
import {
  handleValidateJiraLicense,
  ...
  handleCreateJiraIssue,
} from './jira.js';
```

Add after it:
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

Find the last Jira handler registration in the `chrome.runtime.onMessage.addListener` callback. It will look like:

```typescript
    if (message.type === 'CREATE_JIRA_ISSUE') {
      handleCreateJiraIssue(message as ..., sendResponse);
      return true;
    }
```

Directly after that block, add:

```typescript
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
      void handleCreateProductiveTask(
        message as { type: 'CREATE_PRODUCTIVE_TASK'; payload: Record<string, unknown> } & import('./productive.js').Parameters<typeof handleCreateProductiveTask>[0],
        sendResponse,
      );
      return true;
    }
```

Note: The `CREATE_PRODUCTIVE_TASK` cast may need adjusting depending on how TypeScript resolves the union. A simpler cast if the above is rejected:

```typescript
    if (message.type === 'CREATE_PRODUCTIVE_TASK') {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      void handleCreateProductiveTask(message as any, sendResponse);
      return true;
    }
```

- [ ] **Step 3: Verify build**

```bash
pnpm build
```

Expected: 16/16 successful.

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
  const calledOnChange = useRef(false);

  useEffect(() => {
    // Load cached projects first for instant render
    chrome.storage.local.get('productiveProjectList', result => {
      const cached = result.productiveProjectList as ProductiveProject[] | undefined;
      if (cached && cached.length > 0) {
        setProjects(cached);
        setLoading(false);
      }
    });

    // Fetch fresh list from background
    chrome.runtime
      .sendMessage({ type: 'FETCH_PRODUCTIVE_PROJECTS' })
      .then((response: { success: boolean; projects?: ProductiveProject[] }) => {
        if (response?.success && response.projects && response.projects.length > 0) {
          setProjects(response.projects);
          chrome.storage.local.set({ productiveProjectList: response.projects });
          // Auto-select first project if nothing selected yet
          if (!selected && !calledOnChange.current) {
            calledOnChange.current = true;
            onChange(response.projects[0].id);
          }
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <SearchableSelect
      label="Project"
      value={selected}
      onChange={onChange}
      options={projects.map(p => ({ value: p.id, label: p.name }))}
      placeholder="Select project..."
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
    setTaskLists([]);
    chrome.runtime
      .sendMessage({ type: 'FETCH_PRODUCTIVE_TASK_LISTS', payload: { projectId } })
      .then((response: { success: boolean; taskLists?: ProductiveTaskList[] }) => {
        if (response?.success && response.taskLists) {
          setTaskLists(response.taskLists);
          // Auto-select first task list if nothing selected
          if (!selected && response.taskLists.length > 0) {
            onChange(response.taskLists[0].id);
          }
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <SearchableSelect
      label="Task List"
      value={selected}
      onChange={onChange}
      options={taskLists.map(tl => ({ value: tl.id, label: tl.name }))}
      placeholder={projectId ? 'Select task list...' : 'Select a project first'}
      loading={loading}
      disabled={!projectId}
    />
  );
}
```

- [ ] **Step 3: Verify types**

```bash
cd pages/side-panel && pnpm type-check
```

Expected: 0 errors.

- [ ] **Step 4: Commit**

```bash
git add pages/side-panel/src/components/ProductiveProjectSelect.tsx \
        pages/side-panel/src/components/ProductiveTaskListSelect.tsx
git commit -m "feat(side-panel): add ProductiveProjectSelect and ProductiveTaskListSelect picker components"
```

---

## Task 5: Wire Productive into CreateIssueView

**Files:**
- Modify: `pages/side-panel/src/views/CreateIssueView.tsx`

- [ ] **Step 1: Add imports**

At the top of `CreateIssueView.tsx`, alongside the other component imports, add:
```typescript
import ProductiveProjectSelect from '../components/ProductiveProjectSelect';
import ProductiveTaskListSelect from '../components/ProductiveTaskListSelect';
```

- [ ] **Step 2: Extend `CreateIssueViewProps`**

Find:
```typescript
  githubConnected?: boolean;
  jiraConnected?: boolean;
```

Add after:
```typescript
  productiveConnected?: boolean;
```

- [ ] **Step 3: Destructure the new prop**

Find the function signature:
```typescript
export default function CreateIssueView({
  ...
  githubConnected,
  jiraConnected,
}: CreateIssueViewProps) {
```

Add `productiveConnected` to the destructured list.

- [ ] **Step 4: Add Productive state variables**

Find the block of `useState` declarations (around where `const [jiraDomain, setJiraDomain]` is declared). Add after the Jira state block:

```typescript
  // Productive state
  const [selectedProductiveProject, setSelectedProductiveProject] = useState('');
  const [selectedProductiveTaskList, setSelectedProductiveTaskList] = useState('');
  const [productivePeople, setProductivePeople] = useState<Array<{ id: string; displayName: string }>>([]);
  const [selectedProductiveAssignee, setSelectedProductiveAssignee] = useState('');
  const [productiveDisplayName, setProductiveDisplayName] = useState('');
```

- [ ] **Step 5: Add computed `productiveSelected`**

Find:
```typescript
  const githubSelected = !!githubConnected;
  const jiraSelected = !!jiraConnected;
```

Add after:
```typescript
  const productiveSelected = !!productiveConnected;
```

- [ ] **Step 6: Load Productive defaults and display name on mount**

Find the `useEffect` that loads Jira defaults (contains `chrome.storage.local.get(['selectedJiraProject']`). Add a similar effect after it:

```typescript
  // Load Productive defaults on mount
  useEffect(() => {
    chrome.storage.local.get(['selectedProductiveProject', 'selectedProductiveTaskList', 'productiveUser'], result => {
      if (result.selectedProductiveProject) setSelectedProductiveProject(result.selectedProductiveProject as string);
      if (result.selectedProductiveTaskList) setSelectedProductiveTaskList(result.selectedProductiveTaskList as string);
      if (result.productiveUser) setProductiveDisplayName(result.productiveUser as string);
    });
  }, []);
```

- [ ] **Step 7: Fetch Productive people when project changes**

Find the `useEffect` that fetches Jira assignees (contains `FETCH_JIRA_ASSIGNEES`). Add a similar effect after it:

```typescript
  // Fetch Productive people when project changes
  useEffect(() => {
    if (!selectedProductiveProject) return;
    chrome.runtime.sendMessage(
      { type: 'FETCH_PRODUCTIVE_PEOPLE', payload: { projectId: selectedProductiveProject } },
      (res: { success?: boolean; people?: Array<{ id: string; displayName: string }> } | undefined) => {
        if (res?.success && res.people) setProductivePeople(res.people);
      },
    );
  }, [selectedProductiveProject]);
```

- [ ] **Step 8: Update `handleSubmit` guards and promise type**

Find:
```typescript
    if (githubSelected && !selectedRepo) return;
    if (jiraSelected && !selectedJiraProject) return;
    if (!githubSelected && !jiraSelected) return;
```

Replace with:
```typescript
    if (githubSelected && !selectedRepo) return;
    if (jiraSelected && !selectedJiraProject) return;
    if (productiveSelected && (!selectedProductiveProject || !selectedProductiveTaskList)) return;
    if (!githubSelected && !jiraSelected && !productiveSelected) return;
```

Find the `promises` array type declaration:
```typescript
      const promises: Promise<{
        platform: 'github' | 'jira';
```

Update to:
```typescript
      const promises: Promise<{
        platform: 'github' | 'jira' | 'productive';
```

- [ ] **Step 9: Add Productive submit block in `handleSubmit`**

Find the `if (jiraSelected) { ... promises.push(jiraPromise); }` block. Add after it:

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

- [ ] **Step 10: Update error message for Productive**

Find:
```typescript
errors.push(r.error || `Failed to create ${r.platform === 'jira' ? 'JIRA ticket' : 'GitHub issue'}`);
```

Replace with:
```typescript
const platformLabel =
  r.platform === 'jira' ? 'JIRA ticket' :
  r.platform === 'productive' ? 'Productive task' :
  'GitHub issue';
errors.push(r.error || `Failed to create ${platformLabel}`);
```

- [ ] **Step 11: Add Productive to `handleSubmit` dependency array**

Find the `useCallback` dependency array for `handleSubmit`. Add `productiveSelected`, `selectedProductiveProject`, `selectedProductiveTaskList`, `selectedProductiveAssignee` to the array.

- [ ] **Step 12: Add submit-disabled guard**

Find the submit button disabled condition (contains `isSubmitDisabled`). It likely checks `!githubSelected && !jiraSelected`. Update it to also allow Productive:

Find:
```typescript
  const isSubmitDisabled = ...
```

Ensure the guard includes Productive in the "has platform" check. The exact form depends on the current code — find `!githubSelected && !jiraSelected` and add `&& !productiveSelected`.

- [ ] **Step 13: Add Productive ConnectorRow and fields group in the JSX**

Find the Jira `ConnectorRow` + `{jiraConnected ? (...) : null}` block. Add a Productive block directly after it, following the exact same pattern:

```tsx
          {/* Productive row */}
          <ConnectorRow
            name="Productive"
            dotTone={productiveConnected ? 'green' : 'red'}
            statusTone={productiveConnected ? 'secondary' : 'tertiary'}
            chevronDirection="right"
            showChevron={!productiveConnected}
            interactive={!productiveConnected}
            borderTop
            borderBottom={productiveConnected}
            status={
              productiveConnected
                ? (productiveDisplayName || 'Connected')
                : 'Setup'
            }
            onClick={() => {
              if (!productiveConnected) openOptionsSection('productive');
            }}
          />

          {productiveConnected ? (
            <div className="connector-fields-group">
              {/* Project + Task List */}
              <div className="create-issue-row create-issue-row--two-col">
                <div className="create-issue-col create-issue-col--grow">
                  <ProductiveProjectSelect
                    selected={selectedProductiveProject}
                    onChange={id => {
                      setSelectedProductiveProject(id);
                      setSelectedProductiveTaskList('');
                      setSelectedProductiveAssignee('');
                      chrome.storage.local.set({ selectedProductiveProject: id });
                    }}
                  />
                </div>
                <div className="create-issue-col create-issue-col--grow">
                  <ProductiveTaskListSelect
                    projectId={selectedProductiveProject}
                    selected={selectedProductiveTaskList}
                    onChange={id => {
                      setSelectedProductiveTaskList(id);
                      chrome.storage.local.set({ selectedProductiveTaskList: id });
                    }}
                  />
                </div>
              </div>

              {/* Assignee (only when people loaded) */}
              {productivePeople.length > 0 && (
                <SearchableSelect
                  label="Assignee"
                  value={selectedProductiveAssignee}
                  onChange={setSelectedProductiveAssignee}
                  options={[
                    { value: '', label: 'No assignee' },
                    ...productivePeople.map(p => ({ value: p.id, label: p.displayName })),
                  ]}
                  placeholder="Select assignee..."
                />
              )}
            </div>
          ) : null}
```

- [ ] **Step 14: Check `openOptionsSection` accepts `'productive'`**

Find the `openOptionsSection` function (sends `OPEN_OPTIONS_PAGE`). Its `section` parameter type may be `'github' | 'jira'`. Update to include `'productive'`:

```typescript
  const openOptionsSection = useCallback((section: 'github' | 'jira' | 'productive') => {
```

- [ ] **Step 15: Verify build**

```bash
pnpm build
```

Expected: 16/16 successful.

- [ ] **Step 16: Commit**

```bash
git add pages/side-panel/src/views/CreateIssueView.tsx
git commit -m "feat(create-issue): wire Productive.io — state, effects, submit block, ConnectorRow, form section"
```

---

## Task 6: Extend SidePanel with productiveConnected

**Files:**
- Modify: `pages/side-panel/src/SidePanel.tsx`

- [ ] **Step 1: Add state**

Find:
```typescript
  const [jiraConnected, setJiraConnected] = useState(false);
```

Add after:
```typescript
  const [productiveConnected, setProductiveConnected] = useState(false);
```

- [ ] **Step 2: Extend `recheckConnections` with Productive**

Find `recheckConnections`. It currently runs `Promise.all([githubPromise, jiraPromise])`. Extend it:

```typescript
  const recheckConnections = useCallback(() => {
    const githubPromise = new Promise<boolean>(resolve => {
      chrome.runtime.sendMessage({ type: 'CHECK_TOKEN_STATUS' }, (res: { connected: boolean } | undefined) => {
        resolve(!!res?.connected);
      });
    });

    const jiraPromise = new Promise<boolean>(resolve => {
      chrome.runtime.sendMessage({ type: 'CHECK_JIRA_STATUS' }, (res: { connected: boolean } | undefined) => {
        resolve(!!res?.connected);
      });
    });

    const productivePromise = new Promise<boolean>(resolve => {
      chrome.runtime.sendMessage({ type: 'CHECK_PRODUCTIVE_STATUS' }, (res: { connected: boolean } | undefined) => {
        resolve(!!res?.connected);
      });
    });

    void Promise.all([githubPromise, jiraPromise, productivePromise]).then(([github, jira, productive]) => {
      setGithubConnected(github);
      setJiraConnected(jira);
      setProductiveConnected(productive);
      setConnectionsReady(true);
    });
  }, []);
```

- [ ] **Step 3: Pass `productiveConnected` to `CreateIssueView`**

Find `<CreateIssueView` in the JSX. Add the prop:
```tsx
            productiveConnected={productiveConnected}
```

- [ ] **Step 4: Update the "not connected" empty state guard**

Find:
```typescript
        {view === 'home' && !connectionsReady ? null : view === 'home' && !githubConnected && !jiraConnected ? (
```

Replace with:
```typescript
        {view === 'home' && !connectionsReady ? null : view === 'home' && !githubConnected && !jiraConnected && !productiveConnected ? (
```

- [ ] **Step 5: Verify build**

```bash
pnpm build
```

Expected: 16/16 successful.

- [ ] **Step 6: Commit**

```bash
git add pages/side-panel/src/SidePanel.tsx
git commit -m "feat(side-panel): add productiveConnected to recheckConnections and pass to CreateIssueView"
```

---

## Task 7: Productive Options Card

**Files:**
- Create: `pages/options/src/cards/ProductiveCard.tsx`
- Modify: `pages/options/src/OptionsApp.tsx`

- [ ] **Step 1: Read `JiraCard.tsx` for structural reference**

Before writing, scan `pages/options/src/cards/JiraCard.tsx` to understand: how `SettingsCard` is used, how the connect/disconnect flow is structured, and what imports are at the top. The Productive card mirrors this pattern exactly.

- [ ] **Step 2: Create `ProductiveCard.tsx`**

```tsx
// pages/options/src/cards/ProductiveCard.tsx
import { AccordionRow, SettingsCard, StatusDot } from '@extension/ui';
import { forwardRef, useState, useEffect, useCallback } from 'react';

const ProductiveCard = forwardRef<HTMLElement, Record<string, never>>((_, ref) => {
  const [connected, setConnected] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [maskedToken, setMaskedToken] = useState('');
  const [orgId, setOrgId] = useState('');
  const [cardKey, setCardKey] = useState(0);
  const [changingToken, setChangingToken] = useState(false);
  const [apiTokenInput, setApiTokenInput] = useState('');
  const [orgIdInput, setOrgIdInput] = useState('');
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    chrome.storage.local.get(['productiveApiToken', 'productiveOrgId', 'productiveUser'], result => {
      const token = result.productiveApiToken as string | undefined;
      const org = result.productiveOrgId as string | undefined;
      const user = result.productiveUser as string | undefined;
      if (token && org) {
        setConnected(true);
        setMaskedToken(`${token.slice(0, 4)}····${token.slice(-4)}`);
        setOrgId(org);
        if (user) setDisplayName(user);
      }
    });
  }, []);

  const handleConnect = useCallback(async () => {
    if (!apiTokenInput.trim() || !orgIdInput.trim()) return;
    setValidating(true);
    setError('');
    const res = (await chrome.runtime.sendMessage({
      type: 'VALIDATE_PRODUCTIVE_TOKEN',
      payload: { apiToken: apiTokenInput.trim(), orgId: orgIdInput.trim() },
    })) as { success: boolean; displayName?: string; error?: string };

    if (res?.success) {
      setConnected(true);
      setDisplayName(res.displayName ?? '');
      setMaskedToken(`${apiTokenInput.trim().slice(0, 4)}····${apiTokenInput.trim().slice(-4)}`);
      setOrgId(orgIdInput.trim());
      setChangingToken(false);
      setApiTokenInput('');
      setOrgIdInput('');
    } else {
      setError(res?.error ?? 'Authentication failed');
    }
    setValidating(false);
  }, [apiTokenInput, orgIdInput]);

  const handleDisconnect = () => {
    chrome.runtime.sendMessage({ type: 'REMOVE_PRODUCTIVE_TOKEN' }).catch(() => {});
    setConnected(false);
    setDisplayName('');
    setMaskedToken('');
    setOrgId('');
    setApiTokenInput('');
    setOrgIdInput('');
    setError('');
    setCardKey(k => k + 1);
    chrome.runtime.sendMessage({ type: 'TOKEN_REVOKED' }).catch(() => {});
  };

  return (
    <section ref={ref} key={`productive-${cardKey}`}>
      <SettingsCard
        title="Productive"
        status={connected ? 'green' : 'red'}
        headerRight={
          <span className="text-text-tertiary text-xs">
            {connected ? (displayName ? `${displayName} · ${orgId}` : orgId) : 'Not connected'}
          </span>
        }>
        {connected && !changingToken ? (
          <div className="card-section">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <StatusDot tone="green" />
              <span className="text-text-primary text-sm font-medium">{displayName || 'Connected'}</span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={() => setChangingToken(true)}
                className="btn btn-secondary btn-sm">
                Change token
              </button>
              <button
                type="button"
                onClick={handleDisconnect}
                className="btn btn-secondary btn-sm text-error">
                Disconnect
              </button>
            </div>
          </div>
        ) : (
          <div className="card-section" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label className="create-issue-field-label" htmlFor="productive-api-token">
                API Token
              </label>
              <input
                id="productive-api-token"
                type="password"
                value={apiTokenInput}
                onChange={e => setApiTokenInput(e.target.value)}
                placeholder={maskedToken || 'your-api-token'}
                className="input"
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label className="create-issue-field-label" htmlFor="productive-org-id">
                Organization ID
              </label>
              <input
                id="productive-org-id"
                type="text"
                value={orgIdInput}
                onChange={e => setOrgIdInput(e.target.value)}
                placeholder={orgId || '12345'}
                className="input"
                style={{ width: '100%' }}
              />
              <p className="text-text-tertiary" style={{ fontSize: 11, marginTop: 4 }}>
                Found in your Productive URL: <code>app.productive.io/<strong>12345</strong>/...</code>
              </p>
            </div>
            {error && (
              <p className="text-error text-xs">{error}</p>
            )}
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={handleConnect}
                disabled={validating || !apiTokenInput.trim() || !orgIdInput.trim()}
                className="btn btn-primary btn-sm">
                {validating ? 'Connecting…' : 'Connect'}
              </button>
              {changingToken && (
                <button
                  type="button"
                  onClick={() => { setChangingToken(false); setApiTokenInput(''); setOrgIdInput(''); setError(''); }}
                  className="btn btn-secondary btn-sm">
                  Cancel
                </button>
              )}
            </div>
          </div>
        )}

        <AccordionRow
          title="How to get your API token"
          open={helpOpen}
          onToggle={() => setHelpOpen(v => !v)}>
          <ol className="text-text-secondary text-xs" style={{ paddingLeft: 16, lineHeight: 1.7 }}>
            <li>Go to{' '}
              <a
                href="https://app.productive.io/profile/api-integrations"
                target="_blank"
                rel="noopener noreferrer"
                className="text-text-primary underline underline-offset-2">
                app.productive.io/profile/api-integrations
              </a>
            </li>
            <li>Click <strong>Generate API token</strong></li>
            <li>Copy the token and paste it above</li>
            <li>Your Organization ID is the number in your Productive URL</li>
          </ol>
        </AccordionRow>
      </SettingsCard>
    </section>
  );
});

ProductiveCard.displayName = 'ProductiveCard';

export { ProductiveCard };
```

- [ ] **Step 3: Add ProductiveCard to `OptionsApp.tsx`**

Find the imports at the top of `OptionsApp.tsx`:
```typescript
import { JiraCard } from './cards/JiraCard';
```

Add after:
```typescript
import { ProductiveCard } from './cards/ProductiveCard';
```

Find where `jiraRef` is declared and add:
```typescript
const productiveRef = useRef<HTMLElement>(null);
```

Find where `<JiraCard ref={jiraRef} />` is rendered. Add directly after:
```tsx
<ProductiveCard ref={productiveRef} />
```

If there is a sidebar nav or section-jump logic that lists cards (e.g., a `sections` array), add Productive there too. Search for `jira` in `OptionsApp.tsx` and mirror every reference.

- [ ] **Step 4: Verify build**

```bash
pnpm build
```

Expected: 16/16 successful.

- [ ] **Step 5: Commit**

```bash
git add pages/options/src/cards/ProductiveCard.tsx pages/options/src/OptionsApp.tsx
git commit -m "feat(options): add Productive.io connection card with API token + org ID flow"
```

---

## Self-Review

**Spec coverage:**
- ✅ Task 1 — shared types + `ExtensionMessage` union
- ✅ Task 2 — background handler with `productiveFetch`, description builder, all 7 handlers
- ✅ Task 3 — handler registration in service worker
- ✅ Task 4 — `ProductiveProjectSelect` + `ProductiveTaskListSelect` picker components
- ✅ Task 5 — full `CreateIssueView` wiring (state, effects, submit, ConnectorRow, form)
- ✅ Task 6 — `SidePanel` `recheckConnections` extension + empty-state guard
- ✅ Task 7 — `ProductiveCard.tsx` + `OptionsApp.tsx` registration

**No placeholder scan:** All steps contain complete code. No "TBD" or "similar to Task N" references.

**Type consistency:**
- `ProductiveMessage` union defined in Task 1, imported via `@extension/shared` in Tasks 2 and 5
- `ProductiveProject`, `ProductiveTaskList`, `ProductivePerson` types defined in Task 1, used in Tasks 4 and 5
- `handleCreateProductiveTask`, `handleValidateProductiveToken` etc. exported in Task 2, imported in Task 3
- `productiveConnected` boolean prop flows: Task 6 (SidePanel state) → Task 5 (CreateIssueView prop)
- `openOptionsSection` section string `'productive'` added in Task 5, routed to options page (existing `OPEN_OPTIONS_PAGE` handler already accepts any string section)

**Known limitations (v1):**
- No screenshot attachment — Productive API v2 has no file upload endpoint. All visual context (URL, viewport, HTML snippet, console errors, video link) is in the task description as markdown.
- No onboarding wizard step — setup goes through the options page only.
- PlatformTabs not used — current CreateIssueView uses ConnectorRows, so Productive gets the same treatment.
