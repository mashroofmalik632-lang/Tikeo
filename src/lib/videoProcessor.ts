import type { VideoEditorEffects, VideoFilterPreset } from '../types/tikeo';
import { buildCssFilterFromEffects, GREEN_SCREEN_OPTIONS } from './soundsLibrary';

export async function captureVideoPosterAtTime(
  source: Blob,
  targetTimeSec = 0.5,
): Promise<{ blob: Blob | null; durationSec: number }> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(source);
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = url;

    const cleanup = () => URL.revokeObjectURL(url);

    video.onloadeddata = () => {
      const durationSec = Math.max(1, Math.round(video.duration || 10));
      const clampedTime = Math.min(
        Math.max(0.05, targetTimeSec),
        Math.max(0.1, (video.duration || 1) - 0.05),
      );
      video.currentTime = clampedTime;

      video.onseeked = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 540;
          canvas.height = 960;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            cleanup();
            resolve({ blob: null, durationSec });
            return;
          }
          const vw = video.videoWidth || 540;
          const vh = video.videoHeight || 960;
          const scale = Math.max(540 / vw, 960 / vh);
          const sw = vw * scale;
          const sh = vh * scale;
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, 540, 960);
          ctx.drawImage(video, (540 - sw) / 2, (960 - sh) / 2, sw, sh);
          canvas.toBlob(
            (blob) => {
              cleanup();
              resolve({ blob, durationSec });
            },
            'image/jpeg',
            0.85,
          );
        } catch {
          cleanup();
          resolve({ blob: null, durationSec });
        }
      };
    };

    video.onerror = () => {
      cleanup();
      resolve({ blob: null, durationSec: 10 });
    };
  });
}

function drawGreenScreenFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  width: number,
  height: number,
  bgType: VideoEditorEffects['greenScreenBg'],
) {
  const bgOption = GREEN_SCREEN_OPTIONS.find((o) => o.id === bgType);
  const [c1, c2] = bgOption?.colors || ['#18181b', '#27272a'];
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, c1);
  grad.addColorStop(1, c2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Draw source frame onto offscreen canvas for pixel chroma-key
  const tmpCanvas = document.createElement('canvas');
  tmpCanvas.width = width;
  tmpCanvas.height = height;
  const tmpCtx = tmpCanvas.getContext('2d');
  if (!tmpCtx) return;

  const vw = video.videoWidth || width;
  const vh = video.videoHeight || height;
  const scale = Math.max(width / vw, height / vh);
  const sw = vw * scale;
  const sh = vh * scale;
  tmpCtx.drawImage(video, (width - sw) / 2, (height - sh) / 2, sw, sh);

  const frame = tmpCtx.getImageData(0, 0, width, height);
  const data = frame.data;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (g > 95 && g > r * 1.25 && g > b * 1.2) {
      data[i + 3] = 0;
    }
  }
  tmpCtx.putImageData(frame, 0, 0);
  ctx.drawImage(tmpCanvas, 0, 0);
}

/**
 * Merges multiple recorded/gallery clips or bakes Chroma-Key Green Screen + speed/zoom
 * into a crisp 9:16 WebM video Blob using browser-native Canvas + Web Audio MediaRecorder.
 */
export async function processAndMergeClips(params: {
  clips: Blob[];
  filterPreset: VideoFilterPreset;
  effects: VideoEditorEffects;
  playbackSpeed: number;
  trimStartSec: number;
  trimEndSec: number;
  onProgress?: (pct: number) => void;
}): Promise<Blob> {
  const {
    clips,
    filterPreset,
    effects,
    playbackSpeed,
    trimStartSec,
    trimEndSec,
    onProgress,
  } = params;

  if (clips.length === 0) {
    throw new Error('No clips provided for processing.');
  }

  // Fast path: single clip without green-screen pixel keying or multi-clip merge
  if (clips.length === 1 && effects.greenScreenBg === 'none') {
    onProgress?.(45);
    return clips[0];
  }

  const width = 540;
  const height = 960;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof canvas.captureStream !== 'function') {
    return clips[0];
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  let audioCtx: AudioContext | null = null;
  let destNode: MediaStreamAudioDestinationNode | null = null;
  if (AudioCtx) {
    try {
      audioCtx = new AudioCtx();
      destNode = audioCtx.createMediaStreamDestination();
    } catch {
      audioCtx = null;
    }
  }

  const videoStream = canvas.captureStream(30);
  const combinedStream = new MediaStream(videoStream.getVideoTracks());
  if (destNode) {
    destNode.stream.getAudioTracks().forEach((t) => combinedStream.addTrack(t));
  }

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
    ? 'video/webm;codecs=vp8,opus'
    : 'video/webm';

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 2_200_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const stopPromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      if (audioCtx) {
        void audioCtx.close().catch(() => undefined);
      }
      resolve(new Blob(chunks, { type: 'video/webm' }));
    };
  });

  recorder.start(200);
  const cssFilter = buildCssFilterFromEffects(filterPreset, effects);
  const zoom = Math.max(1, Math.min(2.2, effects.cropZoom || 1));

  for (let cIdx = 0; cIdx < clips.length; cIdx++) {
    onProgress?.(Math.round(((cIdx + 0.1) / clips.length) * 45));
    const clipBlob = clips[cIdx];
    const url = URL.createObjectURL(clipBlob);
    const vid = document.createElement('video');
    vid.src = url;
    vid.playsInline = true;
    vid.crossOrigin = 'anonymous';
    vid.playbackRate = playbackSpeed || 1;

    await new Promise<void>((res) => {
      vid.onloadedmetadata = () => res();
      vid.onerror = () => res();
    });

    if (audioCtx && destNode) {
      try {
        const srcNode = audioCtx.createMediaElementSource(vid);
        const gainNode = audioCtx.createGain();
        gainNode.gain.value = (effects.originalAudioVolume ?? 85) / 100;
        srcNode.connect(gainNode);
        gainNode.connect(destNode);
      } catch {
        // Fallback if stream audio attach isn't allowed
      }
    } else {
      vid.muted = true;
    }

    const startAt = cIdx === 0 ? Math.max(0, trimStartSec) : 0;
    const endAt =
      cIdx === clips.length - 1 && clips.length === 1 && trimEndSec > startAt
        ? Math.min(vid.duration || trimEndSec, trimEndSec)
        : vid.duration || 15;

    if (startAt > 0) {
      vid.currentTime = startAt;
      await new Promise<void>((res) => {
        vid.onseeked = () => res();
      });
    }

    await vid.play().catch(() => undefined);

    await new Promise<void>((resolveClip) => {
      let rafId = 0;
      const drawFrame = () => {
        if (vid.ended || vid.paused || vid.currentTime >= endAt) {
          cancelAnimationFrame(rafId);
          resolveClip();
          return;
        }
        ctx.save();
        ctx.filter = cssFilter;
        if (effects.greenScreenBg !== 'none') {
          drawGreenScreenFrame(ctx, vid, width, height, effects.greenScreenBg);
        } else {
          const vw = vid.videoWidth || width;
          const vh = vid.videoHeight || height;
          const scale = Math.max(width / vw, height / vh) * zoom;
          const sw = vw * scale;
          const sh = vh * scale;
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(vid, (width - sw) / 2, (height - sh) / 2, sw, sh);
        }
        ctx.restore();

        // Transition vignette on first 0.4s of each clip
        if (effects.transition === 'fade' && vid.currentTime - startAt < 0.45) {
          const alpha = 1 - (vid.currentTime - startAt) / 0.45;
          ctx.fillStyle = `rgba(0,0,0,${Math.max(0, alpha).toFixed(2)})`;
          ctx.fillRect(0, 0, width, height);
        } else if (
          effects.transition === 'flash' &&
          vid.currentTime - startAt < 0.3
        ) {
          const alpha = 1 - (vid.currentTime - startAt) / 0.3;
          ctx.fillStyle = `rgba(255,255,255,${Math.max(0, alpha).toFixed(2)})`;
          ctx.fillRect(0, 0, width, height);
        }

        rafId = requestAnimationFrame(drawFrame);
      };
      rafId = requestAnimationFrame(drawFrame);
      vid.onended = () => {
        cancelAnimationFrame(rafId);
        resolveClip();
      };
    });

    vid.pause();
    URL.revokeObjectURL(url);
  }

  recorder.stop();
  onProgress?.(55);
  return stopPromise;
}
