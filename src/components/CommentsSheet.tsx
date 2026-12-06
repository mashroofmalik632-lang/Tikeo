import { useEffect, useState } from 'react';
import { CornerDownRight, Send, Trash2, X } from 'lucide-react';
import type { UserProfile, VideoComment, VideoPost } from '../types/tikeo';
import { formatCount, formatTimeAgo } from '../lib/formatters';
import {
  deleteComment,
  postComment,
  subscribeToComments,
} from '../lib/tikeoService';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

interface CommentsSheetProps {
  video: VideoPost | null;
  onClose: () => void;
  currentUser: UserProfile | null;
  onRequireAuth: (reason: string) => void;
  onOpenProfile: (uid: string) => void;
  onCommentAdded: (videoId: string, delta: number) => void;
}

export function CommentsSheet({
  video,
  onClose,
  currentUser,
  onRequireAuth,
  onOpenProfile,
  onCommentAdded,
}: CommentsSheetProps) {
  const [comments, setComments] = useState<VideoComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<VideoComment | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!video) {
      setComments([]);
      setReplyTo(null);
      setLoading(false);
      setErrorMsg(null);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    const unsub = subscribeToComments(video, (items) => {
      setComments(items);
      setLoading(false);
    });
    return unsub;
  }, [video]);

  if (!video) return null;

  const filterKeywords = (currentUser?.commentFilterKeywords || []).map((k) =>
    k.toLowerCase(),
  );
  const visibleComments = comments.filter((c) => {
    if (filterKeywords.length === 0) return true;
    const low = c.text.toLowerCase();
    return !filterKeywords.some((kw) => kw && low.includes(kw));
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth('Sign in to comment on videos.');
      return;
    }
    const trimmed = text.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await postComment(
        video,
        currentUser,
        replyTo && !trimmed.startsWith(`@${replyTo.authorUsername}`)
          ? `@${replyTo.authorUsername} ${trimmed}`
          : trimmed,
        replyTo
          ? {
              parentCommentId: replyTo.id,
              replyToUsername: replyTo.authorUsername,
            }
          : undefined,
      );
      setText('');
      setReplyTo(null);
      onCommentAdded(video.id, 1);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not post comment. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    try {
      await deleteComment(video, commentId);
      onCommentAdded(video.id, -1);
    } catch {
      setErrorMsg('Could not delete comment.');
    }
  };

  const renderCommentText = (txt: string) => {
    return txt.split(/(\s+)/).map((part, idx) =>
      part.startsWith('@') && part.length > 2 ? (
        <span key={`${part}-${idx}`} className="text-[#25F4EE] font-semibold">
          {part}
        </span>
      ) : (
        <span key={`${idx}-${part}`}>{part}</span>
      ),
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Comments"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md h-[72dvh] max-h-[85dvh] sm:h-[620px] bg-[#121216] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
      >
        <div className="pt-2.5 pb-3 px-4 border-b border-white/10 flex flex-col items-center relative">
          <div className="w-10 h-1 bg-zinc-700 rounded-full mb-2 sm:hidden" />
          <h3 className="font-display text-sm font-bold text-white font-mono-nums">
            {formatCount(Math.max(video.commentsCount, comments.length))}{' '}
            comments
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comments"
            className="absolute right-2 top-2 min-h-[44px] min-w-[44px] flex items-center justify-center text-zinc-400 hover:text-white rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
          {loading ? (
            <div className="h-full flex items-center justify-center py-10 text-xs text-zinc-400">
              Loading comments...
            </div>
          ) : visibleComments.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-10">
              <p className="text-sm font-medium text-zinc-400">
                No comments yet
              </p>
              <p className="text-xs text-zinc-500 mt-1">
                Start the conversation below.
              </p>
            </div>
          ) : (
            visibleComments.map((c) => (
              <div
                key={c.id}
                className={`flex items-start gap-3 ${
                  c.parentCommentId ? 'pl-6 border-l border-white/10' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfile(c.authorId);
                  }}
                  className="shrink-0"
                >
                  <Avatar
                    src={c.authorPhotoURL}
                    alt={c.authorDisplayName}
                    size="sm"
                  />
                </button>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProfile(c.authorId);
                      }}
                      className="text-xs font-semibold text-zinc-300 hover:text-white truncate flex items-center gap-1"
                    >
                      <span>@{c.authorUsername}</span>
                      <VerifiedBadge verified={c.authorIsVerified} size="xs" />
                    </button>
                    <span className="text-[11px] text-zinc-500">
                      {formatTimeAgo(c.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm text-white mt-0.5 break-words leading-snug">
                    {renderCommentText(c.text)}
                  </p>
                  <button
                    type="button"
                    onClick={() => setReplyTo(c)}
                    className="mt-1 text-[11px] font-semibold text-zinc-400 hover:text-white flex items-center gap-1"
                  >
                    <CornerDownRight className="w-3 h-3" />
                    <span>Reply</span>
                  </button>
                </div>
                {currentUser?.uid === c.authorId && (
                  <button
                    type="button"
                    onClick={() => void handleDelete(c.id)}
                    aria-label="Delete comment"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center text-zinc-500 hover:text-[#FE2C55] transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        {replyTo && (
          <div className="px-4 py-1.5 bg-zinc-900 border-t border-white/10 flex items-center justify-between text-xs text-zinc-300">
            <span>Replying to @{replyTo.authorUsername}</span>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              className="text-zinc-400 hover:text-white"
            >
              Cancel
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="px-4 py-1.5 text-xs text-[#FE2C55] bg-[#FE2C55]/10 border-t border-[#FE2C55]/20">
            {errorMsg}
          </div>
        )}

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="p-3 pb-safe border-t border-white/10 bg-black/80 flex items-center gap-2"
        >
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={300}
            placeholder={
              currentUser
                ? replyTo
                  ? `Reply to @${replyTo.authorUsername}...`
                  : 'Add a comment or @mention...'
                : 'Sign in to comment...'
            }
            className="flex-1 min-h-[44px] px-4 rounded-full bg-zinc-900 border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/30"
          />
          <button
            type="submit"
            disabled={submitting || (!text.trim() && Boolean(currentUser))}
            aria-label="Send comment"
            className="min-h-[44px] min-w-[44px] rounded-full bg-[#FE2C55] disabled:bg-zinc-800 disabled:text-zinc-500 text-white flex items-center justify-center active:scale-95 transition-transform"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
