export function formatCount(n: number | undefined | null): string {
  const num = typeof n === 'number' && !Number.isNaN(n) ? Math.max(0, n) : 0;
  if (num >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (num >= 1_000) {
    return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(num);
}

export function formatTimeAgo(ts: unknown): string {
  if (!ts) return 'Just now';
  let ms: number | null = null;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts) {
    ms = (ts as { toMillis: () => number }).toMillis();
  } else if (typeof ts === 'number') {
    ms = ts;
  } else if (ts instanceof Date) {
    ms = ts.getTime();
  }
  if (!ms) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d`;
  return new Date(ms).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export function sanitizeUsername(raw: string, fallbackUid = 'user'): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '')
    .slice(0, 24);
  if (cleaned.length >= 2) return cleaned;
  return `user_${fallbackUid.slice(0, 6).toLowerCase()}`;
}

export function extractHashtags(caption: string): string[] {
  const matches = caption.match(/#[a-zA-Z0-9_]{1,35}/g) || [];
  const unique = Array.from(
    new Set(matches.map((tag) => tag.slice(1).toLowerCase())),
  );
  return unique.slice(0, 10);
}

export function buildConversationId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export async function captureVideoPosterBlob(
  file: File,
): Promise<{ blob: Blob | null; durationSec: number }> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = url;

    const cleanup = () => URL.revokeObjectURL(url);

    video.onloadeddata = () => {
      const durationSec = Math.max(1, Math.round(video.duration || 10));
      video.currentTime = Math.min(0.5, durationSec * 0.25);

      video.onseeked = () => {
        try {
          const canvas = document.createElement('canvas');
          const targetW = 540;
          const targetH = 960;
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            cleanup();
            resolve({ blob: null, durationSec });
            return;
          }
          const vw = video.videoWidth || 540;
          const vh = video.videoHeight || 960;
          const scale = Math.max(targetW / vw, targetH / vh);
          const sw = vw * scale;
          const sh = vh * scale;
          const dx = (targetW - sw) / 2;
          const dy = (targetH - sh) / 2;
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(video, dx, dy, sw, sh);
          canvas.toBlob(
            (blob) => {
              cleanup();
              resolve({ blob, durationSec });
            },
            'image/jpeg',
            0.82,
          );
        } catch {
          cleanup();
          resolve({ blob: null, durationSec });
        }
      };
    };

    video.onerror = () => {
      cleanup();
      resolve({ blob: null, durationSec: 12 });
    };
  });
}

// Gentle Web Audio ambient chord pulse for starter showcase reels when unmuted
class ShowcaseAudioEngine {
  private ctx: AudioContext | null = null;
  private timer: number | null = null;
  private activeId: string | null = null;

  start(id: string, notes: number[], tempoBpm: number) {
    if (this.activeId === id) return;
    this.stop();
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.activeId = id;
      let step = 0;
      const intervalMs = Math.max(260, Math.round((60 / tempoBpm) * 1000));

      const playStep = () => {
        if (!this.ctx || this.activeId !== id) return;
        const now = this.ctx.currentTime;
        const freq = notes[step % notes.length] || 220;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.035, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.45);
        step += 1;
      };

      playStep();
      this.timer = window.setInterval(playStep, intervalMs);
    } catch {
      // AudioContext blocked or unavailable
    }
  }

  stop() {
    this.activeId = null;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }
}

export const showcaseAudio = new ShowcaseAudioEngine();
