import { useState } from 'react';
import {
  BarChart3,
  Coins,
  Edit3,
  Eye,
  Heart,
  Radio,
  Share2,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import type { UserProfile, VideoPost } from '../types/tikeo';
import { formatCount } from '../lib/formatters';
import { deleteVideoPost, updateOwnVideoDetails } from '../lib/tikeoService';

export function CreatorStudioModal({
  open,
  onClose,
  currentUser,
  myVideos,
  onVideoUpdated,
  onVideoDeleted,
  onOpenLive,
  onOpenWallet,
}: {
  open: boolean;
  onClose: () => void;
  currentUser: UserProfile | null;
  myVideos: VideoPost[];
  onVideoUpdated: (updated: VideoPost) => void;
  onVideoDeleted: (videoId: string) => void;
  onOpenLive: () => void;
  onOpenWallet: () => void;
}) {
  const [editingVideo, setEditingVideo] = useState<VideoPost | null>(null);
  const [editCaption, setEditCaption] = useState('');
  const [editSound, setEditSound] = useState('');
  const [editAgeRestricted, setEditAgeRestricted] = useState(false);

  if (!open || !currentUser) return null;

  const totalViews = myVideos.reduce((sum, v) => sum + (v.viewsCount || 0), 0);
  const totalLikes = myVideos.reduce((sum, v) => sum + v.likesCount, 0);
  const totalComments = myVideos.reduce((sum, v) => sum + v.commentsCount, 0);
  const totalShares = myVideos.reduce((sum, v) => sum + v.sharesCount, 0);
  const engagementRate =
    totalViews > 0
      ? (((totalLikes + totalComments + totalShares) / totalViews) * 100).toFixed(1)
      : '0.0';

  const topTagsMap = new Map<string, number>();
  myVideos.forEach((v) =>
    v.hashtags.forEach((tag) =>
      topTagsMap.set(tag, (topTagsMap.get(tag) || 0) + 1),
    ),
  );
  const topTags = Array.from(topTagsMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  const maxLikes = Math.max(1, ...myVideos.map((v) => v.likesCount));

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVideo) return;
    await updateOwnVideoDetails(editingVideo, currentUser.uid, {
      caption: editCaption,
      soundName: editSound,
      isAgeRestricted: editAgeRestricted,
    });
    onVideoUpdated({
      ...editingVideo,
      caption: editCaption,
      soundName: editSound,
      isAgeRestricted: editAgeRestricted,
    });
    setEditingVideo(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Creator Studio"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-3xl h-[88dvh] sm:h-[700px] bg-[#121216] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#25F4EE]" />
              <span>TIKEO Creator Studio</span>
            </h2>
            <p className="text-xs text-zinc-400">
              Analytics, audience insights, LIVE control & content management
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-zinc-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-black border border-white/10">
              <p className="text-[11px] text-zinc-400 flex items-center gap-1">
                <Eye className="w-3.5 h-3.5 text-[#25F4EE]" />
                Video Views
              </p>
              <p className="font-display text-xl font-bold text-white font-mono-nums mt-1">
                {formatCount(totalViews)}
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-black border border-white/10">
              <p className="text-[11px] text-zinc-400 flex items-center gap-1">
                <Heart className="w-3.5 h-3.5 text-[#FE2C55]" />
                Total Likes
              </p>
              <p className="font-display text-xl font-bold text-white font-mono-nums mt-1">
                {formatCount(totalLikes)}
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-black border border-white/10">
              <p className="text-[11px] text-zinc-400 flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-emerald-400" />
                Followers
              </p>
              <p className="font-display text-xl font-bold text-white font-mono-nums mt-1">
                {formatCount(currentUser.followersCount)}
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-black border border-white/10">
              <p className="text-[11px] text-zinc-400 flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5 text-amber-400" />
                Engagement Rate
              </p>
              <p className="font-display text-xl font-bold text-white font-mono-nums mt-1">
                {engagementRate}%
              </p>
            </div>
          </div>

          {/* LIVE Control & Monetization Shortcuts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-black border border-white/10 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-white flex items-center gap-1.5">
                  <Radio className="w-4 h-4 text-[#FE2C55]" />
                  LIVE Control Center
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Start a live broadcast with real-time chat & gifts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLive();
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#FE2C55] text-white text-xs font-semibold shrink-0"
              >
                Open LIVE
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-black border border-white/10 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-white flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-amber-400" />
                  Creator Earnings
                </p>
                <p className="text-xs text-zinc-400 font-mono-nums mt-0.5">
                  {(currentUser.earningsBalance || 0).toLocaleString()} coins ($
                  {((currentUser.earningsBalance || 0) * 0.005).toFixed(2)})
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenWallet();
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#25F4EE] text-black text-xs font-bold shrink-0"
              >
                Monetization
              </button>
            </div>
          </div>

          {/* Audience Top Hashtags */}
          <div className="p-4 rounded-2xl bg-black border border-white/10 space-y-2">
            <p className="text-xs font-bold text-white">
              Audience Reach · Top Hashtags
            </p>
            {topTags.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Add #hashtags to your reels to track topic performance.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2 text-xs text-[#25F4EE]">
                {topTags.map(([tag, count]) => (
                  <span key={tag} className="font-mono-nums">
                    #{tag} ({count})
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Video Performance & Content Management */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-white">
              Video Performance & Content Management ({myVideos.length})
            </h3>
            {myVideos.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center bg-black rounded-2xl border border-white/10">
                Upload reels to view per-video analytics and manage content.
              </p>
            ) : (
              <div className="space-y-2.5">
                {myVideos.map((v) => (
                  <div
                    key={v.id}
                    className="p-3.5 rounded-2xl bg-black border border-white/10 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-white truncate">
                          {v.caption || 'Untitled reel'}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400 font-mono-nums mt-1">
                          <span>{formatCount(v.viewsCount || 0)} views</span>
                          <span>{formatCount(v.likesCount)} likes</span>
                          <span>{formatCount(v.commentsCount)} comments</span>
                          <span className="flex items-center gap-0.5">
                            <Share2 className="w-3 h-3" />
                            {formatCount(v.sharesCount)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingVideo(v);
                            setEditCaption(v.caption);
                            setEditSound(v.soundName);
                            setEditAgeRestricted(Boolean(v.isAgeRestricted));
                          }}
                          aria-label="Edit video"
                          className="min-h-[36px] min-w-[36px] rounded-xl bg-zinc-900 border border-white/10 text-zinc-300 hover:text-white flex items-center justify-center"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void deleteVideoPost(v, currentUser.uid).then(() =>
                              onVideoDeleted(v.id),
                            );
                          }}
                          aria-label="Delete video"
                          className="min-h-[36px] min-w-[36px] rounded-xl bg-zinc-900 border border-white/10 text-zinc-300 hover:text-[#FE2C55] flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden">
                      <div
                        className="h-full bg-[#FE2C55] rounded-full"
                        style={{
                          width: `${Math.max(4, Math.round((v.likesCount / maxLikes) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {editingVideo && (
            <form
              onSubmit={(e) => void handleSaveEdit(e)}
              className="p-4 rounded-2xl bg-zinc-900 border border-white/15 space-y-3"
            >
              <p className="text-xs font-bold text-white">Edit Reel Details</p>
              <input
                type="text"
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
                maxLength={300}
                placeholder="Caption"
                className="w-full min-h-[40px] px-3 rounded-xl bg-black border border-white/10 text-xs text-white"
              />
              <input
                type="text"
                value={editSound}
                onChange={(e) => setEditSound(e.target.value)}
                maxLength={80}
                placeholder="Sound title"
                className="w-full min-h-[40px] px-3 rounded-xl bg-black border border-white/10 text-xs text-white"
              />
              <label className="flex items-center gap-2 text-xs text-zinc-300">
                <input
                  type="checkbox"
                  checked={editAgeRestricted}
                  onChange={(e) => setEditAgeRestricted(e.target.checked)}
                />
                <span>18+ / Age-restricted</span>
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="min-h-[38px] px-4 rounded-xl bg-[#FE2C55] text-white text-xs font-semibold"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingVideo(null)}
                  className="min-h-[38px] px-4 rounded-xl bg-black text-zinc-300 text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
