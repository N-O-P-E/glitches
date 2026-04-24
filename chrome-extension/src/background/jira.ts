import type {
  AddJiraCommentMessage,
  AddJiraCommentResponse,
  CheckJiraStatusResponse,
  CreateJiraEpicMessage,
  CreateJiraEpicResponse,
  CreateJiraIssueMessage,
  CreateJiraIssueResponse,
  FetchJiraAssigneesMessage,
  FetchJiraAssigneesResponse,
  FetchJiraEpicsMessage,
  FetchJiraEpicsResponse,
  FetchJiraIssueTypesMessage,
  FetchJiraIssueTypesResponse,
  FetchJiraPrioritiesMessage,
  FetchJiraPrioritiesResponse,
  FetchJiraProjectIssuesMessage,
  FetchJiraProjectIssuesResponse,
  FetchJiraProjectsResponse,
  JiraEpic,
  JiraIssueType,
  ValidateJiraLicenseMessage,
  ValidateJiraLicenseResponse,
  ValidateJiraTokenMessage,
  ValidateJiraTokenResponse,
  BrowserMetadata,
  MessageResponse,
} from '@extension/shared';

// ---------------------------------------------------------------------------
// jiraFetch helper
// ---------------------------------------------------------------------------

/** Read JIRA credentials from storage and make an authenticated fetch to JIRA REST API v3 */
const jiraFetch = async (path: string, options: RequestInit = {}): Promise<Response> => {
  const { jiraDomain, jiraEmail, jiraToken } = await chrome.storage.local.get(['jiraDomain', 'jiraEmail', 'jiraToken']);

  if (!jiraDomain || !jiraEmail || !jiraToken) {
    throw new Error('JIRA credentials not configured.');
  }

  const credentials = btoa(`${jiraEmail}:${jiraToken}`);
  const headers = new Headers(options.headers);

  // Set default Content-Type for JSON (skip for FormData — browser sets boundary)
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('Authorization', `Basic ${credentials}`);
  headers.set('Accept', 'application/json');

  const baseUrl = `https://${jiraDomain}`;
  return fetch(`${baseUrl}${path}`, { ...options, headers });
};

// ---------------------------------------------------------------------------
// ADF builder
// ---------------------------------------------------------------------------

/** Minimal ADF node types */
interface AdfNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: AdfNode[];
  text?: string;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
}

const adfDoc = (content: AdfNode[]): AdfNode =>
  ({
    type: 'doc',
    version: 1,
    content,
  }) as AdfNode;

const adfHeading = (text: string, level: 1 | 2 | 3 = 2): AdfNode => ({
  type: 'heading',
  attrs: { level },
  content: [{ type: 'text', text }],
});

const adfParagraph = (...children: AdfNode[]): AdfNode => ({
  type: 'paragraph',
  content: children,
});

const adfText = (text: string, marks?: AdfNode['marks']): AdfNode => ({
  type: 'text',
  text,
  ...(marks ? { marks } : {}),
});

const adfLink = (text: string, href: string): AdfNode => adfText(text, [{ type: 'link', attrs: { href } }]);

const adfBulletList = (items: AdfNode[][]): AdfNode => ({
  type: 'bulletList',
  content: items.map(itemContent => ({
    type: 'listItem',
    content: [adfParagraph(...itemContent)],
  })),
});

const adfCodeBlock = (code: string, language = ''): AdfNode => ({
  type: 'codeBlock',
  attrs: { language },
  content: [{ type: 'text', text: code }],
});

/**
 * Build the Atlassian Document Format body for a JIRA issue from the
 * captured data. The screenshot is expected to be uploaded as an attachment
 * separately — this function only builds the description body.
 */
const buildAdfBody = (payload: CreateJiraIssueMessage['payload']): AdfNode => {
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

  const nodes: AdfNode[] = [];

  // --- Recording ---
  if (payload.videoDataUrl || videoUrl) {
    const durationSec = videoDurationMs ? Math.round(videoDurationMs / 1000) : 0;
    nodes.push(adfHeading(`Recording${durationSec ? ` (${durationSec}s)` : ''}`, 2));
    if (payload.videoDataUrl) {
      // Video is uploaded as an attachment — no external link needed
      nodes.push(adfParagraph(adfText('See attached recording.')));
    } else if (videoUrl) {
      nodes.push(adfParagraph(adfLink(`Watch recording${durationSec ? ` (${durationSec}s)` : ''}`, videoUrl)));
    }
  }

  // --- Screenshot ---
  nodes.push(adfHeading('Screenshot', 2));
  nodes.push(adfParagraph(adfText('(Screenshot attached below)')));

  // --- Description ---
  nodes.push(adfHeading('Description', 2));
  nodes.push(adfParagraph(adfText(description)));

  // --- Details ---
  nodes.push(adfHeading('Details', 2));
  const detailItems: AdfNode[][] = [];
  detailItems.push([adfText('Page: '), adfLink(pageUrl, pageUrl)]);
  detailItems.push([adfText(`Viewport: ${viewportWidth} x ${viewportHeight}`)]);
  if (region) {
    detailItems.push([
      adfText(
        `Region: x:${Math.round(region.x)}, y:${Math.round(region.y)}, width:${Math.round(region.width)}, height:${Math.round(region.height)}`,
      ),
    ]);
  }
  nodes.push(adfBulletList(detailItems));

  // --- Environment ---
  if (browserMetadata) {
    const meta: BrowserMetadata = browserMetadata;
    nodes.push(adfHeading('Environment', 2));
    const envItems: AdfNode[][] = [
      [adfText(`Browser: ${meta.browser.name} ${meta.browser.version} (${meta.browser.engine})`)],
      [adfText(`OS: ${meta.os.name} ${meta.os.version}`)],
      [
        adfText(
          `Device: ${meta.device.type} (${meta.device.screenWidth}x${meta.device.screenHeight} @${meta.device.pixelRatio}x)`,
        ),
      ],
      [adfText(`Color Scheme: ${meta.device.colorScheme}`)],
      [adfText(`Language: ${meta.page.language}`)],
      [
        adfText(
          `Connection: ${meta.network.online ? 'online' : 'offline'}${meta.network.connectionType ? ` (${meta.network.connectionType})` : ''}`,
        ),
      ],
    ];
    nodes.push(adfBulletList(envItems));

    // --- Shopify Context ---
    if (meta.shopify) {
      const sh = meta.shopify;
      nodes.push(adfHeading('Shopify Context', 2));
      const shopifyItems: AdfNode[][] = [
        [adfText(`Store: ${sh.storeName} (${sh.storeHandle})`)],
        [adfText(`Environment: ${sh.environment}`)],
      ];
      if (sh.template) shopifyItems.push([adfText(`Template: ${sh.template}`)]);
      if (sh.themeName) shopifyItems.push([adfText(`Theme: ${sh.themeName}`)]);
      if (sh.themeId) shopifyItems.push([adfText(`Theme ID: ${sh.themeId}`)]);
      if (sh.locale) shopifyItems.push([adfText(`Locale: ${sh.locale}`)]);
      if (sh.editorUrl) shopifyItems.push([adfText('Editor: '), adfLink('Open in Theme Editor', sh.editorUrl)]);
      nodes.push(adfBulletList(shopifyItems));
    }

    // --- Console Errors ---
    if (meta.consoleErrors && meta.consoleErrors.length > 0) {
      nodes.push(adfHeading('Console Errors', 2));
      const logLines = meta.consoleErrors
        .map(e => {
          const time = new Date(e.timestamp).toLocaleTimeString();
          return `[${e.level}] ${time} — ${e.message}`;
        })
        .join('\n');
      nodes.push(adfCodeBlock(logLines, 'log'));
    }
  }

  // --- HTML Snippet ---
  if (htmlSnippet) {
    nodes.push(adfHeading('HTML Snippet', 2));
    nodes.push(adfCodeBlock(htmlSnippet, 'html'));
  }

  // --- Footer ---
  nodes.push(adfParagraph(adfText('---')));
  nodes.push(adfParagraph(adfText('Reported via '), adfLink('Glitches', 'https://glitches.studionope.nl')));

  return adfDoc(nodes);
};

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/** Convert a data URL to a Blob */
const dataUrlToBlob = (dataUrl: string): Blob => {
  const marker = ';base64,';
  const idx = dataUrl.indexOf(marker);
  const mimeType = idx !== -1 ? dataUrl.substring(5, idx) : 'image/jpeg';
  const base64 = idx !== -1 ? dataUrl.substring(idx + marker.length) : dataUrl;
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return new Blob([bytes.buffer], { type: mimeType });
};

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

/** Validate a JIRA license key against the config endpoint */
const handleValidateJiraLicense = async (
  message: ValidateJiraLicenseMessage,
  sendResponse: (response: ValidateJiraLicenseResponse) => void,
): Promise<void> => {
  try {
    const { licenseKey } = message.payload;

    // Admin key for testing — remove before public release
    if (licenseKey === 'NOPE-ADMIN-TEST-KEY1') {
      await chrome.storage.local.set({ jiraLicenseKey: licenseKey, jiraLicenseValid: true });
      sendResponse({ success: true, valid: true, feature: 'jira' });
      return;
    }

    const { jiraConfigEndpoint } = await chrome.storage.local.get('jiraConfigEndpoint');

    if (!jiraConfigEndpoint) {
      sendResponse({ success: false, error: 'License config endpoint not configured.' });
      return;
    }

    // Fetch config to get the validate URL
    const configRes = await fetch(jiraConfigEndpoint as string);
    if (!configRes.ok) {
      sendResponse({ success: false, error: 'Could not fetch license config.' });
      return;
    }
    const config = (await configRes.json()) as { validateUrl?: string };

    if (!config.validateUrl) {
      sendResponse({ success: false, error: 'License config is missing validateUrl.' });
      return;
    }

    const validateRes = await fetch(config.validateUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ licenseKey }),
    });

    if (!validateRes.ok) {
      sendResponse({ success: false, valid: false, error: 'License key is invalid.' });
      return;
    }

    const result = (await validateRes.json()) as { valid?: boolean; feature?: string };
    if (!result.valid) {
      sendResponse({ success: false, valid: false, error: 'License key is invalid.' });
      return;
    }

    await chrome.storage.local.set({ jiraLicenseKey: licenseKey, jiraLicenseValid: true });
    sendResponse({ success: true, valid: true, feature: result.feature });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'License validation failed.' });
  }
};

/** Validate JIRA credentials by calling GET /rest/api/3/myself */
const handleValidateJiraToken = async (
  message: ValidateJiraTokenMessage,
  sendResponse: (response: ValidateJiraTokenResponse) => void,
): Promise<void> => {
  try {
    const { domain, email, token } = message.payload;

    if (!domain || !email || !token) {
      sendResponse({ success: false, error: 'Domain, email, and token are all required.' });
      return;
    }

    const credentials = btoa(`${email}:${token}`);
    const res = await fetch(`https://${domain}/rest/api/3/myself`, {
      headers: {
        Authorization: `Basic ${credentials}`,
        Accept: 'application/json',
      },
    });

    if (!res.ok) {
      sendResponse({ success: false, error: 'Invalid JIRA credentials — could not authenticate.' });
      return;
    }

    const user = (await res.json()) as { displayName?: string; accountId?: string };
    await chrome.storage.local.set({
      jiraDomain: domain,
      jiraEmail: email,
      jiraToken: token,
      jiraUser: user.displayName ?? email,
    });

    sendResponse({ success: true, displayName: user.displayName });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Token validation failed.' });
  }
};

/** Remove all JIRA-related storage keys */
const handleRemoveJiraToken = async (sendResponse: (response: MessageResponse) => void): Promise<void> => {
  await chrome.storage.local.remove([
    'jiraDomain',
    'jiraEmail',
    'jiraToken',
    'jiraUser',
    'jiraLicenseKey',
    'jiraLicenseValid',
  ]);
  sendResponse({ success: true });
};

/** Check JIRA connection status from storage */
const handleCheckJiraStatus = async (sendResponse: (response: CheckJiraStatusResponse) => void): Promise<void> => {
  const { jiraToken, jiraUser, jiraLicenseValid } = await chrome.storage.local.get([
    'jiraToken',
    'jiraUser',
    'jiraLicenseValid',
  ]);

  if (!jiraToken) {
    sendResponse({ connected: false });
    return;
  }

  sendResponse({
    connected: true,
    displayName: (jiraUser as string) || undefined,
    licensed: !!(jiraLicenseValid as boolean | undefined),
  });
};

/** Fetch all JIRA projects via the paginated /project/search endpoint. The legacy /project
 *  endpoint was deprecated by Atlassian and now returns an empty list. */
const handleFetchJiraProjects = async (sendResponse: (response: FetchJiraProjectsResponse) => void): Promise<void> => {
  try {
    const projects: Array<{ id: string; key: string; name: string }> = [];
    const maxResults = 50;
    let startAt = 0;
    // Hard upper bound so a misbehaving API can't spin us forever.
    const MAX_PAGES = 40;

    for (let page = 0; page < MAX_PAGES; page++) {
      const res = await jiraFetch(
        `/rest/api/3/project/search?orderBy=name&startAt=${startAt}&maxResults=${maxResults}`,
      );
      if (!res.ok) {
        const text = await res.text();
        sendResponse({ success: false, error: `Failed to fetch projects: ${res.status} ${text}` });
        return;
      }
      const data = (await res.json()) as {
        values: Array<{ id: string; key: string; name: string }>;
        isLast?: boolean;
        total?: number;
      };
      const batch = Array.isArray(data.values) ? data.values : [];
      for (const p of batch) projects.push({ id: p.id, key: p.key, name: p.name });
      if (data.isLast || batch.length < maxResults) break;
      startAt += batch.length;
    }

    sendResponse({ success: true, projects });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to fetch projects.' });
  }
};

/** Fetch unresolved epics for a project — tries direct JQL first, then broad fetch + filter */
const handleFetchJiraEpics = async (
  message: FetchJiraEpicsMessage,
  sendResponse: (response: FetchJiraEpicsResponse) => void,
): Promise<void> => {
  try {
    const { projectKey } = message.payload;
    const toEpics = (issues: Array<{ id: string; key: string; fields: { summary: string } }>): JiraEpic[] =>
      issues.map(i => ({ id: i.id, key: i.key, summary: i.fields.summary }));

    // Strategy 1: JIRA Agile API — most reliable for epics
    try {
      // First get the board for this project
      const boardRes = await jiraFetch(`/rest/agile/1.0/board?projectKeyOrId=${projectKey}&type=scrum&maxResults=1`);
      if (!boardRes.ok) {
        // Try kanban
        const kanbanRes = await jiraFetch(
          `/rest/agile/1.0/board?projectKeyOrId=${projectKey}&type=kanban&maxResults=1`,
        );
        if (kanbanRes.ok) {
          const kanbanData = (await kanbanRes.json()) as { values?: Array<{ id: number }> };
          if (kanbanData.values?.[0]) {
            const epicRes = await jiraFetch(
              `/rest/agile/1.0/board/${kanbanData.values[0].id}/epic?done=false&maxResults=100`,
            );
            if (epicRes.ok) {
              const epicData = (await epicRes.json()) as {
                values?: Array<{ id: number; key: string; name: string; summary: string }>;
              };
              if (epicData.values && epicData.values.length > 0) {
                const epics = epicData.values.map(e => ({
                  id: String(e.id),
                  key: e.key,
                  summary: e.name || e.summary,
                }));
                console.log(`[VIR] Agile API (kanban): found ${epics.length} epics`);
                sendResponse({ success: true, epics });
                return;
              }
            }
          }
        }
      } else {
        const boardData = (await boardRes.json()) as { values?: Array<{ id: number }> };
        if (boardData.values?.[0]) {
          const epicRes = await jiraFetch(
            `/rest/agile/1.0/board/${boardData.values[0].id}/epic?done=false&maxResults=100`,
          );
          if (epicRes.ok) {
            const epicData = (await epicRes.json()) as {
              values?: Array<{ id: number; key: string; name: string; summary: string }>;
            };
            if (epicData.values && epicData.values.length > 0) {
              const epics = epicData.values.map(e => ({
                id: String(e.id),
                key: e.key,
                summary: e.name || e.summary,
              }));
              console.log(`[VIR] Agile API (scrum): found ${epics.length} epics`);
              sendResponse({ success: true, epics });
              return;
            }
          }
        }
      }
    } catch (agileErr) {
      console.warn('[VIR] Agile API epic fetch failed:', agileErr);
    }

    // Strategy 2: JQL with issuetype = Epic
    const jql = encodeURIComponent(
      `project = ${projectKey} AND issuetype = Epic AND statusCategory != Done ORDER BY summary ASC`,
    );
    const jqlRes = await jiraFetch(`/rest/api/3/search/jql?jql=${jql}&fields=summary&maxResults=200`);
    if (jqlRes.ok) {
      const data = (await jqlRes.json()) as {
        issues?: Array<{ id: string; key: string; fields: { summary: string } }>;
      };
      const epics = toEpics(data.issues ?? []);
      console.log(`[VIR] JQL epic query: found ${epics.length} epics in ${projectKey}`);
      if (epics.length > 0) {
        sendResponse({ success: true, epics });
        return;
      }
    }

    // Strategy 3: fetch all issues, log types, filter for epics
    const allJql = encodeURIComponent(`project = ${projectKey} AND statusCategory != Done ORDER BY created DESC`);
    const allRes = await jiraFetch(`/rest/api/3/search/jql?jql=${allJql}&fields=summary,issuetype&maxResults=200`);
    if (allRes.ok) {
      const allData = (await allRes.json()) as {
        issues?: Array<{
          id: string;
          key: string;
          fields: { summary: string; issuetype?: { id: string; name: string; hierarchyLevel?: number } };
        }>;
      };
      // Log all issue types for debugging
      const types = new Map<string, string>();
      for (const i of allData.issues ?? []) {
        const t = i.fields.issuetype;
        if (t) types.set(t.id, `${t.name} (level=${t.hierarchyLevel})`);
      }
      console.log(`[VIR] All issue types in ${projectKey}:`, JSON.stringify(Object.fromEntries(types)));

      const epics = (allData.issues ?? [])
        .filter(i => {
          const t = i.fields.issuetype;
          if (!t) return false;
          return (
            t.name.toLowerCase().includes('epic') || (typeof t.hierarchyLevel === 'number' && t.hierarchyLevel >= 1)
          );
        })
        .map(i => ({ id: i.id, key: i.key, summary: i.fields.summary }));

      console.log(`[VIR] Filtered ${epics.length} epics from ${allData.issues?.length ?? 0} issues`);
      sendResponse({ success: true, epics });
      return;
    }

    sendResponse({ success: true, epics: [] });
  } catch (err) {
    console.error('[VIR] Epic fetch error:', err);
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to fetch epics.' });
  }
};

/** Fetch issue types for a project (non-subtask types only) */
const handleFetchJiraIssueTypes = async (
  message: FetchJiraIssueTypesMessage,
  sendResponse: (response: FetchJiraIssueTypesResponse) => void,
): Promise<void> => {
  try {
    const { projectKey } = message.payload;
    const res = await jiraFetch(`/rest/api/3/project/${projectKey}/statuses`);
    if (!res.ok) {
      const text = await res.text();
      sendResponse({ success: false, error: `Failed to fetch issue types: ${res.status} ${text}` });
      return;
    }
    const data = (await res.json()) as Array<{ id: string; name: string; subtask: boolean }>;

    // Deduplicate by id and filter out subtask types
    const seen = new Set<string>();
    const issueTypes: JiraIssueType[] = [];
    for (const item of data) {
      if (item.subtask) continue;
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      issueTypes.push({ id: item.id, name: item.name, subtask: item.subtask });
    }

    sendResponse({ success: true, issueTypes });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to fetch issue types.' });
  }
};

/** Fetch users assignable to a JIRA project */
const handleFetchJiraAssignees = async (
  message: FetchJiraAssigneesMessage,
  sendResponse: (response: FetchJiraAssigneesResponse) => void,
): Promise<void> => {
  try {
    const { projectKey } = message.payload;
    const res = await jiraFetch(`/rest/api/3/user/assignable/search?project=${projectKey}&maxResults=100`);
    if (!res.ok) {
      sendResponse({ success: false, error: `Failed to fetch assignees: ${res.status}` });
      return;
    }
    const data = await res.json();
    const assignees = (
      data as Array<{ accountId: string; displayName: string; avatarUrls?: Record<string, string> }>
    ).map(user => ({
      accountId: user.accountId,
      displayName: user.displayName,
      avatarUrl: user.avatarUrls?.['24x24'],
    }));
    sendResponse({ success: true, assignees });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to fetch assignees.' });
  }
};

/** Fetch available priorities for a project — tries project-specific first, falls back to global */
const handleFetchJiraPriorities = async (
  message: FetchJiraPrioritiesMessage,
  sendResponse: (response: FetchJiraPrioritiesResponse) => void,
): Promise<void> => {
  try {
    const { projectKey } = message.payload;

    // Try project-specific priorities via priority scheme search
    const schemeRes = await jiraFetch(`/rest/api/3/priority/search?projectKeys=${projectKey}&maxResults=50`);
    if (schemeRes.ok) {
      const schemeData = (await schemeRes.json()) as { values?: Array<{ id: string; name: string }> };
      if (schemeData.values && schemeData.values.length > 0) {
        sendResponse({ success: true, priorities: schemeData.values.map(p => ({ id: p.id, name: p.name })) });
        return;
      }
    }

    // Fallback: global priorities
    const res = await jiraFetch('/rest/api/3/priority');
    if (!res.ok) {
      sendResponse({ success: false, error: `Failed to fetch priorities: ${res.status}` });
      return;
    }
    const data = (await res.json()) as Array<{ id: string; name: string }>;
    sendResponse({ success: true, priorities: data.map(p => ({ id: p.id, name: p.name })) });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to fetch priorities.' });
  }
};

/** Create a new Epic in a JIRA project */
const handleCreateJiraEpic = async (
  message: CreateJiraEpicMessage,
  sendResponse: (response: CreateJiraEpicResponse) => void,
): Promise<void> => {
  try {
    const { projectKey, epicName } = message.payload;

    // Find the Epic issue type id via project statuses endpoint
    const typesRes = await jiraFetch(`/rest/api/3/project/${projectKey}/statuses`);
    if (!typesRes.ok) {
      const text = await typesRes.text();
      sendResponse({ success: false, error: `Failed to get issue types: ${typesRes.status} ${text}` });
      return;
    }
    const types = (await typesRes.json()) as Array<{ id: string; name: string }>;
    const epicType = types.find(t => t.name.toLowerCase() === 'epic');
    if (!epicType) {
      sendResponse({ success: false, error: 'Epic issue type not found in this project.' });
      return;
    }

    const res = await jiraFetch('/rest/api/3/issue', {
      method: 'POST',
      body: JSON.stringify({
        fields: {
          project: { key: projectKey },
          issuetype: { id: epicType.id },
          summary: epicName,
        },
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      sendResponse({ success: false, error: `Failed to create epic: ${res.status} ${text}` });
      return;
    }

    const created = (await res.json()) as { id: string; key: string };
    sendResponse({
      success: true,
      epic: { id: created.id, key: created.key, summary: epicName },
    });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to create epic.' });
  }
};

/** Create a JIRA issue with ADF body and attach screenshot */
const handleCreateJiraIssue = async (
  message: CreateJiraIssueMessage,
  sendResponse: (response: CreateJiraIssueResponse) => void,
): Promise<void> => {
  try {
    const {
      projectKey,
      issueTypeId,
      epicKey,
      assigneeAccountId,
      priorityId,
      summary,
      annotatedScreenshotDataUrl,
      videoDataUrl,
    } = message.payload;

    const adfBody = buildAdfBody(message.payload);

    const issueFields: Record<string, unknown> = {
      project: { key: projectKey },
      issuetype: { id: issueTypeId },
      summary: `[Visual] ${summary.slice(0, 200)}`,
      description: adfBody,
    };

    if (epicKey) {
      // Link to parent epic
      issueFields.parent = { key: epicKey };
    }

    if (assigneeAccountId) {
      issueFields.assignee = { accountId: assigneeAccountId };
    }

    if (priorityId) {
      issueFields.priority = { id: priorityId };
    }

    const createRes = await jiraFetch('/rest/api/3/issue', {
      method: 'POST',
      body: JSON.stringify({ fields: issueFields }),
    });

    if (!createRes.ok) {
      const text = await createRes.text();
      sendResponse({ success: false, error: `Failed to create issue: ${createRes.status} ${text}` });
      return;
    }

    const created = (await createRes.json()) as { id: string; key: string; self: string };
    const { jiraDomain } = await chrome.storage.local.get('jiraDomain');
    const issueUrl = `https://${jiraDomain as string}/browse/${created.key}`;

    // --- Attach screenshot ---
    const { jiraEmail, jiraToken } = await chrome.storage.local.get(['jiraEmail', 'jiraToken']);
    const credentials = btoa(`${jiraEmail as string}:${jiraToken as string}`);
    const attachmentUrl = `https://${jiraDomain as string}/rest/api/3/issue/${created.key}/attachments`;
    const attachmentHeaders = {
      Authorization: `Basic ${credentials}`,
      Accept: 'application/json',
      'X-Atlassian-Token': 'no-check',
    };

    try {
      const screenshotBlob = dataUrlToBlob(annotatedScreenshotDataUrl);
      const formData = new FormData();
      formData.append('file', screenshotBlob, `screenshot-${created.key}.jpg`);

      // Must NOT set Content-Type — browser sets it with the correct multipart boundary
      await fetch(attachmentUrl, {
        method: 'POST',
        headers: attachmentHeaders,
        body: formData,
      });
      // Attachment errors are non-fatal — issue is already created
    } catch {
      // Attachment upload failed — issue still created, continue
    }

    // --- Attach video ---
    if (videoDataUrl) {
      try {
        const videoBlob = dataUrlToBlob(videoDataUrl);
        const ext = videoBlob.type.includes('mp4') ? 'mp4' : 'webm';
        const videoFormData = new FormData();
        videoFormData.append('file', videoBlob, `recording-${created.key}.${ext}`);

        await fetch(attachmentUrl, {
          method: 'POST',
          headers: attachmentHeaders,
          body: videoFormData,
        });
      } catch {
        // Video attachment upload failed — issue still created, continue
      }
    }

    sendResponse({ success: true, issueUrl, issueKey: created.key });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to create JIRA issue.' });
  }
};

// ---------------------------------------------------------------------------
// Comment mode handlers
// ---------------------------------------------------------------------------

/** Fetch issues in a project for the "comment on existing ticket" picker */
const handleFetchJiraProjectIssues = async (
  message: FetchJiraProjectIssuesMessage,
  sendResponse: (response: FetchJiraProjectIssuesResponse) => void,
): Promise<void> => {
  try {
    const { projectKey, query } = message.payload;
    if (!projectKey) {
      sendResponse({ success: false, error: 'Project key is required.' });
      return;
    }

    // Escape project key (uppercase letters/digits/underscore, so just use as-is) and query text
    const q = (query ?? '').trim();
    const safeQuery = q.replace(/"/g, '\\"');
    const jqlParts = [`project = ${projectKey}`];
    if (safeQuery) {
      // text ~ searches summary + description; also allow direct key match
      const keyMatch = q.match(/^([A-Z][A-Z0-9]+-\d+)$/i);
      if (keyMatch) {
        jqlParts.push(`(issuekey = "${keyMatch[1].toUpperCase()}" OR text ~ "${safeQuery}*")`);
      } else {
        jqlParts.push(`text ~ "${safeQuery}*"`);
      }
    }
    const jql = encodeURIComponent(`${jqlParts.join(' AND ')} ORDER BY updated DESC`);
    const res = await jiraFetch(`/rest/api/3/search/jql?jql=${jql}&fields=summary,issuetype&maxResults=50`);
    if (!res.ok) {
      const text = await res.text();
      sendResponse({ success: false, error: `Failed to fetch issues: ${res.status} ${text}` });
      return;
    }
    const data = (await res.json()) as {
      issues?: Array<{ key: string; fields: { summary: string; issuetype?: { name?: string } } }>;
    };
    const issues = (data.issues ?? []).map(i => ({
      key: i.key,
      summary: i.fields.summary,
      issueType: i.fields.issuetype?.name,
    }));
    sendResponse({ success: true, issues });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to fetch issues.' });
  }
};

/** Build ADF for a comment body: mention-aware text + optional attachments/environment sections */
const buildCommentAdf = (payload: AddJiraCommentMessage['payload']): AdfNode => {
  const {
    segments,
    videoDataUrl,
    videoUrl,
    videoDurationMs,
    annotatedScreenshotDataUrl,
    includeEnvironment,
    browserMetadata,
    pageUrl,
  } = payload;

  const nodes: AdfNode[] = [];

  // --- Comment body: mention-aware paragraph(s), preserve line breaks ---
  const paragraphChildren: AdfNode[] = [];
  let currentLineNodes: AdfNode[] = [];
  const flushParagraph = () => {
    nodes.push(adfParagraph(...(currentLineNodes.length > 0 ? currentLineNodes : [adfText('')])));
    currentLineNodes = [];
  };

  for (const seg of segments) {
    if (seg.type === 'mention') {
      currentLineNodes.push({
        type: 'mention',
        attrs: { id: seg.accountId, text: `@${seg.displayName}` },
      });
    } else {
      // Split text on newlines, flushing paragraphs at each newline
      const parts = seg.text.split('\n');
      parts.forEach((part, idx) => {
        if (part.length > 0) currentLineNodes.push(adfText(part));
        if (idx < parts.length - 1) flushParagraph();
      });
    }
  }
  // push final paragraph if there was any content (or if segments were empty, emit an empty paragraph to avoid 400)
  if (currentLineNodes.length > 0 || nodes.length === 0) flushParagraph();
  // silence ref to avoid unused warning (nodes already populated by flushParagraph)
  void paragraphChildren;

  // --- Recording ---
  if (videoDataUrl || videoUrl) {
    const durationSec = videoDurationMs ? Math.round(videoDurationMs / 1000) : 0;
    nodes.push(adfHeading(`Recording${durationSec ? ` (${durationSec}s)` : ''}`, 3));
    if (videoDataUrl) {
      nodes.push(adfParagraph(adfText('See attached recording.')));
    } else if (videoUrl) {
      nodes.push(adfParagraph(adfLink(`Watch recording${durationSec ? ` (${durationSec}s)` : ''}`, videoUrl)));
    }
  }

  // --- Screenshot ---
  if (annotatedScreenshotDataUrl) {
    nodes.push(adfHeading('Screenshot', 3));
    nodes.push(adfParagraph(adfText('Screenshot in the attachments.')));
  }

  // --- Environment (opt-in) ---
  if (includeEnvironment && browserMetadata) {
    const meta: BrowserMetadata = browserMetadata;
    nodes.push(adfHeading('Environment', 3));
    const envItems: AdfNode[][] = [];
    if (pageUrl) envItems.push([adfText('Page: '), adfLink(pageUrl, pageUrl)]);
    envItems.push([adfText(`Browser: ${meta.browser.name} ${meta.browser.version} (${meta.browser.engine})`)]);
    envItems.push([adfText(`OS: ${meta.os.name} ${meta.os.version}`)]);
    envItems.push([
      adfText(
        `Device: ${meta.device.type} (${meta.device.screenWidth}x${meta.device.screenHeight} @${meta.device.pixelRatio}x)`,
      ),
    ]);
    nodes.push(adfBulletList(envItems));
  }

  return adfDoc(nodes);
};

/** Add a comment to an existing JIRA issue, optionally with attachments */
const handleAddJiraComment = async (
  message: AddJiraCommentMessage,
  sendResponse: (response: AddJiraCommentResponse) => void,
): Promise<void> => {
  try {
    const { issueKey, annotatedScreenshotDataUrl, videoDataUrl } = message.payload;
    if (!issueKey) {
      sendResponse({ success: false, error: 'Issue key is required.' });
      return;
    }

    const adfBody = buildCommentAdf(message.payload);

    const res = await jiraFetch(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/comment`, {
      method: 'POST',
      body: JSON.stringify({ body: adfBody }),
    });
    if (!res.ok) {
      const text = await res.text();
      sendResponse({ success: false, error: `Failed to add comment: ${res.status} ${text}` });
      return;
    }
    const created = (await res.json()) as { id: string };

    const { jiraDomain, jiraEmail, jiraToken } = await chrome.storage.local.get([
      'jiraDomain',
      'jiraEmail',
      'jiraToken',
    ]);
    const issueUrl = `https://${jiraDomain as string}/browse/${issueKey}`;
    const commentUrl = `${issueUrl}?focusedCommentId=${created.id}`;

    // --- Attachments (attached to the issue itself; JIRA embeds them in-comment via thumbnails) ---
    if (annotatedScreenshotDataUrl || videoDataUrl) {
      const credentials = btoa(`${jiraEmail as string}:${jiraToken as string}`);
      const attachmentUrl = `https://${jiraDomain as string}/rest/api/3/issue/${encodeURIComponent(issueKey)}/attachments`;
      const attachmentHeaders = {
        Authorization: `Basic ${credentials}`,
        Accept: 'application/json',
        'X-Atlassian-Token': 'no-check',
      };

      if (annotatedScreenshotDataUrl) {
        try {
          const screenshotBlob = dataUrlToBlob(annotatedScreenshotDataUrl);
          const formData = new FormData();
          formData.append('file', screenshotBlob, `screenshot-${issueKey}-${Date.now()}.jpg`);
          await fetch(attachmentUrl, { method: 'POST', headers: attachmentHeaders, body: formData });
        } catch {
          // non-fatal
        }
      }
      if (videoDataUrl) {
        try {
          const videoBlob = dataUrlToBlob(videoDataUrl);
          const ext = videoBlob.type.includes('mp4') ? 'mp4' : 'webm';
          const videoFormData = new FormData();
          videoFormData.append('file', videoBlob, `recording-${issueKey}-${Date.now()}.${ext}`);
          await fetch(attachmentUrl, { method: 'POST', headers: attachmentHeaders, body: videoFormData });
        } catch {
          // non-fatal
        }
      }
    }

    sendResponse({ success: true, issueUrl, commentUrl, commentId: created.id });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to add comment.' });
  }
};

// ---------------------------------------------------------------------------
// Exports (grouped at end per import-x/exports-last rule)
// ---------------------------------------------------------------------------

export {
  buildAdfBody,
  handleValidateJiraLicense,
  handleValidateJiraToken,
  handleRemoveJiraToken,
  handleCheckJiraStatus,
  handleFetchJiraProjects,
  handleFetchJiraEpics,
  handleFetchJiraIssueTypes,
  handleFetchJiraAssignees,
  handleFetchJiraPriorities,
  handleFetchJiraProjectIssues,
  handleCreateJiraEpic,
  handleCreateJiraIssue,
  handleAddJiraComment,
};
