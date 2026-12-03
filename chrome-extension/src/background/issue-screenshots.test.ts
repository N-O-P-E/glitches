import { uploadIssueScreenshots } from './issue-screenshots';
import { handleCreateProductiveTask } from './productive';
import { parseIssueScreenshot, validateScreenshotFiles } from '@extension/shared';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CreateProductiveTaskMessage, CreateProductiveTaskResponse } from '@extension/shared';
import type { TestContext } from 'node:test';

const png = 'data:image/png;base64,aGVsbG8=';
const image = { name: 'screenshot.png', type: 'image/png', size: 5 };

test('accepts multiple supported image formats within the upload limits', () => {
  validateScreenshotFiles([
    image,
    { ...image, type: 'image/jpeg' },
    { ...image, type: 'image/webp' },
    { ...image, type: 'image/gif' },
  ]);
  assert.deepEqual(parseIssueScreenshot({ name: 'screenshot.png', dataUrl: png }), image);
});

test('rejects non-images, empty files, too many images and oversized batches', () => {
  assert.throws(() => validateScreenshotFiles([{ ...image, type: 'text/plain' }]), /use PNG/);
  assert.throws(() => validateScreenshotFiles([{ ...image, type: 'image/svg+xml' }]), /use PNG/);
  assert.throws(() => validateScreenshotFiles([{ ...image, size: 0 }]), /empty/);
  assert.throws(() => validateScreenshotFiles(Array(6).fill(image)), /up to 5/);
  assert.throws(() => validateScreenshotFiles([{ ...image, size: 5 * 1024 * 1024 + 1 }]), /5 MB/);
  assert.throws(() => validateScreenshotFiles(Array(3).fill({ ...image, size: 4 * 1024 * 1024 })), /10 MB/);
});

test('GitHub uploads every screenshot with its MIME type and embeds every returned URL', async () => {
  const uploads: Array<{ name: string; contentType: string }> = [];
  const body = await uploadIssueScreenshots(
    [
      { name: 'bad]name![x](url).png', dataUrl: png },
      { name: 'second.webp', dataUrl: png.replace('image/png', 'image/webp') },
    ],
    async file => {
      uploads.push(file);
      return `https://github.com/studio/site/releases/download/screenshots/image-${uploads.length}`;
    },
  );
  assert.equal(uploads.length, 2);
  assert.equal(uploads[0].contentType, 'image/png');
  assert.equal(uploads[1].contentType, 'image/webp');
  assert.match(uploads[0].name, /^extra-screenshot-.*\.png$/);
  assert.notEqual(uploads[0].name, uploads[1].name);
  assert.match(
    body,
    /!\[Extra screenshot 1\]\(https:\/\/github.com\/studio\/site\/releases\/download\/screenshots\/image-1\)/,
  );
  assert.match(
    body,
    /!\[Extra screenshot 2\]\(https:\/\/github.com\/studio\/site\/releases\/download\/screenshots\/image-2\)/,
  );
  assert.ok(!body.includes('bad]name'));
});

test('GitHub validates the whole batch before uploading and reports upload failures', async () => {
  let uploads = 0;
  await assert.rejects(
    uploadIssueScreenshots(
      [
        { name: 'valid.png', dataUrl: png },
        { name: 'invalid.svg', dataUrl: 'data:image/svg+xml;base64,aGVsbG8=' },
      ],
      async () => {
        uploads++;
        return 'url';
      },
    ),
    /Invalid screenshot/,
  );
  assert.equal(uploads, 0);
  await assert.rejects(
    uploadIssueScreenshots([{ name: 'valid.png', dataUrl: png }], async () => {
      throw new Error('Upload failed');
    }),
    /Upload failed/,
  );
  assert.equal(
    await uploadIssueScreenshots([], async () => {
      throw new Error('Unexpected upload');
    }),
    '',
  );
});

const productivePayload: CreateProductiveTaskMessage = {
  type: 'CREATE_PRODUCTIVE_TASK',
  payload: {
    projectId: '100',
    taskListId: '200',
    title: 'Layout problem',
    description: 'The header overlaps.',
    pageUrl: 'https://example.com/path',
    viewportWidth: 1000,
    viewportHeight: 800,
    preUploadedAttachmentIds: ['extra-1', 'extra-2', 'recording'],
  },
};

const mockProductive = (t: TestContext, patchStatus = 200) => {
  const previousChrome = Object.getOwnPropertyDescriptor(globalThis, 'chrome');
  Object.defineProperty(globalThis, 'chrome', {
    configurable: true,
    value: {
      storage: {
        local: {
          get: async () => ({
            productiveApiToken: 'test-token',
            productiveOrgId: 'org',
            productiveVisualIssueTagId: 'tag',
          }),
        },
      },
    },
  });
  t.after(() => {
    if (previousChrome) Object.defineProperty(globalThis, 'chrome', previousChrome);
    else Reflect.deleteProperty(globalThis, 'chrome');
  });
  const patches: Array<{ data: { relationships: { attachments: { data: Array<{ id: string }> } } } }> = [];
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    if (url.endsWith('/tasks') && options.method === 'POST') return Response.json({ data: { id: 'task' } });
    if (url.endsWith('/tasks/task') && options.method === 'PATCH') {
      patches.push(JSON.parse(options.body as string));
      return Response.json({}, { status: patchStatus });
    }
    // Simulate a captured screenshot upload failure, independently of the pre-uploaded extras.
    if (url.endsWith('/attachments')) return Response.json({}, { status: 500 });
    throw new Error(`Unexpected request: ${url}`);
  });
  return patches;
};

test('Productive links all pre-uploaded screenshots and recording together before success', async t => {
  const patches = mockProductive(t);
  let response: CreateProductiveTaskResponse | undefined;
  await handleCreateProductiveTask(productivePayload, value => {
    assert.equal(patches.length, 1);
    response = value;
  });
  assert.deepEqual(
    patches[0].data.relationships.attachments.data.map(file => file.id),
    ['extra-1', 'extra-2', 'recording'],
  );
  assert.equal(response?.success, true);
  assert.equal(response?.attachmentWarning, undefined);
});

test('Productive warns about a failed link while preserving the created task URL', async t => {
  mockProductive(t, 403);
  let response: CreateProductiveTaskResponse | undefined;
  await handleCreateProductiveTask(productivePayload, value => {
    response = value;
  });
  assert.equal(response?.success, true);
  assert.equal(response?.taskUrl, 'https://app.productive.io/org/tasks/task');
  assert.match(response?.attachmentWarning ?? '', /could not be linked/);
});

test('Productive still links extra screenshots when the primary capture upload fails', async t => {
  const patches = mockProductive(t);
  let response: CreateProductiveTaskResponse | undefined;
  await handleCreateProductiveTask(
    { ...productivePayload, payload: { ...productivePayload.payload, screenshotDataUrl: png } },
    value => {
      response = value;
    },
  );
  assert.deepEqual(
    patches[0].data.relationships.attachments.data.map(file => file.id),
    ['extra-1', 'extra-2', 'recording'],
  );
  assert.equal(response?.success, true);
  assert.match(response?.attachmentWarning ?? '', /could not be attached/);
});
