# JIRA Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add JIRA Cloud integration so users can create JIRA tickets from visual issue reports, alongside or instead of GitHub issues, with JIRA gated behind a Pro license.

**Architecture:** New JIRA message types in shared package, JIRA API handlers in background service worker (mirroring GitHub pattern), Connections-based setup UI in SetupView, platform tabs in CreateIssueView. License validation calls an external API — no secrets in repo.

**Tech Stack:** TypeScript, React 18, Chrome MV3 APIs, JIRA Cloud REST API v3 (Basic auth), Atlassian Document Format (ADF)

---

## File Structure

### New Files
| Path | Responsibility |
|------|---------------|
| `packages/shared/lib/jira-types.ts` | JIRA-specific message types, interfaces, and ADF builder |
| `pages/side-panel/src/components/JiraProjectSelect.tsx` | JIRA project dropdown component |
| `pages/side-panel/src/components/JiraEpicSelect.tsx` | JIRA epic dropdown with inline "create new" |
| `pages/side-panel/src/components/PlatformTabs.tsx` | Tab bar component for GitHub / JIRA selection |
| `pages/side-panel/src/components/ConnectionCard.tsx` | Reusable connection row component for Settings |
| `chrome-extension/src/background/jira.ts` | All JIRA API handlers (validate, fetch projects/epics, create issue) |

### Modified Files
| Path | Changes |
|------|---------|
| `packages/shared/lib/messages.ts` | Add JIRA message types to `ExtensionMessage` union, add `JiraMessageResponse` |
| `packages/shared/index.ts` | Re-export jira-types |
| `pages/side-panel/src/views/SetupView.tsx` | Replace single GitHub form with Connections list (GitHub + JIRA rows) |
| `pages/side-panel/src/views/CreateIssueView.tsx` | Add platform tabs, JIRA form fields, dual-submit logic |
| `pages/side-panel/src/SidePanel.tsx` | Track JIRA connection state, pass to views |
| `chrome-extension/src/background/index.ts` | Import jira handlers, add cases to message router |

---

### Task 1: JIRA Message Types and Shared Interfaces

**Files:**
- Create: `packages/shared/lib/jira-types.ts`
- Modify: `packages/shared/lib/messages.ts` (lines 278-301 — ExtensionMessage union)
- Modify: `packages/shared/index.ts`

- [ ] **Step 1: Create JIRA types file**

Create `packages/shared/lib/jira-types.ts`:

```typescript
// JIRA Cloud integration types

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
    summary: string;
    description: string;
    screenshotDataUrl: string;
    annotatedScreenshotDataUrl: string;
    region?: { x: number; y: number; width: number; height: number };
    pageUrl: string;
    viewportWidth: number;
    viewportHeight: number;
    htmlSnippet?: string;
    browserMetadata?: import('./messages').BrowserMetadata;
    videoUrl?: string;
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
  | CreateJiraEpicMessage
  | CreateJiraIssueMessage;
```

- [ ] **Step 2: Add JIRA messages to ExtensionMessage union**

In `packages/shared/lib/messages.ts`, add the import at the top:

```typescript
import type { JiraMessage } from './jira-types';
```

Then update the `ExtensionMessage` union (line 278) to include `JiraMessage`:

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
  | JiraMessage;
```

- [ ] **Step 3: Re-export from shared index**

In `packages/shared/index.ts`, add:

```typescript
export * from './lib/jira-types';
```

- [ ] **Step 4: Verify types compile**

Run: `pnpm type-check`
Expected: No errors related to jira-types

- [ ] **Step 5: Commit**

```bash
git add packages/shared/lib/jira-types.ts packages/shared/lib/messages.ts packages/shared/index.ts
git commit -m "feat: add JIRA message types and shared interfaces"
```

---

### Task 2: JIRA Background Handlers

**Files:**
- Create: `chrome-extension/src/background/jira.ts`
- Modify: `chrome-extension/src/background/index.ts` (lines 107-191 — message router)

- [ ] **Step 1: Create JIRA background handler module**

Create `chrome-extension/src/background/jira.ts`:

```typescript
import type {
  ValidateJiraTokenMessage,
  ValidateJiraTokenResponse,
  ValidateJiraLicenseMessage,
  ValidateJiraLicenseResponse,
  CheckJiraStatusResponse,
  FetchJiraProjectsResponse,
  FetchJiraEpicsMessage,
  FetchJiraEpicsResponse,
  FetchJiraIssueTypesMessage,
  FetchJiraIssueTypesResponse,
  CreateJiraEpicMessage,
  CreateJiraEpicResponse,
  CreateJiraIssueMessage,
  CreateJiraIssueResponse,
  BrowserMetadata,
} from '@extension/shared';

// --- Helpers ---

async function jiraFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const { jiraDomain, jiraEmail, jiraToken } = await chrome.storage.local.get([
    'jiraDomain',
    'jiraEmail',
    'jiraToken',
  ]);
  if (!jiraDomain || !jiraEmail || !jiraToken) {
    throw new Error('JIRA credentials not configured');
  }
  const base = `https://${jiraDomain}`;
  const auth = btoa(`${jiraEmail}:${jiraToken}`);
  const url = path.startsWith('http') ? path : `${base}${path}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...options.headers,
    },
  });
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`JIRA API ${response.status}: ${body.slice(0, 200)}`);
  }
  return response;
}

// --- ADF Builder ---

function textNode(text: string) {
  return { type: 'text', text };
}

function boldText(text: string) {
  return { type: 'text', text, marks: [{ type: 'strong' }] };
}

function codeBlock(text: string, language?: string) {
  return {
    type: 'codeBlock',
    attrs: language ? { language } : {},
    content: [textNode(text)],
  };
}

function heading(text: string, level: number) {
  return {
    type: 'heading',
    attrs: { level },
    content: [textNode(text)],
  };
}

function paragraph(...content: unknown[]) {
  return { type: 'paragraph', content };
}

function bulletList(items: string[]) {
  return {
    type: 'bulletList',
    content: items.map(item => ({
      type: 'listItem',
      content: [paragraph(textNode(item))],
    })),
  };
}

function link(text: string, href: string) {
  return {
    type: 'text',
    text,
    marks: [{ type: 'link', attrs: { href } }],
  };
}

function rule() {
  return { type: 'rule' };
}

export function buildAdfBody(payload: {
  description: string;
  pageUrl: string;
  viewportWidth: number;
  viewportHeight: number;
  region?: { x: number; y: number; width: number; height: number };
  htmlSnippet?: string;
  browserMetadata?: BrowserMetadata;
  videoUrl?: string;
  videoDurationMs?: number;
}) {
  const content: unknown[] = [];

  // Video
  if (payload.videoUrl) {
    content.push(heading('Recording', 2));
    const durationSec = payload.videoDurationMs ? Math.round(payload.videoDurationMs / 1000) : 0;
    content.push(paragraph(link(`Video recording (${durationSec}s)`, payload.videoUrl)));
  }

  // Screenshot placeholder — actual image is attached separately
  content.push(heading('Screenshot', 2));
  content.push(paragraph(textNode('See attached screenshot.')));

  // Description
  content.push(heading('Description', 2));
  content.push(paragraph(textNode(payload.description)));

  // Details
  content.push(heading('Details', 2));
  const details: string[] = [
    `Page: ${payload.pageUrl}`,
    `Viewport: ${payload.viewportWidth}×${payload.viewportHeight}`,
  ];
  if (payload.region) {
    const r = payload.region;
    details.push(`Region: ${r.width}×${r.height} at (${r.x}, ${r.y})`);
  }
  content.push(bulletList(details));

  // Environment
  if (payload.browserMetadata) {
    const m = payload.browserMetadata;
    content.push(heading('Environment', 2));
    const envItems: string[] = [
      `Browser: ${m.browser.name} ${m.browser.version}`,
      `OS: ${m.os.name} ${m.os.version}`,
      `Device: ${m.device.screenWidth}×${m.device.screenHeight} @${m.device.pixelRatio}x`,
      `Color scheme: ${m.device.colorScheme}`,
      `Language: ${m.page.language}`,
    ];
    if (m.network.connectionType) {
      envItems.push(`Connection: ${m.network.connectionType}`);
    }
    content.push(bulletList(envItems));

    // Console errors
    if (m.consoleErrors.length > 0) {
      content.push(heading('Console Errors', 2));
      const errorText = m.consoleErrors
        .map(e => `[${e.level}] ${e.message}`)
        .join('\n');
      content.push(codeBlock(errorText));
    }

    // Shopify context
    if (m.shopify) {
      content.push(heading('Shopify Context', 2));
      const shopifyItems: string[] = [
        `Store: ${m.shopify.storeName}`,
        `Environment: ${m.shopify.environment}`,
      ];
      if (m.shopify.themeName) shopifyItems.push(`Theme: ${m.shopify.themeName}`);
      if (m.shopify.themeId) shopifyItems.push(`Theme ID: ${m.shopify.themeId}`);
      if (m.shopify.template) shopifyItems.push(`Template: ${m.shopify.template}`);
      content.push(bulletList(shopifyItems));
    }
  }

  // HTML Snippet
  if (payload.htmlSnippet) {
    content.push(heading('HTML Snippet', 2));
    content.push(codeBlock(payload.htmlSnippet, 'html'));
  }

  // Footer
  content.push(rule());
  content.push(
    paragraph(
      textNode('Reported via '),
      link('Visual Issue Reporter', 'https://github.com/nicely-gg/visual-issue-reporter'),
    ),
  );

  return {
    type: 'doc',
    version: 1,
    content,
  };
}

// --- Handlers ---

export async function handleValidateJiraLicense(
  message: ValidateJiraLicenseMessage,
  sendResponse: (r: ValidateJiraLicenseResponse) => void,
) {
  try {
    const { licenseKey } = message.payload;
    // Fetch config endpoint URL from storage (set during extension init)
    const { jiraConfigEndpoint } = await chrome.storage.local.get('jiraConfigEndpoint');
    if (!jiraConfigEndpoint) {
      sendResponse({ success: false, error: 'License validation not configured.' });
      return;
    }
    const configRes = await fetch(jiraConfigEndpoint);
    const config = await configRes.json();

    const res = await fetch(config.validateUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: licenseKey }),
    });
    const data = await res.json();
    if (data.valid) {
      await chrome.storage.local.set({ jiraLicenseKey: licenseKey, jiraLicenseValid: true });
    }
    sendResponse({ success: true, valid: data.valid, feature: data.feature });
  } catch (err) {
    sendResponse({ success: false, error: (err as Error).message });
  }
}

export async function handleValidateJiraToken(
  message: ValidateJiraTokenMessage,
  sendResponse: (r: ValidateJiraTokenResponse) => void,
) {
  try {
    const { domain, email, token } = message.payload;
    const auth = btoa(`${email}:${token}`);
    const res = await fetch(`https://${domain}/rest/api/3/myself`, {
      headers: {
        Authorization: `Basic ${auth}`,
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      const status = res.status;
      if (status === 401) {
        sendResponse({ success: false, error: 'Invalid email or API token.' });
      } else if (status === 403) {
        sendResponse({ success: false, error: 'Access denied. Check your JIRA permissions.' });
      } else {
        sendResponse({ success: false, error: `JIRA returned status ${status}` });
      }
      return;
    }
    const data = await res.json();
    await chrome.storage.local.set({
      jiraDomain: domain,
      jiraEmail: email,
      jiraToken: token,
      jiraUser: data.displayName || data.emailAddress,
    });
    sendResponse({ success: true, displayName: data.displayName });
  } catch (err) {
    sendResponse({ success: false, error: (err as Error).message });
  }
}

export async function handleRemoveJiraToken(sendResponse: (r: { success: boolean }) => void) {
  await chrome.storage.local.remove([
    'jiraDomain',
    'jiraEmail',
    'jiraToken',
    'jiraUser',
    'jiraProjectList',
    'selectedJiraProject',
  ]);
  sendResponse({ success: true });
}

export async function handleCheckJiraStatus(sendResponse: (r: CheckJiraStatusResponse) => void) {
  const { jiraToken, jiraUser, jiraLicenseValid } = await chrome.storage.local.get([
    'jiraToken',
    'jiraUser',
    'jiraLicenseValid',
  ]);
  sendResponse({
    connected: !!jiraToken,
    displayName: jiraUser || undefined,
    licensed: !!jiraLicenseValid,
  });
}

export async function handleFetchJiraProjects(sendResponse: (r: FetchJiraProjectsResponse) => void) {
  try {
    const res = await jiraFetch('/rest/api/3/project?expand=description&orderBy=name');
    const data = await res.json();
    const projects = data.map((p: { id: string; key: string; name: string }) => ({
      id: p.id,
      key: p.key,
      name: p.name,
    }));
    await chrome.storage.local.set({ jiraProjectList: projects });
    sendResponse({ success: true, projects });
  } catch (err) {
    sendResponse({ success: false, error: (err as Error).message });
  }
}

export async function handleFetchJiraEpics(
  message: FetchJiraEpicsMessage,
  sendResponse: (r: FetchJiraEpicsResponse) => void,
) {
  try {
    const { projectKey } = message.payload;
    // Search for epics in the project using JQL
    const jql = encodeURIComponent(`project = "${projectKey}" AND issuetype = Epic AND resolution = Unresolved ORDER BY created DESC`);
    const res = await jiraFetch(`/rest/api/3/search?jql=${jql}&fields=summary&maxResults=100`);
    const data = await res.json();
    const epics = data.issues.map((issue: { id: string; key: string; fields: { summary: string } }) => ({
      id: issue.id,
      key: issue.key,
      summary: issue.fields.summary,
    }));
    sendResponse({ success: true, epics });
  } catch (err) {
    sendResponse({ success: false, error: (err as Error).message });
  }
}

export async function handleFetchJiraIssueTypes(
  message: FetchJiraIssueTypesMessage,
  sendResponse: (r: FetchJiraIssueTypesResponse) => void,
) {
  try {
    const { projectKey } = message.payload;
    const res = await jiraFetch(`/rest/api/3/project/${projectKey}/statuses`);
    const data = await res.json();
    // Each entry in the array is an issue type with statuses — extract unique types
    const seen = new Set<string>();
    const issueTypes = data
      .filter((entry: { id: string; name: string; subtask: boolean }) => {
        if (seen.has(entry.id)) return false;
        seen.add(entry.id);
        return !entry.subtask; // Exclude subtasks
      })
      .map((entry: { id: string; name: string; subtask: boolean }) => ({
        id: entry.id,
        name: entry.name,
        subtask: entry.subtask,
      }));
    sendResponse({ success: true, issueTypes });
  } catch (err) {
    sendResponse({ success: false, error: (err as Error).message });
  }
}

export async function handleCreateJiraEpic(
  message: CreateJiraEpicMessage,
  sendResponse: (r: CreateJiraEpicResponse) => void,
) {
  try {
    const { projectKey, epicName } = message.payload;

    // First, find the Epic issue type ID for this project
    const typesRes = await jiraFetch(`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`);
    const typesData = await typesRes.json();
    const epicType = typesData.issueTypes?.find(
      (t: { name: string }) => t.name.toLowerCase() === 'epic',
    );
    if (!epicType) {
      sendResponse({ success: false, error: 'Epic issue type not found in this project.' });
      return;
    }

    const res = await jiraFetch('/rest/api/3/issue', {
      method: 'POST',
      body: JSON.stringify({
        fields: {
          project: { key: projectKey },
          summary: epicName,
          issuetype: { id: epicType.id },
        },
      }),
    });
    const data = await res.json();
    sendResponse({
      success: true,
      epic: { id: data.id, key: data.key, summary: epicName },
    });
  } catch (err) {
    sendResponse({ success: false, error: (err as Error).message });
  }
}

export async function handleCreateJiraIssue(
  message: CreateJiraIssueMessage,
  sendResponse: (r: CreateJiraIssueResponse) => void,
) {
  try {
    const p = message.payload;
    const { jiraDomain } = await chrome.storage.local.get('jiraDomain');

    // Build ADF body
    const adfBody = buildAdfBody({
      description: p.description,
      pageUrl: p.pageUrl,
      viewportWidth: p.viewportWidth,
      viewportHeight: p.viewportHeight,
      region: p.region,
      htmlSnippet: p.htmlSnippet,
      browserMetadata: p.browserMetadata,
      videoUrl: p.videoUrl,
      videoDurationMs: p.videoDurationMs,
    });

    // Build fields
    const fields: Record<string, unknown> = {
      project: { key: p.projectKey },
      summary: `[Visual] ${p.summary.slice(0, 80)}${p.summary.length > 80 ? '...' : ''}`,
      issuetype: { id: p.issueTypeId },
      description: adfBody,
    };

    // Link to epic if provided
    if (p.epicKey) {
      // In JIRA Cloud, the epic link field is typically "parent"
      fields.parent = { key: p.epicKey };
    }

    // Create the issue
    const res = await jiraFetch('/rest/api/3/issue', {
      method: 'POST',
      body: JSON.stringify({ fields }),
    });
    const data = await res.json();
    const issueKey = data.key;
    const issueUrl = `https://${jiraDomain}/browse/${issueKey}`;

    // Upload screenshot as attachment
    if (p.annotatedScreenshotDataUrl) {
      try {
        const base64 = p.annotatedScreenshotDataUrl.split(',')[1];
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        const blob = new Blob([bytes], { type: 'image/png' });

        const formData = new FormData();
        formData.append('file', blob, `screenshot-${issueKey}.png`);

        const { jiraEmail, jiraToken } = await chrome.storage.local.get(['jiraEmail', 'jiraToken']);
        const auth = btoa(`${jiraEmail}:${jiraToken}`);
        const { jiraDomain: domain } = await chrome.storage.local.get('jiraDomain');

        await fetch(`https://${domain}/rest/api/3/issue/${issueKey}/attachments`, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'X-Atlassian-Token': 'no-check',
          },
          body: formData,
        });
      } catch {
        // Attachment upload failed — issue was still created, continue
      }
    }

    sendResponse({ success: true, issueUrl, issueKey });
  } catch (err) {
    sendResponse({ success: false, error: (err as Error).message });
  }
}
```

- [ ] **Step 2: Wire JIRA handlers into background message router**

In `chrome-extension/src/background/index.ts`, add import at the top (after existing imports):

```typescript
import {
  handleValidateJiraLicense,
  handleValidateJiraToken,
  handleRemoveJiraToken,
  handleCheckJiraStatus,
  handleFetchJiraProjects,
  handleFetchJiraEpics,
  handleFetchJiraIssueTypes,
  handleCreateJiraEpic,
  handleCreateJiraIssue,
} from './jira';
```

Then add cases to the message listener switch (after line 187, before the closing of the listener):

```typescript
case 'VALIDATE_JIRA_LICENSE':
  handleValidateJiraLicense(message, sendResponse);
  return true;
case 'VALIDATE_JIRA_TOKEN':
  handleValidateJiraToken(message, sendResponse);
  return true;
case 'REMOVE_JIRA_TOKEN':
  handleRemoveJiraToken(sendResponse);
  return true;
case 'CHECK_JIRA_STATUS':
  handleCheckJiraStatus(sendResponse);
  return true;
case 'FETCH_JIRA_PROJECTS':
  handleFetchJiraProjects(sendResponse);
  return true;
case 'FETCH_JIRA_EPICS':
  handleFetchJiraEpics(message, sendResponse);
  return true;
case 'FETCH_JIRA_ISSUE_TYPES':
  handleFetchJiraIssueTypes(message, sendResponse);
  return true;
case 'CREATE_JIRA_EPIC':
  handleCreateJiraEpic(message, sendResponse);
  return true;
case 'CREATE_JIRA_ISSUE':
  handleCreateJiraIssue(message, sendResponse);
  return true;
```

- [ ] **Step 3: Verify build**

Run: `pnpm build`
Expected: Build succeeds with no errors

- [ ] **Step 4: Commit**

```bash
git add chrome-extension/src/background/jira.ts chrome-extension/src/background/index.ts
git commit -m "feat: add JIRA background handlers for auth, projects, epics, and issue creation"
```

---

### Task 3: ConnectionCard Component

**Files:**
- Create: `pages/side-panel/src/components/ConnectionCard.tsx`

- [ ] **Step 1: Create ConnectionCard component**

Create `pages/side-panel/src/components/ConnectionCard.tsx`:

```typescript
import { useState } from 'react';

interface ConnectionCardProps {
  name: string;
  description: string;
  icon: React.ReactNode;
  connected: boolean;
  connectedUser?: string;
  badge?: string;
  locked?: boolean;
  expanded?: boolean;
  onToggleExpand: () => void;
  onDisconnect: () => void;
  children: React.ReactNode; // The setup form content
}

export default function ConnectionCard({
  name,
  description,
  icon,
  connected,
  connectedUser,
  badge,
  locked,
  expanded,
  onToggleExpand,
  onDisconnect,
  children,
}: ConnectionCardProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      style={{
        background: 'var(--bg-input)',
        border: '1px solid var(--border-default)',
        borderRadius: 10,
        marginBottom: 10,
        overflow: 'hidden',
        transition: 'border-color 0.15s',
        borderColor: expanded ? 'var(--accent-link)' : 'var(--border-default)',
      }}>
      {/* Header row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '14px 16px',
          cursor: 'pointer',
        }}
        onClick={onToggleExpand}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {icon}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ color: 'var(--text-primary)', fontSize: 13, fontWeight: 600 }}>{name}</span>
              {badge && (
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 600,
                    color: 'var(--accent-link)',
                    background: 'var(--accent-10)',
                    padding: '1px 6px',
                    borderRadius: 4,
                    textTransform: 'uppercase',
                    letterSpacing: '0.03em',
                  }}>
                  {badge}
                </span>
              )}
            </div>
            <div style={{ color: 'var(--text-secondary)', fontSize: 11 }}>
              {connected && connectedUser ? `Connected as ${connectedUser}` : description}
            </div>
          </div>
        </div>

        {connected ? (
          <button
            onClick={e => {
              e.stopPropagation();
              onDisconnect();
            }}
            style={{
              background: 'none',
              border: '1px solid var(--border-default)',
              borderRadius: 6,
              padding: '4px 12px',
              color: 'var(--text-secondary)',
              fontSize: 12,
              cursor: 'pointer',
              transition: 'all 0.15s',
            }}>
            Disconnect
          </button>
        ) : (
          <span
            style={{
              background: hovered ? 'var(--border-default)' : 'var(--bg-secondary)',
              border: '1px solid var(--border-default)',
              borderRadius: 6,
              padding: '4px 12px',
              color: 'var(--text-secondary)',
              fontSize: 12,
              transition: 'all 0.15s',
            }}>
            {locked ? 'Unlock' : 'Connect'}
          </span>
        )}
      </div>

      {/* Expanded form */}
      {expanded && (
        <div
          style={{
            padding: '0 16px 16px',
            borderTop: '1px solid var(--border-default)',
          }}>
          {children}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verify build**

Run: `pnpm build`
Expected: Compiles without errors

- [ ] **Step 3: Commit**

```bash
git add pages/side-panel/src/components/ConnectionCard.tsx
git commit -m "feat: add ConnectionCard component for settings connections list"
```

---

### Task 4: JIRA Project and Epic Select Components

**Files:**
- Create: `pages/side-panel/src/components/JiraProjectSelect.tsx`
- Create: `pages/side-panel/src/components/JiraEpicSelect.tsx`

- [ ] **Step 1: Create JiraProjectSelect**

Create `pages/side-panel/src/components/JiraProjectSelect.tsx`:

```typescript
import { useState, useEffect } from 'react';
import type { JiraProject } from '@extension/shared';

interface JiraProjectSelectProps {
  selected: string;
  onChange: (projectKey: string) => void;
}

export default function JiraProjectSelect({ selected, onChange }: JiraProjectSelectProps) {
  const [projects, setProjects] = useState<JiraProject[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Load cached projects first
    chrome.storage.local.get('jiraProjectList', result => {
      if (result.jiraProjectList) {
        setProjects(result.jiraProjectList);
        setLoading(false);
      }
    });
    // Fetch fresh list
    chrome.runtime.sendMessage({ type: 'FETCH_JIRA_PROJECTS' }, (res: { success: boolean; projects?: JiraProject[] }) => {
      if (res?.success && res.projects) {
        setProjects(res.projects);
        if (!selected && res.projects.length > 0) {
          onChange(res.projects[0].key);
        }
      }
      setLoading(false);
    });
  }, []);

  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <span style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>
        Project
      </span>
      <select
        value={selected}
        onChange={e => onChange(e.target.value)}
        disabled={loading}
        style={{
          width: '100%',
          backgroundColor: 'var(--bg-input)',
          border: '1px solid var(--border-default)',
          borderRadius: 8,
          padding: '8px 10px',
          color: 'var(--text-primary)',
          fontSize: 13,
          outline: 'none',
          cursor: loading ? 'default' : 'pointer',
          appearance: 'none' as const,
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none'%3E%3Cpath d='M5.75 9.5L12 15.75L18.25 9.5' stroke='%23888' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`,
          backgroundRepeat: 'no-repeat',
          backgroundPosition: 'right 8px center',
          backgroundSize: '10px 10px',
          paddingRight: 26,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          boxSizing: 'border-box',
          lineHeight: '1.4',
        }}>
        {loading && <option value="">Loading...</option>}
        {projects.map(p => (
          <option key={p.key} value={p.key}>
            {p.key} — {p.name}
          </option>
        ))}
      </select>
    </div>
  );
}
```

- [ ] **Step 2: Create JiraEpicSelect**

Create `pages/side-panel/src/components/JiraEpicSelect.tsx`:

```typescript
import { useState, useEffect } from 'react';
import type { JiraEpic } from '@extension/shared';

interface JiraEpicSelectProps {
  projectKey: string;
  selected: string;
  onChange: (epicKey: string) => void;
}

export default function JiraEpicSelect({ projectKey, selected, onChange }: JiraEpicSelectProps) {
  const [epics, setEpics] = useState<JiraEpic[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newEpicName, setNewEpicName] = useState('');
  const [createError, setCreateError] = useState('');

  useEffect(() => {
    if (!projectKey) return;
    setLoading(true);
    chrome.runtime.sendMessage(
      { type: 'FETCH_JIRA_EPICS', payload: { projectKey } },
      (res: { success: boolean; epics?: JiraEpic[] }) => {
        if (res?.success && res.epics) {
          setEpics(res.epics);
        }
        setLoading(false);
      },
    );
  }, [projectKey]);

  const handleCreateEpic = () => {
    if (!newEpicName.trim()) return;
    setCreateError('');
    chrome.runtime.sendMessage(
      { type: 'CREATE_JIRA_EPIC', payload: { projectKey, epicName: newEpicName.trim() } },
      (res: { success: boolean; epic?: JiraEpic; error?: string }) => {
        if (res?.success && res.epic) {
          setEpics(prev => [res.epic!, ...prev]);
          onChange(res.epic.key);
          setNewEpicName('');
          setCreating(false);
        } else {
          setCreateError(res?.error || 'Failed to create epic');
        }
      },
    );
  };

  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <span style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>
        Epic (optional)
      </span>
      <div style={{ display: 'flex', gap: 6, alignItems: 'stretch' }}>
        <select
          value={selected}
          onChange={e => onChange(e.target.value)}
          disabled={loading}
          style={{
            flex: 1,
            backgroundColor: 'var(--bg-input)',
            border: '1px solid var(--border-default)',
            borderRadius: 8,
            padding: '8px 10px',
            color: 'var(--text-primary)',
            fontSize: 13,
            outline: 'none',
            cursor: loading ? 'default' : 'pointer',
            appearance: 'none' as const,
            backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none'%3E%3Cpath d='M5.75 9.5L12 15.75L18.25 9.5' stroke='%23888' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`,
            backgroundRepeat: 'no-repeat',
            backgroundPosition: 'right 8px center',
            backgroundSize: '10px 10px',
            paddingRight: 26,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            boxSizing: 'border-box',
            lineHeight: '1.4',
          }}>
          <option value="">None</option>
          {loading && <option value="" disabled>Loading...</option>}
          {epics.map(e => (
            <option key={e.key} value={e.key}>
              {e.key} — {e.summary}
            </option>
          ))}
        </select>
        <button
          onClick={() => setCreating(!creating)}
          title="Create new epic"
          style={{
            background: creating ? 'var(--accent-10)' : 'var(--bg-secondary)',
            border: '1px solid var(--border-default)',
            borderRadius: 8,
            width: 34,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: creating ? 'var(--accent-link)' : 'var(--text-secondary)',
            fontSize: 18,
            fontWeight: 300,
            transition: 'all 0.15s',
          }}>
          +
        </button>
      </div>

      {/* Inline create epic */}
      {creating && (
        <div style={{ marginTop: 8, display: 'flex', gap: 6 }}>
          <input
            type="text"
            placeholder="New epic name..."
            value={newEpicName}
            onChange={e => setNewEpicName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleCreateEpic()}
            style={{
              flex: 1,
              backgroundColor: 'var(--bg-input)',
              border: '1px solid var(--border-default)',
              borderRadius: 8,
              padding: '8px 10px',
              color: 'var(--text-primary)',
              fontSize: 13,
              outline: 'none',
            }}
          />
          <button
            onClick={handleCreateEpic}
            disabled={!newEpicName.trim()}
            style={{
              background: 'var(--accent-gradient)',
              border: 'none',
              borderRadius: 8,
              padding: '8px 12px',
              color: 'var(--text-on-accent)',
              fontSize: 12,
              fontWeight: 500,
              cursor: newEpicName.trim() ? 'pointer' : 'not-allowed',
              opacity: newEpicName.trim() ? 1 : 0.5,
            }}>
            Create
          </button>
        </div>
      )}
      {createError && (
        <div style={{ marginTop: 4, fontSize: 11, color: 'var(--error-text, #ef4444)' }}>{createError}</div>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Verify build**

Run: `pnpm build`
Expected: Compiles without errors

- [ ] **Step 4: Commit**

```bash
git add pages/side-panel/src/components/JiraProjectSelect.tsx pages/side-panel/src/components/JiraEpicSelect.tsx
git commit -m "feat: add JiraProjectSelect and JiraEpicSelect components"
```

---

### Task 5: PlatformTabs Component

**Files:**
- Create: `pages/side-panel/src/components/PlatformTabs.tsx`

- [ ] **Step 1: Create PlatformTabs component**

Create `pages/side-panel/src/components/PlatformTabs.tsx`:

```typescript
export type Platform = 'github' | 'jira';

interface PlatformTabsProps {
  active: Platform;
  onChange: (platform: Platform) => void;
  githubConnected: boolean;
  jiraConnected: boolean;
}

const GitHubIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
  </svg>
);

const JiraIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
    <path d="M11.571 11.513H0a5.218 5.218 0 005.232 5.215h2.13v2.057A5.215 5.215 0 0012.575 24V12.518a1.005 1.005 0 00-1.005-1.005zm5.723-5.756H5.736a5.215 5.215 0 005.215 5.214h2.129v2.058a5.218 5.218 0 005.215 5.214V6.758a1.001 1.001 0 00-1.001-1.001zM23.013 0H11.455a5.215 5.215 0 005.215 5.215h2.129v2.057A5.215 5.215 0 0024.013 12.487V1.005A1.005 1.005 0 0023.013 0z" />
  </svg>
);

export default function PlatformTabs({ active, onChange, githubConnected, jiraConnected }: PlatformTabsProps) {
  return (
    <div
      style={{
        display: 'flex',
        gap: 2,
        background: 'var(--bg-secondary)',
        borderRadius: 10,
        padding: 3,
        marginBottom: 14,
      }}>
      {/* GitHub tab */}
      <button
        onClick={() => githubConnected && onChange('github')}
        disabled={!githubConnected}
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          padding: '8px 12px',
          borderRadius: 8,
          border: 'none',
          fontSize: 13,
          fontWeight: 500,
          cursor: githubConnected ? 'pointer' : 'not-allowed',
          background: active === 'github' ? 'var(--bg-input)' : 'transparent',
          color: !githubConnected
            ? 'var(--text-muted)'
            : active === 'github'
              ? 'var(--text-primary)'
              : 'var(--text-secondary)',
          opacity: githubConnected ? 1 : 0.5,
          transition: 'all 0.15s',
          boxShadow: active === 'github' ? '0 1px 3px var(--shadow-dropdown)' : 'none',
          position: 'relative',
        }}
        title={!githubConnected ? 'Connect GitHub in Settings' : undefined}>
        <GitHubIcon />
        GitHub
      </button>

      {/* JIRA tab */}
      <button
        onClick={() => jiraConnected && onChange('jira')}
        disabled={!jiraConnected}
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          padding: '8px 12px',
          borderRadius: 8,
          border: 'none',
          fontSize: 13,
          fontWeight: 500,
          cursor: jiraConnected ? 'pointer' : 'not-allowed',
          background: active === 'jira' ? 'var(--bg-input)' : 'transparent',
          color: !jiraConnected
            ? 'var(--text-muted)'
            : active === 'jira'
              ? 'var(--text-primary)'
              : 'var(--text-secondary)',
          opacity: jiraConnected ? 1 : 0.5,
          transition: 'all 0.15s',
          boxShadow: active === 'jira' ? '0 1px 3px var(--shadow-dropdown)' : 'none',
          position: 'relative',
        }}
        title={!jiraConnected ? 'Connect JIRA in Settings' : undefined}>
        <JiraIcon />
        JIRA
      </button>
    </div>
  );
}
```

- [ ] **Step 2: Verify build**

Run: `pnpm build`
Expected: Compiles without errors

- [ ] **Step 3: Commit**

```bash
git add pages/side-panel/src/components/PlatformTabs.tsx
git commit -m "feat: add PlatformTabs component for GitHub/JIRA tab switching"
```

---

### Task 6: Update SetupView with Connections Layout

**Files:**
- Modify: `pages/side-panel/src/views/SetupView.tsx`

This is the largest UI change. The current SetupView has three accordion sections (Token, Repos, Auto-fix). We're adding a "Connections" section at the top with GitHub and JIRA rows using ConnectionCard. The existing GitHub token + repos logic moves inside the GitHub ConnectionCard's expanded content. A new JIRA ConnectionCard handles domain/email/token + project selection.

- [ ] **Step 1: Add JIRA state variables to SetupView**

At the top of the SetupView component, after the existing state variables (around line 297), add:

```typescript
// JIRA state
const [jiraConnected, setJiraConnected] = useState(false);
const [jiraUser, setJiraUser] = useState('');
const [jiraLicensed, setJiraLicensed] = useState(false);
const [jiraDomain, setJiraDomain] = useState('');
const [jiraEmail, setJiraEmail] = useState('');
const [jiraToken, setJiraToken] = useState('');
const [jiraTokenStatus, setJiraTokenStatus] = useState<'idle' | 'validating' | 'valid' | 'invalid'>('idle');
const [jiraProjects, setJiraProjects] = useState<Array<{ id: string; key: string; name: string }>>([]);
const [selectedJiraProject, setSelectedJiraProject] = useState('');
const [jiraExpanded, setJiraExpanded] = useState(false);
const [githubExpanded, setGithubExpanded] = useState(false);
const [licenseKey, setLicenseKey] = useState('');
const [licenseStatus, setLicenseStatus] = useState<'idle' | 'validating' | 'valid' | 'invalid'>('idle');
```

- [ ] **Step 2: Add JIRA initialization effect**

After the existing load-settings useEffect, add:

```typescript
// Load JIRA status on mount
useEffect(() => {
  chrome.runtime.sendMessage({ type: 'CHECK_JIRA_STATUS' }, (res: { connected: boolean; displayName?: string; licensed?: boolean }) => {
    if (res) {
      setJiraConnected(res.connected);
      setJiraUser(res.displayName || '');
      setJiraLicensed(!!res.licensed);
    }
  });
  chrome.storage.local.get(['jiraDomain', 'jiraEmail', 'selectedJiraProject', 'jiraProjectList'], result => {
    if (result.jiraDomain) setJiraDomain(result.jiraDomain);
    if (result.jiraEmail) setJiraEmail(result.jiraEmail);
    if (result.selectedJiraProject) setSelectedJiraProject(result.selectedJiraProject);
    if (result.jiraProjectList) setJiraProjects(result.jiraProjectList);
  });
}, []);
```

- [ ] **Step 3: Add JIRA handler functions**

After the existing handler functions, add:

```typescript
const validateJiraToken = () => {
  if (!jiraDomain || !jiraEmail || !jiraToken) return;
  setJiraTokenStatus('validating');
  chrome.runtime.sendMessage(
    { type: 'VALIDATE_JIRA_TOKEN', payload: { domain: jiraDomain, email: jiraEmail, token: jiraToken } },
    (res: { success: boolean; displayName?: string; error?: string }) => {
      if (res?.success) {
        setJiraTokenStatus('valid');
        setJiraUser(res.displayName || '');
        setJiraConnected(true);
        // Fetch projects
        chrome.runtime.sendMessage({ type: 'FETCH_JIRA_PROJECTS' }, (projRes: { success: boolean; projects?: Array<{ id: string; key: string; name: string }> }) => {
          if (projRes?.success && projRes.projects) {
            setJiraProjects(projRes.projects);
            if (projRes.projects.length > 0 && !selectedJiraProject) {
              setSelectedJiraProject(projRes.projects[0].key);
              chrome.storage.local.set({ selectedJiraProject: projRes.projects[0].key });
            }
          }
        });
      } else {
        setJiraTokenStatus('invalid');
      }
    },
  );
};

const disconnectJira = () => {
  chrome.runtime.sendMessage({ type: 'REMOVE_JIRA_TOKEN' }, () => {
    setJiraConnected(false);
    setJiraUser('');
    setJiraDomain('');
    setJiraEmail('');
    setJiraToken('');
    setJiraTokenStatus('idle');
    setJiraProjects([]);
    setSelectedJiraProject('');
  });
};

const validateLicense = () => {
  if (!licenseKey.trim()) return;
  setLicenseStatus('validating');
  chrome.runtime.sendMessage(
    { type: 'VALIDATE_JIRA_LICENSE', payload: { licenseKey: licenseKey.trim() } },
    (res: { success: boolean; valid?: boolean; error?: string }) => {
      if (res?.valid) {
        setLicenseStatus('valid');
        setJiraLicensed(true);
      } else {
        setLicenseStatus('invalid');
      }
    },
  );
};
```

- [ ] **Step 4: Add Connections section to JSX**

In the JSX, after the header and before the existing GitHub Token section, add the Connections heading and ConnectionCard imports. The existing GitHub token/repos/auto-fix sections should be wrapped inside the GitHub ConnectionCard's `children`. The JIRA ConnectionCard gets its own inline form.

Import ConnectionCard at the top of the file:

```typescript
import ConnectionCard from '../components/ConnectionCard';
```

Then in the JSX, replace the existing GitHub Token accordion section with:

```tsx
{/* Connections heading */}
<span
  style={{
    display: 'block',
    fontSize: 14,
    fontWeight: 600,
    color: 'var(--accent-link)',
    marginBottom: 12,
    marginTop: 4,
  }}>
  Connections
</span>

{/* GitHub Connection */}
<ConnectionCard
  name="GitHub"
  description="Issues & auto-fix"
  icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="var(--text-primary)"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/></svg>}
  connected={patStatus === 'valid'}
  connectedUser={patUser}
  expanded={githubExpanded}
  onToggleExpand={() => setGithubExpanded(!githubExpanded)}
  onDisconnect={disconnectToken}>
  {/* Existing GitHub token input, repo selector, auto-fix settings go here */}
  {/* Move the content from the current Token, Repos, and Auto-fix accordion sections */}
</ConnectionCard>

{/* JIRA Connection */}
<ConnectionCard
  name="JIRA"
  description="Tickets & epics"
  icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="#2684FF"><path d="M11.571 11.513H0a5.218 5.218 0 005.232 5.215h2.13v2.057A5.215 5.215 0 0012.575 24V12.518a1.005 1.005 0 00-1.005-1.005zm5.723-5.756H5.736a5.215 5.215 0 005.215 5.214h2.129v2.058a5.218 5.218 0 005.215 5.214V6.758a1.001 1.001 0 00-1.001-1.001zM23.013 0H11.455a5.215 5.215 0 005.215 5.215h2.129v2.057A5.215 5.215 0 0024.013 12.487V1.005A1.005 1.005 0 0023.013 0z"/></svg>}
  connected={jiraConnected}
  connectedUser={jiraUser}
  badge="Pro"
  locked={!jiraLicensed}
  expanded={jiraExpanded}
  onToggleExpand={() => {
    if (!jiraLicensed) {
      // Show license input if not yet licensed
      setJiraExpanded(!jiraExpanded);
    } else {
      setJiraExpanded(!jiraExpanded);
    }
  }}
  onDisconnect={disconnectJira}>
  {/* License gate */}
  {!jiraLicensed ? (
    <div style={{ paddingTop: 12 }}>
      <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10 }}>
        JIRA integration is a Pro feature. Enter your license key to unlock.
      </p>
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          type="text"
          placeholder="NOPE-XXXX-XXXX-XXXX"
          value={licenseKey}
          onChange={e => setLicenseKey(e.target.value.toUpperCase())}
          style={{
            flex: 1,
            backgroundColor: 'var(--bg-input)',
            border: '1px solid var(--border-default)',
            borderRadius: 8,
            padding: '10px 14px',
            color: 'var(--text-primary)',
            fontSize: 13,
            outline: 'none',
            fontFamily: 'monospace',
            letterSpacing: '0.05em',
          }}
        />
        <button
          onClick={validateLicense}
          disabled={!licenseKey.trim() || licenseStatus === 'validating'}
          style={{
            background: 'var(--accent-gradient)',
            border: 'none',
            borderRadius: 8,
            padding: '10px 18px',
            color: 'var(--text-on-accent)',
            fontSize: 13,
            fontWeight: 500,
            cursor: licenseKey.trim() ? 'pointer' : 'not-allowed',
            opacity: licenseKey.trim() ? 1 : 0.5,
          }}>
          {licenseStatus === 'validating' ? 'Checking...' : 'Activate'}
        </button>
      </div>
      {licenseStatus === 'invalid' && (
        <p style={{ fontSize: 11, color: 'var(--error-text, #ef4444)', marginTop: 6 }}>Invalid license key.</p>
      )}
      <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 10 }}>
        Don't have a key?{' '}
        <a
          href="#"
          onClick={e => {
            e.preventDefault();
            // Open purchase page — URL fetched from config endpoint
            chrome.storage.local.get('jiraConfigEndpoint', async result => {
              if (result.jiraConfigEndpoint) {
                try {
                  const res = await fetch(result.jiraConfigEndpoint);
                  const config = await res.json();
                  chrome.tabs.create({ url: config.checkoutUrl });
                } catch {
                  chrome.tabs.create({ url: 'https://studionope.nl' });
                }
              } else {
                chrome.tabs.create({ url: 'https://studionope.nl' });
              }
            });
          }}
          style={{ color: 'var(--accent-link)', textDecoration: 'underline' }}>
          Get one here
        </a>
      </p>
    </div>
  ) : (
    <div style={{ paddingTop: 12 }}>
      {/* JIRA Domain */}
      <label style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>
        JIRA Domain
      </label>
      <input
        type="text"
        placeholder="yourcompany.atlassian.net"
        value={jiraDomain}
        onChange={e => setJiraDomain(e.target.value)}
        disabled={jiraConnected}
        style={{
          width: '100%',
          backgroundColor: 'var(--bg-input)',
          border: '1px solid var(--border-default)',
          borderRadius: 8,
          padding: '10px 14px',
          color: 'var(--text-primary)',
          fontSize: 13,
          outline: 'none',
          marginBottom: 10,
          boxSizing: 'border-box',
          opacity: jiraConnected ? 0.6 : 1,
        }}
      />

      {/* Email */}
      <label style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>
        Email
      </label>
      <input
        type="email"
        placeholder="you@company.com"
        value={jiraEmail}
        onChange={e => setJiraEmail(e.target.value)}
        disabled={jiraConnected}
        style={{
          width: '100%',
          backgroundColor: 'var(--bg-input)',
          border: '1px solid var(--border-default)',
          borderRadius: 8,
          padding: '10px 14px',
          color: 'var(--text-primary)',
          fontSize: 13,
          outline: 'none',
          marginBottom: 10,
          boxSizing: 'border-box',
          opacity: jiraConnected ? 0.6 : 1,
        }}
      />

      {/* API Token */}
      <label style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>
        API Token
      </label>
      <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6, marginTop: 0 }}>
        Create one at{' '}
        <a
          href="https://id.atlassian.com/manage-profile/security/api-tokens"
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: 'var(--accent-link)' }}>
          id.atlassian.com
        </a>
      </p>
      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <input
          type="password"
          placeholder="JIRA API token"
          value={jiraToken}
          onChange={e => setJiraToken(e.target.value)}
          disabled={jiraConnected}
          style={{
            flex: 1,
            backgroundColor: 'var(--bg-input)',
            border: '1px solid var(--border-default)',
            borderRadius: 8,
            padding: '10px 14px',
            color: 'var(--text-primary)',
            fontSize: 13,
            outline: 'none',
            opacity: jiraConnected ? 0.6 : 1,
          }}
        />
        {!jiraConnected && (
          <button
            onClick={validateJiraToken}
            disabled={!jiraDomain || !jiraEmail || !jiraToken || jiraTokenStatus === 'validating'}
            style={{
              background: 'var(--accent-gradient)',
              border: 'none',
              borderRadius: 8,
              padding: '10px 18px',
              color: 'var(--text-on-accent)',
              fontSize: 13,
              fontWeight: 500,
              cursor: jiraDomain && jiraEmail && jiraToken ? 'pointer' : 'not-allowed',
              opacity: jiraDomain && jiraEmail && jiraToken ? 1 : 0.5,
            }}>
            {jiraTokenStatus === 'validating' ? 'Validating...' : 'Validate'}
          </button>
        )}
      </div>
      {jiraTokenStatus === 'invalid' && (
        <p style={{ fontSize: 11, color: 'var(--error-text, #ef4444)', marginBottom: 8 }}>
          Could not connect. Check your domain, email, and token.
        </p>
      )}

      {/* Project selector — shown after connection */}
      {jiraConnected && jiraProjects.length > 0 && (
        <div style={{ marginTop: 6 }}>
          <label style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>
            Default Project
          </label>
          <select
            value={selectedJiraProject}
            onChange={e => {
              setSelectedJiraProject(e.target.value);
              chrome.storage.local.set({ selectedJiraProject: e.target.value });
            }}
            style={{
              width: '100%',
              backgroundColor: 'var(--bg-input)',
              border: '1px solid var(--border-default)',
              borderRadius: 8,
              padding: '8px 10px',
              color: 'var(--text-primary)',
              fontSize: 13,
              outline: 'none',
              cursor: 'pointer',
              appearance: 'none' as const,
              boxSizing: 'border-box',
            }}>
            {jiraProjects.map(p => (
              <option key={p.key} value={p.key}>
                {p.key} — {p.name}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  )}
</ConnectionCard>
```

The exact refactoring of the existing GitHub sections into the ConnectionCard children requires reading the full SetupView JSX. The engineer should move the existing token input, validation button, repo selector, and auto-fix sections into the GitHub ConnectionCard's `children` prop, removing the old accordion wrappers.

- [ ] **Step 5: Verify build**

Run: `pnpm build`
Expected: Compiles without errors

- [ ] **Step 6: Test manually**

Load `dist/` as unpacked extension, open side panel, navigate to Settings. Verify:
- Connections section shows GitHub and JIRA rows
- GitHub row expands to show existing token/repo setup
- JIRA row shows Pro badge, expands to show license key input
- After entering a mock domain/email/token, Validate button calls background

- [ ] **Step 7: Commit**

```bash
git add pages/side-panel/src/views/SetupView.tsx
git commit -m "feat: add Connections layout with GitHub and JIRA cards in SetupView"
```

---

### Task 7: Update CreateIssueView with Platform Tabs

**Files:**
- Modify: `pages/side-panel/src/views/CreateIssueView.tsx`
- Modify: `pages/side-panel/src/SidePanel.tsx`

- [ ] **Step 1: Add connection state to SidePanel and pass to CreateIssueView**

In `pages/side-panel/src/SidePanel.tsx`, add state for connection status and check on mount:

```typescript
// After existing state declarations
const [githubConnected, setGithubConnected] = useState(false);
const [jiraConnected, setJiraConnected] = useState(false);

// Check connection status on mount and when returning from setup
useEffect(() => {
  const checkConnections = () => {
    chrome.runtime.sendMessage({ type: 'CHECK_TOKEN_STATUS' }, (res: { connected: boolean }) => {
      if (res) setGithubConnected(res.connected);
    });
    chrome.runtime.sendMessage({ type: 'CHECK_JIRA_STATUS' }, (res: { connected: boolean }) => {
      if (res) setJiraConnected(res.connected);
    });
  };
  checkConnections();
  // Re-check when view changes (e.g. returning from setup)
}, [view, refreshKey]);
```

Pass these to CreateIssueView:

```tsx
<CreateIssueView
  captureData={captureData}
  browserMetadata={browserMetadata}
  recordingData={recordingData}
  videoUploadStatus={videoUploadStatus}
  githubConnected={githubConnected}
  jiraConnected={jiraConnected}
  onBack={() => { /* existing */ }}
  onSuccess={() => { /* existing */ }}
  onOpenWizard={openWizard}
/>
```

- [ ] **Step 2: Update CreateIssueView props and add platform state**

In `pages/side-panel/src/views/CreateIssueView.tsx`, update the props interface:

```typescript
interface CreateIssueViewProps {
  captureData: CaptureData | null;
  browserMetadata: BrowserMetadata | null;
  recordingData?: RecordingCompleteMessage['payload'] | null;
  videoUploadStatus?: VideoUploadStatus | null;
  githubConnected?: boolean;
  jiraConnected?: boolean;
  onBack: () => void;
  onSuccess: () => void;
  onOpenWizard?: (chapter: 1 | 2) => void;
}
```

Add imports and platform state:

```typescript
import PlatformTabs, { type Platform } from '../components/PlatformTabs';
import JiraProjectSelect from '../components/JiraProjectSelect';
import JiraEpicSelect from '../components/JiraEpicSelect';
```

```typescript
// Platform tab state
const [activePlatform, setActivePlatform] = useState<Platform>(
  props.githubConnected ? 'github' : 'jira'
);
const [selectedJiraProject, setSelectedJiraProject] = useState('');
const [selectedJiraEpic, setSelectedJiraEpic] = useState('');
const [jiraIssueTypes, setJiraIssueTypes] = useState<Array<{ id: string; name: string }>>([]);
const [selectedIssueType, setSelectedIssueType] = useState('');
```

Add effect to load JIRA defaults:

```typescript
useEffect(() => {
  chrome.storage.local.get(['selectedJiraProject'], result => {
    if (result.selectedJiraProject) setSelectedJiraProject(result.selectedJiraProject);
  });
}, []);

// Fetch issue types when project changes
useEffect(() => {
  if (!selectedJiraProject) return;
  chrome.runtime.sendMessage(
    { type: 'FETCH_JIRA_ISSUE_TYPES', payload: { projectKey: selectedJiraProject } },
    (res: { success: boolean; issueTypes?: Array<{ id: string; name: string }> }) => {
      if (res?.success && res.issueTypes) {
        setJiraIssueTypes(res.issueTypes);
        // Default to Bug or first type
        const bugType = res.issueTypes.find(t => t.name.toLowerCase() === 'bug');
        setSelectedIssueType(bugType?.id || res.issueTypes[0]?.id || '');
      }
    },
  );
}, [selectedJiraProject]);
```

- [ ] **Step 3: Add PlatformTabs to the form JSX**

After the header/back button area and before the repo selector, add:

```tsx
{/* Platform tabs — only show if at least one platform is connected */}
{(props.githubConnected || props.jiraConnected) && (
  <PlatformTabs
    active={activePlatform}
    onChange={setActivePlatform}
    githubConnected={!!props.githubConnected}
    jiraConnected={!!props.jiraConnected}
  />
)}
```

Wrap the existing GitHub-specific fields (repo, branch, labels, assignee) in a conditional:

```tsx
{activePlatform === 'github' && (
  <>
    {/* Existing: Repo + Branch selectors */}
    {/* Existing: Labels & Assignee */}
  </>
)}
```

Add JIRA-specific fields:

```tsx
{activePlatform === 'jira' && (
  <>
    {/* Project + Issue Type */}
    <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
      <JiraProjectSelect
        selected={selectedJiraProject}
        onChange={key => {
          setSelectedJiraProject(key);
          setSelectedJiraEpic('');
          chrome.storage.local.set({ selectedJiraProject: key });
        }}
      />
      <div style={{ flex: '0 0 auto', minWidth: 90 }}>
        <span style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>
          Type
        </span>
        <select
          value={selectedIssueType}
          onChange={e => setSelectedIssueType(e.target.value)}
          style={{
            width: '100%',
            backgroundColor: 'var(--bg-input)',
            border: '1px solid var(--border-default)',
            borderRadius: 8,
            padding: '8px 10px',
            color: 'var(--text-primary)',
            fontSize: 13,
            outline: 'none',
            cursor: 'pointer',
            appearance: 'none' as const,
            boxSizing: 'border-box',
            lineHeight: '1.4',
          }}>
          {jiraIssueTypes.map(t => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      </div>
    </div>
    {/* Epic selector */}
    {selectedJiraProject && (
      <div style={{ marginBottom: 14 }}>
        <JiraEpicSelect
          projectKey={selectedJiraProject}
          selected={selectedJiraEpic}
          onChange={setSelectedJiraEpic}
        />
      </div>
    )}
  </>
)}
```

- [ ] **Step 4: Update handleSubmit for JIRA**

Modify `handleSubmit` to handle JIRA submission. After the existing GitHub `CREATE_ISSUE` logic, add JIRA path:

```typescript
if (activePlatform === 'jira') {
  const jiraResponse = await new Promise<{ success: boolean; issueUrl?: string; issueKey?: string; error?: string }>(
    resolve => {
      chrome.runtime.sendMessage(
        {
          type: 'CREATE_JIRA_ISSUE',
          payload: {
            projectKey: selectedJiraProject,
            issueTypeId: selectedIssueType,
            epicKey: selectedJiraEpic || undefined,
            summary: description,
            description,
            screenshotDataUrl: finalCaptureData.screenshotDataUrl,
            annotatedScreenshotDataUrl: finalCaptureData.annotatedScreenshotDataUrl,
            region: finalCaptureData.region,
            pageUrl: finalCaptureData.pageUrl,
            viewportWidth: finalCaptureData.viewportWidth,
            viewportHeight: finalCaptureData.viewportHeight,
            htmlSnippet: finalCaptureData.htmlSnippet,
            browserMetadata: currentMetadata,
            videoUrl: recordingData?.videoUrl,
            videoDurationMs: recordingData?.durationMs,
          },
        },
        resolve,
      );
    },
  );

  if (jiraResponse.success && jiraResponse.issueUrl) {
    setSuccessUrl(jiraResponse.issueUrl);
  } else {
    setError(jiraResponse.error || 'Failed to create JIRA ticket');
  }
} else {
  // Existing GitHub CREATE_ISSUE logic
}
```

- [ ] **Step 5: Conditionally show auto-fix toggle (GitHub only)**

Wrap the existing auto-fix toggle with:

```tsx
{activePlatform === 'github' && autoFixAvailable && repoHasSecret === true && repoHasWorkflow === true && (
  // existing auto-fix toggle JSX
)}
```

- [ ] **Step 6: Update submit button text**

```tsx
{submitting ? (
  'Submitting...'
) : (
  <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
    {activePlatform === 'github' ? 'Submit Issue' : 'Create Ticket'}
    <span style={{ /* existing shortcut badge styles */ }}>
      {'\u2318'} + Enter
    </span>
  </span>
)}
```

Update the disabled condition to account for JIRA:

```tsx
disabled={submitting || (activePlatform === 'github' && !selectedRepo) || (activePlatform === 'jira' && !selectedJiraProject)}
```

- [ ] **Step 7: Verify build**

Run: `pnpm build`
Expected: Build succeeds

- [ ] **Step 8: Test manually**

Load extension, create a visual issue:
- With only GitHub connected: GitHub tab active, JIRA tab greyed out
- With JIRA connected: JIRA tab shows project/epic selectors
- Submit on JIRA tab creates JIRA issue
- Auto-fix toggle only shows on GitHub tab

- [ ] **Step 9: Commit**

```bash
git add pages/side-panel/src/views/CreateIssueView.tsx pages/side-panel/src/SidePanel.tsx
git commit -m "feat: add platform tabs and JIRA submission to CreateIssueView"
```

---

### Task 8: Update SidePanel Routing for JIRA-Only Users

**Files:**
- Modify: `pages/side-panel/src/SidePanel.tsx`

- [ ] **Step 1: Update token check to allow JIRA-only access**

Currently, the SidePanel checks `CHECK_TOKEN_STATUS` on mount and opens the wizard if GitHub isn't connected. Update this to allow users who only have JIRA connected:

In the existing `useEffect` that checks token status (around line 32-36), update:

```typescript
useEffect(() => {
  chrome.runtime.sendMessage({ type: 'CHECK_TOKEN_STATUS' }, (res: { connected: boolean }) => {
    if (!res?.connected) {
      // Check if JIRA is connected instead
      chrome.runtime.sendMessage({ type: 'CHECK_JIRA_STATUS' }, (jiraRes: { connected: boolean }) => {
        if (!jiraRes?.connected) {
          openWizard(1);
        }
      });
    }
  });
}, []);
```

- [ ] **Step 2: Verify build and test**

Run: `pnpm build`
Expected: Build succeeds

Test: With neither connected → wizard opens. With only JIRA → home view loads. With only GitHub → home view loads.

- [ ] **Step 3: Commit**

```bash
git add pages/side-panel/src/SidePanel.tsx
git commit -m "feat: allow JIRA-only users to bypass GitHub token check"
```

---

### Task 9: Final Integration Testing and Cleanup

**Files:**
- All modified files

- [ ] **Step 1: Run full type check**

Run: `pnpm type-check`
Expected: 0 errors

- [ ] **Step 2: Run linter**

Run: `pnpm lint`
Expected: 0 errors (warnings OK)

- [ ] **Step 3: Run production build**

Run: `pnpm build`
Expected: Clean build

- [ ] **Step 4: Manual end-to-end test**

Load `dist/` as unpacked extension and test:
1. Fresh install → Settings shows Connections with GitHub and JIRA
2. Connect GitHub → existing flow works as before
3. JIRA row shows Pro badge → expanding shows license key input
4. Create issue → platform tabs visible, GitHub active by default
5. JIRA tab greyed out with tooltip "Connect in Settings"
6. Auto-fix toggle only visible on GitHub tab
7. All existing GitHub functionality works unchanged

- [ ] **Step 5: Commit any fixes**

```bash
git add -A
git commit -m "fix: integration testing cleanup"
```
