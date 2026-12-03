import { createGithubIssue } from './create-github-issue';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CreateIssueMessage } from '@extension/shared';

const payload: CreateIssueMessage['payload'] = {
  repo: 'studio/site',
  description: 'Broken layout',
  screenshotDataUrl: 'capture',
  annotatedScreenshotDataUrl: 'annotated',
  pageUrl: 'https://example.com',
  viewportWidth: 1000,
  viewportHeight: 800,
  extraScreenshots: [{ name: 'expected.png', dataUrl: 'data:image/png;base64,aGVsbG8=' }],
};

test('an older background cannot silently create an issue while ignoring an extra screenshot', async () => {
  const calls: string[] = [];
  await assert.rejects(
    createGithubIssue(payload, async message => {
      calls.push(message.type);
      // Reproduces an old worker: it knows CREATE_ISSUE but ignores extraScreenshots.
      if (message.type === 'CREATE_ISSUE')
        return { success: true, issueUrl: 'https://github.com/studio/site/issues/177' };
      return undefined;
    }),
    /reload Glitches/,
  );
  assert.deepEqual(calls, ['GET_CREATE_ISSUE_CAPABILITIES']);
});

test('closed old-worker message ports also block submission before any issue is created', async () => {
  const calls: string[] = [];
  await assert.rejects(
    createGithubIssue(payload, async message => {
      calls.push(message.type);
      throw new Error('The message port closed before a response was received.');
    }),
    /No GitHub issue was created/,
  );
  assert.deepEqual(calls, ['GET_CREATE_ISSUE_CAPABILITIES']);
});

test('a compatible background receives every image and must confirm its uploaded count', async () => {
  const calls: string[] = [];
  const result = await createGithubIssue(payload, async message => {
    calls.push(message.type);
    if (message.type === 'GET_CREATE_ISSUE_CAPABILITIES') return { extraScreenshotsVersion: 1 };
    assert.deepEqual(message.payload, payload);
    return { success: true, issueUrl: 'https://github.com/studio/site/issues/178', extraScreenshotCount: 1 };
  });
  assert.deepEqual(calls, ['GET_CREATE_ISSUE_CAPABILITIES', 'CREATE_ISSUE']);
  assert.equal(result.success, true);
  assert.equal(result.attachmentWarning, undefined);
});

test('missing upload confirmation keeps the created issue URL and shows an attachment warning', async () => {
  const result = await createGithubIssue(payload, async message =>
    message.type === 'GET_CREATE_ISSUE_CAPABILITIES'
      ? { extraScreenshotsVersion: 1 }
      : { success: true, issueUrl: 'https://github.com/studio/site/issues/178' },
  );
  assert.equal(result.success, true);
  assert.equal(result.issueUrl, 'https://github.com/studio/site/issues/178');
  assert.match(result.attachmentWarning ?? '', /not confirmed \(0\/1\)/);
});

test('an upload error stays an error, rather than displaying an issue success', async () => {
  const result = await createGithubIssue(payload, async message =>
    message.type === 'GET_CREATE_ISSUE_CAPABILITIES'
      ? { extraScreenshotsVersion: 1 }
      : { success: false, error: 'Screenshot upload failed' },
  );
  assert.equal(result.success, false);
  assert.equal(result.error, 'Screenshot upload failed');
});

test('submissions without extra screenshots remain compatible with existing backgrounds', async () => {
  const calls: string[] = [];
  const result = await createGithubIssue({ ...payload, extraScreenshots: [] }, async message => {
    calls.push(message.type);
    return { success: true, issueUrl: 'https://github.com/studio/site/issues/178' };
  });
  assert.deepEqual(calls, ['CREATE_ISSUE']);
  assert.equal(result.success, true);
  assert.equal(result.attachmentWarning, undefined);
});
