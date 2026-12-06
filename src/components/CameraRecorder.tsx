import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  FolderOpen,
  Image as ImageIcon,
  Music2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Timer,
  Undo2,
  Zap,
  ZapOff,
} from 'lucide-react';
import { formatDuration } from '../lib/formatters';

interface RecordedSegment {
  blob: Blob;
  durationSec: number;
  speed: number;
}

interface CameraRecorderProps {
  selectedSoundName: string;
  draftCount: number;
  onOpenSoundLibrary: () => void;
  onOpenGallery: () => void;
  onOpenDrafts: () => void;
  onSwitchToStory: () => void;
  onOpenLive: () => void;
  onFinishClips: (clips: { blob: Blob; durationSec: number; speed: number }[]) => void;
}

const LENGTH_OPTIONS: { sec: number; label: string }[] = [
  { sec: 15, label: '15s' },
  { sec: 60, label: '60s' },
  { sec: 180, label: '3m' },
];

const SPEED_OPTIONS = [0.3, 0.5, 1, 2, 3];

export function CameraRecorder({
  selectedSoundName,
  draftCount,
  onOpenSoundLibrary,
  onOpenGallery,
  onOpenDrafts,
  onSwitchToStory,
  onOpenLive,
  onFinishClips,
}: CameraRecorderProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);
  const activeClipStartMsRef = useRef<number>(0);

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(
    'environment',
  );
  const [flashOn, setFlashOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);

  const [maxDurationSec, setMaxDurationSec] = useState<number>(60);
  const [countdownSetting, setCountdownSetting] = useState<0 | 3 | 10>(0);
  const [countdownRemaining, setCountdownRemaining] = useState<number | null>(
    null,
  );
  const [speed, setSpeed] = useState<number>(1);

  const [segments, setSegments] = useState<RecordedSegment[]>([]);
  const [recordingState, setRecordingState] = useState<
    'idle' | 'recording' | 'paused'
  >('idle');
  const [currentSegmentSec, setCurrentSegmentSec] = useState<number>(0);

  const totalRecordedSec =
    segments.reduce((sum, s) => sum + s.durationSec, 0) + currentSegmentSec;

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'user' | 'environment') => {
      stopStream();
      setCameraError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          'Live camera is not available in this browser context. Use Gallery to import videos.',
        );
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1080 },
            height: { ideal: 1920 },
          },
          audio: true,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraReady(true);
      } catch {
        // Fallback to video-only if mic denied or unavailable
        try {
          const videoOnly = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: mode } },
            audio: false,
          });
          streamRef.current = videoOnly;
          if (videoRef.current) {
            videoRef.current.srcObject = videoOnly;
            await videoRef.current.play().catch(() => undefined);
          }
          setCameraReady(true);
        } catch {
          setCameraError(
            'Camera access is unavailable or blocked on this device. Allow camera permissions or upload from Gallery.',
          );
        }
      }
    },
    [stopStream],
  );

  useEffect(() => {
    void startCamera(facingMode);
    return () => {
      if (timerIntervalRef.current) window.clearInterval(timerIntervalRef.current);
      if (countdownIntervalRef.current)
        window.clearInterval(countdownIntervalRef.current);
      stopStream();
    };
  }, [facingMode, startCamera, stopStream]);

  // Sync hardware torch when supported
  useEffect(() => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      const caps = track.getCapabilities?.() as { torch?: boolean } | undefined;
      if (caps?.torch) {
        void track.applyConstraints({
          advanced: [{ torch: flashOn } as MediaTrackConstraintSet],
        });
      }
    } catch {
      // Front camera uses bright screen-flash ring fallback
    }
  }, [flashOn, cameraReady]);

  const stopSegmentRecording = useCallback(() => {
    if (timerIntervalRef.current) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
    setRecordingState('idle');
  }, []);

  const beginRecordingNow = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) return;

    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : MediaRecorder.isTypeSupported('video/mp4')
        ? 'video/mp4'
        : 'video/webm';

    chunksRef.current = [];
    const rec = new MediaRecorder(stream, { mimeType });
    recorderRef.current = rec;
    activeClipStartMsRef.current = Date.now();
    setCurrentSegmentSec(0);

    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
    };

    rec.onstop = () => {
      const elapsedSec = Math.max(
        1,
        Math.round((Date.now() - activeClipStartMsRef.current) / 1000),
      );
      const blob = new Blob(chunksRef.current, { type: mimeType });
      if (blob.size > 0) {
        setSegments((prev) => [
          ...prev,
          { blob, durationSec: elapsedSec, speed },
        ]);
      }
      setCurrentSegmentSec(0);
      setRecordingState('idle');
    };

    rec.start(250);
    setRecordingState('recording');

    const priorSec = segments.reduce((sum, s) => sum + s.durationSec, 0);
    timerIntervalRef.current = window.setInterval(() => {
      setCurrentSegmentSec((prev) => {
        const next = prev + 0.2;
        if (priorSec + next >= maxDurationSec) {
          stopSegmentRecording();
        }
        return next;
      });
    }, 200);
  }, [maxDurationSec, segments, speed, stopSegmentRecording]);

  const handleRecordButtonClick = () => {
    if (!cameraReady) return;
    if (recordingState === 'recording' || recordingState === 'paused') {
      stopSegmentRecording();
      return;
    }
    if (totalRecordedSec >= maxDurationSec) return;

    if (countdownSetting > 0) {
      let rem = countdownSetting;
      setCountdownRemaining(rem);
      countdownIntervalRef.current = window.setInterval(() => {
        rem -= 1;
        if (rem <= 0) {
          if (countdownIntervalRef.current) {
            window.clearInterval(countdownIntervalRef.current);
            countdownIntervalRef.current = null;
          }
          setCountdownRemaining(null);
          beginRecordingNow();
        } else {
          setCountdownRemaining(rem);
        }
      }, 1000);
    } else {
      beginRecordingNow();
    }
  };

  const handlePauseOrResume = () => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (recordingState === 'recording' && rec.state === 'recording') {
      rec.pause();
      if (timerIntervalRef.current) {
        window.clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
      setRecordingState('paused');
    } else if (recordingState === 'paused' && rec.state === 'paused') {
      rec.resume();
      setRecordingState('recording');
      const priorSec = segments.reduce((sum, s) => sum + s.durationSec, 0);
      timerIntervalRef.current = window.setInterval(() => {
        setCurrentSegmentSec((prev) => {
          const next = prev + 0.2;
          if (priorSec + next >= maxDurationSec) {
            stopSegmentRecording();
          }
          return next;
        });
      }, 200);
    }
  };

  const handleUndoLastSegment = () => {
    if (recordingState !== 'idle' || segments.length === 0) return;
    setSegments((prev) => prev.slice(0, -1));
  };

  return (
    <div className="w-full h-full bg-black flex flex-col items-center justify-center pb-16 lg:pb-2">
      {/* 9:16 Camera Viewport */}
      <div className="relative w-full h-full lg:h-[calc(100dvh-2rem)] lg:max-h-[860px] lg:aspect-[9/16] lg:max-w-[495px] lg:rounded-3xl overflow-hidden bg-zinc-950 lg:border lg:border-white/10 shadow-2xl">
        {/* Live Camera Video */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover ${
            facingMode === 'user' ? '-scale-x-100' : ''
          }`}
        />

        {/* Front Screen Flash Glow Overlay */}
        {flashOn && facingMode === 'user' && (
          <div className="pointer-events-none absolute inset-0 border-[14px] border-white/85 shadow-[inset_0_0_90px_rgba(255,255,255,0.65)] z-10" />
        )}

        {/* Camera Unavailable Fallback Overlay */}
        {cameraError && (
          <div className="absolute inset-0 z-20 bg-zinc-950/95 flex flex-col items-center justify-center px-7 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-[#FE2C55]/15 border border-[#FE2C55]/30 flex items-center justify-center">
              <Camera className="w-7 h-7 text-[#FE2C55]" />
            </div>
            <div className="space-y-1.5 max-w-xs">
              <h2 className="font-display text-lg font-bold text-white">
                Camera Ready on Device
              </h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {cameraError}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void startCamera(facingMode)}
                className="min-h-[42px] px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Camera</span>
              </button>
              <button
                type="button"
                onClick={onOpenGallery}
                className="min-h-[42px] px-4 rounded-xl bg-[#FE2C55] text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Open Gallery</span>
              </button>
            </div>
          </div>
        )}

        {/* Countdown Overlay */}
        {countdownRemaining !== null && (
          <div className="absolute inset-0 z-40 bg-black/45 flex items-center justify-center">
            <span className="font-display text-8xl font-extrabold text-white drop-shadow-[0_4px_24px_rgba(254,44,85,0.9)] animate-pulse">
              {countdownRemaining}
            </span>
          </div>
        )}

        {/* Top Multi-Clip Segmented Progress Bar + Sound Pill */}
        <div className="absolute top-0 inset-x-0 z-30 pt-safe px-3 pt-3 space-y-3 bg-gradient-to-b from-black/75 to-transparent pb-6">
          <div className="w-full h-1.5 rounded-full bg-white/25 overflow-hidden flex gap-0.5">
            {segments.map((seg, i) => (
              <div
                key={i}
                style={{
                  width: `${Math.min(100, (seg.durationSec / maxDurationSec) * 100)}%`,
                }}
                className="h-full bg-[#25F4EE]"
              />
            ))}
            {currentSegmentSec > 0 && (
              <div
                style={{
                  width: `${Math.min(100, (currentSegmentSec / maxDurationSec) * 100)}%`,
                }}
                className="h-full bg-[#FE2C55]"
              />
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono-nums text-white/90 bg-black/50 px-2.5 py-1 rounded-full">
              {formatDuration(Math.round(totalRecordedSec))} /{' '}
              {formatDuration(maxDurationSec)}
            </span>

            <button
              type="button"
              onClick={onOpenSoundLibrary}
              className="max-w-[200px] min-h-[34px] px-3 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5 truncate"
            >
              <Music2 className="w-3.5 h-3.5 text-[#25F4EE] shrink-0" />
              <span className="truncate">
                {selectedSoundName || 'Add sound'}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenDrafts}
              className="min-h-[34px] px-2.5 rounded-full bg-black/65 border border-white/15 text-[11px] font-semibold text-zinc-200 flex items-center gap-1"
            >
              <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
              <span>Drafts ({draftCount})</span>
            </button>
          </div>
        </div>

        {/* Right Side Camera Controls (Flip, Flash, Timer, Speed) */}
        <div className="absolute right-3 top-28 z-30 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() =>
              setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))
            }
            aria-label="Flip camera"
            className="flex flex-col items-center gap-0.5 text-white"
          >
            <span className="w-10 h-10 rounded-full bg-black/55 backdrop-blur-md border border-white/15 flex items-center justify-center">
              <RotateCcw className="w-4 h-4" />
            </span>
            <span className="text-[10px] font-semibold drop-shadow">Flip</span>
          </button>

          <button
            type="button"
            onClick={() => setFlashOn((f) => !f)}
            aria-label="Toggle flash"
            className="flex flex-col items-center gap-0.5 text-white"
          >
            <span
              className={`w-10 h-10 rounded-full backdrop-blur-md border flex items-center justify-center ${
                flashOn
                  ? 'bg-amber-400 text-black border-amber-300'
                  : 'bg-black/55 text-white border-white/15'
              }`}
            >
              {flashOn ? (
                <Zap className="w-4 h-4" />
              ) : (
                <ZapOff className="w-4 h-4" />
              )}
            </span>
            <span className="text-[10px] font-semibold drop-shadow">Flash</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setCountdownSetting((c) => (c === 0 ? 3 : c === 3 ? 10 : 0))
            }
            aria-label="Recording timer"
            className="flex flex-col items-center gap-0.5 text-white"
          >
            <span
              className={`w-10 h-10 rounded-full backdrop-blur-md border flex items-center justify-center text-xs font-bold ${
                countdownSetting > 0
                  ? 'bg-[#25F4EE] text-black border-[#25F4EE]'
                  : 'bg-black/55 text-white border-white/15'
              }`}
            >
              {countdownSetting > 0 ? (
                `${countdownSetting}s`
              ) : (
                <Timer className="w-4 h-4" />
              )}
            </span>
            <span className="text-[10px] font-semibold drop-shadow">Timer</span>
          </button>
        </div>

        {/* Bottom Recording Dock */}
        <div className="absolute bottom-0 inset-x-0 z-30 pb-4 pt-8 px-4 bg-gradient-to-t from-black/95 via-black/65 to-transparent space-y-3">
          {/* Speed selector */}
          <div className="flex items-center justify-center gap-1">
            {SPEED_OPTIONS.map((spd) => (
              <button
                key={spd}
                type="button"
                disabled={recordingState !== 'idle'}
                onClick={() => setSpeed(spd)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-nums font-bold transition-colors ${
                  speed === spd
                    ? 'bg-white text-black'
                    : 'bg-black/50 text-zinc-300'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          {/* Length Presets: 15s | 60s | 3m */}
          <div className="flex items-center justify-center gap-4 text-xs font-bold">
            {LENGTH_OPTIONS.map((opt) => (
              <button
                key={opt.sec}
                type="button"
                disabled={recordingState !== 'idle' || segments.length > 0}
                onClick={() => setMaxDurationSec(opt.sec)}
                className={`px-2.5 py-0.5 rounded-full transition-colors ${
                  maxDurationSec === opt.sec
                    ? 'bg-white/20 text-white'
                    : 'text-zinc-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Shutter Row: Gallery | Pause/Resume | Record | Undo / Next */}
          <div className="flex items-center justify-between gap-2 px-2">
            {/* Separate Gallery Option */}
            <button
              type="button"
              onClick={onOpenGallery}
              className="flex flex-col items-center gap-1 min-w-[58px] text-white"
            >
              <span className="w-11 h-11 rounded-2xl bg-zinc-900 border border-white/20 flex items-center justify-center">
                <ImageIcon className="w-5 h-5 text-[#25F4EE]" />
              </span>
              <span className="text-[11px] font-semibold">Gallery</span>
            </button>

            <div className="flex items-center gap-3">
              {recordingState !== 'idle' && (
                <button
                  type="button"
                  onClick={handlePauseOrResume}
                  aria-label={
                    recordingState === 'paused'
                      ? 'Resume recording'
                      : 'Pause recording'
                  }
                  className="w-11 h-11 rounded-full bg-zinc-900 border border-white/20 text-white flex items-center justify-center"
                >
                  {recordingState === 'paused' ? (
                    <Play className="w-4 h-4 ml-0.5" />
                  ) : (
                    <Pause className="w-4 h-4" />
                  )}
                </button>
              )}

              {/* Shutter Button */}
              <button
                type="button"
                onClick={handleRecordButtonClick}
                disabled={!cameraReady}
                aria-label={
                  recordingState !== 'idle'
                    ? 'Stop clip recording'
                    : 'Start recording'
                }
                className="w-[74px] h-[74px] rounded-full border-4 border-white flex items-center justify-center disabled:opacity-40 active:scale-95 transition-transform"
              >
                <span
                  className={`transition-all ${
                    recordingState !== 'idle'
                      ? 'w-7 h-7 rounded-md bg-[#FE2C55]'
                      : 'w-14 h-14 rounded-full bg-[#FE2C55]'
                  }`}
                />
              </button>
            </div>

            {/* Undo / Done Next */}
            <div className="flex items-center gap-2 min-w-[58px] justify-end">
              {segments.length > 0 && recordingState === 'idle' ? (
                <>
                  <button
                    type="button"
                    onClick={handleUndoLastSegment}
                    aria-label="Undo last clip"
                    className="w-10 h-10 rounded-full bg-zinc-900 border border-white/20 text-white flex items-center justify-center"
                  >
                    <Undo2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onFinishClips(segments)}
                    aria-label="Proceed to video editor"
                    className="w-11 h-11 rounded-full bg-[#FE2C55] text-white flex items-center justify-center shadow-lg"
                  >
                    <Check className="w-5 h-5" />
                  </button>
                </>
              ) : (
                <div className="w-11" />
              )}
            </div>
          </div>

          {/* Create Mode Links: Camera Reel | 24h Story | Go LIVE */}
          <div className="flex items-center justify-center gap-6 pt-1 text-xs font-semibold">
            <span className="text-white border-b-2 border-[#FE2C55] pb-0.5">
              Camera
            </span>
            <button
              type="button"
              onClick={onSwitchToStory}
              className="text-zinc-400 hover:text-white flex items-center gap-1"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#25F4EE]" />
              <span>24h Story</span>
            </button>
            <button
              type="button"
              onClick={onOpenLive}
              className="text-zinc-400 hover:text-[#FE2C55] flex items-center gap-1"
            >
              <Radio className="w-3.5 h-3.5 text-[#FE2C55]" />
              <span>Go LIVE</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
