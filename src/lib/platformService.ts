import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import type { VerifiedPaymentReceipt } from './apiClient';
import type {
  FollowEdge,
  GroupChat,
  GroupMessage,
  LiveChatMessage,
  LiveStreamSession,
  ModerationReport,
  PaymentTransaction,
  PayoutRequest,
  StoryItem,
  SubscriptionRecord,
  SupportTicket,
  UserProfile,
  VerificationApplication,
  VideoPost,
} from '../types/tikeo';
import { createNotification } from './tikeoService';

function newId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

// ---------------------------------------------------------
// Stories (24h Ephemeral Media)
// ---------------------------------------------------------
export async function createStory(params: {
  author: UserProfile;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  caption: string;
}): Promise<StoryItem> {
  const id = newId('sty');
  const expiresAtMs = Date.now() + 24 * 60 * 60 * 1000;
  const payload = {
    id,
    authorId: params.author.uid,
    authorUsername: params.author.username.slice(0, 30),
    authorDisplayName: params.author.displayName.slice(0, 50),
    authorPhotoURL: params.author.photoURL.slice(0, 1000),
    authorIsVerified: Boolean(params.author.isVerified),
    mediaUrl: params.mediaUrl.slice(0, 1500),
    mediaType: params.mediaType,
    caption: params.caption.trim().slice(0, 180),
    isActive: true,
    viewsCount: 0,
    expiresAtMs,
    createdAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'stories', id), payload);
  return { ...payload, createdAt: new Date() };
}

export async function fetchActiveStories(): Promise<StoryItem[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'stories'),
        where('isActive', '==', true),
        limit(40),
      ),
    );
    const now = Date.now();
    return snap.docs
      .map((d) => d.data() as StoryItem)
      .filter((s) => s.expiresAtMs > now)
      .sort((a, b) => b.expiresAtMs - a.expiresAtMs);
  } catch {
    return [];
  }
}

export async function markStoryViewed(
  storyId: string,
  viewerUid: string,
): Promise<void> {
  try {
    const viewRef = doc(db, 'stories', storyId, 'views', viewerUid);
    const existing = await getDoc(viewRef);
    if (existing.exists()) return;
    const batch = writeBatch(db);
    batch.set(viewRef, {
      userId: viewerUid,
      videoId: storyId,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'stories', storyId), {
      viewsCount: increment(1),
    });
    await batch.commit();
  } catch {
    // Non-critical
  }
}

// ---------------------------------------------------------
// LIVE Streams & Real-Time Chat / Virtual Gifts
// ---------------------------------------------------------
export async function startLiveStream(params: {
  host: UserProfile;
  title: string;
  category: string;
}): Promise<LiveStreamSession> {
  const id = newId('live');
  const payload = {
    id,
    hostId: params.host.uid,
    hostUsername: params.host.username.slice(0, 30),
    hostDisplayName: params.host.displayName.slice(0, 50),
    hostPhotoURL: params.host.photoURL.slice(0, 1000),
    hostIsVerified: Boolean(params.host.isVerified),
    title: params.title.trim().slice(0, 100) || `${params.host.displayName} is LIVE`,
    category: params.category.slice(0, 40) || 'Just Chatting',
    status: 'live' as const,
    viewerCount: 1,
    giftsCoinsTotal: 0,
    startedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'liveStreams', id), payload);
  return { ...payload, startedAt: new Date() };
}

export async function endLiveStream(streamId: string): Promise<void> {
  await updateDoc(doc(db, 'liveStreams', streamId), {
    status: 'ended',
    endedAt: serverTimestamp(),
  });
}

export function subscribeToLiveStreams(
  onData: (streams: LiveStreamSession[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'liveStreams'),
    where('status', '==', 'live'),
    limit(20),
  );
  return onSnapshot(q, (snap) => {
    onData(snap.docs.map((d) => d.data() as LiveStreamSession));
  });
}

export function subscribeToLiveChat(
  streamId: string,
  onData: (messages: LiveChatMessage[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'liveStreams', streamId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(80),
  );
  return onSnapshot(q, (snap) => {
    onData(snap.docs.map((d) => d.data() as LiveChatMessage));
  });
}

export async function sendLiveChatMessage(params: {
  streamId: string;
  sender: UserProfile;
  text: string;
}): Promise<void> {
  const id = newId('lcm');
  await setDoc(doc(db, 'liveStreams', params.streamId, 'messages', id), {
    id,
    streamId: params.streamId,
    authorId: params.sender.uid,
    authorUsername: params.sender.username.slice(0, 30),
    authorDisplayName: params.sender.displayName.slice(0, 50),
    text: params.text.trim().slice(0, 240),
    type: 'chat',
    createdAt: serverTimestamp(),
  });
}

export async function sendLiveGift(params: {
  stream: LiveStreamSession;
  sender: UserProfile;
  giftName: string;
  coins: number;
}): Promise<void> {
  if ((params.sender.coinBalance || 0) < params.coins) {
    throw new Error('Insufficient TIKEO Coins. Recharge in Wallet first.');
  }

  const msgId = newId('lgm');
  const txSenderId = newId('tx');
  const batch = writeBatch(db);

  batch.set(doc(db, 'liveStreams', params.stream.id, 'messages', msgId), {
    id: msgId,
    streamId: params.stream.id,
    authorId: params.sender.uid,
    authorUsername: params.sender.username.slice(0, 30),
    authorDisplayName: params.sender.displayName.slice(0, 50),
    text: `sent ${params.giftName} (${params.coins} coins)`,
    type: 'gift',
    giftName: params.giftName,
    giftCoins: params.coins,
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'liveStreams', params.stream.id), {
    giftsCoinsTotal: increment(params.coins),
  });

  batch.update(doc(db, 'users', params.sender.uid), {
    coinBalance: increment(-params.coins),
    lastReceiptId: txSenderId,
    updatedAt: serverTimestamp(),
  });

  if (params.stream.hostId !== params.sender.uid) {
    batch.update(doc(db, 'users', params.stream.hostId), {
      earningsBalance: increment(params.coins),
      lastGiftReceiptId: txSenderId,
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'transactions', txSenderId), {
    id: txSenderId,
    uid: params.sender.uid,
    type: 'gift_sent',
    sku: `live_gift_${params.coins}`,
    label: `LIVE Gift: ${params.giftName} to @${params.stream.hostUsername}`,
    amountUsd: 0,
    coinsDelta: -params.coins,
    provider: 'wallet',
    orderId: msgId,
    receiptId: txSenderId,
    receiptSignature: `wallet_gift_${msgId}`,
    status: 'verified',
    recipientId: params.stream.hostId,
    createdAt: serverTimestamp(),
  });

  await batch.commit();
}

// ---------------------------------------------------------
// Group Chats
// ---------------------------------------------------------
export async function createGroupChat(params: {
  creator: UserProfile;
  name: string;
  members: UserProfile[];
}): Promise<GroupChat> {
  const id = newId('grp');
  const uniqueMembers = Array.from(
    new Map(
      [params.creator, ...params.members].map((m) => [m.uid, m]),
    ).values(),
  ).slice(0, 20);

  if (uniqueMembers.length < 2) {
    throw new Error('Select at least 1 other member to start a group chat.');
  }

  const payload = {
    id,
    name: params.name.trim().slice(0, 50) || 'TIKEO Group',
    creatorId: params.creator.uid,
    memberIds: uniqueMembers.map((m) => m.uid),
    memberSummary: uniqueMembers.map((m) => ({
      uid: m.uid,
      username: m.username,
      displayName: m.displayName,
      photoURL: m.photoURL,
    })),
    lastMessage: `${params.creator.displayName} created this group`,
    lastSenderId: params.creator.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'groupChats', id), payload);
  return { ...payload, createdAt: new Date(), updatedAt: new Date() };
}

export function subscribeToGroupChats(
  uid: string,
  onData: (groups: GroupChat[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'groupChats'),
    where('memberIds', 'array-contains', uid),
    limit(25),
  );
  return onSnapshot(q, (snap) => {
    const items = snap.docs
      .map((d) => d.data() as GroupChat)
      .sort((a, b) => {
        const aMs =
          a.updatedAt && typeof a.updatedAt === 'object' && 'toMillis' in a.updatedAt
            ? (a.updatedAt as { toMillis: () => number }).toMillis()
            : 0;
        const bMs =
          b.updatedAt && typeof b.updatedAt === 'object' && 'toMillis' in b.updatedAt
            ? (b.updatedAt as { toMillis: () => number }).toMillis()
            : 0;
        return bMs - aMs;
      });
    onData(items);
  });
}

export function subscribeToGroupMessages(
  groupId: string,
  onData: (messages: GroupMessage[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'groupChats', groupId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(80),
  );
  return onSnapshot(q, (snap) => {
    onData(snap.docs.map((d) => d.data() as GroupMessage));
  });
}

export async function sendGroupMessage(params: {
  groupId: string;
  sender: UserProfile;
  text: string;
  audioUrl?: string;
  audioDurationSec?: number;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 1000);
  const text = cleanText || (params.audioUrl ? 'Voice message' : '');
  if (!text) return;
  const id = newId('gmsg');
  const batch = writeBatch(db);
  const msgPayload: Record<string, unknown> = {
    id,
    senderId: params.sender.uid,
    senderUsername: params.sender.username.slice(0, 30),
    senderDisplayName: params.sender.displayName.slice(0, 50),
    senderPhotoURL: params.sender.photoURL.slice(0, 1000),
    text,
    createdAt: serverTimestamp(),
  };
  if (params.audioUrl) {
    msgPayload.audioUrl = params.audioUrl.slice(0, 1500);
    msgPayload.audioDurationSec = Math.max(
      1,
      Math.round(params.audioDurationSec || 1),
    );
  }
  batch.set(doc(db, 'groupChats', params.groupId, 'messages', id), msgPayload);
  batch.update(doc(db, 'groupChats', params.groupId), {
    lastMessage: `${params.sender.displayName}: ${text}`.slice(0, 300),
    lastSenderId: params.sender.uid,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

// ---------------------------------------------------------
// Sandbox Payments, Wallet, Gifts, Subscriptions & Payouts
// ---------------------------------------------------------
export async function applyVerifiedPaymentReceipt(
  user: UserProfile,
  receipt: VerifiedPaymentReceipt,
): Promise<Partial<UserProfile>> {
  const txId = newId('tx');
  const batch = writeBatch(db);

  batch.set(doc(db, 'transactions', txId), {
    id: txId,
    uid: user.uid,
    type: receipt.type,
    sku: receipt.sku,
    label: receipt.label,
    amountUsd: receipt.amountUsd,
    coinsDelta: receipt.coins,
    provider: receipt.provider,
    orderId: receipt.orderId,
    receiptId: receipt.receiptId,
    receiptSignature: receipt.receiptSignature,
    status: 'verified',
    createdAt: serverTimestamp(),
  });

  const userRef = doc(db, 'users', user.uid);
  const patch: Partial<UserProfile> = {};

  if (receipt.type === 'coin_pack') {
    batch.update(userRef, {
      coinBalance: increment(receipt.coins),
      lastReceiptId: txId,
      updatedAt: serverTimestamp(),
    });
    patch.coinBalance = (user.coinBalance || 0) + receipt.coins;
  } else if (receipt.type === 'verified_badge') {
    const subRef = doc(db, 'verificationSubscriptions', user.uid);
    batch.set(subRef, {
      uid: user.uid,
      sku: receipt.sku,
      status: 'active',
      amountUsd: receipt.amountUsd,
      receiptId: receipt.receiptId,
      receiptSignature: receipt.receiptSignature,
      renewsAtMs: Date.now() + 30 * 24 * 60 * 60 * 1000,
      updatedAt: serverTimestamp(),
    });
    batch.update(userRef, {
      isVerified: true,
      updatedAt: serverTimestamp(),
    });
    patch.isVerified = true;
  } else if (receipt.type === 'premium_membership') {
    const memRef = doc(db, 'memberships', user.uid);
    batch.set(memRef, {
      uid: user.uid,
      sku: receipt.sku,
      status: 'active',
      amountUsd: receipt.amountUsd,
      receiptId: receipt.receiptId,
      receiptSignature: receipt.receiptSignature,
      renewsAtMs: Date.now() + 30 * 24 * 60 * 60 * 1000,
      updatedAt: serverTimestamp(),
    });
    batch.update(userRef, {
      membershipTier: 'premium',
      coinBalance: increment(receipt.coins),
      lastReceiptId: txId,
      updatedAt: serverTimestamp(),
    });
    patch.membershipTier = 'premium';
    patch.coinBalance = (user.coinBalance || 0) + receipt.coins;
  }

  await batch.commit();
  return patch;
}

export async function sendVideoGift(params: {
  video: VideoPost;
  sender: UserProfile;
  giftName: string;
  coins: number;
}): Promise<void> {
  if ((params.sender.coinBalance || 0) < params.coins) {
    throw new Error('Insufficient TIKEO Coins. Recharge in Wallet first.');
  }
  const txId = newId('tx');
  const batch = writeBatch(db);

  batch.update(doc(db, 'users', params.sender.uid), {
    coinBalance: increment(-params.coins),
    lastReceiptId: txId,
    updatedAt: serverTimestamp(),
  });

  if (
    !params.video.isShowcase &&
    params.video.authorId !== params.sender.uid
  ) {
    batch.update(doc(db, 'users', params.video.authorId), {
      earningsBalance: increment(params.coins),
      lastGiftReceiptId: txId,
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'transactions', txId), {
    id: txId,
    uid: params.sender.uid,
    type: 'gift_sent',
    sku: `video_gift_${params.coins}`,
    label: `Video Gift: ${params.giftName} to @${params.video.authorUsername}`,
    amountUsd: 0,
    coinsDelta: -params.coins,
    provider: 'wallet',
    orderId: params.video.id,
    receiptId: txId,
    receiptSignature: `wallet_vgift_${txId}`,
    status: 'verified',
    recipientId: params.video.authorId,
    createdAt: serverTimestamp(),
  });

  await batch.commit();

  if (!params.video.isShowcase && params.video.authorId !== params.sender.uid) {
    await createNotification({
      recipientId: params.video.authorId,
      actor: params.sender,
      type: 'gift',
      videoId: params.video.id,
      videoPosterUrl: params.video.posterUrl,
      text: `sent you a ${params.giftName} (${params.coins} coins)`,
    });
  }
}

export async function fetchUserTransactions(
  uid: string,
): Promise<PaymentTransaction[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'transactions'),
        where('uid', '==', uid),
        limit(50),
      ),
    );
    return snap.docs
      .map((d) => d.data() as PaymentTransaction)
      .sort((a, b) => {
        const aMs =
          a.createdAt && typeof a.createdAt === 'object' && 'toMillis' in a.createdAt
            ? (a.createdAt as { toMillis: () => number }).toMillis()
            : 0;
        const bMs =
          b.createdAt && typeof b.createdAt === 'object' && 'toMillis' in b.createdAt
            ? (b.createdAt as { toMillis: () => number }).toMillis()
            : 0;
        return bMs - aMs;
      });
  } catch {
    return [];
  }
}

export async function fetchUserSubscriptions(uid: string): Promise<{
  verifiedSub: SubscriptionRecord | null;
  membershipSub: SubscriptionRecord | null;
}> {
  const [vSnap, mSnap] = await Promise.all([
    getDoc(doc(db, 'verificationSubscriptions', uid)).catch(() => null),
    getDoc(doc(db, 'memberships', uid)).catch(() => null),
  ]);
  return {
    verifiedSub: vSnap?.exists() ? (vSnap.data() as SubscriptionRecord) : null,
    membershipSub: mSnap?.exists() ? (mSnap.data() as SubscriptionRecord) : null,
  };
}

export async function cancelSubscription(
  uid: string,
  kind: 'verified' | 'membership',
): Promise<void> {
  const batch = writeBatch(db);
  if (kind === 'verified') {
    batch.update(doc(db, 'verificationSubscriptions', uid), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', uid), {
      isVerified: false,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(doc(db, 'memberships', uid), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', uid), {
      membershipTier: 'free',
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

export async function requestCreatorPayout(params: {
  user: UserProfile;
  coinsAmount: number;
  destination: string;
}): Promise<void> {
  const available = params.user.earningsBalance || 0;
  if (params.coinsAmount < 100 || params.coinsAmount > available) {
    throw new Error('Payout amount must be at least 100 coins and within available earnings.');
  }
  const id = newId('pay');
  const usdValue = Number((params.coinsAmount * 0.005).toFixed(2));
  const batch = writeBatch(db);
  batch.set(doc(db, 'payoutRequests', id), {
    id,
    uid: params.user.uid,
    username: params.user.username,
    coinsAmount: params.coinsAmount,
    usdValue,
    destination: params.destination.trim().slice(0, 120),
    status: 'pending',
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', params.user.uid), {
    earningsBalance: increment(-params.coinsAmount),
    lastPayoutId: id,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function fetchUserPayouts(uid: string): Promise<PayoutRequest[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'payoutRequests'), where('uid', '==', uid), limit(25)),
    );
    return snap.docs.map((d) => d.data() as PayoutRequest);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------
// Verification Applications
// ---------------------------------------------------------
export async function submitVerificationApplication(params: {
  user: UserProfile;
  category: string;
  reason: string;
  referenceUrl: string;
}): Promise<VerificationApplication> {
  const id = newId('vapp');
  const payload = {
    id,
    uid: params.user.uid,
    username: params.user.username,
    displayName: params.user.displayName,
    category: params.category.slice(0, 40),
    reason: params.reason.trim().slice(0, 400),
    referenceUrl: params.referenceUrl.trim().slice(0, 300),
    status: 'pending' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'verificationApplications', id), payload);
  return { ...payload, createdAt: new Date(), updatedAt: new Date() };
}

export async function fetchMyVerificationApplications(
  uid: string,
): Promise<VerificationApplication[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'verificationApplications'),
        where('uid', '==', uid),
        limit(10),
      ),
    );
    return snap.docs.map((d) => d.data() as VerificationApplication);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------
// Safety, Block, Mute, Reports & Support
// ---------------------------------------------------------
export async function blockUserAccount(
  myUid: string,
  target: Pick<UserProfile, 'uid' | 'username' | 'displayName' | 'photoURL'>,
): Promise<void> {
  if (myUid === target.uid) return;
  await setDoc(doc(db, 'users', myUid, 'blocked', target.uid), {
    userId: target.uid,
    username: target.username.slice(0, 30),
    displayName: target.displayName.slice(0, 50),
    photoURL: target.photoURL.slice(0, 1000),
    createdAt: serverTimestamp(),
  });
}

export async function unblockUserAccount(
  myUid: string,
  targetUid: string,
): Promise<void> {
  await deleteDoc(doc(db, 'users', myUid, 'blocked', targetUid));
}

export async function fetchBlockedUsers(uid: string): Promise<FollowEdge[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'blocked'), limit(100)),
    );
    return snap.docs.map((d) => d.data() as FollowEdge);
  } catch {
    return [];
  }
}

export async function muteUserAccount(
  myUid: string,
  target: Pick<UserProfile, 'uid' | 'username' | 'displayName' | 'photoURL'>,
): Promise<void> {
  if (myUid === target.uid) return;
  await setDoc(doc(db, 'users', myUid, 'muted', target.uid), {
    userId: target.uid,
    username: target.username.slice(0, 30),
    displayName: target.displayName.slice(0, 50),
    photoURL: target.photoURL.slice(0, 1000),
    createdAt: serverTimestamp(),
  });
}

export async function unmuteUserAccount(
  myUid: string,
  targetUid: string,
): Promise<void> {
  await deleteDoc(doc(db, 'users', myUid, 'muted', targetUid));
}

export async function fetchMutedUsers(uid: string): Promise<FollowEdge[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'muted'), limit(100)),
    );
    return snap.docs.map((d) => d.data() as FollowEdge);
  } catch {
    return [];
  }
}

export async function submitReport(params: {
  reporter: UserProfile;
  targetType: 'video' | 'user' | 'live';
  targetId: string;
  targetLabel: string;
  reason: string;
  details: string;
}): Promise<void> {
  const id = newId('rpt');
  await setDoc(doc(db, 'reports', id), {
    id,
    reporterId: params.reporter.uid,
    reporterUsername: params.reporter.username,
    targetType: params.targetType,
    targetId: params.targetId.slice(0, 128),
    targetLabel: params.targetLabel.slice(0, 120),
    reason: params.reason.slice(0, 80),
    details: params.details.trim().slice(0, 400),
    status: 'open',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function submitSupportTicket(params: {
  user: UserProfile;
  category: string;
  subject: string;
  message: string;
}): Promise<void> {
  const id = newId('tkt');
  await setDoc(doc(db, 'supportTickets', id), {
    id,
    uid: params.user.uid,
    username: params.user.username,
    category: params.category.slice(0, 40),
    subject: params.subject.trim().slice(0, 100),
    message: params.message.trim().slice(0, 600),
    status: 'open',
    createdAt: serverTimestamp(),
  });
}

export async function fetchMySupportTickets(
  uid: string,
): Promise<SupportTicket[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'supportTickets'), where('uid', '==', uid), limit(20)),
    );
    return snap.docs.map((d) => d.data() as SupportTicket);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------
// Admin Panel Operations (Protected by Firestore RBAC)
// ---------------------------------------------------------
export async function fetchAdminDashboardData(): Promise<{
  users: UserProfile[];
  videos: VideoPost[];
  reports: ModerationReport[];
  applications: VerificationApplication[];
  transactions: PaymentTransaction[];
  liveStreams: LiveStreamSession[];
  tickets: SupportTicket[];
  payouts: PayoutRequest[];
}> {
  const [
    usersSnap,
    videosSnap,
    reportsSnap,
    appsSnap,
    txSnap,
    liveSnap,
    ticketsSnap,
    payoutsSnap,
  ] = await Promise.all([
    getDocs(query(collection(db, 'users'), where('followersCount', '>=', 0), limit(80))),
    getDocs(query(collection(db, 'videos'), where('likesCount', '>=', 0), limit(80))),
    getDocs(query(collection(db, 'reports'), limit(80))),
    getDocs(query(collection(db, 'verificationApplications'), limit(80))),
    getDocs(query(collection(db, 'transactions'), limit(80))),
    getDocs(query(collection(db, 'liveStreams'), where('status', 'in', ['live', 'ended']), limit(40))),
    getDocs(query(collection(db, 'supportTickets'), limit(60))),
    getDocs(query(collection(db, 'payoutRequests'), limit(60))),
  ]);

  return {
    users: usersSnap.docs.map((d) => d.data() as UserProfile),
    videos: videosSnap.docs.map((d) => d.data() as VideoPost),
    reports: reportsSnap.docs.map((d) => d.data() as ModerationReport),
    applications: appsSnap.docs.map((d) => d.data() as VerificationApplication),
    transactions: txSnap.docs.map((d) => d.data() as PaymentTransaction),
    liveStreams: liveSnap.docs.map((d) => d.data() as LiveStreamSession),
    tickets: ticketsSnap.docs.map((d) => d.data() as SupportTicket),
    payouts: payoutsSnap.docs.map((d) => d.data() as PayoutRequest),
  };
}

export async function adminSetUserVerified(
  targetUid: string,
  isVerified: boolean,
): Promise<void> {
  await updateDoc(doc(db, 'users', targetUid), {
    isVerified,
    updatedAt: serverTimestamp(),
  });
}

export async function adminSetUserSuspended(
  targetUid: string,
  isSuspended: boolean,
): Promise<void> {
  await updateDoc(doc(db, 'users', targetUid), {
    isSuspended,
    updatedAt: serverTimestamp(),
  });
}

export async function adminReviewVerificationApp(
  app: VerificationApplication,
  decision: 'approved' | 'rejected',
  reviewerNotes: string,
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'verificationApplications', app.id), {
    status: decision,
    reviewerNotes: reviewerNotes.slice(0, 200),
    updatedAt: serverTimestamp(),
  });
  if (decision === 'approved') {
    batch.update(doc(db, 'users', app.uid), {
      isVerified: true,
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

export async function adminResolveReport(
  report: ModerationReport,
  action: 'dismissed' | 'resolved_removed',
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'reports', report.id), {
    status: action,
    updatedAt: serverTimestamp(),
  });
  if (action === 'resolved_removed') {
    if (report.targetType === 'video') {
      batch.update(doc(db, 'videos', report.targetId), {
        moderationStatus: 'removed',
        updatedAt: serverTimestamp(),
      });
    } else if (report.targetType === 'user') {
      batch.update(doc(db, 'users', report.targetId), {
        isSuspended: true,
        updatedAt: serverTimestamp(),
      });
    } else if (report.targetType === 'live') {
      batch.update(doc(db, 'liveStreams', report.targetId), {
        status: 'ended',
        endedAt: serverTimestamp(),
      });
    }
  }
  await batch.commit();
}

export async function adminUpdateVideoModeration(
  video: VideoPost,
  moderationStatus: 'active' | 'flagged' | 'removed',
): Promise<void> {
  await updateDoc(doc(db, 'videos', video.id), {
    moderationStatus,
    updatedAt: serverTimestamp(),
  });
}

export async function adminCloseSupportTicket(ticketId: string): Promise<void> {
  await updateDoc(doc(db, 'supportTickets', ticketId), { status: 'closed' });
}

export async function adminCompletePayout(payoutId: string): Promise<void> {
  await updateDoc(doc(db, 'payoutRequests', payoutId), { status: 'completed' });
}

// ---------------------------------------------------------
// Saved Music / Sounds Favorites
// ---------------------------------------------------------
export async function fetchUserSavedSoundIds(uid: string): Promise<Set<string>> {
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'savedSounds'), limit(100)),
    );
    return new Set(snap.docs.map((d) => d.id));
  } catch {
    return new Set();
  }
}

export async function toggleSavedSound(
  uid: string,
  sound: { id: string; title: string; artist: string; category: string },
  currentlySaved: boolean,
): Promise<void> {
  const safeId = sound.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const ref = doc(db, 'users', uid, 'savedSounds', safeId);
  if (currentlySaved) {
    await deleteDoc(ref);
  } else {
    await setDoc(ref, {
      soundId: safeId,
      title: sound.title.slice(0, 100),
      artist: sound.artist.slice(0, 80),
      category: sound.category.slice(0, 40),
      createdAt: serverTimestamp(),
    });
  }
}
