import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  BarChart3,
  Bookmark,
  Camera,
  Check,
  Coins,
  ExternalLink,
  Film,
  Flag,
  Heart,
  ImagePlus,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  Play,
  Repeat2,
  Settings,
  Share2,
  ShieldAlert,
  Trash2,
  Users,
  VolumeX,
  X,
} from 'lucide-react';
import type { UserPrivateInfo, UserProfile, VideoPost } from '../types/tikeo';
import { auth } from '../lib/firebase';
import { formatCount, sanitizeUsername } from '../lib/formatters';
import {
  deleteVideoPost,
  fetchUserBookmarkedVideosList,
  fetchUserLikedVideosList,
  fetchUserPrivateInfo,
  fetchUserProfile,
  fetchUserRepostedVideosList,
  fetchUserVideos,
  isAdminUser,
  updateUserProfile,
  uploadFileToStorage,
} from '../lib/tikeoService';
import { Avatar } from './Avatar';
import { FollowListModal } from './FollowListModal';
import { VerifiedBadge } from './VerifiedBadge';

interface ProfileViewProps {
  profileUid: string | null;
  currentUser: UserProfile | null;
  isOwnProfile: boolean;
  followStatus: 'none' | 'following' | 'requested';
  onBack?: () => void;
  onFollowToggle: (target: UserProfile) => void;
  onOpenMessage: (target: UserProfile) => void;
  onOpenVideo: (video: VideoPost, list: VideoPost[]) => void;
  onOpenOtherProfile: (uid: string) => void;
  onRequireAuth: (reason: string) => void;
  onProfileUpdated: (updated: UserProfile) => void;
  onOpenCreate: () => void;
  onOpenWallet: () => void;
  onOpenSettings: () => void;
  onOpenCreatorStudio: () => void;
  onOpenAccountSwitcher?: () => void;
  onOpenAdminPanel?: () => void;
  onReportUser?: (target: UserProfile) => void;
  onBlockUser?: (target: UserProfile) => void;
  onMuteUser?: (target: UserProfile) => void;
}

export function ProfileView({
  profileUid,
  currentUser,
  isOwnProfile,
  followStatus,
  onBack,
  onFollowToggle,
  onOpenMessage,
  onOpenVideo,
  onOpenOtherProfile,
  onRequireAuth,
  onProfileUpdated,
  onOpenCreate,
  onOpenWallet,
  onOpenSettings,
  onOpenCreatorStudio,
  onOpenAccountSwitcher,
  onOpenAdminPanel,
  onReportUser,
  onBlockUser,
  onMuteUser,
}: ProfileViewProps) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [videos, setVideos] = useState<VideoPost[]>([]);
  const [repostedVideos, setRepostedVideos] = useState<VideoPost[]>([]);
  const [likedVideos, setLikedVideos] = useState<VideoPost[]>([]);
  const [savedVideos, setSavedVideos] = useState<VideoPost[]>([]);
  const [activeTab, setActiveTab] = useState<
    'videos' | 'reposts' | 'liked' | 'saved'
  >('videos');
  const [loading, setLoading] = useState(true);

  const [followModal, setFollowModal] = useState<{
    open: boolean;
    tab: 'followers' | 'following';
  }>({ open: false, tab: 'followers' });

  const [showEditModal, setShowEditModal] = useState(false);
  const [copiedProfile, setCopiedProfile] = useState(false);

  // Edit form states
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editPhotoURL, setEditPhotoURL] = useState('');
  const [editCoverPhotoURL, setEditCoverPhotoURL] = useState('');
  const [editGender, setEditGender] = useState('');
  const [editBirthday, setEditBirthday] = useState('');
  const [editWebsiteUrl, setEditWebsiteUrl] = useState('');
  const [editInstagram, setEditInstagram] = useState('');
  const [editYoutube, setEditYoutube] = useState('');
  const [editX, setEditX] = useState('');
  const [editIsPrivate, setEditIsPrivate] = useState(false);

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveUid = isOwnProfile ? currentUser?.uid || null : profileUid;
  const showAdmin = isOwnProfile && isAdminUser(auth.currentUser);

  useEffect(() => {
    if (!effectiveUid) {
      setProfile(null);
      setPrivateInfo(null);
      setVideos([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const load = async () => {
      try {
        const fetched = isOwnProfile
          ? currentUser
          : await fetchUserProfile(effectiveUid);
        if (cancelled) return;
        setProfile(fetched);

        if (fetched) {
          const userVids = await fetchUserVideos(
            fetched.uid,
            currentUser?.uid || null,
            fetched.isPrivate,
          );
          if (!cancelled) setVideos(userVids);

          if (isOwnProfile && currentUser) {
            const [rVids, lVids, sVids, pInfo] = await Promise.all([
              fetchUserRepostedVideosList(currentUser.uid),
              fetchUserLikedVideosList(currentUser.uid),
              fetchUserBookmarkedVideosList(currentUser.uid),
              fetchUserPrivateInfo(currentUser.uid),
            ]);
            if (!cancelled) {
              setRepostedVideos(rVids);
              setLikedVideos(lVids);
              setSavedVideos(sVids);
              setPrivateInfo(pInfo);
            }
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [effectiveUid, isOwnProfile, currentUser]);

  if (isOwnProfile && !currentUser) {
    return (
      <div className="w-full h-full bg-black flex flex-col items-center justify-center px-6 text-center pb-16">
        <div className="max-w-sm w-full bg-[#0F0F12] border border-white/10 rounded-3xl p-7 space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-zinc-900 border border-white/15 flex items-center justify-center">
            <Film className="w-7 h-7 text-[#FE2C55]" />
          </div>
          <h2 className="font-display text-xl font-bold text-white">
            Your TIKEO Profile
          </h2>
          <p className="text-sm text-zinc-400">
            Sign in with Google or email to upload reels, go LIVE, manage your
            Coins wallet, and customize privacy settings.
          </p>
          <button
            type="button"
            onClick={() => onRequireAuth('Sign in to access your profile.')}
            className="w-full min-h-[48px] rounded-xl bg-[#FE2C55] text-white font-semibold text-sm active:scale-[0.98] transition-transform"
          >
            Sign in to TIKEO
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="w-full h-full bg-black flex items-center justify-center text-sm text-zinc-400">
        Loading profile...
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="w-full h-full bg-black flex flex-col items-center justify-center px-6 text-center space-y-3">
        <p className="text-base font-semibold text-white">User not found</p>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-5 rounded-xl bg-zinc-900 border border-white/15 text-sm font-semibold text-white"
          >
            Go back
          </button>
        )}
      </div>
    );
  }

  const isLockedPrivate =
    !isOwnProfile && profile.isPrivate && followStatus !== 'following';

  const openEditModal = () => {
    setEditDisplayName(profile.displayName);
    setEditUsername(profile.username);
    setEditBio(profile.bio);
    setEditPhotoURL(profile.photoURL);
    setEditCoverPhotoURL(profile.coverPhotoURL || '');
    setEditGender(profile.gender || '');
    setEditBirthday(profile.birthday || '');
    setEditWebsiteUrl(profile.websiteUrl || '');
    setEditInstagram(profile.socialLinks?.instagram || '');
    setEditYoutube(profile.socialLinks?.youtube || '');
    setEditX(profile.socialLinks?.x || '');
    setEditIsPrivate(profile.isPrivate);
    setEditError(null);
    setShowEditModal(true);
  };

  const handleAvatarFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file || !currentUser) return;
    if (!file.type.startsWith('image/')) {
      setEditError('Please select an image file (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setEditError('Profile picture must be 10 MB or smaller.');
      return;
    }
    setUploadingAvatar(true);
    setEditError(null);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const url = await uploadFileToStorage(
        file,
        `avatars/${currentUser.uid}/${Date.now()}_${safeName}`,
      );
      setEditPhotoURL(url);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to upload profile photo.';
      setEditError(
        msg.includes('storage/unauthorized')
          ? 'Firebase Storage upload permission is required in your Firebase project Storage rules.'
          : msg,
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleCoverFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file || !currentUser) return;
    if (!file.type.startsWith('image/')) {
      setEditError('Please select an image file for your cover banner.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setEditError('Cover photo must be 12 MB or smaller.');
      return;
    }
    setUploadingCover(true);
    setEditError(null);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const url = await uploadFileToStorage(
        file,
        `covers/${currentUser.uid}/${Date.now()}_${safeName}`,
      );
      setEditCoverPhotoURL(url);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Failed to upload cover photo.',
      );
    } finally {
      setUploadingCover(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || savingProfile) return;
    setSavingProfile(true);
    setEditError(null);
    try {
      const nextUsername = sanitizeUsername(editUsername, currentUser.uid);
      const nextDisplay = editDisplayName.trim().slice(0, 50) || 'TIKEO Creator';
      const nextBio = editBio.trim().slice(0, 160);
      const nextPhoto = editPhotoURL.trim().slice(0, 1000);
      const nextCover = editCoverPhotoURL.trim().slice(0, 1000);
      const nextWebsite = editWebsiteUrl.trim().slice(0, 300);
      const nextSocial = {
        instagram: editInstagram.trim().slice(0, 80),
        youtube: editYoutube.trim().slice(0, 100),
        x: editX.trim().slice(0, 80),
      };

      await updateUserProfile(currentUser.uid, {
        username: nextUsername,
        displayName: nextDisplay,
        bio: nextBio,
        photoURL: nextPhoto,
        coverPhotoURL: nextCover,
        gender: editGender,
        birthday: editBirthday,
        websiteUrl: nextWebsite,
        socialLinks: nextSocial,
        isPrivate: editIsPrivate,
      });

      const updated: UserProfile = {
        ...profile,
        username: nextUsername,
        displayName: nextDisplay,
        bio: nextBio,
        photoURL: nextPhoto,
        coverPhotoURL: nextCover,
        gender: editGender,
        birthday: editBirthday,
        websiteUrl: nextWebsite,
        socialLinks: nextSocial,
        isPrivate: editIsPrivate,
      };
      setProfile(updated);
      onProfileUpdated(updated);
      setShowEditModal(false);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Could not update profile.',
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDeleteOwnVideo = async (
    e: React.MouseEvent,
    video: VideoPost,
  ) => {
    e.stopPropagation();
    if (!currentUser || video.authorId !== currentUser.uid) return;
    await deleteVideoPost(video, currentUser.uid);
    setVideos((prev) => prev.filter((v) => v.id !== video.id));
  };

  const displayedGridVideos =
    activeTab === 'videos'
      ? videos
      : activeTab === 'reposts'
        ? repostedVideos
        : activeTab === 'liked'
          ? likedVideos
          : savedVideos;

  return (
    <div className="w-full h-full overflow-y-auto bg-black pb-24 lg:pb-8">
      <div className="max-w-3xl mx-auto pt-safe">
        {/* Top Profile App Bar */}
        <header className="h-14 px-3 border-b border-white/10 flex items-center justify-between sticky top-0 z-20 bg-black/95 backdrop-blur-md">
          <div className="flex items-center gap-1 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Back"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-white hover:bg-white/10"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div className="flex items-center gap-1.5 pl-1 min-w-0">
              {profile.isPrivate && (
                <Lock className="w-4 h-4 text-zinc-300 shrink-0" />
              )}
              <span className="font-display font-bold text-base text-white truncate">
                @{profile.username}
              </span>
              <VerifiedBadge verified={profile.isVerified} size="sm" />
            </div>
          </div>

          <div className="flex items-center gap-1">
            {isOwnProfile && onOpenAccountSwitcher && (
              <button
                type="button"
                onClick={onOpenAccountSwitcher}
                aria-label="Switch account"
                className="min-h-[40px] px-2.5 rounded-xl bg-zinc-900 border border-white/10 text-xs font-semibold text-zinc-200 hover:text-white flex items-center gap-1"
              >
                <Users className="w-3.5 h-3.5 text-[#25F4EE]" />
                <span className="hidden sm:inline">Switch</span>
              </button>
            )}
            {isOwnProfile && showAdmin && onOpenAdminPanel && (
              <button
                type="button"
                onClick={onOpenAdminPanel}
                aria-label="Open Admin Panel"
                className="min-h-[40px] px-2.5 rounded-xl bg-[#FE2C55]/15 border border-[#FE2C55]/40 text-xs font-semibold text-[#FE2C55] flex items-center gap-1"
              >
                <ShieldAlert className="w-4 h-4" />
                <span className="hidden sm:inline">Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const url = `${window.location.origin}/?u=${encodeURIComponent(profile.uid)}`;
                void navigator.clipboard.writeText(url);
                setCopiedProfile(true);
                window.setTimeout(() => setCopiedProfile(false), 1800);
              }}
              aria-label="Share profile link"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/10"
            >
              {copiedProfile ? (
                <Check className="w-5 h-5 text-emerald-400" />
              ) : (
                <Share2 className="w-5 h-5" />
              )}
            </button>
            {isOwnProfile && (
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Account settings"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/10"
              >
                <Settings className="w-5 h-5" />
              </button>
            )}
          </div>
        </header>

        {/* Cover Photo Banner */}
        <div className="relative h-32 sm:h-40 w-full bg-gradient-to-r from-[#1a0b12] via-[#0d171c] to-[#121216] overflow-hidden border-b border-white/10">
          {profile.coverPhotoURL && (
            <img
              src={profile.coverPhotoURL}
              alt={`${profile.displayName} cover`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
        </div>

        {/* Hero Identity & Metrics */}
        <div className="px-4 -mt-12 pb-5 flex flex-col items-center text-center space-y-4 relative z-10">
          <Avatar
            src={profile.photoURL}
            alt={profile.displayName}
            size="xl"
            className="border-4 border-black shadow-2xl"
          />

          <div className="space-y-1">
            <div className="flex items-center justify-center gap-1.5">
              <h1 className="font-display text-xl font-bold text-white">
                {profile.displayName}
              </h1>
              <VerifiedBadge verified={profile.isVerified} size="md" />
            </div>
            <p className="text-xs text-zinc-400">
              @{profile.username}
              {profile.membershipTier === 'premium' && (
                <span className="text-amber-400 font-semibold">
                  {' '}
                  · TIKEO Premium
                </span>
              )}
            </p>
          </div>

          {/* Clickable Followers / Following / Likes Stats */}
          <div className="flex items-center justify-center gap-7 pt-1">
            <button
              type="button"
              onClick={() =>
                setFollowModal({ open: true, tab: 'following' })
              }
              className="min-h-[44px] px-2 flex flex-col items-center justify-center active:opacity-75"
            >
              <span className="font-display text-lg font-bold text-white font-mono-nums">
                {formatCount(profile.followingCount)}
              </span>
              <span className="text-xs text-zinc-400">Following</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setFollowModal({ open: true, tab: 'followers' })
              }
              className="min-h-[44px] px-2 flex flex-col items-center justify-center active:opacity-75"
            >
              <span className="font-display text-lg font-bold text-white font-mono-nums">
                {formatCount(profile.followersCount)}
              </span>
              <span className="text-xs text-zinc-400">Followers</span>
            </button>

            <div className="min-h-[44px] px-2 flex flex-col items-center justify-center">
              <span className="font-display text-lg font-bold text-white font-mono-nums">
                {formatCount(profile.likesCount)}
              </span>
              <span className="text-xs text-zinc-400">Likes</span>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center justify-center gap-2 w-full max-w-md">
            {isOwnProfile ? (
              <>
                <button
                  type="button"
                  onClick={openEditModal}
                  className="min-h-[42px] px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-xs font-semibold text-white transition-colors"
                >
                  Edit profile
                </button>
                <button
                  type="button"
                  onClick={onOpenWallet}
                  className="min-h-[42px] px-3.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
                >
                  <Coins className="w-4 h-4 text-amber-400" />
                  <span className="font-mono-nums">
                    {(currentUser?.coinBalance || 0).toLocaleString()} Coins
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onOpenCreatorStudio}
                  className="min-h-[42px] px-3.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
                >
                  <BarChart3 className="w-4 h-4 text-[#25F4EE]" />
                  <span>Studio</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onFollowToggle(profile)}
                  className={`flex-1 min-h-[44px] px-5 rounded-xl text-sm font-semibold transition-colors ${
                    followStatus === 'following'
                      ? 'bg-zinc-900 border border-white/15 text-white'
                      : followStatus === 'requested'
                        ? 'bg-zinc-900 border border-white/15 text-zinc-400'
                        : 'bg-[#FE2C55] text-white'
                  }`}
                >
                  {followStatus === 'following'
                    ? 'Following'
                    : followStatus === 'requested'
                      ? 'Requested'
                      : profile.isPrivate
                        ? 'Request'
                        : 'Follow'}
                </button>
                {!profile.isShowcaseCreator && (
                  <button
                    type="button"
                    onClick={() => onOpenMessage(profile)}
                    className="min-h-[44px] px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-sm font-semibold text-white flex items-center gap-1.5"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Message</span>
                  </button>
                )}
                {onMuteUser && (
                  <button
                    type="button"
                    onClick={() => onMuteUser(profile)}
                    aria-label="Mute user"
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-zinc-900 border border-white/15 text-zinc-400 hover:text-white flex items-center justify-center"
                  >
                    <VolumeX className="w-4 h-4" />
                  </button>
                )}
                {onBlockUser && (
                  <button
                    type="button"
                    onClick={() => onBlockUser(profile)}
                    aria-label="Block user"
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-zinc-900 border border-white/15 text-zinc-400 hover:text-[#FE2C55] flex items-center justify-center"
                  >
                    <Ban className="w-4 h-4" />
                  </button>
                )}
                {onReportUser && (
                  <button
                    type="button"
                    onClick={() => onReportUser(profile)}
                    aria-label="Report user"
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-zinc-900 border border-white/15 text-zinc-400 hover:text-[#FE2C55] flex items-center justify-center"
                  >
                    <Flag className="w-4 h-4" />
                  </button>
                )}
              </>
            )}
          </div>

          {profile.bio && (
            <p className="text-sm text-zinc-300 max-w-md leading-relaxed">
              {profile.bio}
            </p>
          )}

          {/* Website, Social Links & Owner Private Contact Summary */}
          {(profile.websiteUrl ||
            profile.socialLinks?.instagram ||
            profile.socialLinks?.youtube ||
            profile.socialLinks?.x ||
            (isOwnProfile && (privateInfo?.email || privateInfo?.phoneNumber))) && (
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
              {profile.websiteUrl && (
                <a
                  href={
                    profile.websiteUrl.startsWith('http')
                      ? profile.websiteUrl
                      : `https://${profile.websiteUrl}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-white/10 text-[#25F4EE] hover:underline flex items-center gap-1"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span className="max-w-[180px] truncate">
                    {profile.websiteUrl.replace(/^https?:\/\//, '')}
                  </span>
                </a>
              )}
              {profile.socialLinks?.instagram && (
                <span className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-white/10 text-zinc-300">
                  IG: @{profile.socialLinks.instagram.replace(/^@/, '')}
                </span>
              )}
              {profile.socialLinks?.youtube && (
                <span className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-white/10 text-zinc-300">
                  YT: {profile.socialLinks.youtube}
                </span>
              )}
              {profile.socialLinks?.x && (
                <span className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-white/10 text-zinc-300">
                  X: @{profile.socialLinks.x.replace(/^@/, '')}
                </span>
              )}
              {isOwnProfile && privateInfo?.email && (
                <span className="px-2.5 py-1 rounded-lg bg-zinc-900/70 border border-white/5 text-zinc-400 flex items-center gap-1">
                  <Mail className="w-3 h-3" />
                  <span>{privateInfo.email}</span>
                </span>
              )}
              {isOwnProfile && privateInfo?.phoneNumber && (
                <span className="px-2.5 py-1 rounded-lg bg-zinc-900/70 border border-white/5 text-zinc-400 flex items-center gap-1">
                  <Phone className="w-3 h-3" />
                  <span>{privateInfo.phoneNumber}</span>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Profile Content Tabs */}
        {isLockedPrivate ? (
          <div className="border-t border-white/10 py-16 px-6 text-center space-y-2.5">
            <div className="w-14 h-14 mx-auto rounded-full bg-zinc-900 border border-white/10 flex items-center justify-center">
              <Lock className="w-6 h-6 text-zinc-400" />
            </div>
            <h3 className="font-display text-base font-bold text-white">
              This account is private
            </h3>
            <p className="text-xs text-zinc-400 max-w-xs mx-auto">
              Follow @{profile.username} to view their uploaded videos,
              followers, and following lists.
            </p>
          </div>
        ) : (
          <>
            <div
              className={`grid ${
                isOwnProfile ? 'grid-cols-4' : 'grid-cols-1'
              } border-t border-b border-white/10`}
            >
              <button
                type="button"
                onClick={() => setActiveTab('videos')}
                className={`min-h-[48px] flex items-center justify-center gap-1.5 text-xs font-semibold relative ${
                  activeTab === 'videos' ? 'text-white' : 'text-zinc-500'
                }`}
              >
                <Film className="w-4 h-4" />
                <span>Videos</span>
                {activeTab === 'videos' && (
                  <span className="absolute bottom-0 left-1/4 right-1/4 h-0.5 bg-white rounded-full" />
                )}
              </button>

              {isOwnProfile && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveTab('reposts')}
                    className={`min-h-[48px] flex items-center justify-center gap-1.5 text-xs font-semibold relative ${
                      activeTab === 'reposts' ? 'text-white' : 'text-zinc-500'
                    }`}
                  >
                    <Repeat2 className="w-4 h-4" />
                    <span>Reposts</span>
                    {activeTab === 'reposts' && (
                      <span className="absolute bottom-0 left-1/4 right-1/4 h-0.5 bg-white rounded-full" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('liked')}
                    className={`min-h-[48px] flex items-center justify-center gap-1.5 text-xs font-semibold relative ${
                      activeTab === 'liked' ? 'text-white' : 'text-zinc-500'
                    }`}
                  >
                    <Heart className="w-4 h-4" />
                    <span>Liked</span>
                    {activeTab === 'liked' && (
                      <span className="absolute bottom-0 left-1/4 right-1/4 h-0.5 bg-white rounded-full" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('saved')}
                    className={`min-h-[48px] flex items-center justify-center gap-1.5 text-xs font-semibold relative ${
                      activeTab === 'saved' ? 'text-white' : 'text-zinc-500'
                    }`}
                  >
                    <Bookmark className="w-4 h-4" />
                    <span>Saved</span>
                    {activeTab === 'saved' && (
                      <span className="absolute bottom-0 left-1/4 right-1/4 h-0.5 bg-white rounded-full" />
                    )}
                  </button>
                </>
              )}
            </div>

            {displayedGridVideos.length === 0 ? (
              <div className="py-16 px-6 text-center space-y-3">
                <p className="text-sm font-semibold text-white">
                  {activeTab === 'videos'
                    ? 'No videos uploaded yet'
                    : activeTab === 'reposts'
                      ? 'No reposted videos yet'
                      : activeTab === 'liked'
                        ? 'No liked videos yet'
                        : 'No bookmarked videos yet'}
                </p>
                {isOwnProfile && activeTab === 'videos' && (
                  <button
                    type="button"
                    onClick={onOpenCreate}
                    className="min-h-[44px] px-5 rounded-xl bg-[#FE2C55] text-white text-sm font-semibold"
                  >
                    Upload your first video
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-0.5 sm:gap-1.5 p-0.5 sm:p-2">
                {displayedGridVideos.map((v) => (
                  <div
                    key={v.id}
                    onClick={() => onOpenVideo(v, displayedGridVideos)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        onOpenVideo(v, displayedGridVideos);
                      }
                    }}
                    className="group relative aspect-[9/16] bg-zinc-900 overflow-hidden cursor-pointer sm:rounded-xl"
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
                    <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/80 to-transparent" />
                    <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[11px] font-semibold text-white">
                      <span className="flex items-center gap-1 font-mono-nums">
                        <Play className="w-3 h-3 fill-white" />
                        {formatCount(v.likesCount)}
                      </span>
                      {isOwnProfile &&
                        activeTab === 'videos' &&
                        !v.isShowcase && (
                          <button
                            type="button"
                            onClick={(e) => void handleDeleteOwnVideo(e, v)}
                            aria-label="Delete video"
                            className="p-1.5 rounded-lg bg-black/60 text-zinc-300 hover:text-[#FE2C55]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Followers / Following Modal */}
      <FollowListModal
        open={followModal.open}
        onClose={() => setFollowModal((m) => ({ ...m, open: false }))}
        targetUid={profile.uid}
        targetDisplayName={profile.displayName}
        initialTab={followModal.tab}
        isPrivateAndLocked={isLockedPrivate}
        onOpenProfile={(uid) => {
          setFollowModal((m) => ({ ...m, open: false }));
          onOpenOtherProfile(uid);
        }}
      />

      {/* Edit Profile Modal */}
      {showEditModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Edit profile"
          onClick={() => setShowEditModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-[#121216] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl p-6 pb-8 space-y-5 max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">
                Edit profile
              </h3>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveProfile(e)}
              className="space-y-4"
            >
              {/* Cover Photo & Avatar Pickers */}
              <div className="space-y-3">
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleCoverFileChange(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  disabled={uploadingCover}
                  className="relative w-full h-24 rounded-2xl overflow-hidden bg-zinc-900 border border-white/15 flex items-center justify-center group"
                >
                  {editCoverPhotoURL && (
                    <img
                      src={editCoverPhotoURL}
                      alt="Cover preview"
                      className="w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute inset-0 bg-black/50 flex items-center justify-center gap-2 text-xs font-semibold text-white">
                    <ImagePlus className="w-4 h-4 text-[#25F4EE]" />
                    <span>
                      {uploadingCover
                        ? 'Uploading cover...'
                        : 'Change Cover Photo'}
                    </span>
                  </div>
                </button>

                <div className="flex flex-col items-center gap-2">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleAvatarFileChange(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    className="relative group rounded-full"
                  >
                    <Avatar
                      src={editPhotoURL}
                      alt={editDisplayName}
                      size="xl"
                      className="border-2 border-white/20"
                    />
                    <div className="absolute inset-0 rounded-full bg-black/50 flex flex-col items-center justify-center text-white text-xs font-semibold opacity-90 group-hover:opacity-100">
                      <Camera className="w-5 h-5 mb-1" />
                      <span>{uploadingAvatar ? 'Uploading...' : 'Change'}</span>
                    </div>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-400">
                  Name
                </label>
                <input
                  type="text"
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  maxLength={50}
                  required
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-black border border-white/10 text-sm text-white focus:outline-none focus:border-white/30"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-400">
                  Username
                </label>
                <input
                  type="text"
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  maxLength={30}
                  required
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-black border border-white/10 text-sm text-white focus:outline-none focus:border-white/30"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-zinc-400">
                    Bio
                  </label>
                  <span className="text-[11px] text-zinc-500 font-mono-nums">
                    {editBio.length}/160
                  </span>
                </div>
                <textarea
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  maxLength={160}
                  rows={3}
                  className="w-full p-3.5 rounded-xl bg-black border border-white/10 text-sm text-white focus:outline-none focus:border-white/30 resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-zinc-400">
                    Gender (Optional)
                  </label>
                  <select
                    value={editGender}
                    onChange={(e) => setEditGender(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-black border border-white/10 text-xs text-white"
                  >
                    <option value="">Prefer not to say</option>
                    <option value="Woman">Woman</option>
                    <option value="Man">Man</option>
                    <option value="Non-binary">Non-binary</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-zinc-400">
                    Birthday (Optional)
                  </label>
                  <input
                    type="date"
                    value={editBirthday}
                    onChange={(e) => setEditBirthday(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-black border border-white/10 text-xs text-white"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-400">
                  Website URL
                </label>
                <input
                  type="url"
                  value={editWebsiteUrl}
                  onChange={(e) => setEditWebsiteUrl(e.target.value)}
                  maxLength={300}
                  placeholder="https://yourwebsite.com"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-black border border-white/10 text-xs text-white placeholder:text-zinc-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={editInstagram}
                  onChange={(e) => setEditInstagram(e.target.value)}
                  maxLength={80}
                  placeholder="Instagram @"
                  className="min-h-[40px] px-2.5 rounded-xl bg-black border border-white/10 text-xs text-white placeholder:text-zinc-500"
                />
                <input
                  type="text"
                  value={editYoutube}
                  onChange={(e) => setEditYoutube(e.target.value)}
                  maxLength={100}
                  placeholder="YouTube"
                  className="min-h-[40px] px-2.5 rounded-xl bg-black border border-white/10 text-xs text-white placeholder:text-zinc-500"
                />
                <input
                  type="text"
                  value={editX}
                  onChange={(e) => setEditX(e.target.value)}
                  maxLength={80}
                  placeholder="X @"
                  className="min-h-[40px] px-2.5 rounded-xl bg-black border border-white/10 text-xs text-white placeholder:text-zinc-500"
                />
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl bg-black border border-white/10 text-xs text-zinc-200 cursor-pointer">
                <span>Private Account (Approve followers)</span>
                <input
                  type="checkbox"
                  checked={editIsPrivate}
                  onChange={(e) => setEditIsPrivate(e.target.checked)}
                  className="accent-[#FE2C55] w-4 h-4"
                />
              </label>

              {editError && (
                <div className="text-xs text-[#FE2C55] bg-[#FE2C55]/10 border border-[#FE2C55]/30 rounded-xl px-3.5 py-2.5">
                  {editError}
                </div>
              )}

              <button
                type="submit"
                disabled={savingProfile || uploadingAvatar || uploadingCover}
                className="w-full min-h-[48px] rounded-xl bg-[#FE2C55] disabled:opacity-60 text-white font-semibold text-sm active:scale-[0.98] transition-transform"
              >
                {savingProfile ? 'Saving...' : 'Save changes'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
