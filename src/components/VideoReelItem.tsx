import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Gift,
  Heart,
  MessageCircle,
  Music2,
  Pause,
  Play,
  Plus,
  Share2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { VideoPost } from '../types/tikeo';
import { formatCount, formatDuration, showcaseAudio } from '../lib/formatters';
import {
  buildCssFilterFromEffects,
  getFilterClass,
  SOUNDS_LIBRARY,
} from '../lib/soundsLibrary';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

export interface FeedPlaybackSettings {
  autoplay: boolean;
  loopVideos: boolean;
  dataSaver: boolean;
  captionsEnabled: boolean;
}

interface VideoReelItemProps {
  video: VideoPost;
  isActive: boolean;
  isMuted: boolean;
  onToggleMute: () => void;
  isLiked: boolean;
  isBookmarked: boolean;
  followStatus: 'none' | 'following' | 'requested';
  isOwnVideo: boolean;
  onToggleLike: () => void;
  onToggleBookmark: () => void;
  onOpenComments: () => void;
  onOpenShare: () => void;
  onOpenGift?: () => void;
  onFollowCreator: () => void;
  onOpenProfile: (userId: string) => void;
  onSearchTag: (tag: string) => void;
  onViewCounted?: (video: VideoPost) => void;
  playbackSettings?: FeedPlaybackSettings;
}

interface BurstHeart {
  id: number;
  x: number;
  y: number;
}

export function VideoReelItem({
  video,
  isActive,
  isMuted,
  onToggleMute,
  isLiked,
  isBookmarked,
  followStatus,
  isOwnVideo,
  onToggleLike,
  onToggleBookmark,
  onOpenComments,
  onOpenShare,
  onOpenGift,
  onFollowCreator,
  onOpenProfile,
  onSearchTag,
  onViewCounted,
  playbackSettings,
}: VideoReelItemProps) {
  const autoplayEnabled = playbackSettings?.autoplay !== false;
  const loopEnabled = playbackSettings?.loopVideos !== false;
  const dataSaverEnabled = Boolean(playbackSettings?.dataSaver);
  const captionsEnabled = playbackSettings?.captionsEnabled !== false;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastTapRef = useRef<number>(0);
  const tapTimeoutRef = useRef<number | null>(null);
  const countedViewRef = useRef<boolean>(false);

  const [isPaused, setIsPaused] = useState(!autoplayEnabled);
  const [progress, setProgress] = useState(0);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(video.durationSec || 15);
  const [isSeeking, setIsSeeking] = useState(false);
  const [likePop, setLikePop] = useState(false);
  const [bursts, setBursts] = useState<BurstHeart[]>([]);
  const [mediaError, setMediaError] = useState(false);

  useEffect(() => {
    return () => {
      if (tapTimeoutRef.current) {
        window.clearTimeout(tapTimeoutRef.current);
      }
    };
  }, []);

  // Track video view once per active reel session
  useEffect(() => {
    if (isActive && !countedViewRef.current) {
      countedViewRef.current = true;
      onViewCounted?.(video);
    }
    if (!isActive) {
      countedViewRef.current = false;
    }
  }, [isActive, video.id]);

  // Sync active/paused/muted/speed state for native <video>
  useEffect(() => {
    const el = videoRef.current;
    if (video.isShowcase) return;
    if (!el) return;
    el.muted = isMuted;
    el.playbackRate = video.playbackSpeed || 1;
    if (isActive && !isPaused) {
      if (
        typeof video.trimStartSec === 'number' &&
        el.currentTime < video.trimStartSec
      ) {
        el.currentTime = video.trimStartSec;
      }
      void el.play().catch(() => {
        el.muted = true;
        void el.play().catch(() => undefined);
      });
    } else {
      el.pause();
      if (!isActive) {
        el.currentTime = video.trimStartSec || 0;
        setProgress(0);
      }
    }
  }, [
    isActive,
    isPaused,
    isMuted,
    video.isShowcase,
    video.playbackSpeed,
    video.trimStartSec,
  ]);

  // Audio synth for showcase reels or attached Sound Library track
  useEffect(() => {
    const libraryTrack = video.soundId
      ? SOUNDS_LIBRARY.find((t) => t.id === video.soundId)
      : undefined;

    if (!video.isShowcase) {
      if (isActive && !isPaused && !isMuted && libraryTrack) {
        showcaseAudio.start(
          libraryTrack.id,
          libraryTrack.notes,
          libraryTrack.tempoBpm,
        );
      } else if (isActive) {
        showcaseAudio.stop();
      }
      return () => {
        if (libraryTrack) showcaseAudio.stop();
      };
    }

    if (!isActive || isPaused) {
      if (isActive) showcaseAudio.stop();
      return;
    }

    const durationMs = Math.max(8, video.durationSec || 15) * 1000;
    const tickMs = 100;
    const interval = window.setInterval(() => {
      if (isSeeking) return;
      setProgress((prev) => {
        const next = prev + (tickMs / durationMs) * 100;
        return next >= 100 ? 0 : next;
      });
    }, tickMs);

    if (!isMuted && video.synthNotes && video.tempoBpm) {
      showcaseAudio.start(video.id, video.synthNotes, video.tempoBpm);
    } else {
      showcaseAudio.stop();
    }

    return () => {
      window.clearInterval(interval);
      showcaseAudio.stop();
    };
  }, [
    isActive,
    isPaused,
    isMuted,
    isSeeking,
    video.id,
    video.isShowcase,
    video.soundId,
    video.durationSec,
    video.synthNotes,
    video.tempoBpm,
  ]);

  useEffect(() => {
    if (!isActive) {
      setIsPaused(!autoplayEnabled);
      setProgress(0);
      setCurrentTimeSec(0);
    } else if (!autoplayEnabled) {
      setIsPaused(true);
    }
  }, [isActive, autoplayEnabled]);

  const handleVideoTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const now = Date.now();
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (now - lastTapRef.current < 280) {
      if (tapTimeoutRef.current) {
        window.clearTimeout(tapTimeoutRef.current);
        tapTimeoutRef.current = null;
      }
      const burstId = now;
      setBursts((prev) => [...prev.slice(-4), { id: burstId, x, y }]);
      window.setTimeout(() => {
        setBursts((prev) => prev.filter((b) => b.id !== burstId));
      }, 780);
      if (!isLiked) {
        setLikePop(true);
        window.setTimeout(() => setLikePop(false), 260);
        onToggleLike();
      }
      lastTapRef.current = 0;
      return;
    }

    lastTapRef.current = now;
    tapTimeoutRef.current = window.setTimeout(() => {
      setIsPaused((prev) => !prev);
      tapTimeoutRef.current = null;
    }, 210);
  };

  const handleLikeButtonClick = () => {
    if (!isLiked) {
      setLikePop(true);
      window.setTimeout(() => setLikePop(false), 260);
    }
    onToggleLike();
  };

  const handleMuteToggleClick = () => {
    const el = videoRef.current;
    if (el && !video.isShowcase && isActive && !isPaused) {
      el.muted = !isMuted;
      void el.play().catch(() => undefined);
    }
    onToggleMute();
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextPct = Number(e.target.value);
    setProgress(nextPct);
    const el = videoRef.current;
    if (el && el.duration && !Number.isNaN(el.duration)) {
      el.currentTime = (nextPct / 100) * el.duration;
    }
  };

  const renderCaption = () => {
    const words = (video.caption || '').split(/(\s+)/);
    return words.map((part, idx) => {
      if (part.startsWith('#') && part.length > 1) {
        const cleanTag = part.slice(1).replace(/[^a-zA-Z0-9_]/g, '');
        return (
          <button
            key={`${part}-${idx}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSearchTag(cleanTag);
            }}
            className="text-white font-semibold hover:underline inline"
          >
            {part}
          </button>
        );
      }
      return <span key={`${idx}-${part}`}>{part}</span>;
    });
  };

  const currentSec = Math.round((progress / 100) * durationSec);
  const filterClass = getFilterClass(video.filterPreset);
  const customCssFilter = video.editorEffects
    ? buildCssFilterFromEffects(video.filterPreset, video.editorEffects)
    : undefined;
  const cropZoom = video.editorEffects?.cropZoom || 1;
  const activeTime = video.isShowcase ? currentSec : currentTimeSec;
  const activeOverlays = (video.overlays || []).filter(
    (ov) => activeTime >= ov.startSec && activeTime <= ov.endSec,
  );
  const activeCaption = captionsEnabled
    ? (video.timedCaptions || []).find(
        (c) => activeTime >= c.startSec && activeTime <= c.endSec,
      )
    : undefined;

  return (
    <article className="relative w-full h-full snap-start snap-always bg-black overflow-hidden select-none flex items-center justify-center">
      {/* Media Canvas */}
      <div
        onClick={handleVideoTap}
        className="relative w-full h-full cursor-pointer overflow-hidden bg-zinc-950 flex"
      >
        {video.duetVideoUrl && (
          <div className="w-1/2 h-full border-r border-white/15 overflow-hidden bg-black">
            <img
              src={video.duetVideoUrl}
              alt={`Duet with @${video.duetFromUsername || 'creator'}`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className={video.duetVideoUrl ? 'w-1/2 h-full' : 'w-full h-full'}>
          {video.isShowcase || mediaError ? (
            <img
              src={video.posterUrl || video.videoUrl}
              alt={video.caption || `Video by ${video.authorDisplayName}`}
              referrerPolicy="no-referrer"
              onError={() => setMediaError(true)}
              style={
                customCssFilter && customCssFilter !== 'none'
                  ? { filter: customCssFilter }
                  : undefined
              }
              className={`w-full h-full object-cover transition-transform duration-300 ${filterClass} ${
                isActive && !isPaused ? 'animate-ken-burns' : ''
              }`}
            />
          ) : (
            <video
              ref={videoRef}
              src={video.videoUrl}
              poster={video.posterUrl || undefined}
              autoPlay={isActive && autoplayEnabled}
              playsInline
              loop={loopEnabled}
              muted={isMuted}
              preload={dataSaverEnabled ? 'metadata' : 'auto'}
              onLoadedMetadata={(e) => {
                const d = e.currentTarget.duration;
                if (d && !Number.isNaN(d)) {
                  setDurationSec(Math.max(1, Math.round(d)));
                }
              }}
              onTimeUpdate={(e) => {
                if (isSeeking) return;
                const el = e.currentTarget;
                setCurrentTimeSec(el.currentTime);
                const start = video.trimStartSec || 0;
                const end =
                  video.trimEndSec && video.trimEndSec > start
                    ? video.trimEndSec
                    : el.duration;
                if (end && el.currentTime >= end) {
                  if (loopEnabled) {
                    el.currentTime = start;
                  } else {
                    el.pause();
                    setIsPaused(true);
                  }
                }
                if (el.duration > 0) {
                  setProgress((el.currentTime / el.duration) * 100);
                }
              }}
              onError={() => setMediaError(true)}
              style={{
                filter:
                  customCssFilter && customCssFilter !== 'none'
                    ? customCssFilter
                    : undefined,
                transform: cropZoom > 1 ? `scale(${cropZoom})` : undefined,
              }}
              className={`w-full h-full object-cover ${filterClass}`}
            />
          )}
        </div>

        {/* Face Effects Visual Frame */}
        {video.editorEffects?.faceEffect === 'neon_frame' && (
          <div className="pointer-events-none absolute inset-3 rounded-2xl border-2 border-[#25F4EE] shadow-[inset_0_0_24px_rgba(254,44,85,0.45)] z-10" />
        )}
        {video.editorEffects?.faceEffect === 'sparkle' && (
          <div className="pointer-events-none absolute top-16 inset-x-4 flex justify-between text-2xl opacity-80 z-10">
            <span className="animate-pulse">✨</span>
            <span className="animate-bounce">🌟</span>
          </div>
        )}

        {/* Baked/Synced Text & Sticker Overlays */}
        {activeOverlays.map((ov) => (
          <div
            key={ov.id}
            style={{
              left: `${ov.xPct}%`,
              top: `${ov.yPct}%`,
              color: ov.color,
            }}
            className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-20 font-display font-extrabold drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] text-center ${
              ov.kind === 'sticker'
                ? 'text-4xl'
                : 'text-lg px-2 py-0.5 bg-black/45 rounded-lg'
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
        {activeCaption && (
          <div className="pointer-events-none absolute bottom-44 lg:bottom-32 inset-x-6 text-center z-20">
            <span className="inline-block px-3 py-1 rounded-lg bg-black/80 text-white text-xs font-semibold">
              {activeCaption.text}
            </span>
          </div>
        )}

        {/* Double-tap heart burst animations */}
        {bursts.map((burst) => (
          <div
            key={burst.id}
            style={{ left: burst.x, top: burst.y }}
            className="pointer-events-none absolute z-30 animate-heart-burst"
          >
            <Heart
              className="w-20 h-20 text-[#FE2C55] fill-[#FE2C55] drop-shadow-[0_4px_16px_rgba(254,44,85,0.6)]"
              aria-hidden="true"
            />
          </div>
        ))}

        {/* Pause indicator (tappable to resume) */}
        {isPaused && (
          <div className="absolute inset-0 flex items-center justify-center z-20 bg-black/15">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsPaused(false);
              }}
              aria-label="Resume video"
              className="w-16 h-16 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center border border-white/15 active:scale-95 transition-transform"
            >
              <Play className="w-8 h-8 text-white fill-white ml-1" />
            </button>
          </div>
        )}

        {/* Top & Bottom Measured Scrims for >= 4.5:1 text contrast */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/65 to-transparent z-10" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-60 bg-gradient-to-t from-black/90 via-black/45 to-transparent z-10" />
      </div>

      {/* Right Engagement Action Rail */}
      <div className="absolute right-2.5 bottom-20 lg:bottom-8 z-20 flex flex-col items-center gap-3.5">
        {/* Creator Avatar + Quick Follow */}
        <div className="relative mb-1">
          <button
            type="button"
            onClick={() => onOpenProfile(video.authorId)}
            aria-label={`View ${video.authorDisplayName}'s profile`}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full"
          >
            <Avatar
              src={video.authorPhotoURL}
              alt={video.authorDisplayName}
              size="lg"
              className="border-2 border-white shadow-lg"
            />
          </button>
          {!isOwnVideo && (
            <button
              type="button"
              onClick={onFollowCreator}
              aria-label={
                followStatus === 'following'
                  ? 'Following creator'
                  : followStatus === 'requested'
                    ? 'Follow requested'
                    : 'Follow creator'
              }
              className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full flex items-center justify-center border-2 border-black transition-transform active:scale-90 ${
                followStatus === 'none'
                  ? 'bg-[#FE2C55] text-white'
                  : 'bg-zinc-800 text-white'
              }`}
            >
              {followStatus === 'none' ? (
                <Plus className="w-3.5 h-3.5" strokeWidth={3} />
              ) : (
                <Check className="w-3 h-3 text-[#25F4EE]" strokeWidth={3} />
              )}
            </button>
          )}
        </div>

        {/* Like Button */}
        <button
          type="button"
          onClick={handleLikeButtonClick}
          aria-label={isLiked ? 'Unlike video' : 'Like video'}
          className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-1 active:scale-90 transition-transform"
        >
          <Heart
            className={`w-8 h-8 transition-all duration-150 drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)] ${
              likePop ? 'scale-125' : 'scale-100'
            } ${
              isLiked
                ? 'text-[#FE2C55] fill-[#FE2C55]'
                : 'text-white fill-white/10'
            }`}
          />
          <span className="text-xs font-semibold text-white font-mono-nums drop-shadow">
            {formatCount(video.likesCount)}
          </span>
        </button>

        {/* Comments Button */}
        <button
          type="button"
          onClick={onOpenComments}
          aria-label="Open comments"
          className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-1 active:scale-90 transition-transform"
        >
          <MessageCircle className="w-8 h-8 text-white fill-white/10 drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]" />
          <span className="text-xs font-semibold text-white font-mono-nums drop-shadow">
            {formatCount(video.commentsCount)}
          </span>
        </button>

        {/* Bookmark / Save Button */}
        <button
          type="button"
          onClick={onToggleBookmark}
          aria-label={isBookmarked ? 'Remove saved video' : 'Save video'}
          className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-1 active:scale-90 transition-transform"
        >
          <Bookmark
            className={`w-8 h-8 transition-colors drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)] ${
              isBookmarked
                ? 'text-amber-400 fill-amber-400'
                : 'text-white fill-white/10'
            }`}
          />
          <span className="text-xs font-semibold text-white font-mono-nums drop-shadow">
            {formatCount(video.bookmarksCount)}
          </span>
        </button>

        {/* Virtual Gift Button */}
        {onOpenGift && !isOwnVideo && (
          <button
            type="button"
            onClick={onOpenGift}
            aria-label="Send virtual gift"
            className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 active:scale-90 transition-transform"
          >
            <Gift className="w-7 h-7 text-amber-300 drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]" />
            <span className="text-[11px] font-semibold text-white drop-shadow">
              Gift
            </span>
          </button>
        )}

        {/* Share Button */}
        <button
          type="button"
          onClick={onOpenShare}
          aria-label="Share video"
          className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-1 active:scale-90 transition-transform"
        >
          <Share2 className="w-7 h-7 text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]" />
          <span className="text-xs font-semibold text-white font-mono-nums drop-shadow">
            {formatCount(video.sharesCount)}
          </span>
        </button>

        {/* Sound Mute / Unmute + Vinyl Disc */}
        <button
          type="button"
          onClick={handleMuteToggleClick}
          aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center active:scale-90 transition-transform"
        >
          <div
            className={`w-10 h-10 rounded-full bg-zinc-900 border-[6px] border-zinc-800 flex items-center justify-center shadow-lg ${
              isActive && !isPaused ? 'animate-vinyl' : ''
            }`}
          >
            {isMuted ? (
              <VolumeX className="w-3.5 h-3.5 text-zinc-300" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-[#25F4EE]" />
            )}
          </div>
        </button>
      </div>

      {/* Bottom-Left Metadata Overlay */}
      <div className="absolute left-3.5 right-20 bottom-20 lg:bottom-6 z-20 space-y-2 pointer-events-auto">
        {(video.duetFromUsername || video.stitchFromUsername) && (
          <p className="text-[11px] font-semibold text-[#25F4EE]">
            {video.duetFromUsername
              ? `Duet with @${video.duetFromUsername}`
              : `Stitch with @${video.stitchFromUsername}`}
          </p>
        )}

        <button
          type="button"
          onClick={() => onOpenProfile(video.authorId)}
          className="text-left font-display font-bold text-[15px] text-white hover:underline flex items-center gap-1.5"
        >
          <span>@{video.authorUsername}</span>
          <VerifiedBadge verified={video.authorIsVerified} size="xs" />
        </button>

        {video.caption && (
          <p className="text-sm text-zinc-100 leading-snug line-clamp-3">
            {renderCaption()}
          </p>
        )}

        {(video.taggedUsernames || []).length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {(video.taggedUsernames || []).map((uname, idx) => {
              const uid = video.taggedUserIds?.[idx];
              return (
                <button
                  key={`${uname}_${idx}`}
                  type="button"
                  onClick={() => uid && onOpenProfile(uid)}
                  className="text-[11px] font-semibold text-[#25F4EE] hover:underline bg-black/45 px-2 py-0.5 rounded-full"
                >
                  @{uname}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center gap-1.5 text-xs text-zinc-200 pt-0.5">
          <Music2 className="w-3.5 h-3.5 shrink-0 text-white" />
          <span className="truncate max-w-[190px] font-medium">
            {video.soundName}
          </span>
          <span aria-hidden="true" className="text-zinc-500">
            ·
          </span>
          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            aria-label={isPaused ? 'Play video' : 'Pause video'}
            className="min-h-[32px] px-1.5 -my-1 rounded-md text-zinc-300 hover:text-white hover:bg-white/10 flex items-center gap-1 transition-colors"
          >
            {isPaused ? (
              <>
                <Play className="w-3 h-3 fill-current" />
                <span>Play</span>
              </>
            ) : (
              <>
                <Pause className="w-3 h-3 fill-current" />
                <span>Pause</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Time Readout while Scrubbing */}
      {isSeeking && (
        <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-24 lg:bottom-8 z-30 px-3 py-1 rounded-lg bg-black/80 border border-white/15 text-xs font-mono-nums text-white">
          {formatDuration(currentSec)} / {formatDuration(durationSec)}
        </div>
      )}

      {/* Bottom Interactive Scrubber Bar */}
      <div className="absolute left-0 right-0 bottom-16 lg:bottom-0 z-30 px-2 flex items-center">
        <input
          type="range"
          min={0}
          max={100}
          step={0.5}
          value={progress}
          onPointerDown={() => setIsSeeking(true)}
          onPointerUp={() => setIsSeeking(false)}
          onTouchStart={() => setIsSeeking(true)}
          onTouchEnd={() => setIsSeeking(false)}
          onChange={handleSeek}
          aria-label="Video playback progress"
          className="w-full h-1.5 appearance-none bg-white/25 rounded-full accent-white cursor-pointer"
        />
      </div>
    </article>
  );
}
