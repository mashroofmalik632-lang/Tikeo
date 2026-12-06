export type NavTab = 'home' | 'friends' | 'create' | 'inbox' | 'profile';

export type FeedMode = 'following' | 'foryou';

export type ThemeMode = 'dark' | 'light';

export type AppLanguage = 'en' | 'es' | 'fr' | 'hi' | 'ja';

export type VideoFilterPreset = 'none' | 'noir' | 'warm' | 'cool' | 'vivid' | 'vintage';

export type VoiceEffectPreset = 'original' | 'chipmunk' | 'deep' | 'robot' | 'echo';

export type TransitionPreset = 'none' | 'fade' | 'flash' | 'slide';

export type AudienceControl = 'everyone' | 'followers' | 'none';

export interface SocialLinks {
  instagram?: string;
  youtube?: string;
  x?: string;
}

export interface VideoOverlayItem {
  id: string;
  kind: 'text' | 'sticker';
  content: string;
  xPct: number;
  yPct: number;
  color: string;
  animation: 'none' | 'pulse' | 'bounce' | 'glow';
  startSec: number;
  endSec: number;
}

export interface TimedCaptionItem {
  id: string;
  text: string;
  startSec: number;
  endSec: number;
}

export interface VideoEditorEffects {
  brightness: number; // 50-150 (default 100)
  contrast: number; // 50-150 (default 100)
  saturation: number; // 0-200 (default 100)
  beautyLevel: number; // 0-100 (default 0)
  cropZoom: number; // 1-2.2 (default 1)
  transition: TransitionPreset;
  faceEffect: 'none' | 'neon_frame' | 'sparkle' | 'cyber_visor';
  greenScreenBg: 'none' | 'studio' | 'neon' | 'galaxy';
  voiceEffect: VoiceEffectPreset;
  musicVolume: number; // 0-100
  originalAudioVolume: number; // 0-100
  musicStartSec: number;
}

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  photoURL: string;
  coverPhotoURL?: string;
  gender?: string;
  birthday?: string;
  websiteUrl?: string;
  socialLinks?: SocialLinks;
  isPrivate: boolean;
  followersCount: number;
  followingCount: number;
  likesCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
  isShowcaseCreator?: boolean;
  // Extended platform fields
  isVerified?: boolean;
  membershipTier?: 'free' | 'premium';
  coinBalance?: number;
  earningsBalance?: number;
  lastReceiptId?: string;
  lastGiftReceiptId?: string;
  lastPayoutId?: string;
  language?: AppLanguage;
  theme?: ThemeMode;
  dailyScreenTimeLimitMin?: number;
  isDeactivated?: boolean;
  isSuspended?: boolean;
  restrictedMode?: boolean;
  commentFilterKeywords?: string[];
  allowDuet?: boolean;
  allowStitch?: boolean;
  allowDownloads?: boolean;
  commentControl?: AudienceControl;
  mentionControl?: AudienceControl;
  preferredContentTags?: string[];
  autoplay?: boolean;
  loopVideos?: boolean;
  dataSaver?: boolean;
  highContrast?: boolean;
  reducedMotion?: boolean;
  captionsEnabled?: boolean;
  pushNotificationsEnabled?: boolean;
  twoFactorEnabled?: boolean;
  familySafePinHash?: string;
  liveAllowGifts?: boolean;
  notifyLikes?: boolean;
  notifyComments?: boolean;
  notifyFollows?: boolean;
  notifyMessages?: boolean;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phoneNumber?: string;
  linkedProviders?: string[];
  updatedAt?: unknown;
}

export interface LoginHistoryEntry {
  id: string;
  uid: string;
  provider: string;
  deviceLabel: string;
  userAgent: string;
  createdAt?: unknown;
}

export interface SavedDeviceAccount {
  uid: string;
  username: string;
  displayName: string;
  photoURL: string;
  email?: string;
  phoneNumber?: string;
  primaryProvider: 'google.com' | 'password' | 'phone' | 'facebook.com';
  lastUsedAt: number;
}

export interface FollowEdge {
  userId: string;
  username: string;
  displayName: string;
  photoURL: string;
  createdAt?: unknown;
}

export interface VideoPost {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorPhotoURL: string;
  authorIsPrivate: boolean;
  authorIsVerified?: boolean;
  videoUrl: string;
  posterUrl: string;
  caption: string;
  soundName: string;
  soundId?: string;
  hashtags: string[];
  taggedUserIds?: string[];
  taggedUsernames?: string[];
  likesCount: number;
  commentsCount: number;
  bookmarksCount: number;
  sharesCount: number;
  repostsCount?: number;
  viewsCount?: number;
  durationSec: number;
  filterPreset?: VideoFilterPreset;
  playbackSpeed?: number;
  trimStartSec?: number;
  trimEndSec?: number;
  editorEffects?: VideoEditorEffects;
  overlays?: VideoOverlayItem[];
  timedCaptions?: TimedCaptionItem[];
  duetFromVideoId?: string;
  duetFromUsername?: string;
  duetVideoUrl?: string;
  stitchFromVideoId?: string;
  stitchFromUsername?: string;
  isAgeRestricted?: boolean;
  moderationStatus?: 'active' | 'flagged' | 'removed';
  createdAt?: unknown;
  updatedAt?: unknown;
  isShowcase?: boolean;
  synthNotes?: number[];
  tempoBpm?: number;
}

export interface VideoComment {
  id: string;
  videoId: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorPhotoURL: string;
  authorIsVerified?: boolean;
  text: string;
  parentCommentId?: string;
  replyToUsername?: string;
  mentions?: string[];
  createdAt?: unknown;
}

export type NotificationType =
  | 'like'
  | 'comment'
  | 'follow'
  | 'follow_request'
  | 'message'
  | 'gift'
  | 'repost'
  | 'mention'
  | 'system';

export interface NotificationItem {
  id: string;
  recipientId: string;
  actorId: string;
  actorUsername: string;
  actorDisplayName: string;
  actorPhotoURL: string;
  type: NotificationType;
  videoId: string;
  videoPosterUrl: string;
  text: string;
  read: boolean;
  createdAt?: unknown;
}

export interface Conversation {
  id: string;
  participants: string[];
  p1Id: string;
  p1Name: string;
  p1Username: string;
  p1Photo: string;
  p2Id: string;
  p2Name: string;
  p2Username: string;
  p2Photo: string;
  lastMessage: string;
  lastSenderId: string;
  updatedAt?: unknown;
}

export interface DirectMessage {
  id: string;
  senderId: string;
  text: string;
  audioUrl?: string;
  audioDurationSec?: number;
  createdAt?: unknown;
}

export interface GroupChat {
  id: string;
  name: string;
  creatorId: string;
  memberIds: string[];
  memberSummary: { uid: string; username: string; displayName: string; photoURL: string }[];
  lastMessage: string;
  lastSenderId: string;
  updatedAt?: unknown;
  createdAt?: unknown;
}

export interface GroupMessage {
  id: string;
  senderId: string;
  senderUsername: string;
  senderDisplayName: string;
  senderPhotoURL: string;
  text: string;
  audioUrl?: string;
  audioDurationSec?: number;
  createdAt?: unknown;
}

export type SoundCategory =
  | 'Trending'
  | 'Popular'
  | 'Hindi'
  | 'Pakistani'
  | 'English'
  | 'Punjabi'
  | 'Arabic'
  | 'Original';

export interface SoundTrack {
  id: string;
  title: string;
  artist: string;
  durationSec: number;
  category: SoundCategory;
  notes: number[];
  tempoBpm: number;
  mood?: string;
  videoUrl?: string;
}

export interface StoryItem {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorPhotoURL: string;
  authorIsVerified?: boolean;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  caption: string;
  isActive: boolean;
  viewsCount: number;
  expiresAtMs: number;
  createdAt?: unknown;
}

export interface LiveStreamSession {
  id: string;
  hostId: string;
  hostUsername: string;
  hostDisplayName: string;
  hostPhotoURL: string;
  hostIsVerified?: boolean;
  title: string;
  category: string;
  status: 'live' | 'ended';
  viewerCount: number;
  giftsCoinsTotal: number;
  startedAt?: unknown;
  endedAt?: unknown;
}

export interface LiveChatMessage {
  id: string;
  streamId: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  text: string;
  type: 'chat' | 'gift';
  giftName?: string;
  giftCoins?: number;
  createdAt?: unknown;
}

export interface PaymentTransaction {
  id: string;
  uid: string;
  type: 'coin_pack' | 'verified_badge' | 'premium_membership' | 'gift_sent' | 'gift_received';
  sku: string;
  label: string;
  amountUsd: number;
  coinsDelta: number;
  provider: 'sandbox' | 'wallet' | 'stripe';
  orderId: string;
  receiptId: string;
  receiptSignature: string;
  status: 'verified' | 'refunded';
  recipientId?: string;
  createdAt?: unknown;
}

export interface SubscriptionRecord {
  uid: string;
  sku: string;
  status: 'active' | 'cancelled';
  amountUsd: number;
  receiptId: string;
  receiptSignature: string;
  renewsAtMs: number;
  updatedAt?: unknown;
}

export interface VerificationApplication {
  id: string;
  uid: string;
  username: string;
  displayName: string;
  category: string;
  reason: string;
  referenceUrl: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewerNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ModerationReport {
  id: string;
  reporterId: string;
  reporterUsername: string;
  targetType: 'video' | 'user' | 'live';
  targetId: string;
  targetLabel: string;
  reason: string;
  details: string;
  status: 'open' | 'resolved_removed' | 'dismissed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SupportTicket {
  id: string;
  uid: string;
  username: string;
  category: string;
  subject: string;
  message: string;
  status: 'open' | 'closed';
  createdAt?: unknown;
}

export interface PayoutRequest {
  id: string;
  uid: string;
  username: string;
  coinsAmount: number;
  usdValue: number;
  destination: string;
  status: 'pending' | 'completed';
  createdAt?: unknown;
}

export interface CallSignalPayload {
  type: 'call:invite' | 'call:accept' | 'call:decline' | 'call:end' | 'call:offer' | 'call:answer' | 'call:ice';
  callId: string;
  toUid: string;
  fromUid?: string;
  callType?: 'audio' | 'video';
  callerName?: string;
  callerUsername?: string;
  callerPhoto?: string;
  payload?: unknown;
}
