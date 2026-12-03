import createLibheif from 'heic-decoder';

// Packaged as a static extension asset: no blob worker, eval, remote code or server upload.
self.addEventListener('message', async (event: MessageEvent<ArrayBuffer>) => {
  const libheif = createLibheif();
  const decoder = new libheif.HeifDecoder();
  let images: ReturnType<typeof decoder.decode> = [];
  try {
    images = decoder.decode(event.data);
    const image = images.find(image => image.is_primary()) ?? images[0];
    if (!image) throw new Error('No HEIC image found');
    const width = image.get_width();
    const height = image.get_height();
    // Bound the decoded allocation, independently of the compressed file size.
    if (width <= 0 || height <= 0 || width * height > 40_000_000) throw new Error('Image dimensions are too large');
    const pixels = new ImageData(width, height);
    pixels.data.fill(255);
    const decoded = await new Promise<ImageData>((resolve, reject) => {
      image.display(pixels, result => (result ? resolve(result) : reject(new Error('Could not decode HEIC image'))));
    });
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image conversion is unavailable');
    context.putImageData(decoded, 0, 0);
    const jpeg = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
    self.postMessage({ jpeg });
  } catch {
    self.postMessage({ error: 'Could not decode HEIC/HEIF image' });
  } finally {
    images.forEach(image => image.free());
    if (decoder.decoder) libheif.heif_context_free(decoder.decoder);
  }
});
