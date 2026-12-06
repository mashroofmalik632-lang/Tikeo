import { useEffect, useState } from 'react';
import { ArrowLeft, Heart, Lock, Play, Search, X } from 'lucide-react';
import type { UserProfile, VideoPost } from '../types/tikeo';
import { formatCount } from '../lib/formatters';
import { searchUsersAndVideos } from '../lib/tikeoService';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

interface SearchModalProps {
  open: boolean;
  initialQuery?: string;
  onClose: () => void;
  onOpenProfile: (uid: string) => void;
  onOpenVideo: (video: VideoPost, list: VideoPost[]) => void;
  followingIds: Set<string>;
  requestedIds: Set<string>;
  currentUid: string | null;
  onFollowUser: (user: UserProfile) => void;
}

const SUGGESTED_TAGS = ['tokyo', 'skateboarding', 'ramen', 'synth', 'sunrise'];

export function SearchModal({
  open,
  initialQuery = '',
  onClose,
  onOpenProfile,
  onOpenVideo,
  followingIds,
  requestedIds,
  currentUid,
  onFollowUser,
}: SearchModalProps) {
  const [queryText, setQueryText] = useState(initialQuery);
  const [tab, setTab] = useState<'all' | 'users' | 'videos'>('all');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [videos, setVideos] = useState<VideoPost[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQueryText(initialQuery);
  }, [open, initialQuery]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(() => {
      void searchUsersAndVideos(queryText).then((res) => {
        if (!cancelled) {
          setUsers(res.users);
          setVideos(res.videos);
          setLoading(false);
        }
      });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, queryText]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Search TIKEO"
    >
      {/* Top Search Bar */}
      <div className="pt-safe border-b border-white/10 bg-black">
        <div className="max-w-4xl mx-auto px-3 py-2.5 flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-white rounded-full hover:bg-white/10"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex-1 relative flex items-center">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 pointer-events-none" />
            <input
              type="search"
              autoFocus
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search accounts, captions, #tags..."
              className="w-full min-h-[44px] pl-10 pr-10 rounded-full bg-zinc-900 border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/30"
            />
            {queryText && (
              <button
                type="button"
                onClick={() => setQueryText('')}
                aria-label="Clear search"
                className="absolute right-2 min-h-[36px] min-w-[36px] flex items-center justify-center text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="max-w-4xl mx-auto px-4 flex items-center gap-6">
          {(['all', 'users', 'videos'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`relative min-h-[44px] text-sm font-semibold capitalize transition-colors ${
                tab === t ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {t === 'all' ? 'Top' : t}
              {tab === t && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#FE2C55] rounded-full" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Results Body */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-4 py-5 space-y-6">
          {/* Quick Hashtags */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {SUGGESTED_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setQueryText(`#${tag}`)}
                className="min-h-[36px] px-3.5 rounded-xl bg-zinc-900 border border-white/10 text-xs font-medium text-zinc-200 hover:border-white/25 whitespace-nowrap shrink-0"
              >
                #{tag}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-16 text-center text-sm text-zinc-400">
              Searching TIKEO...
            </div>
          ) : (
            <>
              {(tab === 'all' || tab === 'users') && (
                <section className="space-y-3">
                  <h2 className="font-display text-sm font-bold text-zinc-300">
                    Creators
                  </h2>
                  {users.length === 0 ? (
                    <p className="text-sm text-zinc-500 py-4">
                      No matching users found.
                    </p>
                  ) : (
                    <div className="divide-y divide-white/5">
                      {(tab === 'all' ? users.slice(0, 5) : users).map((u) => {
                        const isSelf = currentUid === u.uid;
                        const isFollowing = followingIds.has(u.uid);
                        const isRequested = requestedIds.has(u.uid);
                        return (
                          <div
                            key={u.uid}
                            className="py-3 flex items-center justify-between gap-3"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenProfile(u.uid);
                              }}
                              className="flex items-center gap-3 min-w-0 flex-1 text-left"
                            >
                              <Avatar
                                src={u.photoURL}
                                alt={u.displayName}
                                size="md"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="text-sm font-semibold text-white truncate">
                                    {u.displayName}
                                  </p>
                                  <VerifiedBadge verified={u.isVerified} size="xs" />
                                  {u.isPrivate && (
                                    <Lock className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                  )}
                                </div>
                                <p className="text-xs text-zinc-400 truncate">
                                  @{u.username} ·{' '}
                                  <span className="font-mono-nums">
                                    {formatCount(u.followersCount)}
                                  </span>{' '}
                                  followers
                                </p>
                              </div>
                            </button>

                            {!isSelf && (
                              <button
                                type="button"
                                onClick={() => onFollowUser(u)}
                                className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                                  isFollowing
                                    ? 'bg-zinc-900 border border-white/15 text-zinc-200'
                                    : isRequested
                                      ? 'bg-zinc-900 border border-white/15 text-zinc-400'
                                      : 'bg-[#FE2C55] text-white'
                                }`}
                              >
                                {isFollowing
                                  ? 'Following'
                                  : isRequested
                                    ? 'Requested'
                                    : 'Follow'}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {(tab === 'all' || tab === 'videos') && (
                <section className="space-y-3 pb-10">
                  <h2 className="font-display text-sm font-bold text-zinc-300">
                    Videos
                  </h2>
                  {videos.length === 0 ? (
                    <p className="text-sm text-zinc-500 py-4">
                      No matching videos found.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                      {videos.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenVideo(v, videos);
                          }}
                          className="group relative aspect-[9/16] rounded-2xl overflow-hidden bg-zinc-900 border border-white/10 text-left"
                        >
                          {v.posterUrl || v.isShowcase ? (
                            <img
                              src={v.posterUrl || v.videoUrl}
                              alt={v.caption || v.authorDisplayName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <video
                              src={v.videoUrl}
                              muted
                              preload="metadata"
                              className="w-full h-full object-cover"
                            />
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                          <div className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/55 flex items-center justify-center">
                            <Play className="w-3.5 h-3.5 text-white fill-white ml-0.5" />
                          </div>
                          <div className="absolute bottom-2.5 left-2.5 right-2.5 space-y-1">
                            <p className="text-xs font-medium text-white line-clamp-2 leading-snug">
                              {v.caption || `@${v.authorUsername}`}
                            </p>
                            <div className="flex items-center justify-between text-[11px] text-zinc-300">
                              <span className="truncate">@{v.authorUsername}</span>
                              <span className="flex items-center gap-1 font-mono-nums shrink-0">
                                <Heart className="w-3 h-3" />
                                {formatCount(v.likesCount)}
                              </span>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
