import { isHeicScreenshot, SCREENSHOT_INPUT_TYPES } from '@extension/shared';

type ConvertHeic = (file: File) => Promise<Blob>;
type ClipboardAccess = Pick<Clipboard, 'read'>;

const convertHeic: ConvertHeic = async file => {
  const { convertHeicToJpeg } = await import('./convert-heic');
  return convertHeicToJpeg(file);
};

/** Normalize once so the preview and both destinations use the same converted JPEG. */
const prepareScreenshotFile = async (file: File, convert: ConvertHeic = convertHeic): Promise<File> => {
  if (!isHeicScreenshot(file)) return file;
  try {
    const jpeg = await convert(file);
    if (!jpeg.size || jpeg.type !== 'image/jpeg') throw new Error('Invalid conversion result');
    const name = `${file.name.replace(/\.[^.]+$/, '') || 'screenshot'}.jpg`;
    return new File([jpeg], name, { type: 'image/jpeg', lastModified: file.lastModified });
  } catch {
    throw new Error(`${file.name}: could not convert this HEIC/HEIF image. Try exporting it as JPEG or PNG.`);
  }
};

/** Read the current clipboard on demand, preferring one supported image representation. */
const readClipboardScreenshot = async (clipboard: ClipboardAccess | undefined): Promise<File> => {
  if (!clipboard?.read) throw new Error('Clipboard images are not supported in this browser. Use Add images instead.');
  let items: ClipboardItems;
  try {
    items = await clipboard.read();
  } catch {
    throw new Error('Could not read the clipboard. Allow clipboard access and try again.');
  }
  for (const item of items) {
    const type = item.types.find(type => SCREENSHOT_INPUT_TYPES.includes(type));
    if (!type) continue;
    const blob = await item.getType(type);
    const extension = type === 'image/jpeg' ? 'jpg' : type.split('/')[1].replace('-sequence', '');
    return new File([blob], `clipboard-${Date.now()}.${extension}`, { type });
  }
  throw new Error('The clipboard does not contain an image. Copy an image and try again.');
};

export { prepareScreenshotFile, readClipboardScreenshot };
