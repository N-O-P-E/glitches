// chrome-extension/src/background/productive.ts
import type {
  AttachScreenshotToProductiveTaskMessage,
  AttachScreenshotToProductiveTaskResponse,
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

  parts.push(
    `<hr><p><em>Reported via <a href="https://visual-issue-reporter.studionope.nl">Visual Issue Reporter</a></em></p>`,
  );

  return parts.join('\n');
};

const S3_BUCKET = 'https://productive-files-production.s3.eu-west-1.amazonaws.com';

const attachMediaToProductiveTask = async (taskId: string, dataUrl: string, fileName: string): Promise<void> => {
  const [header, base64] = dataUrl.split(',');
  const contentType = header.split(':')[1]?.split(';')[0] ?? 'application/octet-stream';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const blob = new Blob([bytes], { type: contentType });

  // Step 1: Create attachment record (attachable_type 'comment' lowercase — confirmed via test script)
  const createRes = await productiveFetch('/attachments', {
    method: 'POST',
    body: JSON.stringify({
      data: {
        type: 'attachments',
        attributes: { name: fileName, content_type: contentType, size: blob.size, attachable_type: 'comment' },
      },
    }),
  });
  if (!createRes.ok) {
    console.error('[VIR] Productive media attach step 1 failed', createRes.status);
    return;
  }
  const createData = (await createRes.json()) as {
    data?: { id: string; attributes?: { aws_policy?: Record<string, string> } };
  };
  const attachmentId = createData.data?.id;
  // aws_policy IS the fields — no nested .url or .fields property
  const awsPolicy = createData.data?.attributes?.aws_policy;
  if (!attachmentId || !awsPolicy) {
    console.error('[VIR] Productive media attach: no policy');
    return;
  }

  // Step 2: Upload to S3
  const formData = new FormData();
  Object.entries(awsPolicy).forEach(([k, v]) => {
    if (k !== 'file') formData.append(k, v);
  });
  formData.append('file', blob, fileName);
  const s3Res = await fetch(S3_BUCKET, { method: 'POST', body: formData });
  if (!s3Res.ok) {
    console.error('[VIR] Productive media attach S3 failed', s3Res.status);
    return;
  }
  const s3Location =
    s3Res.headers.get('Location') ?? `${S3_BUCKET}/${awsPolicy['key'] ?? ''}`.replace(/([^:])\/\/+/, '$1/');

  // Step 3: Confirm upload
  const patchRes = await productiveFetch(`/attachments/${attachmentId}`, {
    method: 'PATCH',
    body: JSON.stringify({ data: { type: 'attachments', id: attachmentId, attributes: { temp_url: s3Location } } }),
  });
  if (!patchRes.ok) {
    console.error('[VIR] Productive media attach step 3 failed', patchRes.status);
    return;
  }

  // Step 4: PATCH task to link attachment (comment endpoints all return 422 — confirmed via test script)
  const taskPatch = await productiveFetch(`/tasks/${taskId}`, {
    method: 'PATCH',
    body: JSON.stringify({
      data: {
        type: 'tasks',
        id: taskId,
        relationships: { attachments: { data: [{ type: 'attachments', id: attachmentId }] } },
      },
    }),
  });
  if (!taskPatch.ok) console.error('[VIR] Productive media attach step 4 failed', taskPatch.status);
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
    const { projectId, taskListId, title, assigneeId, screenshotDataUrl } = message.payload;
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

    // Auto-attach screenshot in the background — don't block task creation on this
    if (taskId && screenshotDataUrl) {
      void (async () => {
        try {
          await handleAttachScreenshotToProductiveTask(
            { type: 'ATTACH_SCREENSHOT_TO_PRODUCTIVE_TASK', payload: { taskId, screenshotDataUrl } },
            () => {},
          );
        } catch {
          // Attachment failure is non-fatal
        }
      })();
    }

    // Auto-attach video recording if available as data URL
    if (taskId && message.payload.videoDataUrl) {
      const videoDataUrl = message.payload.videoDataUrl;
      const ext = videoDataUrl.split(';')[0]?.split('/')[1] ?? 'mp4';
      void (async () => {
        try {
          await attachMediaToProductiveTask(taskId, videoDataUrl, `recording.${ext}`);
        } catch {
          // Non-fatal
        }
      })();
    }

    sendResponse({ success: true, taskUrl, taskId });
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

    // Decode data URL to blob
    const [header, base64] = screenshotDataUrl.split(',');
    const contentType = header.split(':')[1]?.split(';')[0] ?? 'image/jpeg';
    const ext = contentType.split('/')[1] ?? 'jpg';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const blob = new Blob([bytes], { type: contentType });
    const fileName = `screenshot.${ext}`;

    // Step 1: Create attachment record
    // attachable_type must be 'comment' (lowercase) — confirmed via test script
    const createRes = await productiveFetch('/attachments', {
      method: 'POST',
      body: JSON.stringify({
        data: {
          type: 'attachments',
          attributes: { name: fileName, content_type: contentType, size: blob.size, attachable_type: 'comment' },
        },
      }),
    });
    if (!createRes.ok) {
      console.error('[VIR] Productive attachment step 1 failed', createRes.status);
      sendResponse({ success: false, error: `Create attachment failed (${createRes.status})` });
      return;
    }
    const createData = (await createRes.json()) as {
      data?: { id: string; attributes?: { aws_policy?: Record<string, string> } };
    };
    const attachmentId = createData.data?.id;
    // aws_policy IS the fields object directly — no nested .url or .fields
    const awsPolicy = createData.data?.attributes?.aws_policy;
    if (!attachmentId || !awsPolicy) {
      console.error('[VIR] Productive attachment step 1: no policy');
      sendResponse({ success: false, error: 'No S3 upload policy returned' });
      return;
    }

    // Step 2: Upload to S3 — bucket URL is fixed, policy fields go directly in FormData
    const S3_BUCKET = 'https://productive-files-production.s3.eu-west-1.amazonaws.com';
    const formData = new FormData();
    Object.entries(awsPolicy).forEach(([k, v]) => {
      if (k !== 'file') formData.append(k, v);
    });
    formData.append('file', blob, fileName);
    const s3Res = await fetch(S3_BUCKET, { method: 'POST', body: formData });
    // success_action_status is '201' so S3 returns 201 Created with a Location header
    if (!s3Res.ok) {
      console.error('[VIR] Productive attachment step 2 S3 failed', s3Res.status);
      sendResponse({ success: false, error: `S3 upload failed (${s3Res.status})` });
      return;
    }
    const s3Location =
      s3Res.headers.get('Location') ?? `${S3_BUCKET}/${awsPolicy['key'] ?? ''}`.replace(/([^:])\/\/+/, '$1/');

    // Step 3: Update attachment with S3 URL
    const patchRes = await productiveFetch(`/attachments/${attachmentId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        data: { type: 'attachments', id: attachmentId, attributes: { temp_url: s3Location } },
      }),
    });
    if (!patchRes.ok) {
      console.error('[VIR] Productive attachment step 3 failed', patchRes.status);
      sendResponse({ success: false, error: `Confirm upload failed (${patchRes.status})` });
      return;
    }

    // Step 4: PATCH the task to link the attachment — confirmed working via test script
    // (creating a comment with subject/commentable all return 422; direct task PATCH works)
    const taskPatchRes = await productiveFetch(`/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        data: {
          type: 'tasks',
          id: taskId,
          relationships: { attachments: { data: [{ type: 'attachments', id: attachmentId }] } },
        },
      }),
    });
    if (!taskPatchRes.ok) {
      console.error('[VIR] Productive attachment step 4 failed', taskPatchRes.status);
      sendResponse({ success: false, error: `Link attachment failed (${taskPatchRes.status})` });
      return;
    }

    sendResponse({ success: true });
  } catch (err) {
    console.error('[VIR] Productive attachment error', err);
    sendResponse({ success: false, error: err instanceof Error ? err.message : 'Attachment failed.' });
  }
};
