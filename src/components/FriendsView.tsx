import { useEffect, useState } from 'react';
import { MessageSquare, Play, Radio, Search, UserPlus } from 'lucide-react';
import type { StoryItem, UserProfile, VideoPost } from '../types/tikeo';
import { formatCount } from '../lib/formatters';
import { searchUsersAndVideos } from '../lib/tikeoService';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';
import { StoriesStrip } from './StoriesOverlay';

interface FriendsViewProps {
  currentUser: UserProfile | null;
  followingIds: Set<string>;
  requestedIds: Set<string>;
  followingVideos: VideoPost[];
  stories: StoryItem[];
  onSelectStory: (index: number) => void;
  onAddStory: () => void;
  onOpenLive: () => void;
  onFollowUser: (user: UserProfile) => void;
  onOpenProfile: (uid: string) => void;
  onOpenVideo: (video: VideoPost, list: VideoPost[]) => void;
  onOpenMessage: (targetUser: UserProfile) => void;
  onOpenSearch: () => void;
  onRequireAuth: (reason: string) => void;
}

export function FriendsView({
  currentUser,
  followingIds,
  requestedIds,
  followingVideos,
  stories,
  onSelectStory,
  onAddStory,
  onOpenLive,
  onFollowUser,
  onOpenProfile,
  onOpenVideo,
  onOpenMessage,
  onOpenSearch,
  onRequireAuth,
}: FriendsViewProps) {
  const [suggestedCreators, setSuggestedCreators] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void searchUsersAndVideos('')
      .then((res) => {
        if (!cancelled) {
          setSuggestedCreators(
            res.users.filter((u) => u.uid !== currentUser?.uid),
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentUser?.uid]);

  return (
    <div className="w-full h-full overflow-y-auto bg-black pb-24 lg:pb-8">
      <div className="max-w-4xl mx-auto px-4 pt-safe">
        <div className="h-14 flex items-center justify-between border-b border-white/10">
          <h1 className="font-display text-xl font-bold text-white">Friends</h1>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenLive}
              className="min-h-[38px] px-3 rounded-xl bg-[#FE2C55]/15 border border-[#FE2C55]/40 text-xs font-semibold text-[#FE2C55] flex items-center gap-1.5"
            >
              <Radio className="w-3.5 h-3.5" />
              <span>LIVE Rooms</span>
            </button>
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search friends"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/10"
            >
              <Search className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="py-4 space-y-7">
          {/* 24h Stories Strip */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-zinc-200">
                24h Stories
              </h2>
              <span className="text-xs text-zinc-500 font-mono-nums">
                {stories.length} active
              </span>
            </div>
            <StoriesStrip
              stories={stories}
              currentUser={currentUser}
              onSelectStory={onSelectStory}
              onAddStory={onAddStory}
            />
          </section>

          {/* Friend Reels Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-zinc-200">
                Reels from people you follow
              </h2>
              <span className="text-xs text-zinc-500 font-mono-nums">
                {followingVideos.length} videos
              </span>
            </div>

            {!currentUser ? (
              <div className="bg-[#0F0F12] border border-white/10 rounded-2xl p-6 text-center space-y-3">
                <p className="text-sm font-semibold text-white">
                  Connect with friends on TIKEO
                </p>
                <p className="text-xs text-zinc-400">
                  Sign in to see vertical reels from creators and friends you
                  follow.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onRequireAuth('Sign in to view your Friends feed.')
                  }
                  className="min-h-[44px] px-5 rounded-xl bg-[#FE2C55] text-white text-sm font-semibold"
                >
                  Sign in
                </button>
              </div>
            ) : followingVideos.length === 0 ? (
              <div className="bg-[#0F0F12] border border-white/10 rounded-2xl p-6 text-center space-y-2">
                <p className="text-sm font-semibold text-white">
                  No friend reels yet
                </p>
                <p className="text-xs text-zinc-400">
                  Follow creators below to populate your Friends feed.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {followingVideos.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onOpenVideo(v, followingVideos)}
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
                    <div className="absolute bottom-2.5 left-2.5 right-2.5">
                      <p className="text-xs font-semibold text-white truncate flex items-center gap-1">
                        <span>@{v.authorUsername}</span>
                        <VerifiedBadge verified={v.authorIsVerified} size="xs" />
                      </p>
                      <p className="text-[11px] text-zinc-300 line-clamp-1 mt-0.5">
                        {v.caption}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* People You May Know / Creators */}
          <section className="space-y-3">
            <h2 className="font-display text-sm font-bold text-zinc-200">
              Creators to follow
            </h2>

            {loading ? (
              <p className="text-sm text-zinc-500 py-6">Loading creators...</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {suggestedCreators.map((u) => {
                  const isFollowing = followingIds.has(u.uid);
                  const isRequested = requestedIds.has(u.uid);
                  return (
                    <div
                      key={u.uid}
                      className="p-3.5 rounded-2xl bg-[#0F0F12] border border-white/10 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenProfile(u.uid)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <Avatar
                          src={u.photoURL}
                          alt={u.displayName}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <p className="text-sm font-semibold text-white truncate">
                              {u.displayName}
                            </p>
                            <VerifiedBadge verified={u.isVerified} size="xs" />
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

                      <div className="flex items-center gap-2 shrink-0">
                        {!u.isShowcaseCreator && (
                          <button
                            type="button"
                            onClick={() => onOpenMessage(u)}
                            aria-label={`Message ${u.displayName}`}
                            className="min-h-[40px] min-w-[40px] rounded-xl bg-zinc-900 border border-white/10 flex items-center justify-center text-zinc-300 hover:text-white"
                          >
                            <MessageSquare className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onFollowUser(u)}
                          className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                            isFollowing
                              ? 'bg-zinc-900 border border-white/15 text-zinc-200'
                              : isRequested
                                ? 'bg-zinc-900 border border-white/15 text-zinc-400'
                                : 'bg-[#FE2C55] text-white'
                          }`}
                        >
                          {!isFollowing && !isRequested && (
                            <UserPlus className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {isFollowing
                              ? 'Following'
                              : isRequested
                                ? 'Requested'
                                : u.isPrivate
                                  ? 'Request'
                                  : 'Follow'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
