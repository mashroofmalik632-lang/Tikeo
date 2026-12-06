import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Captions,
  CheckCircle2,
  Film,
  Hash,
  Layers,
  Mic,
  Music2,
  Plus,
  Save,
  Scissors,
  Sliders,
  Sparkles,
  Sticker,
  Trash2,
  Type,
  Wand2,
  X,
} from 'lucide-react';
import type {
  TimedCaptionItem,
  TransitionPreset,
  UserProfile,
  VideoEditorEffects,
  VideoFilterPreset,
  VideoOverlayItem,
  VideoPost,
  VoiceEffectPreset,
} from '../types/tikeo';
import type { RemixTarget } from './CreateUploadView';
import { extractHashtags, formatDuration } from '../lib/formatters';
import {
  buildCssFilterFromEffects,
  FACE_EFFECT_OPTIONS,
  GREEN_SCREEN_OPTIONS,
  TRANSITION_OPTIONS,
  VIDEO_FILTERS,
  VOICE_EFFECT_OPTIONS,
} from '../lib/soundsLibrary';
import { captureVideoPosterAtTime } from '../lib/videoProcessor';
import { searchUsersAndVideos } from '../lib/tikeoService';
import { Avatar } from './Avatar';

export interface EditorClip {
  id: string;
  blob: Blob;
  previewUrl: string;
  durationSec: number;
}

interface VideoEditorPanelProps {
  currentUser: UserProfile | null;
  clips: EditorClip[];
  onUpdateClips: (clips: EditorClip[]) => void;
  posterBlob: Blob | null;
  onPosterChange: (blob: Blob | null) => void;
  filterPreset: VideoFilterPreset;
  onFilterChange: (preset: VideoFilterPreset) => void;
  playbackSpeed: number;
  onSpeedChange: (spd: number) => void;
  trimStartSec: number;
  trimEndSec: number;
  totalDurationSec: number;
  onTrimChange: (start: number, end: number) => void;
  effects: VideoEditorEffects;
  onEffectsChange: (patch: Partial<VideoEditorEffects>) => void;
  overlays: VideoOverlayItem[];
  onOverlaysChange: (next: VideoOverlayItem[]) => void;
  timedCaptions: TimedCaptionItem[];
  onTimedCaptionsChange: (next: TimedCaptionItem[]) => void;
  caption: string;
  onCaptionChange: (val: string) => void;
  soundName: string;
  onSoundNameChange: (val: string) => void;
  onOpenSoundLibrary: () => void;
  taggedUsers: UserProfile[];
  onToggleTaggedUser: (u: UserProfile) => void;
  isAgeRestricted: boolean;
  onAgeRestrictedChange: (v: boolean) => void;
  remixTarget?: RemixTarget | null;
  uploading: boolean;
  progress: number;
  error: string | null;
  onSaveDraft: () => Promise<void>;
  onPublish: (e: React.FormEvent) => Promise<void>;
  onDiscard: () => void;
  onAddAnotherClip: () => void;
}

const STICKER_SET = ['🔥', '✨', '💯', '🎵', '❤️', '😂', '🚀', '🎬'];
const TEXT_COLORS = ['#ffffff', '#FE2C55', '#25F4EE', '#facc15', '#4ade80'];

export function VideoEditorPanel({
  currentUser,
  clips,
  onUpdateClips,
  onPosterChange,
  filterPreset,
  onFilterChange,
  playbackSpeed,
  onSpeedChange,
  trimStartSec,
  trimEndSec,
  totalDurationSec,
  onTrimChange,
  effects,
  onEffectsChange,
  overlays,
  onOverlaysChange,
  timedCaptions,
  onTimedCaptionsChange,
  caption,
  onCaptionChange,
  soundName,
  onSoundNameChange,
  onOpenSoundLibrary,
  taggedUsers,
  onToggleTaggedUser,
  isAgeRestricted,
  onAgeRestrictedChange,
  remixTarget,
  uploading,
  progress,
  error,
  onSaveDraft,
  onPublish,
  onDiscard,
  onAddAnotherClip,
}: VideoEditorPanelProps) {
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const [activeClipIdx, setActiveClipIdx] = useState(0);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [editorTab, setEditorTab] = useState<
    'timeline' | 'visuals' | 'overlays' | 'audio'
  >('timeline');

  // Overlay / Caption inputs
  const [newOverlayText, setNewOverlayText] = useState('');
  const [newOverlayColor, setNewOverlayColor] = useState('#ffffff');
  const [newOverlayAnim, setNewOverlayAnim] =
    useState<VideoOverlayItem['animation']>('none');
  const [capText, setCapText] = useState('');
  const [capStart, setCapStart] = useState('0');
  const [capEnd, setCapEnd] = useState('4');

  // User tagging search
  const [tagSearch, setTagSearch] = useState('');
  const [tagResults, setTagResults] = useState<UserProfile[]>([]);

  // Cover frame timestamp
  const [coverTimeSec, setCoverTimeSec] = useState(0.5);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftSavedMsg, setDraftSavedMsg] = useState(false);

  const safeClipIdx = Math.min(activeClipIdx, Math.max(0, clips.length - 1));
  const activeClip = clips[safeClipIdx];

  useEffect(() => {
    if (previewVideoRef.current) {
      previewVideoRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, safeClipIdx]);

  useEffect(() => {
    if (!tagSearch.trim()) {
      setTagResults([]);
      return;
    }
    let cancelled = false;
    void searchUsersAndVideos(tagSearch).then((res) => {
      if (cancelled) return;
      setTagResults(
        res.users
          .filter((u) => u.uid !== currentUser?.uid)
          .slice(0, 6),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [tagSearch, currentUser?.uid]);

  const cssFilter = useMemo(
    () => buildCssFilterFromEffects(filterPreset, effects),
    [filterPreset, effects],
  );

  const greenBgOption = GREEN_SCREEN_OPTIONS.find(
    (g) => g.id === effects.greenScreenBg,
  );

  const moveClip = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= clips.length) return;
    const copy = [...clips];
    const [removed] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, removed);
    onUpdateClips(copy);
    setActiveClipIdx(nextIdx);
  };

  const removeClip = (idx: number) => {
    if (clips.length <= 1) return;
    const copy = clips.filter((_, i) => i !== idx);
    onUpdateClips(copy);
    setActiveClipIdx(0);
  };

  const handleCaptureCoverFrame = async (timeSec: number) => {
    setCoverTimeSec(timeSec);
    if (!activeClip) return;
    const { blob } = await captureVideoPosterAtTime(activeClip.blob, timeSec);
    if (blob) onPosterChange(blob);
  };

  const handleAddTextOverlay = () => {
    if (!newOverlayText.trim()) return;
    const item: VideoOverlayItem = {
      id: `ov_${Date.now()}`,
      kind: 'text',
      content: newOverlayText.trim().slice(0, 60),
      xPct: 50,
      yPct: 35,
      color: newOverlayColor,
      animation: newOverlayAnim,
      startSec: 0,
      endSec: Math.max(3, trimEndSec),
    };
    onOverlaysChange([...overlays, item]);
    setNewOverlayText('');
  };

  const handleAddSticker = (emoji: string) => {
    const item: VideoOverlayItem = {
      id: `stk_${Date.now()}`,
      kind: 'sticker',
      content: emoji,
      xPct: 50 + (overlays.length % 3) * 10 - 10,
      yPct: 45 + (overlays.length % 2) * 10,
      color: '#ffffff',
      animation: 'bounce',
      startSec: 0,
      endSec: Math.max(3, trimEndSec),
    };
    onOverlaysChange([...overlays, item]);
  };

  const handleAddTimedCaption = () => {
    if (!capText.trim()) return;
    const s = Math.max(0, Number(capStart) || 0);
    const e = Math.max(s + 1, Number(capEnd) || s + 3);
    onTimedCaptionsChange([
      ...timedCaptions,
      {
        id: `cap_${Date.now()}`,
        text: capText.trim().slice(0, 100),
        startSec: s,
        endSec: e,
      },
    ]);
    setCapText('');
    setCapStart(String(e));
    setCapEnd(String(e + 3));
  };

  const visibleOverlays = overlays.filter(
    (o) => currentTimeSec >= o.startSec && currentTimeSec <= o.endSec,
  );
  const visibleCaption = timedCaptions.find(
    (c) => currentTimeSec >= c.startSec && currentTimeSec <= c.endSec,
  );
  const hashtags = extractHashtags(caption);

  return (
    <form
      onSubmit={(e) => void onPublish(e)}
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
    >
      {/* Left: 9:16 Live Preview Canvas */}
      <div className="lg:col-span-5 flex flex-col items-center gap-3">
        <div
          className="relative w-full max-w-[280px] aspect-[9/16] rounded-3xl overflow-hidden bg-zinc-950 border border-white/15 shadow-2xl flex"
          style={
            effects.greenScreenBg !== 'none' && greenBgOption
              ? {
                  backgroundImage: `linear-gradient(135deg, ${greenBgOption.colors[0]}, ${greenBgOption.colors[1]})`,
                }
              : undefined
          }
        >
          {remixTarget?.mode === 'duet' && (
            <div className="w-1/2 h-full border-r border-white/20 overflow-hidden bg-black">
              <img
                src={remixTarget.video.posterUrl || remixTarget.video.videoUrl}
                alt={remixTarget.video.authorUsername}
                className="w-full h-full object-cover"
              />
            </div>
          )}

          {activeClip && (
            <video
              ref={previewVideoRef}
              key={activeClip.id}
              src={activeClip.previewUrl}
              controls
              playsInline
              loop={clips.length === 1}
              onEnded={() => {
                if (clips.length > 1) {
                  setActiveClipIdx((i) => (i + 1) % clips.length);
                }
              }}
              onTimeUpdate={(e) => {
                const el = e.currentTarget;
                setCurrentTimeSec(el.currentTime);
                if (clips.length === 1) {
                  if (el.currentTime < trimStartSec) {
                    el.currentTime = trimStartSec;
                  } else if (el.currentTime >= trimEndSec) {
                    el.currentTime = trimStartSec;
                  }
                }
              }}
              style={{
                filter: cssFilter,
                transform: `scale(${effects.cropZoom || 1})`,
                mixBlendMode:
                  effects.greenScreenBg !== 'none' ? 'screen' : 'normal',
              }}
              className={`${
                remixTarget?.mode === 'duet' ? 'w-1/2' : 'w-full'
              } h-full object-cover transition-transform duration-150`}
            />
          )}

          {/* Face Effects Visual Overlays */}
          {effects.faceEffect === 'neon_frame' && (
            <div className="pointer-events-none absolute inset-3 rounded-2xl border-2 border-[#25F4EE] shadow-[inset_0_0_24px_rgba(254,44,85,0.55)]" />
          )}
          {effects.faceEffect === 'sparkle' && (
            <div className="pointer-events-none absolute inset-0 flex items-start justify-between p-5 text-2xl opacity-85">
              <span className="animate-pulse">✨</span>
              <span className="animate-bounce">🌟</span>
            </div>
          )}
          {effects.faceEffect === 'cyber_visor' && (
            <div className="pointer-events-none absolute top-4 inset-x-4 flex items-center justify-between text-[10px] font-mono-nums text-[#25F4EE] bg-black/50 px-2.5 py-1 rounded-lg border border-[#25F4EE]/40">
              <span>REC // TIKEO_PRO</span>
              <span>{playbackSpeed}x</span>
            </div>
          )}

          {/* Live Text & Sticker Overlays */}
          {visibleOverlays.map((ov) => (
            <div
              key={ov.id}
              style={{
                left: `${ov.xPct}%`,
                top: `${ov.yPct}%`,
                color: ov.color,
              }}
              className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 font-display font-extrabold drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] text-center ${
                ov.kind === 'sticker' ? 'text-4xl' : 'text-lg px-2 py-0.5 bg-black/45 rounded-lg'
              } ${
                ov.animation === 'pulse'
                  ? 'animate-pulse'
                  : ov.animation === 'bounce'
                    ? 'animate-bounce'
                    : ''
              }`}
            >
              {ov.content}
            </div>
          ))}

          {/* Timed Subtitles */}
          {visibleCaption && (
            <div className="pointer-events-none absolute bottom-14 inset-x-4 text-center">
              <span className="inline-block px-3 py-1 rounded-lg bg-black/80 text-white text-xs font-semibold">
                {visibleCaption.text}
              </span>
            </div>
          )}

          <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur-sm text-xs font-mono-nums text-white flex items-center gap-1.5">
            <Film className="w-3.5 h-3.5 text-[#25F4EE]" />
            <span>
              {clips.length > 1
                ? `${clips.length} clips · ${formatDuration(totalDurationSec)}`
                : formatDuration(Math.max(1, trimEndSec - trimStartSec))}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onAddAnotherClip}
            className="min-h-[36px] px-3 rounded-xl bg-zinc-900 border border-white/15 text-xs font-semibold text-white flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5 text-[#25F4EE]" />
            <span>Add Clip</span>
          </button>
          <button
            type="button"
            onClick={onDiscard}
            className="min-h-[36px] px-3 rounded-xl bg-zinc-900 border border-white/10 text-xs font-semibold text-zinc-400 hover:text-[#FE2C55]"
          >
            Discard & Back to Camera
          </button>
        </div>
      </div>

      {/* Right: Pro Editor Studio + Publish Controls */}
      <div className="lg:col-span-7 space-y-4 bg-[#0F0F12] border border-white/10 rounded-3xl p-4 sm:p-5">
        {/* Editor Section Tabs */}
        <div className="grid grid-cols-4 p-1 rounded-2xl bg-black border border-white/10 text-[11px] font-bold">
          {(
            [
              ['timeline', 'Clips & Trim', Scissors],
              ['visuals', 'FX & Beauty', Wand2],
              ['overlays', 'Text & CC', Type],
              ['audio', 'Sound & Mic', Music2],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setEditorTab(id)}
              className={`min-h-[38px] rounded-xl flex items-center justify-center gap-1 transition-colors ${
                editorTab === id
                  ? 'bg-[#FE2C55] text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>

        {/* Tab 1: Multi-Clip Timeline, Trim, Speed, Crop/Zoom & Cover */}
        {editorTab === 'timeline' && (
          <div className="p-3.5 rounded-2xl bg-black border border-white/10 space-y-3.5">
            {/* Multi-clip Strip */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#25F4EE]" />
                Clip Sequence ({clips.length})
              </span>
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {clips.map((c, idx) => (
                  <div
                    key={c.id}
                    className={`p-2 rounded-xl border shrink-0 flex items-center gap-2 ${
                      idx === safeClipIdx
                        ? 'bg-[#FE2C55]/15 border-[#FE2C55]'
                        : 'bg-zinc-900 border-white/10'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveClipIdx(idx)}
                      className="text-xs font-mono-nums text-white"
                    >
                      Clip {idx + 1} ({c.durationSec}s)
                    </button>
                    {clips.length > 1 && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveClip(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Move clip left"
                          className="p-1 text-zinc-400 hover:text-white disabled:opacity-30"
                        >
                          <ArrowLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveClip(idx, 1)}
                          disabled={idx === clips.length - 1}
                          aria-label="Move clip right"
                          className="p-1 text-zinc-400 hover:text-white disabled:opacity-30"
                        >
                          <ArrowRight className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeClip(idx)}
                          aria-label="Remove clip"
                          className="p-1 text-zinc-400 hover:text-[#FE2C55]"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Speed & Trim */}
            <div className="flex items-center justify-between text-xs pt-2 border-t border-white/10">
              <span className="font-semibold text-white">
                Trim ({formatDuration(trimStartSec)} –{' '}
                {formatDuration(trimEndSec)})
              </span>
              <div className="flex items-center gap-1">
                {[0.3, 0.5, 1, 1.5, 2].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => onSpeedChange(spd)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-mono-nums border ${
                      playbackSpeed === spd
                        ? 'bg-white text-black border-white font-bold'
                        : 'bg-zinc-900 text-zinc-400 border-white/10'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-[11px] text-zinc-400">
              <div>
                <label>Start: {trimStartSec}s</label>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, totalDurationSec - 1)}
                  value={trimStartSec}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    onTrimChange(v, Math.max(v + 1, trimEndSec));
                  }}
                  className="w-full accent-[#25F4EE]"
                />
              </div>
              <div>
                <label>End: {trimEndSec}s</label>
                <input
                  type="range"
                  min={1}
                  max={Math.max(1, totalDurationSec)}
                  value={trimEndSec}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    onTrimChange(trimStartSec, Math.max(trimStartSec + 1, v));
                  }}
                  className="w-full accent-[#FE2C55]"
                />
              </div>
            </div>

            {/* Crop / Zoom & Cover Frame */}
            <div className="grid grid-cols-2 gap-3 text-[11px] text-zinc-400 pt-2 border-t border-white/10">
              <div>
                <label>Crop / Zoom: {effects.cropZoom.toFixed(1)}x</label>
                <input
                  type="range"
                  min={1}
                  max={2.2}
                  step={0.1}
                  value={effects.cropZoom}
                  onChange={(e) =>
                    onEffectsChange({ cropZoom: Number(e.target.value) })
                  }
                  className="w-full accent-white"
                />
              </div>
              <div>
                <label>Cover Frame: {coverTimeSec.toFixed(1)}s</label>
                <input
                  type="range"
                  min={0.1}
                  max={Math.max(1, activeClip?.durationSec || 5)}
                  step={0.5}
                  value={coverTimeSec}
                  onChange={(e) =>
                    void handleCaptureCoverFrame(Number(e.target.value))
                  }
                  className="w-full accent-amber-400"
                />
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Filters, Adjustments, Beauty, Face Effects, Green Screen, Transitions */}
        {editorTab === 'visuals' && (
          <div className="p-3.5 rounded-2xl bg-black border border-white/10 space-y-3.5">
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-[#25F4EE]" />
                Color Filters
              </span>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {VIDEO_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onFilterChange(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 border ${
                      filterPreset === f.id
                        ? 'bg-[#FE2C55] border-[#FE2C55] text-white'
                        : 'bg-zinc-900 border-white/10 text-zinc-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-[11px] text-zinc-300">
              <div>
                <label>Brightness: {effects.brightness}%</label>
                <input
                  type="range"
                  min={50}
                  max={150}
                  value={effects.brightness}
                  onChange={(e) =>
                    onEffectsChange({ brightness: Number(e.target.value) })
                  }
                  className="w-full accent-[#25F4EE]"
                />
              </div>
              <div>
                <label>Contrast: {effects.contrast}%</label>
                <input
                  type="range"
                  min={50}
                  max={150}
                  value={effects.contrast}
                  onChange={(e) =>
                    onEffectsChange({ contrast: Number(e.target.value) })
                  }
                  className="w-full accent-[#25F4EE]"
                />
              </div>
              <div>
                <label>Saturation: {effects.saturation}%</label>
                <input
                  type="range"
                  min={0}
                  max={200}
                  value={effects.saturation}
                  onChange={(e) =>
                    onEffectsChange({ saturation: Number(e.target.value) })
                  }
                  className="w-full accent-[#FE2C55]"
                />
              </div>
              <div>
                <label className="flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-400" />
                  Beauty Glow: {effects.beautyLevel}%
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={effects.beautyLevel}
                  onChange={(e) =>
                    onEffectsChange({ beautyLevel: Number(e.target.value) })
                  }
                  className="w-full accent-amber-400"
                />
              </div>
            </div>

            {/* Face Effects & Green Screen & Transitions */}
            <div className="space-y-2 pt-2 border-t border-white/10 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-zinc-400 mr-1">Face FX:</span>
                {FACE_EFFECT_OPTIONS.map((fx) => (
                  <button
                    key={fx.id}
                    type="button"
                    onClick={() => onEffectsChange({ faceEffect: fx.id })}
                    className={`px-2.5 py-1 rounded-lg border ${
                      effects.faceEffect === fx.id
                        ? 'bg-[#25F4EE] text-black border-[#25F4EE] font-bold'
                        : 'bg-zinc-900 text-zinc-300 border-white/10'
                    }`}
                  >
                    {fx.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-zinc-400 mr-1">Green Screen:</span>
                {GREEN_SCREEN_OPTIONS.map((gs) => (
                  <button
                    key={gs.id}
                    type="button"
                    onClick={() => onEffectsChange({ greenScreenBg: gs.id })}
                    className={`px-2.5 py-1 rounded-lg border ${
                      effects.greenScreenBg === gs.id
                        ? 'bg-[#FE2C55] text-white border-[#FE2C55] font-bold'
                        : 'bg-zinc-900 text-zinc-300 border-white/10'
                    }`}
                  >
                    {gs.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-zinc-400 mr-1">Transition:</span>
                {TRANSITION_OPTIONS.map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() =>
                      onEffectsChange({
                        transition: tr.id as TransitionPreset,
                      })
                    }
                    className={`px-2.5 py-1 rounded-lg border ${
                      effects.transition === tr.id
                        ? 'bg-white text-black border-white font-bold'
                        : 'bg-zinc-900 text-zinc-300 border-white/10'
                    }`}
                  >
                    {tr.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Animated Text, Stickers & Timed Captions */}
        {editorTab === 'overlays' && (
          <div className="p-3.5 rounded-2xl bg-black border border-white/10 space-y-3.5">
            <div className="space-y-2">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Type className="w-3.5 h-3.5 text-[#25F4EE]" />
                Add Text Overlay
              </span>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newOverlayText}
                  onChange={(e) => setNewOverlayText(e.target.value)}
                  maxLength={60}
                  placeholder="Text on video..."
                  className="flex-1 min-h-[38px] px-3 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={handleAddTextOverlay}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[#FE2C55] text-white text-xs font-bold"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {TEXT_COLORS.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setNewOverlayColor(col)}
                    style={{ backgroundColor: col }}
                    aria-label={`Color ${col}`}
                    className={`w-5 h-5 rounded-full border-2 ${
                      newOverlayColor === col
                        ? 'border-white scale-110'
                        : 'border-transparent'
                    }`}
                  />
                ))}
                <select
                  value={newOverlayAnim}
                  onChange={(e) =>
                    setNewOverlayAnim(
                      e.target.value as VideoOverlayItem['animation'],
                    )
                  }
                  className="ml-auto px-2 py-1 rounded-lg bg-zinc-900 border border-white/10 text-zinc-200"
                >
                  <option value="none">No Animation</option>
                  <option value="pulse">Pulse</option>
                  <option value="bounce">Bounce</option>
                  <option value="glow">Glow</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Sticker className="w-3.5 h-3.5 text-amber-400" />
                Stickers
              </span>
              <div className="flex flex-wrap gap-1.5">
                {STICKER_SET.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => handleAddSticker(st)}
                    className="w-9 h-9 rounded-xl bg-zinc-900 border border-white/10 text-lg hover:bg-zinc-800"
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {overlays.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {overlays.map((ov) => (
                  <button
                    key={ov.id}
                    type="button"
                    onClick={() =>
                      onOverlaysChange(overlays.filter((x) => x.id !== ov.id))
                    }
                    className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-white/10 text-xs text-zinc-200 flex items-center gap-1"
                  >
                    <span>{ov.content}</span>
                    <X className="w-3 h-3 text-zinc-500" />
                  </button>
                ))}
              </div>
            )}

            {/* Timed Captions */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Captions className="w-3.5 h-3.5 text-[#25F4EE]" />
                Timed Subtitles
              </span>
              <div className="grid grid-cols-12 gap-1.5">
                <input
                  type="number"
                  min={0}
                  value={capStart}
                  onChange={(e) => setCapStart(e.target.value)}
                  placeholder="Start"
                  className="col-span-2 min-h-[36px] px-2 rounded-lg bg-zinc-900 border border-white/10 text-xs text-white font-mono-nums"
                />
                <input
                  type="number"
                  min={1}
                  value={capEnd}
                  onChange={(e) => setCapEnd(e.target.value)}
                  placeholder="End"
                  className="col-span-2 min-h-[36px] px-2 rounded-lg bg-zinc-900 border border-white/10 text-xs text-white font-mono-nums"
                />
                <input
                  type="text"
                  value={capText}
                  onChange={(e) => setCapText(e.target.value)}
                  placeholder="Subtitle line..."
                  className="col-span-6 min-h-[36px] px-2.5 rounded-lg bg-zinc-900 border border-white/10 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={handleAddTimedCaption}
                  className="col-span-2 min-h-[36px] rounded-lg bg-[#25F4EE] text-black text-xs font-bold"
                >
                  + CC
                </button>
              </div>
              {timedCaptions.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between text-[11px] text-zinc-300 bg-zinc-900/70 px-2.5 py-1 rounded-lg"
                >
                  <span>
                    [{c.startSec}s–{c.endSec}s] {c.text}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onTimedCaptionsChange(
                        timedCaptions.filter((x) => x.id !== c.id),
                      )
                    }
                    className="text-zinc-500 hover:text-[#FE2C55]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 4: Music Mixer & Voice Effects */}
        {editorTab === 'audio' && (
          <div className="p-3.5 rounded-2xl bg-black border border-white/10 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Music2 className="w-3.5 h-3.5 text-[#25F4EE]" />
                Soundtrack
              </span>
              <button
                type="button"
                onClick={onOpenSoundLibrary}
                className="px-3 py-1.5 rounded-xl bg-[#FE2C55] text-white text-xs font-bold"
              >
                Browse Music Library
              </button>
            </div>
            <input
              type="text"
              value={soundName}
              onChange={(e) => onSoundNameChange(e.target.value)}
              maxLength={80}
              placeholder={`Original Sound — ${currentUser?.displayName || 'Creator'}`}
              className="w-full min-h-[40px] px-3 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white"
            />
            <div className="grid grid-cols-2 gap-3 text-[11px] text-zinc-300">
              <div>
                <label>Original Audio: {effects.originalAudioVolume}%</label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={effects.originalAudioVolume}
                  onChange={(e) =>
                    onEffectsChange({
                      originalAudioVolume: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[#FE2C55]"
                />
              </div>
              <div>
                <label>Music Volume: {effects.musicVolume}%</label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={effects.musicVolume}
                  onChange={(e) =>
                    onEffectsChange({ musicVolume: Number(e.target.value) })
                  }
                  className="w-full accent-[#25F4EE]"
                />
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5 text-amber-400" />
                Voice Effects
              </span>
              <div className="flex flex-wrap gap-1.5">
                {VOICE_EFFECT_OPTIONS.map((ve) => (
                  <button
                    key={ve.id}
                    type="button"
                    onClick={() =>
                      onEffectsChange({
                        voiceEffect: ve.id as VoiceEffectPreset,
                      })
                    }
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                      effects.voiceEffect === ve.id
                        ? 'bg-[#25F4EE] border-[#25F4EE] text-black font-bold'
                        : 'bg-zinc-900 border-white/10 text-zinc-300'
                    }`}
                  >
                    {ve.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Caption & Hashtags */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="video-caption"
              className="text-sm font-semibold text-white"
            >
              Caption
            </label>
            <span className="text-xs text-zinc-500 font-mono-nums">
              {caption.length}/300
            </span>
          </div>
          <textarea
            id="video-caption"
            value={caption}
            onChange={(e) => onCaptionChange(e.target.value)}
            maxLength={300}
            rows={2}
            placeholder="Describe your video and add #hashtags..."
            className="w-full p-3 rounded-2xl bg-black border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/30 resize-none"
          />
          {hashtags.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#25F4EE]">
              <Hash className="w-3.5 h-3.5" />
              <span>{hashtags.map((h) => `#${h}`).join(' · ')}</span>
            </div>
          )}
        </div>

        {/* User Tagging (@mentions) */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-white flex items-center gap-1.5">
            <AtSign className="w-3.5 h-3.5 text-[#25F4EE]" />
            <span>Tag Creators</span>
          </label>
          <input
            type="search"
            value={tagSearch}
            onChange={(e) => setTagSearch(e.target.value)}
            placeholder="Search @username to tag..."
            className="w-full min-h-[38px] px-3 rounded-xl bg-black border border-white/10 text-xs text-white placeholder:text-zinc-500"
          />
          {tagResults.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tagResults.map((u) => {
                const picked = taggedUsers.some((t) => t.uid === u.uid);
                return (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => {
                      onToggleTaggedUser(u);
                      setTagSearch('');
                    }}
                    className={`px-2.5 py-1 rounded-xl border text-xs flex items-center gap-1.5 ${
                      picked
                        ? 'bg-[#25F4EE]/20 border-[#25F4EE] text-[#25F4EE]'
                        : 'bg-zinc-900 border-white/10 text-zinc-200'
                    }`}
                  >
                    <Avatar src={u.photoURL} alt={u.displayName} size="xs" />
                    <span>@{u.username}</span>
                  </button>
                );
              })}
            </div>
          )}
          {taggedUsers.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {taggedUsers.map((u) => (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => onToggleTaggedUser(u)}
                  className="px-2.5 py-1 rounded-lg bg-[#25F4EE]/15 border border-[#25F4EE]/40 text-xs font-semibold text-[#25F4EE] flex items-center gap-1"
                >
                  <span>@{u.username}</span>
                  <X className="w-3 h-3" />
                </button>
              ))}
            </div>
          )}
        </div>

        <label className="flex items-center justify-between p-3 rounded-xl bg-black border border-white/10 text-xs text-zinc-300 cursor-pointer">
          <span>Mark as 18+ / Age-restricted content</span>
          <input
            type="checkbox"
            checked={isAgeRestricted}
            onChange={(e) => onAgeRestrictedChange(e.target.checked)}
            className="accent-[#FE2C55] w-4 h-4"
          />
        </label>

        <div className="text-xs text-zinc-400 flex items-center gap-2 bg-black/60 border border-white/5 rounded-xl p-3">
          <CheckCircle2 className="w-4 h-4 text-zinc-300 shrink-0" />
          <span>
            Visibility:{' '}
            <strong className="text-white">
              {currentUser?.isPrivate
                ? 'Private (Approved followers only)'
                : 'Public (For You feed)'}
            </strong>
          </span>
        </div>

        {error && (
          <div className="text-xs text-[#FE2C55] bg-[#FE2C55]/10 border border-[#FE2C55]/30 rounded-xl px-3.5 py-2.5">
            {error}
          </div>
        )}

        {draftSavedMsg && (
          <div className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3.5 py-2">
            Draft saved to device storage.
          </div>
        )}

        {uploading && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-zinc-300">
              <span>Processing & publishing to TIKEO...</span>
              <span className="font-mono-nums">{progress}%</span>
            </div>
            <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#FE2C55] transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Save Draft & Publish Actions */}
        <div className="flex gap-2.5">
          <button
            type="button"
            disabled={uploading || savingDraft}
            onClick={() => {
              setSavingDraft(true);
              void onSaveDraft()
                .then(() => {
                  setDraftSavedMsg(true);
                  window.setTimeout(() => setDraftSavedMsg(false), 2500);
                })
                .finally(() => setSavingDraft(false));
            }}
            className="min-h-[48px] px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0"
          >
            <Save className="w-4 h-4 text-amber-400" />
            <span>{savingDraft ? 'Saving...' : 'Save Draft'}</span>
          </button>

          <button
            type="submit"
            disabled={uploading}
            className="flex-1 min-h-[48px] rounded-xl bg-[#FE2C55] hover:bg-[#ff3b63] disabled:opacity-60 text-white font-semibold text-sm active:scale-[0.98] transition-all"
          >
            {uploading ? 'Publishing...' : 'Post Video'}
          </button>
        </div>
      </div>
    </form>
  );
}
