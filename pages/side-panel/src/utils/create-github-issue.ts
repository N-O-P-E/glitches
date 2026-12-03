import type { CreateIssueMessage } from '@extension/shared';

interface GithubIssueResponse {
  success: boolean;
  issueUrl?: string;
  issueNumber?: number;
  error?: string;
  autoFixResult?: string;
  autoFixError?: string;
  extraScreenshotCount?: number;
  attachmentWarning?: string;
}

type SendMessage = (message: { type: string; payload?: unknown }) => Promise<unknown>;

/** Older service workers silently ignore new payload fields. Confirm support before creating anything. */
const createGithubIssue = async (
  payload: CreateIssueMessage['payload'],
  sendMessage: SendMessage = message => chrome.runtime.sendMessage(message),
): Promise<GithubIssueResponse> => {
  const expectedCount = payload.extraScreenshots?.length ?? 0;
  if (expectedCount > 0) {
    let capabilities: { extraScreenshotsVersion?: number } | undefined;
    try {
      capabilities = (await sendMessage({ type: 'GET_CREATE_ISSUE_CAPABILITIES' })) as typeof capabilities;
    } catch {
      // An older worker may close the message port without a response.
    }
    if (capabilities?.extraScreenshotsVersion !== 1) {
      throw new Error(
        'Glitches needs to be reloaded before it can upload extra screenshots. Open chrome://extensions, reload Glitches, then reopen the sidebar and add your images again. No GitHub issue was created.',
      );
    }
  }
  const response = (await sendMessage({ type: 'CREATE_ISSUE', payload })) as GithubIssueResponse | undefined;
  if (!response) throw new Error('GitHub did not confirm issue creation. Check the repository before trying again.');
  if (response.success && expectedCount > 0 && response.extraScreenshotCount !== expectedCount) {
    return {
      ...response,
      attachmentWarning: `The GitHub issue was created, but its extra screenshots were not confirmed (${response.extraScreenshotCount ?? 0}/${expectedCount}). Open the existing issue and add any missing images there.`,
    };
  }
  return response;
};

export { createGithubIssue };
export type { GithubIssueResponse };
