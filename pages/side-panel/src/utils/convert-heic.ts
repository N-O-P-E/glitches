/** Decode on a dedicated packaged worker, released after each image. */
const convertHeicToJpeg = (file: File): Promise<Blob> =>
  new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./heic-decoder.worker.ts', import.meta.url), { type: 'module' });
    const finish = (error?: Error, blob?: Blob) => {
      clearTimeout(timeout);
      worker.terminate();
      if (error) reject(error);
      else resolve(blob!);
    };
    const timeout = setTimeout(() => finish(new Error('HEIC conversion timed out')), 60_000);
    worker.onerror = () => finish(new Error('Could not start HEIC decoder'));
    worker.onmessage = (event: MessageEvent<{ jpeg?: Blob; error?: string }>) => {
      if (event.data.jpeg) finish(undefined, event.data.jpeg);
      else finish(new Error(event.data.error || 'HEIC conversion failed'));
    };
    file
      .arrayBuffer()
      .then(buffer => worker.postMessage(buffer, [buffer]))
      .catch(() => finish(new Error('Could not read HEIC file')));
  });

export { convertHeicToJpeg };
