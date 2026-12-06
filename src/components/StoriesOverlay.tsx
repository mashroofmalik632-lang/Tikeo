import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, Plus, X } from 'lucide-react';
import type { StoryItem, UserProfile } from '../types/tikeo';
import { formatTimeAgo } from '../lib/formatters';
import { markStoryViewed } from '../lib/platformService';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

export function StoriesStrip({
  stories,
  currentUser,
  onSelectStory,
  onAddStory,
}: {
  stories: StoryItem[];
  currentUser: UserProfile | null;
  onSelectStory: (index: number) => void;
  onAddStory: () => void;
}) {
  return (
    <div className="flex items-center gap-3 overflow-x-auto no-scrollbar py-2">
      <button
        type="button"
        onClick={onAddStory}
        className="flex flex-col items-center gap-1.5 shrink-0 min-w-[68px] active:scale-95 transition-transform"
      >
        <div className="relative p-0.5 rounded-full border-2 border-dashed border-[#FE2C55]">
          <Avatar
            src={currentUser?.photoURL}
            alt={currentUser?.displayName || 'You'}
            size="lg"
          />
          <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#FE2C55] border-2 border-black flex items-center justify-center text-white">
            <Plus className="w-3.5 h-3.5" strokeWidth={3} />
          </span>
        </div>
        <span className="text-[11px] font-medium text-zinc-300 truncate max-w-[68px]">
          Add Story
        </span>
      </button>

      {stories.map((story, idx) => (
        <button
          key={story.id}
          type="button"
          onClick={() => onSelectStory(idx)}
          className="flex flex-col items-center gap-1.5 shrink-0 min-w-[68px] active:scale-95 transition-transform"
        >
          <div className="p-0.5 rounded-full bg-gradient-to-tr from-[#FE2C55] via-amber-400 to-[#25F4EE]">
            <div className="p-0.5 rounded-full bg-black">
              <Avatar
                src={story.authorPhotoURL}
                alt={story.authorDisplayName}
                size="lg"
              />
            </div>
          </div>
          <span className="text-[11px] font-medium text-zinc-200 truncate max-w-[68px]">
            @{story.authorUsername}
          </span>
        </button>
      ))}
    </div>
  );
}

export function StoryViewerModal({
  stories,
  initialIndex,
  currentUid,
  onClose,
  onOpenProfile,
}: {
  stories: StoryItem[];
  initialIndex: number | null;
  currentUid: string | null;
  onClose: () => void;
  onOpenProfile: (uid: string) => void;
}) {
  const [index, setIndex] = useState(initialIndex ?? 0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (initialIndex !== null) {
      setIndex(initialIndex);
      setProgress(0);
    }
  }, [initialIndex]);

  const activeStory =
    initialIndex !== null ? stories[index] || null : null;

  useEffect(() => {
    if (!activeStory) return;
    if (currentUid && activeStory.authorId !== currentUid) {
      void markStoryViewed(activeStory.id, currentUid);
    }
    setProgress(0);
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          if (index < stories.length - 1) {
            setIndex((i) => i + 1);
            return 0;
          } else {
            onClose();
            return 100;
          }
        }
        return prev + 2;
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [activeStory?.id, index, stories.length, currentUid, onClose]);

  if (initialIndex === null || !activeStory) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Story viewer"
    >
      <div className="relative w-full h-full sm:max-w-[440px] sm:h-[90dvh] sm:rounded-3xl overflow-hidden bg-zinc-950 border border-white/10">
        {/* Progress Bars */}
        <div className="absolute top-3 left-3 right-3 z-30 flex items-center gap-1.5">
          {stories.map((s, idx) => (
            <div
              key={s.id}
              className="flex-1 h-1 rounded-full bg-white/25 overflow-hidden"
            >
              <div
                className="h-full bg-white transition-all duration-100"
                style={{
                  width:
                    idx < index
                      ? '100%'
                      : idx === index
                        ? `${progress}%`
                        : '0%',
                }}
              />
            </div>
          ))}
        </div>

        {/* Header */}
        <div className="absolute top-6 left-3 right-3 z-30 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenProfile(activeStory.authorId);
            }}
            className="flex items-center gap-2.5 text-left"
          >
            <Avatar
              src={activeStory.authorPhotoURL}
              alt={activeStory.authorDisplayName}
              size="sm"
              className="border border-white/40"
            />
            <div>
              <div className="flex items-center gap-1">
                <span className="text-sm font-semibold text-white">
                  @{activeStory.authorUsername}
                </span>
                <VerifiedBadge
                  verified={activeStory.authorIsVerified}
                  size="xs"
                />
              </div>
              <span className="text-[11px] text-zinc-300">
                {formatTimeAgo(activeStory.createdAt)}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close story"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-black/50 text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Media */}
        {activeStory.mediaType === 'video' ? (
          <video
            src={activeStory.mediaUrl}
            autoPlay
            playsInline
            loop
            className="w-full h-full object-cover"
          />
        ) : (
          <img
            src={activeStory.mediaUrl}
            alt={activeStory.caption || activeStory.authorDisplayName}
            className="w-full h-full object-cover"
          />
        )}

        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/70 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/85 to-transparent" />

        {/* Navigation zones */}
        {index > 0 && (
          <button
            type="button"
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            aria-label="Previous story"
            className="absolute left-2 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/45 text-white flex items-center justify-center"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}
        {index < stories.length - 1 && (
          <button
            type="button"
            onClick={() => setIndex((i) => Math.min(stories.length - 1, i + 1))}
            aria-label="Next story"
            className="absolute right-2 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/45 text-white flex items-center justify-center"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}

        {/* Caption & Views */}
        <div className="absolute bottom-5 left-4 right-4 z-30 space-y-2">
          {activeStory.caption && (
            <p className="text-sm text-white font-medium drop-shadow">
              {activeStory.caption}
            </p>
          )}
          <div className="flex items-center gap-1.5 text-xs text-zinc-300 font-mono-nums">
            <Eye className="w-3.5 h-3.5" />
            <span>{activeStory.viewsCount} views</span>
          </div>
        </div>
      </div>
    </div>
  );
}
