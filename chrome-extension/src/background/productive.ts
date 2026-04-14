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
    lines.push(`| Screen | ${meta.device.screenWidth}×${meta.device.screenHeight} @${meta.device.pixelRatio}x |`);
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

export const handleValidateProductiveToken = async (
  message: ValidateProductiveTokenMessage,
  sendResponse: (response: ValidateProductiveTokenResponse) => void,
): Promise<void> => {
  try {
    const { apiToken, orgId } = message.payload;

    // Step 1: Validate credentials using /people?page[size]=1 (reliable).
    const validationRes = await fetch('https://api.productive.io/api/v2/people?page[size]=1', {
      headers: {
        'X-Auth-Token': apiToken,
        'X-Organization-Id': orgId,
        Accept: 'application/vnd.api+json',
      },
    });
    if (!validationRes.ok) {
      sendResponse({ success: false, error: `Invalid credentials (${validationRes.status})` });
      return;
    }

    // Step 2: Get current user name from /people/me — falls back to company name or generic string.
    let displayName = 'Productive User';
    try {
      const meRes = await fetch('https://api.productive.io/api/v2/people/me', {
        headers: {
          'X-Auth-Token': apiToken,
          'X-Organization-Id': orgId,
          Accept: 'application/vnd.api+json',
        },
      });
      if (meRes.ok) {
        const meData = (await meRes.json()) as {
          data?: { attributes?: { first_name?: string; last_name?: string; email?: string } };
        };
        const attrs = meData?.data?.attributes;
        if (attrs?.first_name && attrs?.last_name) {
          displayName = `${attrs.first_name} ${attrs.last_name}`;
        } else if (attrs?.email) {
          displayName = attrs.email;
        }
      } else {
        // /people/me not available — try /companies for company name
        const compRes = await fetch('https://api.productive.io/api/v2/companies?page[size]=1', {
          headers: {
            'X-Auth-Token': apiToken,
            'X-Organization-Id': orgId,
            Accept: 'application/vnd.api+json',
          },
        });
        if (compRes.ok) {
          const compData = (await compRes.json()) as {
            data?: Array<{ attributes?: { name?: string } }>;
          };
          const name = compData?.data?.[0]?.attributes?.name;
          if (name) displayName = name;
        }
      }
    } catch {
      // Display name is non-critical — proceed with generic fallback
    }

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
    const res = await productiveFetch(`/task_lists?filter[project_id]=${projectId}&filter[status]=1&page[size]=200`);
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
    const res = await productiveFetch(`/people?filter[status]=1&filter[project_id]=${projectId}&page[size]=200`);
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
