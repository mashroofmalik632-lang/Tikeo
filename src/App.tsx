import { useCallback, useEffect, useRef, useState } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import { onAuthStateChanged } from 'firebase/auth';
import { ArrowLeft, Clock, Hash, Music2, Send, X } from 'lucide-react';
import { auth } from './lib/firebase';
import { tikeoWs } from './lib/apiClient';
import {
  getRememberedAccounts,
  removeRememberedAccount,
  saveRememberedAccount,
} from './lib/accountManager';
import { I18nProvider } from './lib/i18n';
import {
  registerTikeoServiceWorker,
  showLocalPushNotification,
} from './lib/pushNotifications';
import {
  checkFollowStatus,
  clearRecaptcha,
  confirmPhoneOtp,
  confirmResetCode,
  ensureUserProfile,
  fetchFollowingEdges,
  fetchFollowingFeed,
  fetchPublicFeed,
  fetchUserBookmarkedIds,
  fetchUserLikedIds,
  fetchUserProfile,
  fetchUserRepostIds,
  fetchUserVideos,
  followOrRequestUser,
  getOrCreateConversation,
  incrementVideoView,
  postComment,
  recordLoginEvent,
  sendPasswordReset,
  sendPhoneOtp,
  signInWithEmail,
  signInWithFacebook,
  signInWithGoogle,
  signOutUser,
  signUpWithEmail,
  subscribeToComments,
  subscribeToConversations,
  subscribeToNotifications,
  toggleBookmarkVideo,
  toggleLikeVideo,
  toggleRepostVideo,
  unfollowOrCancelRequest,
  verifyResetCodeEmail,
} from './lib/tikeoService';
import {
  blockUserAccount,
  fetchActiveStories,
  fetchBlockedUsers,
  fetchMutedUsers,
  muteUserAccount,
  sendVideoGift,
} from './lib/platformService';
import { STARTER_VIDEOS } from './lib/starterVideos';
import { formatCount, formatTimeAgo } from './lib/formatters';
import type {
  CallSignalPayload,
  Conversation,
  FeedMode,
  NavTab,
  NotificationItem,
  SavedDeviceAccount,
  StoryItem,
  UserProfile,
  VideoComment,
  VideoPost,
} from './types/tikeo';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthSheet } from './components/AuthSheet';
import { DesktopSidebar, MobileBottomNav } from './components/BottomNav';
import { VerticalVideoFeed } from './components/VerticalVideoFeed';
import { CommentsSheet } from './components/CommentsSheet';
import { ShareSheet } from './components/ShareSheet';
import { CreateUploadView, type RemixTarget } from './components/CreateUploadView';
import { FriendsView } from './components/FriendsView';
import { InboxView } from './components/InboxView';
import { ProfileView } from './components/ProfileView';
import { SearchModal } from './components/SearchModal';
import { Avatar } from './components/Avatar';
import { VerifiedBadge } from './components/VerifiedBadge';
import { LiveOverlay } from './components/LiveView';
import { StoryViewerModal } from './components/StoriesOverlay';
import { GiftSheet } from './components/GiftSheet';
import { ReportModal } from './components/ReportModal';
import { WalletModal } from './components/WalletModal';
import { SettingsModal } from './components/SettingsModal';
import { CreatorStudioModal } from './components/CreatorStudioModal';
import { AdminPanelModal } from './components/AdminPanelModal';
import { CallOverlay, type ActiveCallState } from './components/CallOverlay';

function DesktopContextPanel({
  video,
  currentUser,
  onOpenProfile,
  onRequireAuth,
  onCommentDelta,
}: {
  video: VideoPost | null;
  currentUser: UserProfile | null;
  onOpenProfile: (uid: string) => void;
  onRequireAuth: (reason: string) => void;
  onCommentDelta: (videoId: string, delta: number) => void;
}) {
  const [comments, setComments] = useState<VideoComment[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!video) {
      setComments([]);
      return;
    }
    return subscribeToComments(video, setComments);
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

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth('Sign in to post a comment.');
      return;
    }
    if (!draft.trim() || sending) return;
    setSending(true);
    try {
      await postComment(video, currentUser, draft);
      setDraft('');
      onCommentDelta(video.id, 1);
    } finally {
      setSending(false);
    }
  };

  return (
    <aside className="hidden xl:flex flex-col w-80 shrink-0 h-[calc(100dvh-2rem)] max-h-[880px] ml-5 bg-[#0B0B0E] border border-white/10 rounded-3xl overflow-hidden">
      <div className="p-4 border-b border-white/10 space-y-3">
        <button
          type="button"
          onClick={() => onOpenProfile(video.authorId)}
          className="flex items-center gap-3 text-left w-full hover:opacity-90"
        >
          <Avatar
            src={video.authorPhotoURL}
            alt={video.authorDisplayName}
            size="md"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <p className="text-sm font-bold text-white truncate">
                {video.authorDisplayName}
              </p>
              <VerifiedBadge verified={video.authorIsVerified} size="xs" />
            </div>
            <p className="text-xs text-zinc-400 truncate">
              @{video.authorUsername}
            </p>
          </div>
        </button>

        {video.caption && (
          <p className="text-xs text-zinc-300 leading-relaxed line-clamp-3">
            {video.caption}
          </p>
        )}

        <div className="flex items-center gap-2 text-[11px] text-zinc-400">
          <Music2 className="w-3.5 h-3.5 text-[#25F4EE] shrink-0" />
          <span className="truncate">{video.soundName}</span>
        </div>

        {(video.hashtags || []).length > 0 && (
          <div className="flex flex-wrap gap-1.5 text-[11px] text-zinc-400">
            <Hash className="w-3.5 h-3.5 text-zinc-500" />
            <span>{(video.hashtags || []).slice(0, 5).join(' · ')}</span>
          </div>
        )}
      </div>

      <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
        <span className="text-xs font-bold text-white font-mono-nums">
          {formatCount(Math.max(video.commentsCount, visibleComments.length))}{' '}
          comments
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3.5">
        {visibleComments.length === 0 ? (
          <p className="text-xs text-zinc-500 text-center py-8">
            Be the first to comment on this reel.
          </p>
        ) : (
          visibleComments.map((c) => (
            <div key={c.id} className="flex items-start gap-2.5">
              <button
                type="button"
                onClick={() => onOpenProfile(c.authorId)}
                className="shrink-0"
              >
                <Avatar
                  src={c.authorPhotoURL}
                  alt={c.authorDisplayName}
                  size="xs"
                />
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onOpenProfile(c.authorId)}
                    className="text-xs font-semibold text-zinc-300 hover:text-white truncate flex items-center gap-1"
                  >
                    <span>@{c.authorUsername}</span>
                    <VerifiedBadge verified={c.authorIsVerified} size="xs" />
                  </button>
                  <span className="text-[10px] text-zinc-500">
                    {formatTimeAgo(c.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-zinc-100 mt-0.5 break-words leading-snug">
                  {c.text}
                </p>
              </div>
            </div>
          ))
        )}
      </div>

      <form
        onSubmit={(e) => void handleSend(e)}
        className="p-3 border-t border-white/10 bg-black/70 flex items-center gap-2"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={300}
          placeholder={currentUser ? 'Add a comment...' : 'Sign in to comment'}
          className="flex-1 min-h-[40px] px-3.5 rounded-full bg-zinc-900 border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/30"
        />
        <button
          type="submit"
          disabled={sending || (!draft.trim() && Boolean(currentUser))}
          aria-label="Post comment"
          className="min-h-[40px] min-w-[40px] rounded-full bg-[#FE2C55] disabled:bg-zinc-800 text-white flex items-center justify-center"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </aside>
  );
}

function getScreenTimeStorageKey() {
  const d = new Date();
  return `tikeo_screentime_${d.getFullYear()}_${d.getMonth() + 1}_${d.getDate()}`;
}

function TikeoAppContent() {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [feedMode, setFeedMode] = useState<FeedMode>('foryou');

  const [forYouVideos, setForYouVideos] = useState<VideoPost[]>(STARTER_VIDEOS);
  const [followingVideos, setFollowingVideos] = useState<VideoPost[]>([]);
  const [activeFeedVideo, setActiveFeedVideo] = useState<VideoPost | null>(
    STARTER_VIDEOS[0],
  );
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [storyViewerIndex, setStoryViewerIndex] = useState<number | null>(null);

  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [repostedIds, setRepostedIds] = useState<Set<string>>(new Set());
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [requestedIds, setRequestedIds] = useState<Set<string>>(new Set());
  const [blockedIds, setBlockedIds] = useState<Set<string>>(new Set());
  const [mutedIds, setMutedIds] = useState<Set<string>>(new Set());

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] =
    useState<Conversation | null>(null);

  // Create mode & Remix state
  const [createInitialMode, setCreateInitialMode] = useState<'reel' | 'story'>(
    'reel',
  );
  const [remixTarget, setRemixTarget] = useState<RemixTarget | null>(null);

  // Overlays & Modals
  const [savedAccounts, setSavedAccounts] = useState<SavedDeviceAccount[]>(() =>
    getRememberedAccounts(),
  );
  const [resetOobCode, setResetOobCode] = useState<string | null>(null);
  const [resetEmailHint, setResetEmailHint] = useState<string | null>(null);
  const [authSheet, setAuthSheet] = useState<{
    open: boolean;
    reason?: string;
  }>({ open: false });
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [commentsVideo, setCommentsVideo] = useState<VideoPost | null>(null);
  const [shareVideo, setShareVideo] = useState<VideoPost | null>(null);
  const [giftVideo, setGiftVideo] = useState<VideoPost | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    type: 'video' | 'user' | 'live';
    id: string;
    label: string;
  } | null>(null);

  const [searchOverlay, setSearchOverlay] = useState<{
    open: boolean;
    query: string;
  }>({ open: false, query: '' });

  const [viewingProfileUid, setViewingProfileUid] = useState<string | null>(
    null,
  );
  const [viewingProfileStatus, setViewingProfileStatus] = useState<
    'none' | 'following' | 'requested'
  >('none');

  const [playbackOverlay, setPlaybackOverlay] = useState<{
    videos: VideoPost[];
    initialIndex: number;
  } | null>(null);

  const [showLiveOverlay, setShowLiveOverlay] = useState(false);
  const [showWalletModal, setShowWalletModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showCreatorStudio, setShowCreatorStudio] = useState(false);
  const [studioVideos, setStudioVideos] = useState<VideoPost[]>([]);
  const [showAdminPanel, setShowAdminPanel] = useState(false);

  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);

  // Digital Wellbeing / Screen time tracking
  const [todayMinutes, setTodayMinutes] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(getScreenTimeStorageKey()) || '0');
    } catch {
      return 0;
    }
  });
  const [dismissedBreakBanner, setDismissedBreakBanner] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const notifBaselineLoadedRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  // Register PWA / Push Notification Service Worker
  useEffect(() => {
    void registerTikeoServiceWorker();
  }, []);

  // Theme, High Contrast & Reduced Motion class sync on <html>
  useEffect(() => {
    const theme = currentUser?.theme || 'dark';
    const root = document.documentElement;
    if (theme === 'light') {
      root.classList.remove('dark');
      root.classList.add('light');
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
    }
    root.classList.toggle('high-contrast', Boolean(currentUser?.highContrast));
    root.classList.toggle('reduced-motion', Boolean(currentUser?.reducedMotion));
  }, [
    currentUser?.theme,
    currentUser?.highContrast,
    currentUser?.reducedMotion,
  ]);

  // Digital Wellbeing 1-minute ticker
  useEffect(() => {
    const timer = window.setInterval(() => {
      setTodayMinutes((prev) => {
        const next = prev + 1;
        try {
          localStorage.setItem(getScreenTimeStorageKey(), String(next));
        } catch {
          // Ignore storage error
        }
        return next;
      });
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  // WebSocket signaling for Real-Time Calls, LIVE Viewers & Push Alerts
  useEffect(() => {
    tikeoWs.connect(currentUser?.uid || null);
    const unsub = tikeoWs.subscribe((raw) => {
      const msg = raw as unknown as CallSignalPayload & {
        title?: string;
        body?: string;
      };
      if (msg.type === 'call:invite' && msg.fromUid && msg.callId) {
        setActiveCall((curr) => {
          if (curr) return curr;
          return {
            callId: msg.callId,
            peerUid: msg.fromUid!,
            peerName: msg.callerName || 'TIKEO Creator',
            peerPhoto: msg.callerPhoto || '',
            callType: msg.callType || 'video',
            direction: 'incoming',
            status: 'ringing',
          };
        });
      } else if (
        (raw.type as string) === 'notify:push' &&
        currentUser?.pushNotificationsEnabled
      ) {
        void showLocalPushNotification(
          msg.title || 'TIKEO',
          msg.body || 'You have a new notification.',
        );
      }
    });
    return unsub;
  }, [currentUser?.uid, currentUser?.pushNotificationsEnabled]);

  const refreshFeedAndInteractions = useCallback(
    async (user: UserProfile | null) => {
      const [pubVideos, activeStories] = await Promise.all([
        fetchPublicFeed(24),
        fetchActiveStories(),
      ]);
      setForYouVideos(pubVideos);
      setStories(activeStories);

      if (!user) {
        setLikedIds(new Set());
        setBookmarkedIds(new Set());
        setRepostedIds(new Set());
        setFollowingIds(new Set());
        setRequestedIds(new Set());
        setBlockedIds(new Set());
        setMutedIds(new Set());
        setFollowingVideos([]);
        return;
      }

      const [likes, saves, reposts, followEdges, blocked, muted] =
        await Promise.all([
          fetchUserLikedIds(user.uid),
          fetchUserBookmarkedIds(user.uid),
          fetchUserRepostIds(user.uid),
          fetchFollowingEdges(user.uid),
          fetchBlockedUsers(user.uid),
          fetchMutedUsers(user.uid),
        ]);
      setLikedIds(likes);
      setBookmarkedIds(saves);
      setRepostedIds(reposts);
      const fSet = new Set(followEdges.map((e) => e.userId));
      setFollowingIds(fSet);
      setBlockedIds(new Set(blocked.map((b) => b.userId)));
      setMutedIds(new Set(muted.map((m) => m.userId)));

      const fVideos = await fetchFollowingFeed(Array.from(fSet), user.uid);
      setFollowingVideos(fVideos);
    },
    [],
  );

  // Auth listener + Saved Device Account + Login History
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (!fbUser) {
        setCurrentUser(null);
        setAuthReady(true);
        void refreshFeedAndInteractions(null).catch(() => undefined);
        return;
      }

      void ensureUserProfile(fbUser)
        .then((profile) => {
          setCurrentUser(profile);
          setSavedAccounts(saveRememberedAccount(profile, fbUser));
          setAuthReady(true);

          const sessionKey = `tikeo_login_logged_${fbUser.uid}`;
          if (!sessionStorage.getItem(sessionKey)) {
            sessionStorage.setItem(sessionKey, '1');
            const providerLabel =
              fbUser.providerData[0]?.providerId || 'firebase';
            void recordLoginEvent(profile.uid, providerLabel);
          }

          return refreshFeedAndInteractions(profile);
        })
        .catch(() => {
          setAuthReady(true);
        });
    });
    return unsub;
  }, [refreshFeedAndInteractions]);

  // Load creator's own videos when opening Creator Studio
  useEffect(() => {
    if (!showCreatorStudio || !currentUser) return;
    void fetchUserVideos(
      currentUser.uid,
      currentUser.uid,
      currentUser.isPrivate,
    ).then(setStudioVideos);
  }, [showCreatorStudio, currentUser?.uid, currentUser?.isPrivate]);

  // Handle deep-linked ?v=, ?u=, ?mode=resetPassword&oobCode=, or Stripe return params
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const oobCode = params.get('oobCode');
    const stripeOrder = params.get('stripe_order');
    const stripeSession = params.get('session_id');
    const vId = params.get('v');
    const uId = params.get('u');

    if (mode === 'resetPassword' && oobCode) {
      setResetOobCode(oobCode);
      void verifyResetCodeEmail(oobCode)
        .then((email) => setResetEmailHint(email))
        .catch(() => setResetEmailHint(null));
      setAuthSheet({
        open: true,
        reason: 'Complete your TIKEO password reset.',
      });
    } else if (stripeOrder && stripeSession && currentUser) {
      setShowWalletModal(true);
    } else if (vId && forYouVideos.length > 0) {
      const idx = forYouVideos.findIndex((v) => v.id === vId);
      if (idx >= 0) {
        setPlaybackOverlay({ videos: forYouVideos, initialIndex: idx });
      }
    } else if (uId) {
      setViewingProfileUid(uId);
    }
  }, [forYouVideos.length, currentUser?.uid]);

  // Live Inbox subscriptions + Push Alert trigger when authenticated
  useEffect(() => {
    seenNotifIdsRef.current = new Set();
    notifBaselineLoadedRef.current = false;
    if (!authReady || !currentUser) {
      setNotifications([]);
      setConversations([]);
      return;
    }
    const unsubNotifs = subscribeToNotifications(currentUser.uid, (items) => {
      setNotifications(items);
      if (!notifBaselineLoadedRef.current) {
        items.forEach((n) => seenNotifIdsRef.current.add(n.id));
        notifBaselineLoadedRef.current = true;
        return;
      }
      const fresh = items.filter(
        (n) => !n.read && !seenNotifIdsRef.current.has(n.id),
      );
      items.forEach((n) => seenNotifIdsRef.current.add(n.id));
      if (fresh.length > 0 && currentUser.pushNotificationsEnabled) {
        const latest = fresh[0];
        void showLocalPushNotification(
          `@${latest.actorUsername} on TIKEO`,
          latest.text,
        );
      }
    });
    const unsubConvs = subscribeToConversations(
      currentUser.uid,
      setConversations,
    );
    return () => {
      unsubNotifs();
      unsubConvs();
    };
  }, [authReady, currentUser?.uid, currentUser?.pushNotificationsEnabled]);

  // Refresh follow status whenever opening another user's profile
  useEffect(() => {
    if (!viewingProfileUid || !currentUser) {
      setViewingProfileStatus('none');
      return;
    }
    void checkFollowStatus(currentUser.uid, viewingProfileUid).then(
      setViewingProfileStatus,
    );
  }, [viewingProfileUid, currentUser]);

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
      setAuthSheet({ open: false });
      showToast('Signed in to TIKEO');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google sign-in failed.',
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleFacebookSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithFacebook();
      setAuthSheet({ open: false });
      showToast('Signed in with Facebook');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Facebook sign-in failed.',
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendPhoneOtp = async (
    fullPhone: string,
    recaptchaId: string,
  ): Promise<ConfirmationResult> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      return await sendPhoneOtp(fullPhone, recaptchaId);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to send SMS OTP.';
      setAuthError(msg);
      throw err;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleConfirmPhoneOtp = async (
    confirmation: ConfirmationResult,
    code: string,
  ) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await confirmPhoneOtp(confirmation, code);
      setAuthSheet({ open: false });
      showToast('Phone verified & signed in to TIKEO');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Invalid verification code.',
      );
      throw err;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithEmail(email, password);
      setAuthSheet({ open: false });
      showToast('Signed in to TIKEO');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Email sign-in failed.',
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailSignUp = async (
    email: string,
    password: string,
    displayName: string,
  ) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signUpWithEmail(email, password, displayName);
      showToast('Account created — verify your email to unlock posting');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Account creation failed.',
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResetPassword = async (email: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await sendPasswordReset(email);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Password reset failed.',
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleConfirmPasswordReset = async (
    oobCode: string,
    newPassword: string,
  ) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await confirmResetCode(oobCode, newPassword);
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.delete('mode');
      nextUrl.searchParams.delete('oobCode');
      window.history.replaceState({}, '', nextUrl.toString());
      showToast('Password reset complete');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Could not update password.',
      );
      throw err;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRemoveSavedAccount = (uid: string) => {
    setSavedAccounts(removeRememberedAccount(uid));
    showToast('Removed saved account from device');
  };

  const handleSignOut = async () => {
    clearRecaptcha();
    await signOutUser();
    setActiveConversation(null);
    setViewingProfileUid(null);
    setActiveTab('home');
    showToast('Signed out');
  };

  const requireAuth = (reason: string) => {
    setAuthError(null);
    setAuthSheet({ open: true, reason });
  };

  const patchVideoCount = (
    videoId: string,
    field:
      | 'likesCount'
      | 'commentsCount'
      | 'bookmarksCount'
      | 'sharesCount'
      | 'repostsCount',
    delta: number,
  ) => {
    const updater = (list: VideoPost[]) =>
      list.map((v) =>
        v.id === videoId
          ? { ...v, [field]: Math.max(0, (v[field] || 0) + delta) }
          : v,
      );
    setForYouVideos(updater);
    setFollowingVideos(updater);
    setPlaybackOverlay((prev) =>
      prev ? { ...prev, videos: updater(prev.videos) } : null,
    );
    setCommentsVideo((curr) =>
      curr && curr.id === videoId
        ? { ...curr, [field]: Math.max(0, (curr[field] || 0) + delta) }
        : curr,
    );
    setActiveFeedVideo((curr) =>
      curr && curr.id === videoId
        ? { ...curr, [field]: Math.max(0, (curr[field] || 0) + delta) }
        : curr,
    );
  };

  const handleToggleLike = async (video: VideoPost) => {
    if (!currentUser) {
      requireAuth('Sign in to like videos.');
      return;
    }
    const wasLiked = likedIds.has(video.id);
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (wasLiked) next.delete(video.id);
      else next.add(video.id);
      return next;
    });
    patchVideoCount(video.id, 'likesCount', wasLiked ? -1 : 1);

    try {
      await toggleLikeVideo(video, currentUser, wasLiked);
    } catch {
      setLikedIds((prev) => {
        const next = new Set(prev);
        if (wasLiked) next.add(video.id);
        else next.delete(video.id);
        return next;
      });
      patchVideoCount(video.id, 'likesCount', wasLiked ? 1 : -1);
    }
  };

  const handleToggleBookmark = async (video: VideoPost) => {
    if (!currentUser) {
      requireAuth('Sign in to bookmark videos.');
      return;
    }
    const wasSaved = bookmarkedIds.has(video.id);
    setBookmarkedIds((prev) => {
      const next = new Set(prev);
      if (wasSaved) next.delete(video.id);
      else next.add(video.id);
      return next;
    });
    patchVideoCount(video.id, 'bookmarksCount', wasSaved ? -1 : 1);

    try {
      await toggleBookmarkVideo(video, currentUser, wasSaved);
      showToast(wasSaved ? 'Removed from Saved' : 'Added to Saved');
    } catch {
      setBookmarkedIds((prev) => {
        const next = new Set(prev);
        if (wasSaved) next.add(video.id);
        else next.delete(video.id);
        return next;
      });
      patchVideoCount(video.id, 'bookmarksCount', wasSaved ? 1 : -1);
    }
  };

  const handleToggleRepost = async (video: VideoPost) => {
    if (!currentUser) {
      requireAuth('Sign in to repost videos.');
      return;
    }
    const wasReposted = repostedIds.has(video.id);
    setRepostedIds((prev) => {
      const next = new Set(prev);
      if (wasReposted) next.delete(video.id);
      else next.add(video.id);
      return next;
    });
    patchVideoCount(video.id, 'repostsCount', wasReposted ? -1 : 1);

    try {
      await toggleRepostVideo(video, currentUser, wasReposted);
      showToast(wasReposted ? 'Repost removed' : 'Reposted to your profile');
    } catch {
      setRepostedIds((prev) => {
        const next = new Set(prev);
        if (wasReposted) next.add(video.id);
        else next.delete(video.id);
        return next;
      });
      patchVideoCount(video.id, 'repostsCount', wasReposted ? 1 : -1);
    }
  };

  const handleFollowTarget = async (targetUser: UserProfile) => {
    if (!currentUser) {
      requireAuth(`Sign in to follow @${targetUser.username}.`);
      return;
    }
    if (targetUser.uid === currentUser.uid) return;

    const isFollowing = followingIds.has(targetUser.uid);
    const isRequested = requestedIds.has(targetUser.uid);

    if (isFollowing || isRequested) {
      const prevStatus = isFollowing ? 'following' : 'requested';
      await unfollowOrCancelRequest(targetUser.uid, currentUser, prevStatus);
      setFollowingIds((prev) => {
        const next = new Set(prev);
        next.delete(targetUser.uid);
        return next;
      });
      setRequestedIds((prev) => {
        const next = new Set(prev);
        next.delete(targetUser.uid);
        return next;
      });
      if (prevStatus === 'following') {
        setCurrentUser((u) =>
          u ? { ...u, followingCount: Math.max(0, u.followingCount - 1) } : u,
        );
      }
      setViewingProfileStatus('none');
      void refreshFollowingFeedOnly(currentUser.uid, targetUser.uid, false);
      return;
    }

    const result = await followOrRequestUser(targetUser, currentUser);
    if (result === 'requested') {
      setRequestedIds((prev) => new Set(prev).add(targetUser.uid));
      setViewingProfileStatus('requested');
      showToast('Follow request sent');
    } else {
      setFollowingIds((prev) => new Set(prev).add(targetUser.uid));
      setCurrentUser((u) =>
        u ? { ...u, followingCount: u.followingCount + 1 } : u,
      );
      setViewingProfileStatus('following');
      showToast(`Following @${targetUser.username}`);
      void refreshFollowingFeedOnly(currentUser.uid, targetUser.uid, true);
    }
  };

  const refreshFollowingFeedOnly = async (
    myUid: string,
    changedUid: string,
    added: boolean,
  ) => {
    const nextIds = new Set(followingIds);
    if (added) nextIds.add(changedUid);
    else nextIds.delete(changedUid);
    const fVids = await fetchFollowingFeed(Array.from(nextIds), myUid);
    setFollowingVideos(fVids);
  };

  const handleFollowFromVideo = async (video: VideoPost) => {
    const profile = await fetchUserProfile(video.authorId);
    if (profile) {
      await handleFollowTarget(profile);
    }
  };

  const handleOpenProfile = (uid: string) => {
    setPlaybackOverlay(null);
    setCommentsVideo(null);
    setShareVideo(null);
    if (currentUser && uid === currentUser.uid) {
      setViewingProfileUid(null);
      setActiveTab('profile');
      return;
    }
    setViewingProfileUid(uid);
  };

  const handleOpenMessageWith = async (targetUser: UserProfile) => {
    if (!currentUser) {
      requireAuth(`Sign in to message @${targetUser.username}.`);
      return;
    }
    const conv = await getOrCreateConversation(currentUser, targetUser);
    setViewingProfileUid(null);
    setActiveConversation(conv);
    setActiveTab('inbox');
  };

  const handleStartCall = (
    peer: { uid: string; name: string; photo: string },
    callType: 'audio' | 'video',
  ) => {
    if (!currentUser) {
      requireAuth('Sign in to start voice or video calls.');
      return;
    }
    const callId = `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    tikeoWs.send({
      type: 'call:invite',
      callId,
      toUid: peer.uid,
      callType,
      callerName: currentUser.displayName,
      callerUsername: currentUser.username,
      callerPhoto: currentUser.photoURL,
    });
    setActiveCall({
      callId,
      peerUid: peer.uid,
      peerName: peer.name,
      peerPhoto: peer.photo,
      callType,
      direction: 'outgoing',
      status: 'ringing',
    });
  };

  const handleBlockCreatorFromVideo = async (video: VideoPost) => {
    if (!currentUser) return;
    await blockUserAccount(currentUser.uid, {
      uid: video.authorId,
      username: video.authorUsername,
      displayName: video.authorDisplayName,
      photoURL: video.authorPhotoURL,
    });
    setBlockedIds((prev) => new Set(prev).add(video.authorId));
    showToast(`Blocked @${video.authorUsername}`);
  };

  const handleMuteCreatorFromVideo = async (video: VideoPost) => {
    if (!currentUser) return;
    await muteUserAccount(currentUser.uid, {
      uid: video.authorId,
      username: video.authorUsername,
      displayName: video.authorDisplayName,
      photoURL: video.authorPhotoURL,
    });
    setMutedIds((prev) => new Set(prev).add(video.authorId));
    showToast(`Muted @${video.authorUsername}`);
  };

  const handleVideoPublished = (video: VideoPost) => {
    setForYouVideos((prev) => [video, ...prev]);
    setPlaybackOverlay({ videos: [video], initialIndex: 0 });
    setCreateInitialMode('reel');
    setRemixTarget(null);
    setActiveTab('home');
    setFeedMode('foryou');
    showToast('Video published to TIKEO');
  };

  const handleStoryPublished = (story: StoryItem) => {
    setStories((prev) => [story, ...prev]);
    setCreateInitialMode('reel');
    setActiveTab('friends');
    showToast('24h Story shared');
  };

  const filterVideos = (list: VideoPost[]) =>
    list.filter((v) => {
      if (v.moderationStatus === 'removed') return false;
      if (blockedIds.has(v.authorId) || mutedIds.has(v.authorId)) return false;
      if (currentUser?.restrictedMode && v.isAgeRestricted) return false;
      return true;
    });

  const unreadCount = notifications.filter((n) => !n.read).length;

  const displayedHomeVideos = filterVideos(
    feedMode === 'foryou' ? forYouVideos : followingVideos,
  );
  const safeFollowingVideos = filterVideos(followingVideos);
  const safeStories = stories.filter(
    (s) => !blockedIds.has(s.authorId) && !mutedIds.has(s.authorId),
  );

  const screenLimitExceeded =
    Boolean(currentUser?.dailyScreenTimeLimitMin) &&
    todayMinutes >= (currentUser?.dailyScreenTimeLimitMin || 120) &&
    !dismissedBreakBanner;

  const playbackSettings = {
    autoplay: currentUser?.autoplay !== false,
    loopVideos: currentUser?.loopVideos !== false,
    dataSaver: Boolean(currentUser?.dataSaver),
    captionsEnabled: currentUser?.captionsEnabled !== false,
  };

  return (
    <I18nProvider language={currentUser?.language || 'en'}>
      <div className="w-full h-dvh bg-black text-white flex overflow-hidden">
        {/* Desktop Left Navigation Rail */}
        <DesktopSidebar
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setViewingProfileUid(null);
            if (tab === 'create') {
              setCreateInitialMode('reel');
            }
            setActiveTab(tab);
          }}
          onOpenSearch={() => setSearchOverlay({ open: true, query: '' })}
          onOpenLive={() => setShowLiveOverlay(true)}
          onOpenWallet={() => {
            if (!currentUser) {
              requireAuth('Sign in to open your TIKEO Wallet.');
              return;
            }
            setShowWalletModal(true);
          }}
          onOpenCreatorStudio={() => setShowCreatorStudio(true)}
          unreadInboxCount={unreadCount}
          currentUser={currentUser}
          onOpenAuth={() => requireAuth('Sign in to join TIKEO.')}
        />

        {/* Main Content Stage */}
        <main className="flex-1 h-full relative overflow-hidden flex items-center justify-center">
          {/* Digital Wellbeing Break Reminder */}
          {screenLimitExceeded && (
            <div className="absolute top-14 left-1/2 -translate-x-1/2 z-40 max-w-sm w-[92%] px-4 py-2.5 rounded-2xl bg-zinc-900/95 border border-[#25F4EE]/40 flex items-center justify-between gap-2 shadow-xl">
              <div className="flex items-center gap-2 text-xs text-zinc-100">
                <Clock className="w-4 h-4 text-[#25F4EE] shrink-0" />
                <span>
                  Daily reminder: You&apos;ve spent {todayMinutes} min on TIKEO
                  today.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDismissedBreakBanner(true)}
                aria-label="Dismiss reminder"
                className="text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeTab === 'home' && (
            <div className="w-full h-full flex items-center justify-center">
              <VerticalVideoFeed
                videos={displayedHomeVideos}
                feedMode={feedMode}
                onChangeFeedMode={setFeedMode}
                onOpenSearch={() => setSearchOverlay({ open: true, query: '' })}
                onOpenLive={() => setShowLiveOverlay(true)}
                likedIds={likedIds}
                bookmarkedIds={bookmarkedIds}
                followingIds={followingIds}
                requestedIds={requestedIds}
                currentUid={currentUser?.uid || null}
                onToggleLike={(v) => void handleToggleLike(v)}
                onToggleBookmark={(v) => void handleToggleBookmark(v)}
                onOpenComments={setCommentsVideo}
                onOpenShare={setShareVideo}
                onOpenGift={(v) => {
                  if (!currentUser) {
                    requireAuth('Sign in to send virtual gifts to creators.');
                    return;
                  }
                  setGiftVideo(v);
                }}
                onFollowCreator={(v) => void handleFollowFromVideo(v)}
                onOpenProfile={handleOpenProfile}
                onSearchTag={(tag) =>
                  setSearchOverlay({ open: true, query: `#${tag}` })
                }
                onViewCounted={(v) => void incrementVideoView(v)}
                onActiveVideoChange={setActiveFeedVideo}
                playbackSettings={playbackSettings}
              />
              <DesktopContextPanel
                video={activeFeedVideo}
                currentUser={currentUser}
                onOpenProfile={handleOpenProfile}
                onRequireAuth={requireAuth}
                onCommentDelta={(vid, delta) =>
                  patchVideoCount(vid, 'commentsCount', delta)
                }
              />
            </div>
          )}

          {activeTab === 'friends' && (
            <FriendsView
              currentUser={currentUser}
              followingIds={followingIds}
              requestedIds={requestedIds}
              followingVideos={safeFollowingVideos}
              stories={safeStories}
              onSelectStory={(idx) => setStoryViewerIndex(idx)}
              onAddStory={() => {
                setCreateInitialMode('story');
                setActiveTab('create');
              }}
              onOpenLive={() => setShowLiveOverlay(true)}
              onFollowUser={(u) => void handleFollowTarget(u)}
              onOpenProfile={handleOpenProfile}
              onOpenVideo={(video, list) => {
                const idx = Math.max(
                  0,
                  list.findIndex((item) => item.id === video.id),
                );
                setPlaybackOverlay({ videos: list, initialIndex: idx });
              }}
              onOpenMessage={(u) => void handleOpenMessageWith(u)}
              onOpenSearch={() => setSearchOverlay({ open: true, query: '' })}
              onRequireAuth={requireAuth}
            />
          )}

          {activeTab === 'create' && (
            <CreateUploadView
              currentUser={currentUser}
              onRequireAuth={requireAuth}
              onVideoPublished={handleVideoPublished}
              onStoryPublished={handleStoryPublished}
              onOpenLive={() => setShowLiveOverlay(true)}
              remixTarget={remixTarget}
              onClearRemix={() => setRemixTarget(null)}
              initialMode={createInitialMode}
              feedVideos={forYouVideos}
            />
          )}

          {activeTab === 'inbox' && (
            <InboxView
              currentUser={currentUser}
              notifications={notifications}
              conversations={conversations}
              activeConversation={activeConversation}
              onSelectConversation={setActiveConversation}
              onStartCall={handleStartCall}
              onOpenProfile={handleOpenProfile}
              onRequireAuth={requireAuth}
              onProfileCountRefresh={() => {
                if (currentUser) {
                  void fetchUserProfile(currentUser.uid).then((u) => {
                    if (u) setCurrentUser(u);
                  });
                }
              }}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileView
              profileUid={currentUser?.uid || null}
              currentUser={currentUser}
              isOwnProfile={true}
              followStatus="none"
              onFollowToggle={(u) => void handleFollowTarget(u)}
              onOpenMessage={(u) => void handleOpenMessageWith(u)}
              onOpenVideo={(video, list) => {
                const idx = Math.max(
                  0,
                  list.findIndex((item) => item.id === video.id),
                );
                setPlaybackOverlay({ videos: list, initialIndex: idx });
              }}
              onOpenOtherProfile={handleOpenProfile}
              onRequireAuth={requireAuth}
              onProfileUpdated={setCurrentUser}
              onOpenCreate={() => {
                setCreateInitialMode('reel');
                setActiveTab('create');
              }}
              onOpenWallet={() => setShowWalletModal(true)}
              onOpenSettings={() => setShowSettingsModal(true)}
              onOpenCreatorStudio={() => setShowCreatorStudio(true)}
              onOpenAccountSwitcher={() =>
                setAuthSheet({
                  open: true,
                  reason: 'Switch or add a TIKEO account on this device.',
                })
              }
              onOpenAdminPanel={() => setShowAdminPanel(true)}
            />
          )}

          {/* Viewing Another Creator's Profile Overlay */}
          {viewingProfileUid && (
            <div className="absolute inset-0 z-30 bg-black">
              <ProfileView
                profileUid={viewingProfileUid}
                currentUser={currentUser}
                isOwnProfile={currentUser?.uid === viewingProfileUid}
                followStatus={viewingProfileStatus}
                onBack={() => setViewingProfileUid(null)}
                onFollowToggle={(u) => void handleFollowTarget(u)}
                onOpenMessage={(u) => void handleOpenMessageWith(u)}
                onOpenVideo={(video, list) => {
                  const idx = Math.max(
                    0,
                    list.findIndex((item) => item.id === video.id),
                  );
                  setPlaybackOverlay({ videos: list, initialIndex: idx });
                }}
                onOpenOtherProfile={handleOpenProfile}
                onRequireAuth={requireAuth}
                onProfileUpdated={setCurrentUser}
                onOpenCreate={() => {
                  setViewingProfileUid(null);
                  setCreateInitialMode('reel');
                  setActiveTab('create');
                }}
                onOpenWallet={() => setShowWalletModal(true)}
                onOpenSettings={() => setShowSettingsModal(true)}
                onOpenCreatorStudio={() => setShowCreatorStudio(true)}
                onOpenAdminPanel={() => setShowAdminPanel(true)}
                onReportUser={(target) =>
                  setReportTarget({
                    type: 'user',
                    id: target.uid,
                    label: `@${target.username}`,
                  })
                }
                onBlockUser={(target) => {
                  if (!currentUser) {
                    requireAuth('Sign in to block accounts.');
                    return;
                  }
                  void blockUserAccount(currentUser.uid, target).then(() => {
                    setBlockedIds((prev) => new Set(prev).add(target.uid));
                    setViewingProfileUid(null);
                    showToast(`Blocked @${target.username}`);
                  });
                }}
                onMuteUser={(target) => {
                  if (!currentUser) {
                    requireAuth('Sign in to mute accounts.');
                    return;
                  }
                  void muteUserAccount(currentUser.uid, target).then(() => {
                    setMutedIds((prev) => new Set(prev).add(target.uid));
                    showToast(`Muted @${target.username}`);
                  });
                }}
              />
            </div>
          )}
        </main>

        {/* Mobile Android-Friendly 5-Tab Bottom Navigation */}
        <MobileBottomNav
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setViewingProfileUid(null);
            if (tab === 'create') {
              setCreateInitialMode('reel');
            }
            setActiveTab(tab);
          }}
          unreadInboxCount={unreadCount}
        />

        {/* Fullscreen Vertical Player Overlay (from Search, Profile, or Friends grid) */}
        {playbackOverlay && (
          <div className="fixed inset-0 z-40 bg-black flex items-center justify-center">
            <button
              type="button"
              onClick={() => setPlaybackOverlay(null)}
              aria-label="Close video player"
              className="absolute top-3 left-3 z-50 min-h-[44px] min-w-[44px] rounded-full bg-black/60 backdrop-blur-sm border border-white/15 text-white flex items-center justify-center"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <VerticalVideoFeed
              videos={playbackOverlay.videos}
              feedMode="foryou"
              showModeTabs={false}
              initialVideoIndex={playbackOverlay.initialIndex}
              onOpenSearch={() => {
                setPlaybackOverlay(null);
                setSearchOverlay({ open: true, query: '' });
              }}
              likedIds={likedIds}
              bookmarkedIds={bookmarkedIds}
              followingIds={followingIds}
              requestedIds={requestedIds}
              currentUid={currentUser?.uid || null}
              onToggleLike={(v) => void handleToggleLike(v)}
              onToggleBookmark={(v) => void handleToggleBookmark(v)}
              onOpenComments={setCommentsVideo}
              onOpenShare={setShareVideo}
              onOpenGift={(v) => {
                if (!currentUser) {
                  requireAuth('Sign in to send virtual gifts.');
                  return;
                }
                setGiftVideo(v);
              }}
              onFollowCreator={(v) => void handleFollowFromVideo(v)}
              onOpenProfile={handleOpenProfile}
              onSearchTag={(tag) => {
                setPlaybackOverlay(null);
                setSearchOverlay({ open: true, query: `#${tag}` });
              }}
              onViewCounted={(v) => void incrementVideoView(v)}
              playbackSettings={playbackSettings}
            />
          </div>
        )}

        {/* Search Overlay */}
        <SearchModal
          open={searchOverlay.open}
          initialQuery={searchOverlay.query}
          onClose={() => setSearchOverlay({ open: false, query: '' })}
          onOpenProfile={handleOpenProfile}
          onOpenVideo={(video, list) => {
            const idx = Math.max(
              0,
              list.findIndex((item) => item.id === video.id),
            );
            setPlaybackOverlay({
              videos: filterVideos(list),
              initialIndex: idx,
            });
          }}
          followingIds={followingIds}
          requestedIds={requestedIds}
          currentUid={currentUser?.uid || null}
          onFollowUser={(u) => void handleFollowTarget(u)}
        />

        {/* Comments Bottom Sheet */}
        <CommentsSheet
          video={commentsVideo}
          onClose={() => setCommentsVideo(null)}
          currentUser={currentUser}
          onRequireAuth={requireAuth}
          onOpenProfile={handleOpenProfile}
          onCommentAdded={(vid, delta) =>
            patchVideoCount(vid, 'commentsCount', delta)
          }
        />

        {/* Share Sheet (Save, Repost, Duet, Stitch, Download, Report, Mute, Block) */}
        <ShareSheet
          video={shareVideo}
          onClose={() => setShareVideo(null)}
          currentUser={currentUser}
          isBookmarked={shareVideo ? bookmarkedIds.has(shareVideo.id) : false}
          isReposted={shareVideo ? repostedIds.has(shareVideo.id) : false}
          onToggleBookmark={(v) => void handleToggleBookmark(v)}
          onToggleRepost={(v) => void handleToggleRepost(v)}
          onStartDuet={(v) => {
            setPlaybackOverlay(null);
            setRemixTarget({ mode: 'duet', video: v });
            setCreateInitialMode('reel');
            setActiveTab('create');
          }}
          onStartStitch={(v) => {
            setPlaybackOverlay(null);
            setRemixTarget({ mode: 'stitch', video: v });
            setCreateInitialMode('reel');
            setActiveTab('create');
          }}
          onReportVideo={(v) =>
            setReportTarget({
              type: 'video',
              id: v.id,
              label: `@${v.authorUsername}: ${v.caption || 'Video'}`,
            })
          }
          onBlockCreator={(v) => void handleBlockCreatorFromVideo(v)}
          onMuteCreator={(v) => void handleMuteCreatorFromVideo(v)}
          onShared={(vid) => patchVideoCount(vid, 'sharesCount', 1)}
          onRequireAuth={requireAuth}
        />

        {/* Virtual Gift Sheet for Reels */}
        <GiftSheet
          open={Boolean(giftVideo)}
          onClose={() => setGiftVideo(null)}
          recipientLabel={giftVideo ? `@${giftVideo.authorUsername}` : ''}
          currentUser={currentUser}
          onRequireAuth={requireAuth}
          onOpenWallet={() => {
            setGiftVideo(null);
            setShowWalletModal(true);
          }}
          onSendGift={async (gift) => {
            if (!giftVideo || !currentUser) return;
            await sendVideoGift({
              video: giftVideo,
              sender: currentUser,
              giftName: gift.name,
              coins: gift.coins,
            });
            setCurrentUser((u) =>
              u
                ? {
                    ...u,
                    coinBalance: Math.max(0, (u.coinBalance || 0) - gift.coins),
                  }
                : u,
            );
            showToast(
              `Sent ${gift.name} to @${giftVideo.authorUsername}`,
            );
          }}
        />

        {/* 24h Story Viewer */}
        <StoryViewerModal
          stories={safeStories}
          initialIndex={storyViewerIndex}
          currentUid={currentUser?.uid || null}
          onClose={() => setStoryViewerIndex(null)}
          onOpenProfile={handleOpenProfile}
        />

        {/* LIVE Directory & Broadcast Overlay */}
        <LiveOverlay
          open={showLiveOverlay}
          onClose={() => setShowLiveOverlay(false)}
          currentUser={currentUser}
          onRequireAuth={requireAuth}
          onOpenWallet={() => {
            setShowLiveOverlay(false);
            setShowWalletModal(true);
          }}
          onReportLive={(stream) =>
            setReportTarget({
              type: 'live',
              id: stream.id,
              label: `LIVE by @${stream.hostUsername}: ${stream.title}`,
            })
          }
          onUserBalanceDelta={(delta) => {
            setCurrentUser((u) =>
              u
                ? { ...u, coinBalance: Math.max(0, (u.coinBalance || 0) + delta) }
                : u,
            );
          }}
        />

        {/* Coins Wallet, Sandbox Payments, Subscriptions & Verification */}
        <WalletModal
          open={showWalletModal}
          onClose={() => setShowWalletModal(false)}
          currentUser={currentUser}
          onUserPatched={(patch) =>
            setCurrentUser((u) => (u ? { ...u, ...patch } : u))
          }
        />

        {/* Complete Settings, Privacy, Digital Wellbeing & Support */}
        <SettingsModal
          open={showSettingsModal}
          onClose={() => setShowSettingsModal(false)}
          currentUser={currentUser}
          onUserUpdated={(updated) => setCurrentUser(updated)}
          onSignOut={handleSignOut}
          todayMinutes={todayMinutes}
          onOpenAccountSwitcher={() =>
            setAuthSheet({
              open: true,
              reason: 'Switch or add a TIKEO account on this device.',
            })
          }
          onOpenWallet={() => setShowWalletModal(true)}
          onOpenCreatorStudio={() => setShowCreatorStudio(true)}
        />

        {/* Creator Studio Analytics & Content Management */}
        <CreatorStudioModal
          open={showCreatorStudio}
          onClose={() => setShowCreatorStudio(false)}
          currentUser={currentUser}
          myVideos={studioVideos}
          onVideoUpdated={(updated) => {
            setStudioVideos((prev) =>
              prev.map((v) => (v.id === updated.id ? updated : v)),
            );
            setForYouVideos((prev) =>
              prev.map((v) => (v.id === updated.id ? updated : v)),
            );
          }}
          onVideoDeleted={(videoId) => {
            setStudioVideos((prev) => prev.filter((v) => v.id !== videoId));
            setForYouVideos((prev) => prev.filter((v) => v.id !== videoId));
          }}
          onOpenLive={() => setShowLiveOverlay(true)}
          onOpenWallet={() => setShowWalletModal(true)}
        />

        {/* Admin Panel (RBAC-Protected) */}
        <AdminPanelModal
          open={showAdminPanel}
          onClose={() => setShowAdminPanel(false)}
        />

        {/* Safety & Moderation Report Modal */}
        <ReportModal
          target={reportTarget}
          currentUser={currentUser}
          onClose={() => setReportTarget(null)}
          onRequireAuth={requireAuth}
          onSubmitted={showToast}
        />

        {/* Real-time WebRTC Voice & Video Call Overlay */}
        <CallOverlay
          call={activeCall}
          currentUser={currentUser}
          onUpdateCall={setActiveCall}
          onClose={() => setActiveCall(null)}
        />

        {/* Sign In / Sign Up / Phone OTP / Saved Switcher / Password Reset Sheet */}
        <AuthSheet
          open={authSheet.open}
          onClose={() => {
            clearRecaptcha();
            setAuthSheet({ open: false });
          }}
          onGoogleSignIn={handleGoogleSignIn}
          onFacebookSignIn={handleFacebookSignIn}
          onEmailSignIn={handleEmailSignIn}
          onEmailSignUp={handleEmailSignUp}
          onSendPhoneOtp={handleSendPhoneOtp}
          onConfirmPhoneOtp={handleConfirmPhoneOtp}
          onResetPassword={handleResetPassword}
          resetOobCode={resetOobCode}
          resetEmailHint={resetEmailHint}
          onConfirmPasswordReset={handleConfirmPasswordReset}
          onClearResetCode={() => {
            setResetOobCode(null);
            setResetEmailHint(null);
            const nextUrl = new URL(window.location.href);
            nextUrl.searchParams.delete('mode');
            nextUrl.searchParams.delete('oobCode');
            window.history.replaceState({}, '', nextUrl.toString());
          }}
          savedAccounts={savedAccounts}
          currentUid={currentUser?.uid || null}
          onRemoveSavedAccount={handleRemoveSavedAccount}
          loading={authLoading}
          error={authError}
          reason={authSheet.reason}
        />

        {/* Subtle Action Toast */}
        {toast && (
          <div
            role="status"
            className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-zinc-900/95 border border-white/15 text-xs font-semibold text-white shadow-xl backdrop-blur-md pointer-events-none"
          >
            {toast}
          </div>
        )}
      </div>
    </I18nProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TikeoAppContent />
    </ErrorBoundary>
  );
}
