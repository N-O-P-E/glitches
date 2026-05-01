// Productive attachment upload, side-panel side. Mirrors the 3-step flow in
// chrome-extension/src/background/productive.ts → `uploadAttachmentFile`.
//
// We do the upload here (instead of forwarding bytes to the background) so
// large recordings can clear Chrome's `runtime.sendMessage` size limit.
// Once the upload finishes, we pass the resulting attachment id to
// `CREATE_PRODUCTIVE_TASK`, which just links it.

const PRODUCTIVE_API_BASE = 'https://api.productive.io/api/v2';
const S3_BUCKET = 'https://productive-files-production.s3.eu-west-1.amazonaws.com';

const productiveFetch = async (path: string, options: RequestInit = {}): Promise<Response> => {
  const { productiveApiToken, productiveOrgId } = await chrome.storage.local.get([
    'productiveApiToken',
    'productiveOrgId',
  ]);
  if (!productiveApiToken || !productiveOrgId) throw new Error('Productive credentials not configured.');

  const headers = new Headers(options.headers);
  headers.set('X-Auth-Token', productiveApiToken as string);
  headers.set('X-Organization-Id', productiveOrgId as string);
  headers.set('Content-Type', 'application/vnd.api+json');
  headers.set('Accept', 'application/vnd.api+json');

  return fetch(`${PRODUCTIVE_API_BASE}${path}`, { ...options, headers });
};

const uploadFromBlob = async (blob: Blob, fileName: string): Promise<string | null> => {
  // Step 1: Create attachment record (attachable_type: 'task' → Attachments tab).
  const createRes = await productiveFetch('/attachments', {
    method: 'POST',
    body: JSON.stringify({
      data: {
        type: 'attachments',
        attributes: {
          name: fileName,
          content_type: blob.type || 'application/octet-stream',
          size: blob.size,
          attachable_type: 'task',
        },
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

  // Step 2: Upload to S3.
  const formData = new FormData();
  Object.entries(awsPolicy).forEach(([k, v]) => {
    if (k !== 'file') formData.append(k, v);
  });
  formData.append('file', blob, fileName);
  const s3Res = await fetch(S3_BUCKET, { method: 'POST', body: formData });
  if (!s3Res.ok) return null;
  const s3Location =
    s3Res.headers.get('Location') ?? `${S3_BUCKET}/${awsPolicy['key'] ?? ''}`.replace(/([^:])\/\/+/, '$1/');

  // Step 3: Confirm S3 upload by writing temp_url back to the attachment.
  const patchRes = await productiveFetch(`/attachments/${attachmentId}`, {
    method: 'PATCH',
    body: JSON.stringify({ data: { type: 'attachments', id: attachmentId, attributes: { temp_url: s3Location } } }),
  });
  if (!patchRes.ok) return null;

  return attachmentId;
};

/**
 * Decode a base64 `data:` URL into a typed `Blob`.
 *
 * We can't use `fetch(dataUrl).then(r => r.blob())` here: WebM recordings
 * carry a codec parameter like `codecs=vp9,opus`, and the embedded comma
 * makes the URL malformed under RFC 2397. Chrome's data-URL parser splits
 * at the first comma, leaving `opus;base64,<binary>` as the "payload" —
 * which then uploads as plain text and renders as garbage in Productive.
 *
 * Splitting on the unambiguous `;base64,` marker side-steps that.
 */
const dataUrlToBlob = (dataUrl: string): Blob => {
  const marker = ';base64,';
  const idx = dataUrl.indexOf(marker);
  if (idx === -1) {
    // Non-base64 data URL — pass through to the browser parser; codec-comma
    // bug doesn't affect raw-text data URLs the same way.
    throw new Error('Expected a base64 data URL');
  }
  const header = dataUrl.slice(5, idx); // strip the leading "data:"
  const base64 = dataUrl.slice(idx + marker.length);
  const contentType = header || 'application/octet-stream';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: contentType });
};

const uploadFromDataUrl = async (dataUrl: string, fileName: string): Promise<string | null> => {
  try {
    const blob = dataUrlToBlob(dataUrl);
    return await uploadFromBlob(blob, fileName);
  } catch {
    return null;
  }
};

export const uploadProductiveAttachmentFromBlob = uploadFromBlob;
/**
 * Convenience wrapper — accepts a `data:` URL and returns the resulting
 * attachment id (or null on failure). The conversion to Blob happens
 * locally so we never touch the runtime-message channel with the bytes.
 */
export const uploadProductiveAttachmentFromDataUrl = uploadFromDataUrl;
