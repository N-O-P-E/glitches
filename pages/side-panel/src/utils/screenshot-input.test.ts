import { prepareScreenshotFile, readClipboardScreenshot } from './screenshot-input';
import { isHeicScreenshot, validateScreenshotFiles } from '@extension/shared';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const clipboard = (items: Array<{ types: string[]; getType: (type: string) => Promise<Blob> }>) => ({
  read: async () => items as unknown as ClipboardItems,
});

test('clipboard button reads one current image, ignoring accompanying HTML and text', async () => {
  const types: string[] = [];
  const file = await readClipboardScreenshot(
    clipboard([
      { types: ['text/plain'], getType: async () => new Blob(['text']) },
      {
        types: ['text/html', 'image/png', 'image/jpeg'],
        getType: async type => {
          types.push(type);
          return new Blob(['image'], { type });
        },
      },
    ]),
  );
  assert.equal(file.type, 'image/png');
  assert.match(file.name, /^clipboard-\d+\.png$/);
  assert.equal(file.size, 5);
  assert.deepEqual(types, ['image/png']);
});

test('empty and non-image clipboards show the no-image error', async () => {
  for (const items of [[], [{ types: ['text/plain'], getType: async () => new Blob(['text']) }]]) {
    await assert.rejects(readClipboardScreenshot(clipboard(items)), /clipboard does not contain an image/);
  }
});

test('unsupported browsers and denied clipboard access show actionable errors', async () => {
  await assert.rejects(readClipboardScreenshot(undefined), /not supported/);
  await assert.rejects(
    readClipboardScreenshot({
      read: async () => {
        throw new Error('NotAllowedError');
      },
    }),
    /Allow clipboard access/,
  );
});

test('HEIC/HEIF detection accepts MIME variants and missing MIME types with file extensions', () => {
  for (const input of [
    { name: 'image', type: 'image/heic' },
    { name: 'image', type: 'image/heif-sequence' },
    { name: 'photo.HEIC', type: '' },
    { name: 'photo.heif', type: 'application/octet-stream' },
  ]) {
    assert.equal(isHeicScreenshot(input), true);
    validateScreenshotFiles([{ ...input, size: 100 }], { allowHeic: true });
  }
  assert.equal(isHeicScreenshot({ name: 'photo.png', type: 'image/png' }), false);
  assert.throws(() => validateScreenshotFiles([{ name: 'photo.heic', type: 'image/heic', size: 100 }]), /use PNG/);
});

test('HEIC is normalized to a JPEG file for both preview and destination uploads', async () => {
  const original = new File(['HEIC bytes'], 'photo.HEIC', { type: 'image/heic', lastModified: 42 });
  let converted = false;
  const prepared = await prepareScreenshotFile(original, async source => {
    assert.equal(source, original);
    converted = true;
    return new Blob(['JPEG bytes'], { type: 'image/jpeg' });
  });
  assert.equal(converted, true);
  assert.equal(prepared.name, 'photo.jpg');
  assert.equal(prepared.type, 'image/jpeg');
  assert.equal(prepared.lastModified, 42);
  assert.equal(await prepared.text(), 'JPEG bytes');
  assert.equal(original.type, 'image/heic');
  validateScreenshotFiles([prepared]);
});

test('regular screenshots retain their file data and skip the HEIC decoder', async () => {
  const original = new File(['PNG bytes'], 'photo.png', { type: 'image/png' });
  assert.equal(
    await prepareScreenshotFile(original, async () => {
      throw new Error('Must not convert');
    }),
    original,
  );
});

test('conversion failures and invalid decoder output produce a clear HEIC error', async () => {
  const original = new File(['invalid'], 'broken.heic', { type: 'image/heic' });
  await assert.rejects(
    prepareScreenshotFile(original, async () => {
      throw new Error('decode failed');
    }),
    /broken.heic: could not convert/,
  );
  await assert.rejects(
    prepareScreenshotFile(original, async () => new Blob()),
    /could not convert/,
  );
  await assert.rejects(
    prepareScreenshotFile(original, async () => new Blob(['wrong type'], { type: 'image/heic' })),
    /could not convert/,
  );
});

test('converted JPEGs still respect the per-image and total destination limits', async () => {
  const prepared = await prepareScreenshotFile(
    new File(['source'], 'large.heic', { type: 'image/heic' }),
    async () => new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'image/jpeg' }),
  );
  assert.throws(() => validateScreenshotFiles([prepared]), /5 MB/);
});
