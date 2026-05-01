// Encode a MediaStream (typically a getDisplayMedia capture mixed with mic
// audio) into a real MP4 file (H.264 + AAC) using Chrome's WebCodecs API and
// the `mp4-muxer` JS muxer.
//
// We can't use MediaRecorder for MP4 because Chrome's MediaRecorder MP4 muxer
// is buggy for screen-capture streams (truncated / glitched output). WebCodecs
// gives us direct access to the H.264 hardware encoder, and mp4-muxer writes
// a clean, universally-playable MP4 around it. The resulting file is
// significantly smaller than equivalent-quality WebM/VP9 (H.264 is ~30% more
// efficient at the same perceptual quality), which also keeps it under
// Atlassian's media-preview size threshold so Jira can render the inline
// thumbnail in comments.

import { Muxer, ArrayBufferTarget } from 'mp4-muxer';

interface EncodeStreamToMp4Result {
  /** Resolves with the final MP4 blob once `stop()` is called and the encoders flush. */
  result: Promise<Blob>;
  /** Stops capture, drains the encoders and finalizes the muxer. */
  stop: () => void;
  /** True if WebCodecs + H.264 isn't available on this Chrome build (caller should fall back). */
  unsupported?: boolean;
}

interface EncodeOptions {
  /** Target video bitrate in bits per second. */
  videoBitrate: number;
  /** Optional audio bitrate; defaults to AAC-LC's typical 128 kbps. */
  audioBitrate?: number;
}

const isMp4EncodingSupported = async (width: number, height: number, bitrate: number): Promise<boolean> => {
  if (typeof VideoEncoder === 'undefined' || typeof MediaStreamTrackProcessor === 'undefined') {
    return false;
  }
  try {
    const probe = await VideoEncoder.isConfigSupported({
      codec: 'avc1.42E01F',
      width,
      height,
      bitrate,
      framerate: 30,
    });
    return !!probe.supported;
  } catch {
    return false;
  }
};

export const encodeStreamToMp4 = async (stream: MediaStream, opts: EncodeOptions): Promise<EncodeStreamToMp4Result> => {
  const videoTrack = stream.getVideoTracks()[0];
  if (!videoTrack) throw new Error('encodeStreamToMp4: stream has no video track');
  const audioTrack = stream.getAudioTracks()[0];

  const videoSettings = videoTrack.getSettings();
  // H.264 requires even dimensions — getDisplayMedia very occasionally gives us
  // odd numbers (DPR rounding on certain monitors). Round down to keep the
  // encoder happy.
  const rawWidth = videoSettings.width ?? 1920;
  const rawHeight = videoSettings.height ?? 1080;
  const width = rawWidth - (rawWidth % 2);
  const height = rawHeight - (rawHeight % 2);
  const framerate = Math.round(videoSettings.frameRate ?? 30);

  const supported = await isMp4EncodingSupported(width, height, opts.videoBitrate);
  if (!supported) {
    return {
      unsupported: true,
      result: Promise.reject(new Error('WebCodecs H.264 not supported on this Chrome build')),
      stop: () => {},
    };
  }

  const audioSettings = audioTrack?.getSettings();
  const audioSampleRate = audioSettings?.sampleRate ?? 48000;
  const audioChannels = audioSettings?.channelCount ?? 2;

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    fastStart: 'in-memory',
    video: { codec: 'avc', width, height },
    ...(audioTrack
      ? {
          audio: { codec: 'aac', sampleRate: audioSampleRate, numberOfChannels: audioChannels },
        }
      : {}),
  });

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: err => {
      console.error('[VIR] VideoEncoder error:', err);
    },
  });
  videoEncoder.configure({
    codec: 'avc1.42E01F', // H.264 baseline profile, level 3.1 — broadest playback compat
    width,
    height,
    bitrate: opts.videoBitrate,
    framerate,
    avc: { format: 'avc' },
  });

  let audioEncoder: AudioEncoder | null = null;
  if (audioTrack) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: err => {
        console.error('[VIR] AudioEncoder error:', err);
      },
    });
    audioEncoder.configure({
      codec: 'mp4a.40.2', // AAC-LC
      sampleRate: audioSampleRate,
      numberOfChannels: audioChannels,
      bitrate: opts.audioBitrate ?? 128_000,
    });
  }

  const videoProcessor = new MediaStreamTrackProcessor({ track: videoTrack });
  const audioProcessor = audioTrack ? new MediaStreamTrackProcessor({ track: audioTrack }) : null;

  let frameIndex = 0;
  // Keyframe every 2 seconds — balanced for seek support without bloating the
  // file. Players reach the first keyframe within ~2s of the start.
  const keyframeInterval = framerate * 2;
  let stopped = false;

  const videoLoop = (async () => {
    const reader = videoProcessor.readable.getReader();
    try {
      while (!stopped) {
        const { value: frame, done } = await reader.read();
        if (done || !frame) break;
        try {
          const isKeyframe = frameIndex === 0 || frameIndex % keyframeInterval === 0;
          videoEncoder.encode(frame, { keyFrame: isKeyframe });
          frameIndex += 1;
        } finally {
          frame.close();
        }
      }
    } finally {
      reader.releaseLock();
    }
  })();

  const audioLoop =
    audioProcessor && audioEncoder
      ? (async () => {
          const reader = audioProcessor.readable.getReader();
          try {
            while (!stopped) {
              const { value: data, done } = await reader.read();
              if (done || !data) break;
              try {
                audioEncoder!.encode(data);
              } finally {
                data.close();
              }
            }
          } finally {
            reader.releaseLock();
          }
        })()
      : Promise.resolve();

  const result = (async () => {
    await Promise.all([videoLoop, audioLoop]);
    if (videoEncoder.state !== 'closed') {
      await videoEncoder.flush();
      videoEncoder.close();
    }
    if (audioEncoder && audioEncoder.state !== 'closed') {
      await audioEncoder.flush();
      audioEncoder.close();
    }
    muxer.finalize();
    const target = muxer.target as ArrayBufferTarget;
    return new Blob([target.buffer], { type: 'video/mp4' });
  })();

  const stop = () => {
    if (stopped) return;
    stopped = true;
    // Closing the tracks ends the MediaStreamTrackProcessor readers — that's
    // what triggers the `done` flag in our loops above and ultimately the
    // muxer.finalize(). Stopping here (instead of from the caller) keeps
    // everything ordered: tracks ended → encoders flushed → muxer finalized.
    stream.getTracks().forEach(t => t.stop());
  };

  return { result, stop };
};
