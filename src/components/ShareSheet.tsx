import { useEffect, useState } from 'react';
import {
  Ban,
  Bookmark,
  Check,
  Columns2,
  Copy,
  Download,
  Flag,
  Repeat2,
  Scissors,
  Send,
  Share2,
  VolumeX,
  X,
} from 'lucide-react';
import type { FollowEdge, UserProfile, VideoPost } from '../types/tikeo';
import {
  fetchFollowingEdges,
  fetchUserProfile,
  getOrCreateConversation,
  incrementShareVideo,
  sendDirectMessage,
} from '../lib/tikeoService';
import { Avatar } from './Avatar';

interface ShareSheetProps {
  video: VideoPost | null;
  onClose: () => void;
  currentUser: UserProfile | null;
  isBookmarked: boolean;
  isReposted?: boolean;
  onToggleBookmark: (video: VideoPost) => void;
  onToggleRepost?: (video: VideoPost) => void;
  onStartDuet?: (video: VideoPost) => void;
  onStartStitch?: (video: VideoPost) => void;
  onReportVideo?: (video: VideoPost) => void;
  onBlockCreator?: (video: VideoPost) => void;
  onMuteCreator?: (video: VideoPost) => void;
  onShared: (videoId: string) => void;
  onRequireAuth: (reason: string) => void;
}

function fallbackCopyText(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function ShareSheet({
  video,
  onClose,
  currentUser,
  isBookmarked,
  isReposted = false,
  onToggleBookmark,
  onToggleRepost,
  onStartDuet,
  onStartStitch,
  onReportVideo,
  onBlockCreator,
  onMuteCreator,
  onShared,
  onRequireAuth,
}: ShareSheetProps) {
  const [copied, setCopied] = useState(false);
  const [friends, setFriends] = useState<FollowEdge[]>([]);
  const [sentTo, setSentTo] = useState<Set<string>>(new Set());

  useEffect(() => {
    setCopied(false);
    setSentTo(new Set());
    if (!video || !currentUser) {
      setFriends([]);
      return;
    }
    void fetchFollowingEdges(currentUser.uid).then((edges) => {
      setFriends(edges.filter((e) => !e.userId.startsWith('creator_')));
    });
  }, [video, currentUser]);

  if (!video) return null;

  const shareUrl = `${window.location.origin}/?v=${encodeURIComponent(video.id)}`;

  const handleCopyLink = async () => {
    let copiedOk = false;
    try {
      await navigator.clipboard.writeText(shareUrl);
      copiedOk = true;
    } catch {
      copiedOk = fallbackCopyText(shareUrl);
    }
    if (copiedOk) {
      setCopied(true);
      await incrementShareVideo(video, Boolean(currentUser));
      onShared(video.id);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `TIKEO · @${video.authorUsername}`,
          text: video.caption || `Watch @${video.authorUsername} on TIKEO`,
          url: shareUrl,
        });
        await incrementShareVideo(video, Boolean(currentUser));
        onShared(video.id);
      } catch {
        // Cancelled
      }
    } else {
      await handleCopyLink();
    }
  };

  const handleDownloadVideo = () => {
    const a = document.createElement('a');
    a.href = video.videoUrl;
    a.download = `tikeo_${video.authorUsername}_${video.id}.${video.isShowcase ? 'jpg' : 'mp4'}`;
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSendToFriend = async (edge: FollowEdge) => {
    if (!currentUser) {
      onRequireAuth('Sign in to send videos to friends.');
      return;
    }
    const targetProfile = await fetchUserProfile(edge.userId);
    if (!targetProfile) return;
    const conv = await getOrCreateConversation(currentUser, targetProfile);
    await sendDirectMessage(
      conv,
      currentUser,
      `Shared a TIKEO reel by @${video.authorUsername}: ${shareUrl}`,
    );
    await incrementShareVideo(video, true);
    onShared(video.id);
    setSentTo((prev) => new Set(prev).add(edge.userId));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Share video"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-[#121216] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl p-5 pb-safe space-y-5"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-white">
            Share & Actions
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share sheet"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {friends.length > 0 && (
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-zinc-400">Send in message</p>
            <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
              {friends.map((f) => {
                const alreadySent = sentTo.has(f.userId);
                return (
                  <button
                    key={f.userId}
                    type="button"
                    onClick={() => void handleSendToFriend(f)}
                    disabled={alreadySent}
                    className="flex flex-col items-center gap-1.5 min-w-[68px] shrink-0 active:scale-95 transition-transform"
                  >
                    <div className="relative">
                      <Avatar src={f.photoURL} alt={f.displayName} size="lg" />
                      <span
                        className={`absolute -bottom-1 -right-1 w-6 h-6 rounded-full flex items-center justify-center border-2 border-[#121216] ${
                          alreadySent ? 'bg-emerald-500' : 'bg-[#FE2C55]'
                        }`}
                      >
                        {alreadySent ? (
                          <Check className="w-3.5 h-3.5 text-white" />
                        ) : (
                          <Send className="w-3 h-3 text-white" />
                        )}
                      </span>
                    </div>
                    <span className="text-[11px] text-zinc-300 truncate max-w-[68px]">
                      {alreadySent ? 'Sent' : f.displayName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="min-h-[54px] px-2 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-white"
          >
            <Share2 className="w-4 h-4 text-[#25F4EE]" />
            <span>Share</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="min-h-[54px] px-2 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-white"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-zinc-300" />
                <span>Link</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onToggleBookmark(video)}
            className="min-h-[54px] px-2 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-white"
          >
            <Bookmark
              className={`w-4 h-4 ${
                isBookmarked
                  ? 'text-amber-400 fill-amber-400'
                  : 'text-zinc-300'
              }`}
            />
            <span>{isBookmarked ? 'Saved' : 'Save'}</span>
          </button>

          {onToggleRepost && (
            <button
              type="button"
              onClick={() => onToggleRepost(video)}
              className="min-h-[54px] px-2 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-white"
            >
              <Repeat2
                className={`w-4 h-4 ${
                  isReposted ? 'text-emerald-400' : 'text-zinc-300'
                }`}
              />
              <span>{isReposted ? 'Reposted' : 'Repost'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 gap-2 pb-2">
          {onStartDuet && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartDuet(video);
              }}
              className="min-h-[54px] px-2 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-white"
            >
              <Columns2 className="w-4 h-4 text-[#25F4EE]" />
              <span>Duet</span>
            </button>
          )}

          {onStartStitch && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartStitch(video);
              }}
              className="min-h-[54px] px-2 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-white"
            >
              <Scissors className="w-4 h-4 text-[#FE2C55]" />
              <span>Stitch</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadVideo}
            className="min-h-[54px] px-2 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-white"
          >
            <Download className="w-4 h-4 text-zinc-300" />
            <span>Download</span>
          </button>

          {onReportVideo && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onReportVideo(video);
              }}
              className="min-h-[54px] px-2 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-[#FE2C55]"
            >
              <Flag className="w-4 h-4" />
              <span>Report</span>
            </button>
          )}
        </div>

        {currentUser &&
          currentUser.uid !== video.authorId &&
          (onMuteCreator || onBlockCreator) && (
            <div className="flex items-center gap-2 pt-1 border-t border-white/10">
              {onMuteCreator && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onMuteCreator(video);
                  }}
                  className="flex-1 min-h-[40px] rounded-xl bg-zinc-900 border border-white/10 text-xs font-semibold text-zinc-300 flex items-center justify-center gap-1.5"
                >
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Mute @{video.authorUsername}</span>
                </button>
              )}
              {onBlockCreator && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onBlockCreator(video);
                  }}
                  className="flex-1 min-h-[40px] rounded-xl bg-zinc-900 border border-white/10 text-xs font-semibold text-[#FE2C55] flex items-center justify-center gap-1.5"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>Block @{video.authorUsername}</span>
                </button>
              )}
            </div>
          )}
      </div>
    </div>
  );
}
