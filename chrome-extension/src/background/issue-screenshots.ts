import { parseIssueScreenshot, validateScreenshotFiles } from '@extension/shared';
import type { IssueScreenshot } from '@extension/shared';

type UploadScreenshot = (image: { name: string; dataUrl: string; contentType: string }) => Promise<string>;

/** Upload before creating the issue so failures never silently omit a requested screenshot. */
const uploadIssueScreenshots = async (screenshots: IssueScreenshot[], upload: UploadScreenshot): Promise<string> => {
  const files = screenshots.map(parseIssueScreenshot);
  validateScreenshotFiles(files);
  const urls: string[] = [];
  for (const [index, screenshot] of screenshots.entries()) {
    const extension = files[index].type.split('/')[1];
    const url = await upload({
      name: `extra-screenshot-${crypto.randomUUID()}.${extension}`,
      dataUrl: screenshot.dataUrl,
      contentType: files[index].type,
    });
    urls.push(url);
  }
  return urls.length
    ? `## Extra screenshots\n${urls.map((url, index) => `![Extra screenshot ${index + 1}](${url})`).join('\n\n')}\n\n`
    : '';
};

export { uploadIssueScreenshots };
