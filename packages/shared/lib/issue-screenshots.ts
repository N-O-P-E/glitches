const MAX_SCREENSHOTS = 5;
const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024;
const MAX_SCREENSHOTS_BYTES = 10 * 1024 * 1024;
const SCREENSHOT_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const HEIC_TYPES = ['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence'];
const SCREENSHOT_INPUT_TYPES = [...SCREENSHOT_TYPES, ...HEIC_TYPES, '.heic', '.heif'];
const isHeicScreenshot = (file: { name: string; type: string }) =>
  HEIC_TYPES.includes(file.type.toLowerCase()) || /\.hei[cf]$/i.test(file.name);

interface IssueScreenshot {
  name: string;
  dataUrl: string;
}

const validateScreenshotFiles = (
  files: Array<{ name: string; type: string; size: number }>,
  { allowHeic = false } = {},
): void => {
  if (files.length > MAX_SCREENSHOTS) throw new Error(`Add up to ${MAX_SCREENSHOTS} extra screenshots.`);
  for (const file of files) {
    if (!SCREENSHOT_TYPES.includes(file.type) && !(allowHeic && isHeicScreenshot(file))) {
      throw new Error(`${file.name}: use PNG, JPEG, WebP, ${allowHeic ? 'GIF, HEIC or HEIF' : 'or GIF'} images.`);
    }
    if (!file.size) throw new Error(`${file.name}: this image is empty.`);
    if (file.size > MAX_SCREENSHOT_BYTES) throw new Error(`${file.name}: images must be 5 MB or smaller.`);
  }
  if (files.reduce((size, file) => size + file.size, 0) > MAX_SCREENSHOTS_BYTES) {
    throw new Error('Extra screenshots must total 10 MB or less.');
  }
};

const parseIssueScreenshot = (screenshot: IssueScreenshot) => {
  const match = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/]+={0,2})$/.exec(screenshot.dataUrl);
  if (!match || match[2].length % 4 !== 0) throw new Error('Invalid screenshot image.');
  const size = (match[2].length * 3) / 4 - (match[2].endsWith('==') ? 2 : match[2].endsWith('=') ? 1 : 0);
  return { name: screenshot.name, type: match[1], size };
};

export {
  MAX_SCREENSHOTS,
  SCREENSHOT_TYPES,
  SCREENSHOT_INPUT_TYPES,
  isHeicScreenshot,
  validateScreenshotFiles,
  parseIssueScreenshot,
};
export type { IssueScreenshot };
