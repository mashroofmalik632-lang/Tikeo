import { useEffect, useState } from 'react';
import { Lock, Search, X } from 'lucide-react';
import type { FollowEdge } from '../types/tikeo';
import { fetchFollowerEdges, fetchFollowingEdges } from '../lib/tikeoService';
import { Avatar } from './Avatar';

interface FollowListModalProps {
  open: boolean;
  onClose: () => void;
  targetUid: string;
  targetDisplayName: string;
  initialTab: 'followers' | 'following';
  isPrivateAndLocked: boolean;
  onOpenProfile: (uid: string) => void;
}

export function FollowListModal({
  open,
  onClose,
  targetUid,
  targetDisplayName,
  initialTab,
  isPrivateAndLocked,
  onOpenProfile,
}: FollowListModalProps) {
  const [tab, setTab] = useState<'followers' | 'following'>(initialTab);
  const [followers, setFollowers] = useState<FollowEdge[]>([]);
  const [following, setFollowing] = useState<FollowEdge[]>([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!open || !targetUid || isPrivateAndLocked) return;
    if (targetUid.startsWith('creator_')) {
      setFollowers([]);
      setFollowing([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void Promise.all([
      fetchFollowerEdges(targetUid),
      fetchFollowingEdges(targetUid),
    ])
      .then(([flwrs, flwng]) => {
        if (!cancelled) {
          setFollowers(flwrs);
          setFollowing(flwng);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, targetUid, isPrivateAndLocked]);

  if (!open) return null;

  const activeList = tab === 'followers' ? followers : following;
  const filtered = activeList.filter(
    (e) =>
      !filter.trim() ||
      e.username.toLowerCase().includes(filter.toLowerCase()) ||
      e.displayName.toLowerCase().includes(filter.toLowerCase()),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${targetDisplayName} connections`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md h-[76dvh] sm:h-[600px] bg-[#121216] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
      >
        <div className="px-4 pt-3 pb-2 border-b border-white/10 flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-white truncate">
            {targetDisplayName}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close list"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-zinc-400 hover:text-white rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 border-b border-white/10">
          <button
            type="button"
            onClick={() => setTab('following')}
            className={`min-h-[46px] text-sm font-semibold relative ${
              tab === 'following' ? 'text-white' : 'text-zinc-500'
            }`}
          >
            Following
            {tab === 'following' && (
              <span className="absolute bottom-0 left-1/4 right-1/4 h-0.5 bg-white rounded-full" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('followers')}
            className={`min-h-[46px] text-sm font-semibold relative ${
              tab === 'followers' ? 'text-white' : 'text-zinc-500'
            }`}
          >
            Followers
            {tab === 'followers' && (
              <span className="absolute bottom-0 left-1/4 right-1/4 h-0.5 bg-white rounded-full" />
            )}
          </button>
        </div>

        {!isPrivateAndLocked && (
          <div className="p-3 border-b border-white/5">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3" />
              <input
                type="search"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter by name or @username"
                className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-black border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/25"
              />
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 py-2">
          {isPrivateAndLocked ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-2">
              <Lock className="w-8 h-8 text-zinc-500" />
              <p className="text-sm font-semibold text-white">
                This account is private
              </p>
              <p className="text-xs text-zinc-400">
                Follow this creator to view their followers and following lists.
              </p>
            </div>
          ) : loading ? (
            <div className="py-12 text-center text-sm text-zinc-400">
              Loading...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-zinc-500">
              {tab === 'followers'
                ? 'No followers yet.'
                : 'Not following anyone yet.'}
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              {filtered.map((edge) => (
                <button
                  key={edge.userId}
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfile(edge.userId);
                  }}
                  className="w-full py-3 flex items-center gap-3 text-left hover:bg-white/5 rounded-xl px-2 transition-colors"
                >
                  <Avatar
                    src={edge.photoURL}
                    alt={edge.displayName}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white truncate">
                      {edge.displayName}
                    </p>
                    <p className="text-xs text-zinc-400 truncate">
                      @{edge.username}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
