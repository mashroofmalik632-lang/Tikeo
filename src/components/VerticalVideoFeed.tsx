import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Radio, Search, Users } from 'lucide-react';
import type { FeedMode, VideoPost } from '../types/tikeo';
import { VideoReelItem, type FeedPlaybackSettings } from './VideoReelItem';

interface VerticalVideoFeedProps {
  videos: VideoPost[];
  feedMode: FeedMode;
  onChangeFeedMode?: (mode: FeedMode) => void;
  showModeTabs?: boolean;
  onOpenSearch: () => void;
  onOpenLive?: () => void;
  likedIds: Set<string>;
  bookmarkedIds: Set<string>;
  followingIds: Set<string>;
  requestedIds: Set<string>;
  currentUid: string | null;
  onToggleLike: (video: VideoPost) => void;
  onToggleBookmark: (video: VideoPost) => void;
  onOpenComments: (video: VideoPost) => void;
  onOpenShare: (video: VideoPost) => void;
  onOpenGift?: (video: VideoPost) => void;
  onFollowCreator: (video: VideoPost) => void;
  onOpenProfile: (userId: string) => void;
  onSearchTag: (tag: string) => void;
  onViewCounted?: (video: VideoPost) => void;
  initialVideoIndex?: number;
  onActiveVideoChange?: (video: VideoPost | null) => void;
  playbackSettings?: FeedPlaybackSettings;
}

export function VerticalVideoFeed({
  videos,
  feedMode,
  onChangeFeedMode,
  showModeTabs = true,
  onOpenSearch,
  onOpenLive,
  likedIds,
  bookmarkedIds,
  followingIds,
  requestedIds,
  currentUid,
  onToggleLike,
  onToggleBookmark,
  onOpenComments,
  onOpenShare,
  onOpenGift,
  onFollowCreator,
  onOpenProfile,
  onSearchTag,
  onViewCounted,
  initialVideoIndex = 0,
  onActiveVideoChange,
  playbackSettings,
}: VerticalVideoFeedProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrollSettleRef = useRef<number | null>(null);
  const [activeIndex, setActiveIndex] = useState(initialVideoIndex);
  const [isMuted, setIsMuted] = useState(true);

  useEffect(() => {
    const safeIdx = Math.max(
      0,
      Math.min(Math.max(0, videos.length - 1), initialVideoIndex),
    );
    setActiveIndex(safeIdx);
    const container = containerRef.current;
    if (!container) return;
    if (safeIdx > 0) {
      const child = container.children[safeIdx] as HTMLElement | undefined;
      child?.scrollIntoView({ behavior: 'auto' });
    } else {
      container.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [initialVideoIndex, feedMode]);

  useEffect(() => {
    const active = videos[activeIndex] || null;
    onActiveVideoChange?.(active);
  }, [activeIndex, videos, onActiveVideoChange]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.55) {
            const idx = Number(
              (entry.target as HTMLElement).dataset.reelIndex ?? 0,
            );
            setActiveIndex(idx);
          }
        }
      },
      { root: container, threshold: [0.55, 0.75] },
    );

    Array.from(container.children).forEach((child) => observer.observe(child));
    return () => observer.disconnect();
  }, [videos]);

  useEffect(() => {
    return () => {
      if (scrollSettleRef.current) {
        window.clearTimeout(scrollSettleRef.current);
      }
    };
  }, []);

  const handleScroll = () => {
    if (scrollSettleRef.current) {
      window.clearTimeout(scrollSettleRef.current);
    }
    scrollSettleRef.current = window.setTimeout(() => {
      const container = containerRef.current;
      if (!container || container.clientHeight <= 0) return;
      const idx = Math.round(container.scrollTop / container.clientHeight);
      const clamped = Math.max(0, Math.min(videos.length - 1, idx));
      setActiveIndex((prev) => (prev === clamped ? prev : clamped));
    }, 80);
  };

  const scrollToIndex = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(videos.length - 1, nextIdx));
    setActiveIndex(clamped);
    const child = containerRef.current?.children[clamped] as
      | HTMLElement
      | undefined;
    child?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });

  return (
    <div className="relative w-full h-full flex items-center justify-center bg-black">
      {/* 9:16 Theater Container */}
      <div className="relative w-full h-full lg:h-[calc(100dvh-2rem)] lg:max-h-[880px] lg:aspect-[9/16] lg:max-w-[495px] lg:rounded-3xl overflow-hidden bg-black lg:border lg:border-white/10 shadow-2xl">
        {/* Top Overlay Switcher: LIVE + Following | For You + Search */}
        {showModeTabs && onChangeFeedMode && (
          <header className="absolute top-0 left-0 right-0 z-30 pt-safe">
            <div className="h-12 px-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="lg:hidden font-display font-extrabold text-base tracking-tight text-white pl-1">
                  TIKEO
                </span>
                {onOpenLive && (
                  <button
                    type="button"
                    onClick={onOpenLive}
                    aria-label="Open TIKEO LIVE"
                    className="min-h-[34px] px-2 rounded-lg text-[11px] font-bold text-white/90 hover:text-white hover:bg-white/10 flex items-center gap-1 transition-colors"
                  >
                    <Radio className="w-3.5 h-3.5 text-[#FE2C55]" />
                    <span>LIVE</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-5">
                <button
                  type="button"
                  onClick={() => onChangeFeedMode('following')}
                  className={`relative min-h-[44px] px-1 text-[15px] font-semibold transition-colors whitespace-nowrap ${
                    feedMode === 'following'
                      ? 'text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Following
                  {feedMode === 'following' && (
                    <span className="absolute bottom-2 left-1/2 -translate-x-1/2 w-6 h-0.5 bg-white rounded-full" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeFeedMode('foryou')}
                  className={`relative min-h-[44px] px-1 text-[15px] font-semibold transition-colors whitespace-nowrap ${
                    feedMode === 'foryou'
                      ? 'text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  For You
                  {feedMode === 'foryou' && (
                    <span className="absolute bottom-2 left-1/2 -translate-x-1/2 w-6 h-0.5 bg-white rounded-full" />
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="Search users and videos"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-white hover:bg-white/10 transition-colors"
              >
                <Search className="w-5 h-5" />
              </button>
            </div>
          </header>
        )}

        {/* Snap-Scroll Video Stack */}
        {videos.length === 0 ? (
          <div className="w-full h-full flex flex-col items-center justify-center px-8 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-zinc-900 border border-white/10 flex items-center justify-center">
              <Users className="w-7 h-7 text-zinc-400" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display text-lg font-bold text-white">
                {feedMode === 'following'
                  ? 'Your Following feed is quiet'
                  : 'No videos yet'}
              </h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                {feedMode === 'following'
                  ? 'Follow creators in For You or discover accounts in Search to see their reels here.'
                  : 'Upload the first vertical reel from your gallery.'}
              </p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              {onChangeFeedMode && feedMode === 'following' && (
                <button
                  type="button"
                  onClick={() => onChangeFeedMode('foryou')}
                  className="min-h-[44px] px-5 rounded-xl bg-[#FE2C55] text-white text-sm font-semibold active:scale-95 transition-transform"
                >
                  Browse For You
                </button>
              )}
              <button
                type="button"
                onClick={onOpenSearch}
                className="min-h-[44px] px-5 rounded-xl bg-zinc-900 border border-white/15 text-white text-sm font-semibold active:scale-95 transition-transform"
              >
                Find Creators
              </button>
            </div>
          </div>
        ) : (
          <div
            ref={containerRef}
            onScroll={handleScroll}
            className="w-full h-full overflow-y-scroll snap-y snap-mandatory touch-pan-y overscroll-y-contain no-scrollbar"
          >
            {videos.map((video, idx) => {
              const followStatus = followingIds.has(video.authorId)
                ? 'following'
                : requestedIds.has(video.authorId)
                  ? 'requested'
                  : 'none';
              return (
                <div
                  key={video.id}
                  data-reel-index={idx}
                  className="w-full h-full snap-start snap-always"
                >
                  <VideoReelItem
                    video={video}
                    isActive={idx === activeIndex}
                    isMuted={isMuted}
                    onToggleMute={() => setIsMuted((m) => !m)}
                    isLiked={likedIds.has(video.id)}
                    isBookmarked={bookmarkedIds.has(video.id)}
                    followStatus={followStatus}
                    isOwnVideo={currentUid === video.authorId}
                    onToggleLike={() => onToggleLike(video)}
                    onToggleBookmark={() => onToggleBookmark(video)}
                    onOpenComments={() => onOpenComments(video)}
                    onOpenShare={() => onOpenShare(video)}
                    onOpenGift={
                      onOpenGift ? () => onOpenGift(video) : undefined
                    }
                    onFollowCreator={() => onFollowCreator(video)}
                    onOpenProfile={onOpenProfile}
                    onSearchTag={onSearchTag}
                    onViewCounted={onViewCounted}
                    playbackSettings={playbackSettings}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop Swipe Up / Down Controls beside 9:16 Theater */}
      {videos.length > 1 && (
        <div className="hidden lg:flex flex-col gap-3 ml-4">
          <button
            type="button"
            onClick={() => scrollToIndex(activeIndex - 1)}
            disabled={activeIndex <= 0}
            aria-label="Previous video"
            className="w-11 h-11 rounded-full bg-[#121216] border border-white/10 flex items-center justify-center text-white disabled:opacity-30 hover:bg-zinc-800 transition-colors"
          >
            <ChevronUp className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => scrollToIndex(activeIndex + 1)}
            disabled={activeIndex >= videos.length - 1}
            aria-label="Next video"
            className="w-11 h-11 rounded-full bg-[#121216] border border-white/10 flex items-center justify-center text-white disabled:opacity-30 hover:bg-zinc-800 transition-colors"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
}
