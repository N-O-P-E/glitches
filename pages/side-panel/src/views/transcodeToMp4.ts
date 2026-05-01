// Re-encode a WebM (VP9/Opus) recording into an MP4 (H.264/AAC) blob suitable
// for downloading from GitHub and playing in any standard video app.
//
// The recording flow itself (HomeView → encodeStreamToMp4 / MediaRecorder
// fallback) is intentionally untouched — the Jira upload path uses the
// original blob and continues to work exactly as before. Only the GitHub
// upload path runs this transcoder, and only when the recording came back as
// WebM (the inevitable fallback on 1080p+ displays where the live H.264
// encoder bails on level 3.1).
//
// Approach: load the WebM blob into a hidden <video> element, draw frames
// into a 720p-or-smaller <canvas> in real time, capture the canvas output as
// a MediaStream, mix the original audio track back in, and feed the whole
// stream through the existing encodeStreamToMp4 helper. Downscaling keeps
// the encode comfortably inside Baseline 3.1's resolution cap (the only
// H.264 level we've found that doesn't trip Chrome's `colorSpace` error).

import { encodeStreamToMp4 } from './encodeStreamToMp4';

/** Max longer-edge pixels we'll feed the encoder — fits H.264 Baseline 3.1. */
const MAX_DIMENSION = 1280;

/** GitHub release-asset uploads happen real-time, so the wait equals the recording length. */
const METADATA_LOAD_TIMEOUT_MS = 10_000;

type CaptureStreamCapable = HTMLVideoElement & { captureStream(): MediaStream };

const isWebCodecsSupported = (): boolean =>
  typeof VideoEncoder !== 'undefined' && typeof MediaStreamTrackProcessor !== 'undefined';

const waitForMetadata = (video: HTMLVideoElement): Promise<void> =>
  new Promise((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      video.removeEventListener('loadedmetadata', onLoad);
      video.removeEventListener('error', onError);
      clearTimeout(timer);
    };
    const onLoad = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };
    const onError = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Failed to decode WebM blob for transcoding'));
    };
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('WebM metadata load timed out'));
    }, METADATA_LOAD_TIMEOUT_MS);
    video.addEventListener('loadedmetadata', onLoad);
    video.addEventListener('error', onError);
  });

const waitForEnded = (video: HTMLVideoElement): Promise<void> =>
  new Promise(resolve => {
    video.addEventListener('ended', () => resolve(), { once: true });
  });

/**
 * Transcode a WebM recording to MP4 (H.264 Baseline + AAC). Returns the MP4
 * blob, or `null` if transcoding wasn't possible — caller should treat that
 * as "fall back to uploading the original WebM".
 */
export const transcodeToMp4 = async (webmBlob: Blob): Promise<Blob | null> => {
  if (!isWebCodecsSupported()) return null;

  const url = URL.createObjectURL(webmBlob);
  const video = document.createElement('video');
  video.src = url;
  video.muted = true;
  video.playsInline = true;
  // Off-screen but appended so the browser actually decodes / renders frames.
  video.style.position = 'fixed';
  video.style.top = '0';
  video.style.left = '0';
  video.style.width = '1px';
  video.style.height = '1px';
  video.style.opacity = '0';
  video.style.pointerEvents = 'none';
  document.body.appendChild(video);

  try {
    await waitForMetadata(video);

    const sourceW = video.videoWidth || 1280;
    const sourceH = video.videoHeight || 720;
    const maxDim = Math.max(sourceW, sourceH);
    const scale = maxDim > MAX_DIMENSION ? MAX_DIMENSION / maxDim : 1;
    // H.264 needs even dimensions.
    const targetW = Math.max(2, Math.floor((sourceW * scale) / 2) * 2);
    const targetH = Math.max(2, Math.floor((sourceH * scale) / 2) * 2);

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Build the encoder input stream: canvas video frames + original audio.
    const canvasStream = canvas.captureStream(30);
    const sourceStream = (video as CaptureStreamCapable).captureStream();
    for (const track of sourceStream.getAudioTracks()) {
      canvasStream.addTrack(track);
    }

    const encodeResult = await encodeStreamToMp4(canvasStream, { videoBitrate: 8_000_000 });
    if (encodeResult.unsupported) return null;

    let stopRequested = false;
    let rafId = 0;
    const drawLoop = () => {
      if (stopRequested) return;
      try {
        ctx.drawImage(video, 0, 0, targetW, targetH);
      } catch {
        // Drawing can transiently throw between frames — keep going.
      }
      rafId = requestAnimationFrame(drawLoop);
    };

    drawLoop();
    await video.play();
    await waitForEnded(video);

    stopRequested = true;
    if (rafId) cancelAnimationFrame(rafId);
    encodeResult.stop();

    return await encodeResult.result;
  } catch (err) {
    console.error('[VIR] WebM → MP4 transcode failed:', err);
    return null;
  } finally {
    URL.revokeObjectURL(url);
    video.remove();
  }
};
