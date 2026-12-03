// chrome-extension/src/background/productive.ts
import type {
  AppendCrossLinksToProductiveTaskMessage,
  AttachScreenshotToProductiveTaskMessage,
  AttachScreenshotToProductiveTaskResponse,
  CheckProductiveStatusResponse,
  CreateProductiveTaskMessage,
  CreateProductiveTaskResponse,
  FetchPageIssuesProductiveMessage,
  FetchPageIssuesResponse,
  FetchProductivePeopleMessage,
  FetchProductivePeopleResponse,
  FetchProductiveProjectsResponse,
  FetchProductiveTaskListsMessage,
  FetchProductiveTaskListsResponse,
  LinkedTracker,
  PageIssue,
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

/** Escape HTML special chars in user-supplied strings */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Build an HTML task description — Productive renders HTML in its rich text fields */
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

  const parts: string[] = [];

  if (videoUrl) {
    const durationSec = videoDurationMs ? Math.round(videoDurationMs / 1000) : 0;
    parts.push(
      `<h3>Recording${durationSec ? ` (${durationSec}s)` : ''}</h3>` +
        `<p><a href="${esc(videoUrl)}">Watch recording</a></p>`,
    );
  }

  parts.push(`<h3>Description</h3><p>${esc(description).replace(/\n/g, '<br>')}</p>`);

  const detailRows: string[] = [
    `<tr><td><strong>Page</strong></td><td><a href="${esc(pageUrl)}">${esc(pageUrl)}</a></td></tr>`,
    `<tr><td><strong>Viewport</strong></td><td>${viewportWidth} × ${viewportHeight}</td></tr>`,
  ];
  if (region) {
    detailRows.push(
      `<tr><td><strong>Region</strong></td><td>x:${Math.round(region.x)}, y:${Math.round(region.y)}, ${Math.round(region.width)}×${Math.round(region.height)}</td></tr>`,
    );
  }
  parts.push(`<h3>Details</h3><table>${detailRows.join('')}</table>`);

  if (browserMetadata) {
    const meta: BrowserMetadata = browserMetadata;
    const envRows = [
      `<tr><td><strong>Browser</strong></td><td>${esc(meta.browser.name)} ${esc(meta.browser.version)}</td></tr>`,
      `<tr><td><strong>OS</strong></td><td>${esc(meta.os.name)} ${esc(meta.os.version)}</td></tr>`,
      `<tr><td><strong>Screen</strong></td><td>${meta.device.screenWidth}×${meta.device.screenHeight} @${meta.device.pixelRatio}x</td></tr>`,
      `<tr><td><strong>Color Scheme</strong></td><td>${esc(meta.device.colorScheme)}</td></tr>`,
    ];
    parts.push(`<h3>Environment</h3><table>${envRows.join('')}</table>`);

    if (meta.shopify) {
      const sh = meta.shopify;
      const shopifyRows = [
        `<tr><td><strong>Store</strong></td><td>${esc(sh.storeName)} (${esc(sh.storeHandle)})</td></tr>`,
        `<tr><td><strong>Environment</strong></td><td>${esc(sh.environment)}</td></tr>`,
        ...(sh.themeName ? [`<tr><td><strong>Theme</strong></td><td>${esc(sh.themeName)}</td></tr>`] : []),
        ...(sh.template ? [`<tr><td><strong>Template</strong></td><td>${esc(sh.template)}</td></tr>`] : []),
      ];
      parts.push(`<h3>Shopify</h3><table>${shopifyRows.join('')}</table>`);
    }

    if (meta.consoleErrors && meta.consoleErrors.length > 0) {
      const errorItems = meta.consoleErrors
        .map(e => `<li>[${esc(e.level)}] ${new Date(e.timestamp).toLocaleTimeString()} — ${esc(e.message)}</li>`)
        .join('');
      parts.push(`<h3>Console Errors</h3><ul>${errorItems}</ul>`);
    }
  }

  if (htmlSnippet) {
    parts.push(`<h3>HTML Snippet</h3><pre><code>${esc(htmlSnippet)}</code></pre>`);
  }

  parts.push(`<hr><p><em>Reported via <a href="https://glitches.studionope.nl">Glitches</a></em></p>`);

  return parts.join('\n');
};

const platformDisplayName = (platform: LinkedTracker['platform']): string =>
  platform === 'github' ? 'GitHub' : platform === 'jira' ? 'Jira' : 'Productive';

// Find-or-create the `visual-issue` tag in the active workspace and cache the
// id in storage so we only hit `/tags` once per workspace. Mirrors the
// `visual-issue` label we attach to GitHub issues, so Productive views can
// filter or group Glitches-created tasks the same way. Returns null on any
// failure (auth, missing scope, network) — task creation still succeeds.
const VISUAL_ISSUE_TAG_NAME = 'visual-issue';
const ensureVisualIssueTag = async (): Promise<string | null> => {
  try {
    const cached = await chrome.storage.local.get('productiveVisualIssueTagId');
    const cachedId = cached.productiveVisualIssueTagId;
    if (typeof cachedId === 'string' && cachedId.length > 0) return cachedId;

    // Look up first — avoids creating duplicates if the tag already exists.
    const lookup = await productiveFetch(
      `/tags?filter[name]=${encodeURIComponent(VISUAL_ISSUE_TAG_NAME)}&page[size]=1`,
    );
    if (lookup.ok) {
      const data = (await lookup.json()) as { data?: Array<{ id: string; attributes?: { name?: string } }> };
      const match = data.data?.find(t => t.attributes?.name === VISUAL_ISSUE_TAG_NAME) ?? data.data?.[0];
      if (match?.id) {
        await chrome.storage.local.set({ productiveVisualIssueTagId: match.id });
        return match.id;
      }
    }

    // Create — color 13 is Productive's amber/orange palette slot, close to
    // the Glitches accent and visually distinct from common workflow tags.
    const create = await productiveFetch('/tags', {
      method: 'POST',
      body: JSON.stringify({ data: { type: 'tags', attributes: { name: VISUAL_ISSUE_TAG_NAME, color: 13 } } }),
    });
    if (create.ok) {
      const created = (await create.json()) as { data?: { id?: string } };
      const id = created.data?.id;
      if (id) {
        await chrome.storage.local.set({ productiveVisualIssueTagId: id });
        return id;
      }
    }
  } catch {
    /* best-effort — task creation must not fail because tagging failed */
  }
  return null;
};

// --- Page-issues lookup helpers (used by handleFetchPageIssuesProductive) ---

const normalizeHostnameForLookup = (hostname: string): string => hostname.toLowerCase().replace(/^www\./, '');

const normalizePathnameForLookup = (pathname: string): string => {
  const trimmed = pathname.trim();
  if (!trimmed || trimmed === '/') return '/';
  const withoutTrailingSlash = trimmed.replace(/\/+$/, '');
  return withoutTrailingSlash || '/';
};

/** Pull every `<a href="…">` URL out of the HTML description so we can match by hostname+path. */
const extractHtmlLinks = (html: string): string[] => {
  const urls: string[] = [];
  const hrefRe = /<a\s+[^>]*href\s*=\s*"([^"]+)"/gi;
  let m: RegExpExecArray | null;
  while ((m = hrefRe.exec(html)) !== null) {
    urls.push(m[1]);
  }
  return urls;
};

interface ProductiveTaskRecord {
  id: string;
  attributes?: {
    title?: string;
    description?: string | null;
    closed?: boolean;
    closed_at?: string | null;
    created_at?: string;
  };
}

interface ProductiveTaskListResponse {
  data?: ProductiveTaskRecord[];
}

const buildCrossLinkHtml = (links: LinkedTracker[]): string => {
  const items = links
    .map(l => {
      const labelPart = l.label ? `${esc(l.label)} — ` : '';
      return `<li><strong>${esc(platformDisplayName(l.platform))}:</strong> ${labelPart}<a href="${esc(l.url)}">${esc(l.url)}</a></li>`;
    })
    .join('');
  // No leading <hr> — this block now slots between Description and Details
  // (handled by handleAppendCrossLinksToProductiveTask), so the existing
  // section headings provide the visual separation.
  return `<h3>Linked tickets</h3><ul>${items}</ul>`;
};

const S3_BUCKET = 'https://productive-files-production.s3.eu-west-1.amazonaws.com';

/**
 * Upload a file to Productive's S3 storage (steps 1–3: create record → S3 → confirm).
 * Returns the attachment ID on success, null on failure.
 * Step 4 (linking to the task) must be done separately via linkAttachmentsToTask
 * so multiple files can be linked in a single PATCH (JSON:API replaces the whole set).
 */
const uploadAttachmentFile = async (dataUrl: string, fileName: string): Promise<string | null> => {
  // Split on the unambiguous `;base64,` marker rather than the first comma.
  // WebM recordings produce `data:video/webm;codecs=vp9,opus;base64,...`,
  // and `dataUrl.split(',')` would peel off `opus;base64,<binary>` as the
  // "data" part — the upload then writes that raw text into Productive.
  const marker = ';base64,';
  const markerIdx = dataUrl.indexOf(marker);
  if (markerIdx === -1) return null;
  const header = dataUrl.slice(5, markerIdx); // strip leading "data:"
  const base64 = dataUrl.slice(markerIdx + marker.length);
  const contentType = header || 'application/octet-stream';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const blob = new Blob([bytes], { type: contentType });

  // Step 1: Create attachment record (attachable_type: 'task' → Attachments tab)
  const createRes = await productiveFetch('/attachments', {
    method: 'POST',
    body: JSON.stringify({
      data: {
        type: 'attachments',
        attributes: { name: fileName, content_type: contentType, size: blob.size, attachable_type: 'task' },
      },
    }),
  });
  if (!createRes.ok) return null;
  const createData = (await createRes.json()) as {
    data?: { id: string; attributes?: { aws_policy?: Record<string, string> } };
  };
  const attachmentId = createData.data?.id;
  const awsPolicy = createData.data?.attributes?.aws_policy;
  if (!attachmentId || !awsPolicy) return null;

  // Step 2: Upload to S3
  const formData = new FormData();
  Object.entries(awsPolicy).forEach(([k, v]) => {
    if (k !== 'file') formData.append(k, v);
  });
  formData.append('file', blob, fileName);
  const s3Res = await fetch(S3_BUCKET, { method: 'POST', body: formData });
  if (!s3Res.ok) return null;
  const s3Location =
    s3Res.headers.get('Location') ?? `${S3_BUCKET}/${awsPolicy['key'] ?? ''}`.replace(/([^:])\/\/+/, '$1/');

  // Step 3: Confirm S3 upload
  const patchRes = await productiveFetch(`/attachments/${attachmentId}`, {
    method: 'PATCH',
    body: JSON.stringify({ data: { type: 'attachments', id: attachmentId, attributes: { temp_url: s3Location } } }),
  });
  if (!patchRes.ok) return null;

  return attachmentId;
};

/**
 * Link one or more attachments to a task in a single PATCH (avoids overwriting when
 * attaching multiple files — JSON:API PATCH on relationships replaces the entire set).
 */
const linkAttachmentsToTask = async (taskId: string, attachmentIds: string[]): Promise<void> => {
  if (attachmentIds.length === 0) return;
  const response = await productiveFetch(`/tasks/${taskId}`, {
    method: 'PATCH',
    body: JSON.stringify({
      data: {
        type: 'tasks',
        id: taskId,
        relationships: {
          attachments: { data: attachmentIds.map(id => ({ type: 'attachments', id })) },
        },
      },
    }),
  });
  if (!response.ok) throw new Error(`Could not link Productive attachments: ${response.status}`);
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

    // Step 2: Get organization name from /organizations.
    // /people/me returns 404 for API tokens (not tied to a specific user).
    // /people list returns alphabetical order (wrong person).
    // /organizations reliably returns the org name (e.g. "Ask Phill").
    let displayName = 'Productive';
    try {
      const orgRes = await fetch('https://api.productive.io/api/v2/organizations', {
        headers: {
          'X-Auth-Token': apiToken,
          'X-Organization-Id': orgId,
          Accept: 'application/vnd.api+json',
        },
      });
      if (orgRes.ok) {
        const orgData = (await orgRes.json()) as {
          data?: Array<{ id: string; attributes?: { name?: string } }>;
        };
        const name = orgData?.data?.find(o => o.id === orgId)?.attributes?.name ?? orgData?.data?.[0]?.attributes?.name;
        if (name) displayName = name;
      }
    } catch {
      // Display name is non-critical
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
    const { projectId, taskListId, title, assigneeId, screenshotDataUrl } = message.payload;
    const descriptionText = buildProductiveDescription(message.payload);
    const tagId = await ensureVisualIssueTag();

    const body: Record<string, unknown> = {
      data: {
        type: 'tasks',
        attributes: {
          title: title.slice(0, 200),
          description: descriptionText,
        },
        relationships: {
          project: { data: { type: 'projects', id: projectId } },
          task_list: { data: { type: 'task_lists', id: taskListId } },
          ...(tagId ? { tags: { data: [{ type: 'tags', id: tagId }] } } : {}),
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

    // Upload screenshot + video in parallel, then link all attachments in one PATCH before reporting success.
    // (JSON:API PATCH replaces the whole relationship set, so a single call is required to avoid
    //  the second attachment overwriting the first).
    // The side panel may have already uploaded the video directly (recording
    // bytes routinely exceed the runtime-message limit, so videoDataUrl is
    // unreliable). We accept those ids via `preUploadedAttachmentIds` and
    // skip re-uploading them here.
    const preUploadedIds = message.payload.preUploadedAttachmentIds ?? [];
    const videoDataUrl = message.payload.videoDataUrl;
    let attachmentWarning: string | undefined;
    if (taskId && (screenshotDataUrl || videoDataUrl || preUploadedIds.length > 0)) {
      try {
        const ext = videoDataUrl ? (videoDataUrl.split(';')[0]?.split('/')[1] ?? 'mp4') : 'mp4';
        const [screenshotId, videoId] = await Promise.all([
          screenshotDataUrl ? uploadAttachmentFile(screenshotDataUrl, 'screenshot.jpg').catch(() => null) : null,
          videoDataUrl ? uploadAttachmentFile(videoDataUrl, `recording.${ext}`).catch(() => null) : null,
        ]);
        if ((screenshotDataUrl && !screenshotId) || (videoDataUrl && !videoId)) {
          attachmentWarning =
            'The Productive task was created, but a captured screenshot or recording could not be attached.';
        }
        const ids = [...preUploadedIds, screenshotId, videoId].filter((id): id is string => !!id);
        await linkAttachmentsToTask(taskId, ids);
      } catch {
        attachmentWarning =
          'The Productive task was created, but its attachments could not be linked. Please add the images to the task manually.';
      }
    }

    sendResponse({ success: true, taskUrl, taskId, attachmentWarning });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to create task.' });
  }
};

export const handleAttachScreenshotToProductiveTask = async (
  message: AttachScreenshotToProductiveTaskMessage,
  sendResponse: (response: AttachScreenshotToProductiveTaskResponse) => void,
): Promise<void> => {
  try {
    const { taskId, screenshotDataUrl } = message.payload;
    const contentType = screenshotDataUrl.split(',')[0]?.split(':')[1]?.split(';')[0] ?? 'image/jpeg';
    const ext = contentType.split('/')[1] ?? 'jpg';

    const attachmentId = await uploadAttachmentFile(screenshotDataUrl, `screenshot.${ext}`);
    if (!attachmentId) {
      sendResponse({ success: false, error: 'Upload failed' });
      return;
    }
    await linkAttachmentsToTask(taskId, [attachmentId]);
    sendResponse({ success: true });
  } catch (err) {
    console.error('[VIR] Productive attachment error', err);
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Attachment failed.' });
  }
};

export const handleAppendCrossLinksToProductiveTask = async (
  message: AppendCrossLinksToProductiveTaskMessage,
  sendResponse: (response: { success: boolean; error?: string }) => void,
): Promise<void> => {
  try {
    const { taskId, links } = message.payload;
    if (!links?.length) {
      sendResponse({ success: true });
      return;
    }
    // Fetch existing description so we append rather than replace.
    const getRes = await productiveFetch(`/tasks/${taskId}`);
    if (!getRes.ok) {
      sendResponse({ success: false, error: `Failed to fetch task: ${getRes.status}` });
      return;
    }
    const existing = (await getRes.json()) as { data?: { attributes?: { description?: string | null } } };
    const currentDescription = existing.data?.attributes?.description ?? '';
    const linkedHtml = buildCrossLinkHtml(links);
    // Insert before the Details heading so cross-links sit between
    // Description and Details. Fall back to appending if the heading is
    // missing (older tasks, manual edits).
    const detailsIdx = currentDescription.indexOf('<h3>Details</h3>');
    const newDescription =
      detailsIdx >= 0
        ? `${currentDescription.slice(0, detailsIdx)}${linkedHtml}${currentDescription.slice(detailsIdx)}`
        : `${currentDescription}\n<hr>${linkedHtml}`;
    const patchRes = await productiveFetch(`/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        data: { type: 'tasks', id: taskId, attributes: { description: newDescription } },
      }),
    });
    if (!patchRes.ok) {
      const text = await patchRes.text();
      sendResponse({ success: false, error: `Failed to update task: ${patchRes.status} ${text}` });
      return;
    }
    sendResponse({ success: true });
  } catch (err) {
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Failed to append cross-links' });
  }
};

export const handleFetchPageIssuesProductive = async (
  message: FetchPageIssuesProductiveMessage,
  sendResponse: (response: FetchPageIssuesResponse) => void,
): Promise<void> => {
  try {
    let normalizedHostname = '';
    let normalizedPathname = '';
    try {
      const url = new URL(message.payload.pageUrl);
      normalizedHostname = normalizeHostnameForLookup(url.hostname);
      normalizedPathname = normalizePathnameForLookup(url.pathname);
    } catch {
      sendResponse({ success: false, error: 'Invalid page URL' });
      return;
    }

    const { productiveOrgId } = await chrome.storage.local.get('productiveOrgId');
    if (typeof productiveOrgId !== 'string' || !productiveOrgId) {
      sendResponse({ success: true, issues: [] });
      return;
    }

    // Strategy: query in parallel and merge.
    //   1. `filter[tag_id]` against the `visual-issue` tag — every task
    //      created since we started tagging is guaranteed to surface here.
    //   2. `filter[query]` against the bare hostname — catches older tasks
    //      created before the tag existed, plus any tasks the tag didn't
    //      stick on (e.g. token without `tags:write` scope on the first
    //      run).
    // Then dedupe by id and run the URL match client-side.
    const tagId = await ensureVisualIssueTag();

    const queries: string[] = [];
    if (tagId) {
      const tagged = new URLSearchParams({
        'filter[tag_id]': tagId,
        'page[size]': '200',
        sort: '-updated_at',
      });
      queries.push(`/tasks?${tagged.toString()}`);
    }
    // Productive's `filter[query]` searches title text reliably but can
    // miss things buried inside HTML descriptions. Two queries cover both
    // surfaces: hostname (matches the page-URL line in the body when the
    // index is in a good mood), and `[Visual]` to catch older tasks that
    // still carry the legacy title prefix.
    for (const q of [normalizedHostname, '[Visual]']) {
      const params = new URLSearchParams({
        'filter[query]': q,
        'page[size]': '200',
        sort: '-updated_at',
      });
      queries.push(`/tasks?${params.toString()}`);
    }

    const responses = await Promise.allSettled(queries.map(q => productiveFetch(q)));
    const recordsById = new Map<string, ProductiveTaskRecord>();
    for (const r of responses) {
      if (r.status !== 'fulfilled' || !r.value.ok) continue;
      const data = (await r.value.json()) as ProductiveTaskListResponse;
      for (const record of data.data ?? []) {
        recordsById.set(record.id, record);
      }
    }
    const records = Array.from(recordsById.values());
    const issues: PageIssue[] = [];
    for (const record of records) {
      const title = record.attributes?.title ?? '';
      const desc = record.attributes?.description ?? '';
      // Skip non-Glitches tasks — every Glitches submission injects this
      // signature link into the description (see productive.ts ~115).
      if (!desc.includes('glitches.studionope.nl')) continue;
      const urls = extractHtmlLinks(desc);
      const matched = urls.some(raw => {
        try {
          const u = new URL(raw);
          return (
            normalizeHostnameForLookup(u.hostname) === normalizedHostname &&
            normalizePathnameForLookup(u.pathname) === normalizedPathname
          );
        } catch {
          return false;
        }
      });
      if (!matched) continue;
      issues.push({
        number: 0,
        key: record.id,
        title,
        state: record.attributes?.closed ? 'closed' : 'open',
        html_url: `https://app.productive.io/${productiveOrgId}/tasks/${record.id}`,
        created_at: record.attributes?.created_at ?? new Date().toISOString(),
        platform: 'productive',
      });
    }
    sendResponse({ success: true, issues });
  } catch (err) {
    sendResponse({
      success: false,
      error: err instanceof Error ? err.message : 'Failed to fetch Productive page issues.',
    });
  }
};
