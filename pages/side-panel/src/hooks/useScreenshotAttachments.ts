import { prepareScreenshotFile, readClipboardScreenshot } from '../utils/screenshot-input';
import { validateScreenshotFiles } from '@extension/shared';
import { useCallback, useRef, useState } from 'react';
import type { DragEvent } from 'react';

interface ScreenshotAttachment {
  id: string;
  file: File;
  dataUrl: string;
}

const readScreenshot = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.onabort = () => reject(new Error(`Reading ${file.name} was interrupted.`));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const image = new Image();
      image.onload = () => resolve(dataUrl);
      image.onerror = () => reject(new Error(`${file.name}: this file could not be opened as an image.`));
      image.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });

const useScreenshotAttachments = (disabled: boolean) => {
  const [screenshots, setScreenshots] = useState<ScreenshotAttachment[]>([]);
  const [reading, setReading] = useState(false);
  const [attachmentError, setAttachmentError] = useState('');
  const [dragging, setDragging] = useState(false);
  const current = useRef(screenshots);
  const busy = useRef(false);
  const depth = useRef(0);

  const addInput = useCallback(
    async (getFiles: () => Promise<File[]>) => {
      if (disabled || busy.current) return;
      busy.current = true;
      setReading(true);
      setAttachmentError('');
      try {
        const files = await getFiles();
        const existing = current.current.map(screenshot => screenshot.file);
        validateScreenshotFiles([...existing, ...files], { allowHeic: true });
        const additions: ScreenshotAttachment[] = [];
        // Decode HEICs sequentially to avoid keeping several full-resolution decoders active.
        for (const source of files) {
          const file = await prepareScreenshotFile(source);
          validateScreenshotFiles([...existing, ...additions.map(screenshot => screenshot.file), file]);
          additions.push({ id: crypto.randomUUID(), file, dataUrl: await readScreenshot(file) });
        }
        current.current = [...current.current, ...additions];
        setScreenshots(current.current);
      } catch (error) {
        setAttachmentError(error instanceof Error ? error.message : 'Could not add screenshots.');
      } finally {
        busy.current = false;
        setReading(false);
      }
    },
    [disabled],
  );

  const addFiles = useCallback((files: File[]) => addInput(async () => files), [addInput]);
  const addFromClipboard = useCallback(
    () =>
      addInput(async () => {
        // Request optional access from this button gesture; never read the clipboard automatically.
        const granted = await chrome.permissions.request({ permissions: ['clipboardRead'] });
        if (!granted) throw new Error('Clipboard access was denied. Allow access or use Add images.');
        return [await readClipboardScreenshot(navigator.clipboard)];
      }),
    [addInput],
  );

  const removeScreenshot = (id: string) => {
    if (disabled || busy.current) return;
    current.current = current.current.filter(screenshot => screenshot.id !== id);
    setScreenshots(current.current);
    setAttachmentError('');
  };
  const isFileDrag = (event: DragEvent) => event.dataTransfer.types.includes('Files');
  const dragProps = {
    onDragEnter: (event: DragEvent) => {
      if (!isFileDrag(event)) return;
      event.preventDefault();
      depth.current += 1;
      if (!disabled && !busy.current) setDragging(true);
    },
    onDragOver: (event: DragEvent) => {
      if (!isFileDrag(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = disabled || busy.current ? 'none' : 'copy';
    },
    onDragLeave: (event: DragEvent) => {
      if (!isFileDrag(event)) return;
      depth.current = Math.max(0, depth.current - 1);
      if (!depth.current) setDragging(false);
    },
    onDrop: (event: DragEvent) => {
      if (!isFileDrag(event)) return;
      event.preventDefault();
      depth.current = 0;
      setDragging(false);
      void addFiles(Array.from(event.dataTransfer.files));
    },
  };
  return { screenshots, reading, attachmentError, dragging, dragProps, addFiles, addFromClipboard, removeScreenshot };
};

export { useScreenshotAttachments };
export type { ScreenshotAttachment };
