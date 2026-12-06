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
import {
  EmailAuthProvider,
  FacebookAuthProvider,
  RecaptchaVerifier,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  deleteUser,
  linkWithCredential,
  linkWithPhoneNumber,
  linkWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
  verifyPasswordResetCode,
  type AuthCredential,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import {
  auth,
  db,
  facebookProvider,
  googleProvider,
  handleFirestoreError,
  OperationType,
  storage,
} from './firebase';
import { buildDeviceLabel } from './accountManager';
import {
  DEFAULT_AVATAR_URL,
  STARTER_CREATORS,
  STARTER_VIDEOS,
} from './starterVideos';
import { buildConversationId, sanitizeUsername } from './formatters';
import type {
  AppLanguage,
  AudienceControl,
  Conversation,
  DirectMessage,
  FollowEdge,
  LoginHistoryEntry,
  NotificationItem,
  NotificationType,
  SocialLinks,
  ThemeMode,
  TimedCaptionItem,
  UserPrivateInfo,
  UserProfile,
  VideoComment,
  VideoEditorEffects,
  VideoFilterPreset,
  VideoOverlayItem,
  VideoPost,
} from '../types/tikeo';

export const ADMIN_EMAIL = 'mashroofmalik632@gmail.com';

function newId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

let lastCommentMs = 0;
let lastPostMs = 0;
let pendingOAuthCredential: AuthCredential | null = null;
let recaptchaInstance: RecaptchaVerifier | null = null;

async function syncPrivateAuthInfo(fbUser: User): Promise<void> {
  const isVerified = fbUser.emailVerified || Boolean(fbUser.phoneNumber);
  if (!isVerified) return;
  const linkedProviders = fbUser.providerData
    .map((p) => p.providerId)
    .filter(Boolean)
    .slice(0, 10);
  const payload = {
    uid: fbUser.uid,
    email: (fbUser.email || '').slice(0, 160),
    phoneNumber: (fbUser.phoneNumber || '').slice(0, 40),
    linkedProviders,
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'users', fbUser.uid, 'private', 'info'), payload, {
    merge: true,
  }).catch(() => undefined);
}

async function linkPendingCredentialIfAny(fbUser: User): Promise<void> {
  if (!pendingOAuthCredential) return;
  const cred = pendingOAuthCredential;
  pendingOAuthCredential = null;
  try {
    await linkWithCredential(fbUser, cred);
    await syncPrivateAuthInfo(fbUser);
  } catch {
    // Already linked or incompatible
  }
}

export function clearRecaptcha(): void {
  if (recaptchaInstance) {
    try {
      recaptchaInstance.clear();
    } catch {
      // Ignore cleanup errors
    }
    recaptchaInstance = null;
  }
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  await linkPendingCredentialIfAny(result.user);
  return result.user;
}

export async function signInWithFacebook(): Promise<User> {
  try {
    const result = await signInWithPopup(auth, facebookProvider);
    await linkPendingCredentialIfAny(result.user);
    return result.user;
  } catch (err: unknown) {
    const fbErr = err as { code?: string; message?: string };
    if (fbErr?.code === 'auth/account-exists-with-different-credential') {
      const cred = FacebookAuthProvider.credentialFromError(err as never);
      if (cred) pendingOAuthCredential = cred;
      throw new Error(
        'An account with this email already exists. Sign in with Google or Email now and TIKEO will automatically link Facebook to your account without creating a duplicate.',
      );
    }
    if (fbErr?.code === 'auth/operation-not-allowed') {
      throw new Error(
        'Facebook login is not yet enabled in Firebase Console (Authentication → Sign-in method → Facebook).',
      );
    }
    throw err;
  }
}

export async function sendPhoneOtp(
  phoneNumber: string,
  containerId: string,
): Promise<ConfirmationResult> {
  clearRecaptcha();
  const verifier = new RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
  });
  recaptchaInstance = verifier;
  try {
    return await signInWithPhoneNumber(auth, phoneNumber.trim(), verifier);
  } catch (err: unknown) {
    clearRecaptcha();
    const fbErr = err as { code?: string; message?: string };
    if (fbErr?.code === 'auth/operation-not-allowed') {
      throw new Error(
        'Phone sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method → Phone).',
      );
    }
    throw err;
  }
}

export async function confirmPhoneOtp(
  confirmation: ConfirmationResult,
  code: string,
): Promise<User> {
  const result = await confirmation.confirm(code.trim());
  clearRecaptcha();
  await linkPendingCredentialIfAny(result.user);
  return result.user;
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<User> {
  try {
    const result = await signInWithEmailAndPassword(auth, email, password);
    await linkPendingCredentialIfAny(result.user);
    return result.user;
  } catch (err) {
    if (
      err instanceof Error &&
      err.message.includes('auth/operation-not-allowed')
    ) {
      throw new Error(
        'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method). Use Google Sign-In or enable Email/Password.',
      );
    }
    throw err;
  }
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName: string,
): Promise<User> {
  try {
    const result = await createUserWithEmailAndPassword(auth, email, password);
    const cleanName = displayName.trim().slice(0, 50) || email.split('@')[0];
    await updateProfile(result.user, {
      displayName: cleanName,
      photoURL: DEFAULT_AVATAR_URL,
    });
    await sendEmailVerification(result.user).catch(() => undefined);
    return result.user;
  } catch (err) {
    if (
      err instanceof Error &&
      err.message.includes('auth/operation-not-allowed')
    ) {
      throw new Error(
        'Email/Password sign-up is not yet enabled in Firebase Console (Authentication → Sign-in method). Use Google Sign-In or enable Email/Password.',
      );
    }
    throw err;
  }
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email);
}

export async function verifyResetCodeEmail(oobCode: string): Promise<string> {
  return verifyPasswordResetCode(auth, oobCode);
}

export async function confirmResetCode(
  oobCode: string,
  newPassword: string,
): Promise<void> {
  await confirmPasswordReset(auth, oobCode, newPassword);
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) return;
  await sendEmailVerification(auth.currentUser);
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function linkGoogleProvider(): Promise<User> {
  if (!auth.currentUser) throw new Error('Sign in required.');
  const res = await linkWithPopup(auth.currentUser, googleProvider);
  await syncPrivateAuthInfo(res.user);
  return res.user;
}

export async function linkFacebookProvider(): Promise<User> {
  if (!auth.currentUser) throw new Error('Sign in required.');
  const res = await linkWithPopup(auth.currentUser, facebookProvider);
  await syncPrivateAuthInfo(res.user);
  return res.user;
}

export async function linkEmailPasswordProvider(
  email: string,
  password: string,
): Promise<User> {
  if (!auth.currentUser) throw new Error('Sign in required.');
  const cred = EmailAuthProvider.credential(email.trim(), password);
  const res = await linkWithCredential(auth.currentUser, cred);
  await syncPrivateAuthInfo(res.user);
  return res.user;
}

export async function sendPhoneLinkOtp(
  phoneNumber: string,
  containerId: string,
): Promise<ConfirmationResult> {
  if (!auth.currentUser) throw new Error('Sign in required.');
  clearRecaptcha();
  const verifier = new RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
  });
  recaptchaInstance = verifier;
  return linkWithPhoneNumber(auth.currentUser, phoneNumber.trim(), verifier);
}

export async function confirmPhoneLinkOtp(
  confirmation: ConfirmationResult,
  code: string,
): Promise<User> {
  const res = await confirmation.confirm(code.trim());
  clearRecaptcha();
  await syncPrivateAuthInfo(res.user);
  return res.user;
}

export async function fetchUserPrivateInfo(
  uid: string,
): Promise<UserPrivateInfo | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    return snap.exists() ? (snap.data() as UserPrivateInfo) : null;
  } catch {
    return null;
  }
}

export async function recordLoginEvent(
  uid: string,
  provider: string,
): Promise<void> {
  const id = newId('lgn');
  try {
    await setDoc(doc(db, 'users', uid, 'loginHistory', id), {
      id,
      uid,
      provider: provider.slice(0, 60) || 'firebase',
      deviceLabel: buildDeviceLabel().slice(0, 80),
      userAgent:
        typeof navigator !== 'undefined'
          ? navigator.userAgent.slice(0, 300)
          : 'Web',
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-critical audit write
  }
}

export async function fetchLoginHistory(
  uid: string,
): Promise<LoginHistoryEntry[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', uid, 'loginHistory'),
        orderBy('createdAt', 'desc'),
        limit(20),
      ),
    );
    return snap.docs.map((d) => d.data() as LoginHistoryEntry);
  } catch {
    return [];
  }
}

export function isAdminUser(fbUser: User | null): boolean {
  return Boolean(
    fbUser &&
      fbUser.emailVerified &&
      fbUser.email?.toLowerCase() === ADMIN_EMAIL,
  );
}

export async function ensureUserProfile(fbUser: User): Promise<UserProfile> {
  const userPath = `users/${fbUser.uid}`;
  const userRef = doc(db, 'users', fbUser.uid);
  const isFirebaseVerified =
    fbUser.emailVerified || Boolean(fbUser.phoneNumber);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      await syncPrivateAuthInfo(fbUser);
      if (existing.isDeactivated && isFirebaseVerified) {
        await updateDoc(userRef, {
          isDeactivated: false,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
        return { ...existing, isDeactivated: false };
      }
      return existing;
    }

    const baseName =
      fbUser.displayName?.trim().slice(0, 50) ||
      fbUser.email?.split('@')[0]?.slice(0, 50) ||
      (fbUser.phoneNumber ? `Creator ${fbUser.phoneNumber.slice(-4)}` : '') ||
      'TIKEO Creator';
    const rawHandle =
      fbUser.email?.split('@')[0] ||
      fbUser.displayName ||
      (fbUser.phoneNumber
        ? `user_${fbUser.phoneNumber.replace(/\D/g, '').slice(-6)}`
        : fbUser.uid);
    const username = sanitizeUsername(
      `${rawHandle.slice(0, 16)}${fbUser.uid.slice(0, 4)}`,
      fbUser.uid,
    );
    const photoURL = (fbUser.photoURL || DEFAULT_AVATAR_URL).slice(0, 1000);

    const profilePayload: Omit<UserProfile, 'createdAt' | 'updatedAt'> & {
      createdAt: unknown;
      updatedAt: unknown;
    } = {
      uid: fbUser.uid,
      username,
      displayName: baseName,
      bio: 'Creating short-form stories on TIKEO.',
      photoURL,
      coverPhotoURL: '',
      gender: '',
      birthday: '',
      websiteUrl: '',
      socialLinks: {},
      isPrivate: false,
      followersCount: 0,
      followingCount: 0,
      likesCount: 0,
      isVerified: false,
      membershipTier: 'free',
      coinBalance: 0,
      earningsBalance: 0,
      language: 'en',
      theme: 'dark',
      dailyScreenTimeLimitMin: 120,
      isDeactivated: false,
      isSuspended: false,
      restrictedMode: false,
      commentFilterKeywords: [],
      allowDuet: true,
      allowStitch: true,
      allowDownloads: true,
      commentControl: 'everyone',
      mentionControl: 'everyone',
      preferredContentTags: [],
      autoplay: true,
      loopVideos: true,
      dataSaver: false,
      highContrast: false,
      reducedMotion: false,
      captionsEnabled: true,
      pushNotificationsEnabled: false,
      twoFactorEnabled: false,
      liveAllowGifts: true,
      notifyLikes: true,
      notifyComments: true,
      notifyFollows: true,
      notifyMessages: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (!isFirebaseVerified) {
      return {
        ...profilePayload,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    }

    const linkedProviders = fbUser.providerData
      .map((p) => p.providerId)
      .filter(Boolean)
      .slice(0, 10);

    const batch = writeBatch(db);
    batch.set(userRef, profilePayload);
    batch.set(doc(db, 'users', fbUser.uid, 'private', 'info'), {
      uid: fbUser.uid,
      email: (fbUser.email || '').slice(0, 160),
      phoneNumber: (fbUser.phoneNumber || '').slice(0, 40),
      linkedProviders,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      ...profilePayload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function fetchUserProfile(
  userId: string,
): Promise<UserProfile | null> {
  const starter = STARTER_CREATORS.find((c) => c.uid === userId);
  if (starter) return starter;

  const path = `users/${userId}`;
  try {
    const snap = await getDoc(doc(db, 'users', userId));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchPublicFeed(limitCount = 30): Promise<VideoPost[]> {
  const path = 'videos';
  try {
    const q = query(
      collection(db, path),
      where('authorIsPrivate', '==', false),
      limit(limitCount),
    );
    const snap = await getDocs(q);
    const docs = snap.docs
      .map((d) => d.data() as VideoPost)
      .filter((v) => v.moderationStatus !== 'removed')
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
    return [...docs, ...STARTER_VIDEOS];
  } catch (error) {
    if (error instanceof Error && error.message.includes('permission')) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    return [...STARTER_VIDEOS];
  }
}

export async function fetchUserVideos(
  targetUserId: string,
  viewerUid: string | null,
  isPrivateAccount: boolean,
): Promise<VideoPost[]> {
  const starterMatches = STARTER_VIDEOS.filter(
    (v) => v.authorId === targetUserId,
  );
  if (starterMatches.length > 0) return starterMatches;

  const subPath = `users/${targetUserId}/videos`;
  try {
    if (isPrivateAccount && viewerUid !== targetUserId) {
      if (!viewerUid) return [];
      const followerSnap = await getDoc(
        doc(db, 'users', targetUserId, 'followers', viewerUid),
      );
      if (!followerSnap.exists()) return [];
    }
    const q = query(
      collection(db, 'users', targetUserId, 'videos'),
      orderBy('createdAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as VideoPost)
      .filter((v) => v.moderationStatus !== 'removed');
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, subPath);
  }
}

export async function fetchFollowingFeed(
  followingIds: string[],
  viewerUid: string | null,
): Promise<VideoPost[]> {
  if (followingIds.length === 0) return [];
  const starterMatches = STARTER_VIDEOS.filter((v) =>
    followingIds.includes(v.authorId),
  );
  const realIds = followingIds
    .filter((id) => !id.startsWith('creator_'))
    .slice(0, 12);

  const collected: VideoPost[] = [...starterMatches];
  for (const creatorId of realIds) {
    try {
      const q = query(
        collection(db, 'users', creatorId, 'videos'),
        orderBy('createdAt', 'desc'),
        limit(10),
      );
      const snap = await getDocs(q);
      snap.docs.forEach((d) => {
        const v = d.data() as VideoPost;
        if (v.moderationStatus !== 'removed') collected.push(v);
      });
    } catch (error) {
      if (
        viewerUid &&
        error instanceof Error &&
        !error.message.includes('permission')
      ) {
        console.warn('Error fetching following creator videos', error);
      }
    }
  }

  return collected.sort((a, b) => {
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
}

export async function fetchUserLikedIds(uid: string): Promise<Set<string>> {
  const path = `users/${uid}/likedVideos`;
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'likedVideos'), limit(100)),
    );
    return new Set(snap.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserBookmarkedIds(uid: string): Promise<Set<string>> {
  const path = `users/${uid}/bookmarks`;
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'bookmarks'), limit(100)),
    );
    return new Set(snap.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserRepostIds(uid: string): Promise<Set<string>> {
  const path = `users/${uid}/reposts`;
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'reposts'), limit(100)),
    );
    return new Set(snap.docs.map((d) => d.id));
  } catch {
    return new Set();
  }
}

async function resolveVideoIds(ids: Set<string>): Promise<VideoPost[]> {
  const results: VideoPost[] = [];
  for (const vid of ids) {
    const starter = STARTER_VIDEOS.find((v) => v.id === vid);
    if (starter) {
      results.push(starter);
      continue;
    }
    try {
      const snap = await getDoc(doc(db, 'videos', vid));
      if (snap.exists()) {
        const v = snap.data() as VideoPost;
        if (v.moderationStatus !== 'removed') results.push(v);
      }
    } catch {
      // Ignore private/deleted video
    }
  }
  return results;
}

export async function fetchUserLikedVideosList(
  uid: string,
): Promise<VideoPost[]> {
  return resolveVideoIds(await fetchUserLikedIds(uid));
}

export async function fetchUserBookmarkedVideosList(
  uid: string,
): Promise<VideoPost[]> {
  return resolveVideoIds(await fetchUserBookmarkedIds(uid));
}

export async function fetchUserRepostedVideosList(
  uid: string,
): Promise<VideoPost[]> {
  return resolveVideoIds(await fetchUserRepostIds(uid));
}

export async function toggleLikeVideo(
  video: VideoPost,
  currentUser: UserProfile,
  currentlyLiked: boolean,
): Promise<void> {
  const uid = currentUser.uid;
  const userLikeRef = doc(db, 'users', uid, 'likedVideos', video.id);
  const delta = currentlyLiked ? -1 : 1;

  try {
    if (video.isShowcase) {
      if (currentlyLiked) {
        await deleteDoc(userLikeRef);
      } else {
        await setDoc(userLikeRef, {
          userId: uid,
          videoId: video.id,
          createdAt: serverTimestamp(),
        });
      }
      return;
    }

    const batch = writeBatch(db);
    const videoRef = doc(db, 'videos', video.id);
    const userVideoRef = doc(db, 'users', video.authorId, 'videos', video.id);
    const videoLikeRef = doc(db, 'videos', video.id, 'likes', uid);
    const authorRef = doc(db, 'users', video.authorId);

    if (currentlyLiked) {
      batch.delete(userLikeRef);
      if (!video.authorIsPrivate) {
        batch.delete(videoLikeRef);
        batch.update(videoRef, {
          likesCount: increment(-1),
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(userVideoRef, {
        likesCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      batch.update(authorRef, {
        likesCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(userLikeRef, {
        userId: uid,
        videoId: video.id,
        createdAt: serverTimestamp(),
      });
      if (!video.authorIsPrivate) {
        batch.set(videoLikeRef, {
          userId: uid,
          videoId: video.id,
          createdAt: serverTimestamp(),
        });
        batch.update(videoRef, {
          likesCount: increment(1),
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(userVideoRef, {
        likesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      batch.update(authorRef, {
        likesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    if (delta > 0 && video.authorId !== uid) {
      await createNotification({
        recipientId: video.authorId,
        actor: currentUser,
        type: 'like',
        videoId: video.id,
        videoPosterUrl: video.posterUrl,
        text: 'liked your video',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `videos/${video.id}/likes`);
  }
}

export async function toggleBookmarkVideo(
  video: VideoPost,
  currentUser: UserProfile,
  currentlyBookmarked: boolean,
): Promise<void> {
  const uid = currentUser.uid;
  const userBookmarkRef = doc(db, 'users', uid, 'bookmarks', video.id);
  try {
    if (video.isShowcase) {
      if (currentlyBookmarked) {
        await deleteDoc(userBookmarkRef);
      } else {
        await setDoc(userBookmarkRef, {
          userId: uid,
          videoId: video.id,
          createdAt: serverTimestamp(),
        });
      }
      return;
    }

    const batch = writeBatch(db);
    const videoBookmarkRef = doc(db, 'videos', video.id, 'bookmarks', uid);
    const videoRef = doc(db, 'videos', video.id);
    const userVideoRef = doc(db, 'users', video.authorId, 'videos', video.id);

    if (currentlyBookmarked) {
      batch.delete(userBookmarkRef);
      if (!video.authorIsPrivate) {
        batch.delete(videoBookmarkRef);
        batch.update(videoRef, {
          bookmarksCount: increment(-1),
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(userVideoRef, {
        bookmarksCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(userBookmarkRef, {
        userId: uid,
        videoId: video.id,
        createdAt: serverTimestamp(),
      });
      if (!video.authorIsPrivate) {
        batch.set(videoBookmarkRef, {
          userId: uid,
          videoId: video.id,
          createdAt: serverTimestamp(),
        });
        batch.update(videoRef, {
          bookmarksCount: increment(1),
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(userVideoRef, {
        bookmarksCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `users/${uid}/bookmarks/${video.id}`,
    );
  }
}

export async function toggleRepostVideo(
  video: VideoPost,
  currentUser: UserProfile,
  currentlyReposted: boolean,
): Promise<void> {
  const uid = currentUser.uid;
  const userRepostRef = doc(db, 'users', uid, 'reposts', video.id);
  try {
    if (video.isShowcase) {
      if (currentlyReposted) {
        await deleteDoc(userRepostRef);
      } else {
        await setDoc(userRepostRef, {
          userId: uid,
          videoId: video.id,
          createdAt: serverTimestamp(),
        });
      }
      return;
    }

    const batch = writeBatch(db);
    const videoRepostRef = doc(db, 'videos', video.id, 'reposts', uid);
    const videoRef = doc(db, 'videos', video.id);
    const userVideoRef = doc(db, 'users', video.authorId, 'videos', video.id);

    if (currentlyReposted) {
      batch.delete(userRepostRef);
      if (!video.authorIsPrivate) {
        batch.delete(videoRepostRef);
        batch.update(videoRef, {
          repostsCount: increment(-1),
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(userVideoRef, {
        repostsCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(userRepostRef, {
        userId: uid,
        videoId: video.id,
        createdAt: serverTimestamp(),
      });
      if (!video.authorIsPrivate) {
        batch.set(videoRepostRef, {
          userId: uid,
          videoId: video.id,
          createdAt: serverTimestamp(),
        });
        batch.update(videoRef, {
          repostsCount: increment(1),
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(userVideoRef, {
        repostsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    if (!currentlyReposted && video.authorId !== uid) {
      await createNotification({
        recipientId: video.authorId,
        actor: currentUser,
        type: 'repost',
        videoId: video.id,
        videoPosterUrl: video.posterUrl,
        text: 'reposted your video',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `videos/${video.id}/reposts`);
  }
}

export async function incrementShareVideo(
  video: VideoPost,
  isSignedIn: boolean,
): Promise<void> {
  if (!isSignedIn || video.isShowcase) return;
  try {
    const batch = writeBatch(db);
    if (!video.authorIsPrivate) {
      batch.update(doc(db, 'videos', video.id), {
        sharesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'users', video.authorId, 'videos', video.id), {
      sharesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `videos/${video.id}`);
  }
}

export async function incrementVideoView(video: VideoPost): Promise<void> {
  if (!auth.currentUser || video.isShowcase) return;
  try {
    const batch = writeBatch(db);
    if (!video.authorIsPrivate) {
      batch.update(doc(db, 'videos', video.id), {
        viewsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'users', video.authorId, 'videos', video.id), {
      viewsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch {
    // Silent non-critical analytics increment
  }
}

export function subscribeToComments(
  video: VideoPost,
  onData: (comments: VideoComment[]) => void,
): Unsubscribe {
  const basePath = video.isShowcase
    ? `showcase/${video.id}/comments`
    : `videos/${video.id}/comments`;

  const q = video.isShowcase
    ? query(
        collection(db, basePath),
        where('videoId', '==', video.id),
        limit(60),
      )
    : query(
        collection(db, basePath),
        orderBy('createdAt', 'desc'),
        limit(60),
      );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as VideoComment)
        .sort((a, b) => {
          const aMs =
            a.createdAt &&
            typeof a.createdAt === 'object' &&
            'toMillis' in a.createdAt
              ? (a.createdAt as { toMillis: () => number }).toMillis()
              : 0;
          const bMs =
            b.createdAt &&
            typeof b.createdAt === 'object' &&
            'toMillis' in b.createdAt
              ? (b.createdAt as { toMillis: () => number }).toMillis()
              : 0;
          return bMs - aMs;
        });
      onData(items);
    },
    (error) => {
      if (error.message.includes('permission')) {
        handleFirestoreError(error, OperationType.LIST, basePath);
      }
    },
  );
}

export async function postComment(
  video: VideoPost,
  currentUser: UserProfile,
  rawText: string,
  replyMeta?: { parentCommentId?: string; replyToUsername?: string },
): Promise<void> {
  const now = Date.now();
  if (now - lastCommentMs < 2000) {
    throw new Error('Please wait a moment before posting another comment.');
  }
  const text = rawText.trim().slice(0, 300);
  if (!text) return;
  lastCommentMs = now;

  const mentions = Array.from(
    new Set(
      (text.match(/@[a-zA-Z0-9_.]{2,30}/g) || []).map((m) =>
        m.slice(1).toLowerCase(),
      ),
    ),
  ).slice(0, 5);

  const commentId = newId('cmt');
  const basePath = video.isShowcase
    ? `showcase/${video.id}/comments`
    : `videos/${video.id}/comments`;

  const payload: Record<string, unknown> = {
    id: commentId,
    videoId: video.id,
    authorId: currentUser.uid,
    authorUsername: currentUser.username.slice(0, 30),
    authorDisplayName: currentUser.displayName.slice(0, 50),
    authorPhotoURL: currentUser.photoURL.slice(0, 1000),
    authorIsVerified: Boolean(currentUser.isVerified),
    text,
    mentions,
    createdAt: serverTimestamp(),
  };

  if (replyMeta?.parentCommentId) {
    payload.parentCommentId = replyMeta.parentCommentId.slice(0, 128);
  }
  if (replyMeta?.replyToUsername) {
    payload.replyToUsername = replyMeta.replyToUsername.slice(0, 30);
  }

  try {
    if (video.isShowcase) {
      await setDoc(doc(db, basePath, commentId), payload);
      return;
    }

    const batch = writeBatch(db);
    batch.set(doc(db, basePath, commentId), payload);
    if (!video.authorIsPrivate) {
      batch.update(doc(db, 'videos', video.id), {
        commentsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'users', video.authorId, 'videos', video.id), {
      commentsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    if (video.authorId !== currentUser.uid) {
      await createNotification({
        recipientId: video.authorId,
        actor: currentUser,
        type: 'comment',
        videoId: video.id,
        videoPosterUrl: video.posterUrl,
        text: `commented: "${text.slice(0, 80)}"`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${basePath}/${commentId}`);
  }
}

export async function deleteComment(
  video: VideoPost,
  commentId: string,
): Promise<void> {
  const basePath = video.isShowcase
    ? `showcase/${video.id}/comments`
    : `videos/${video.id}/comments`;
  try {
    if (video.isShowcase) {
      await deleteDoc(doc(db, basePath, commentId));
      return;
    }
    const batch = writeBatch(db);
    batch.delete(doc(db, basePath, commentId));
    if (!video.authorIsPrivate) {
      batch.update(doc(db, 'videos', video.id), {
        commentsCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'users', video.authorId, 'videos', video.id), {
      commentsCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${basePath}/${commentId}`);
  }
}

export async function fetchFollowingEdges(uid: string): Promise<FollowEdge[]> {
  const path = `users/${uid}/following`;
  try {
    const snap = await getDocs(
      query(collection(db, path), orderBy('createdAt', 'desc'), limit(150)),
    );
    return snap.docs.map((d) => d.data() as FollowEdge);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchFollowerEdges(uid: string): Promise<FollowEdge[]> {
  const path = `users/${uid}/followers`;
  try {
    const snap = await getDocs(
      query(collection(db, path), orderBy('createdAt', 'desc'), limit(150)),
    );
    return snap.docs.map((d) => d.data() as FollowEdge);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchFollowRequests(uid: string): Promise<FollowEdge[]> {
  const path = `users/${uid}/followRequests`;
  try {
    const snap = await getDocs(
      query(collection(db, path), orderBy('createdAt', 'desc'), limit(50)),
    );
    return snap.docs.map((d) => d.data() as FollowEdge);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function checkFollowStatus(
  myUid: string,
  targetUid: string,
): Promise<'none' | 'following' | 'requested'> {
  try {
    const followingSnap = await getDoc(
      doc(db, 'users', myUid, 'following', targetUid),
    );
    if (followingSnap.exists()) return 'following';
    if (!targetUid.startsWith('creator_')) {
      const reqSnap = await getDoc(
        doc(db, 'users', targetUid, 'followRequests', myUid),
      );
      if (reqSnap.exists()) return 'requested';
    }
    return 'none';
  } catch {
    return 'none';
  }
}

export async function followOrRequestUser(
  targetUser: UserProfile,
  currentUser: UserProfile,
): Promise<'following' | 'requested'> {
  const myUid = currentUser.uid;
  const targetUid = targetUser.uid;

  try {
    if (targetUser.isShowcaseCreator) {
      const batch = writeBatch(db);
      batch.set(doc(db, 'users', myUid, 'following', targetUid), {
        userId: targetUid,
        username: targetUser.username.slice(0, 30),
        displayName: targetUser.displayName.slice(0, 50),
        photoURL: targetUser.photoURL.slice(0, 1000),
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', myUid), {
        followingCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return 'following';
    }

    if (targetUser.isPrivate) {
      await setDoc(doc(db, 'users', targetUid, 'followRequests', myUid), {
        userId: myUid,
        username: currentUser.username.slice(0, 30),
        displayName: currentUser.displayName.slice(0, 50),
        photoURL: currentUser.photoURL.slice(0, 1000),
        createdAt: serverTimestamp(),
      });
      await createNotification({
        recipientId: targetUid,
        actor: currentUser,
        type: 'follow_request',
        videoId: '',
        videoPosterUrl: '',
        text: 'requested to follow you',
      });
      return 'requested';
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'users', targetUid, 'followers', myUid), {
      userId: myUid,
      username: currentUser.username.slice(0, 30),
      displayName: currentUser.displayName.slice(0, 50),
      photoURL: currentUser.photoURL.slice(0, 1000),
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', myUid, 'following', targetUid), {
      userId: targetUid,
      username: targetUser.username.slice(0, 30),
      displayName: targetUser.displayName.slice(0, 50),
      photoURL: targetUser.photoURL.slice(0, 1000),
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', targetUid), {
      followersCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', myUid), {
      followingCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    await createNotification({
      recipientId: targetUid,
      actor: currentUser,
      type: 'follow',
      videoId: '',
      videoPosterUrl: '',
      text: 'started following you',
    });
    return 'following';
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `users/${targetUid}/followers/${myUid}`,
    );
  }
}

export async function unfollowOrCancelRequest(
  targetUid: string,
  currentUser: UserProfile,
  status: 'following' | 'requested',
): Promise<void> {
  const myUid = currentUser.uid;
  try {
    if (status === 'requested') {
      await deleteDoc(doc(db, 'users', targetUid, 'followRequests', myUid));
      return;
    }

    if (targetUid.startsWith('creator_')) {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'users', myUid, 'following', targetUid));
      batch.update(doc(db, 'users', myUid), {
        followingCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return;
    }

    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', targetUid, 'followers', myUid));
    batch.delete(doc(db, 'users', myUid, 'following', targetUid));
    batch.update(doc(db, 'users', targetUid), {
      followersCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', myUid), {
      followingCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `users/${targetUid}/followers/${myUid}`,
    );
  }
}

export async function acceptFollowRequest(
  requester: FollowEdge,
  currentUser: UserProfile,
): Promise<void> {
  const myUid = currentUser.uid;
  const reqUid = requester.userId;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', myUid, 'followers', reqUid), {
      userId: reqUid,
      username: requester.username.slice(0, 30),
      displayName: requester.displayName.slice(0, 50),
      photoURL: requester.photoURL.slice(0, 1000),
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', reqUid, 'following', myUid), {
      userId: myUid,
      username: currentUser.username.slice(0, 30),
      displayName: currentUser.displayName.slice(0, 50),
      photoURL: currentUser.photoURL.slice(0, 1000),
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', myUid), {
      followersCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', reqUid), {
      followingCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    batch.delete(doc(db, 'users', myUid, 'followRequests', reqUid));
    await batch.commit();

    await createNotification({
      recipientId: reqUid,
      actor: currentUser,
      type: 'follow',
      videoId: '',
      videoPosterUrl: '',
      text: 'accepted your follow request',
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `users/${myUid}/followRequests/${reqUid}`,
    );
  }
}

export async function declineFollowRequest(
  requesterUid: string,
  myUid: string,
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', myUid, 'followRequests', requesterUid));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `users/${myUid}/followRequests/${requesterUid}`,
    );
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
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
  },
): Promise<void> {
  const cleanUsername = sanitizeUsername(updates.username, uid).slice(0, 30);
  const cleanDisplayName =
    updates.displayName.trim().slice(0, 50) || 'TIKEO Creator';
  const cleanBio = updates.bio.trim().slice(0, 160);
  const cleanPhoto = updates.photoURL.trim().slice(0, 1000);
  const cleanCover = (updates.coverPhotoURL || '').trim().slice(0, 1000);
  const cleanGender = (updates.gender || '').trim().slice(0, 32);
  const cleanBirthday = (updates.birthday || '').trim().slice(0, 20);
  const cleanWebsite = (updates.websiteUrl || '').trim().slice(0, 300);
  const cleanSocial: SocialLinks = {
    instagram: (updates.socialLinks?.instagram || '').trim().slice(0, 80),
    youtube: (updates.socialLinks?.youtube || '').trim().slice(0, 100),
    x: (updates.socialLinks?.x || '').trim().slice(0, 80),
  };

  try {
    await updateDoc(doc(db, 'users', uid), {
      username: cleanUsername,
      displayName: cleanDisplayName,
      bio: cleanBio,
      photoURL: cleanPhoto,
      coverPhotoURL: cleanCover,
      gender: cleanGender,
      birthday: cleanBirthday,
      websiteUrl: cleanWebsite,
      socialLinks: cleanSocial,
      isPrivate: updates.isPrivate,
      updatedAt: serverTimestamp(),
    });

    const userVideosSnap = await getDocs(
      query(collection(db, 'users', uid, 'videos'), limit(30)),
    );
    if (!userVideosSnap.empty) {
      const batch = writeBatch(db);
      for (const vDoc of userVideosSnap.docs) {
        const vData = vDoc.data() as VideoPost;
        batch.update(vDoc.ref, {
          authorUsername: cleanUsername,
          authorDisplayName: cleanDisplayName,
          authorPhotoURL: cleanPhoto,
          authorIsPrivate: updates.isPrivate,
          updatedAt: serverTimestamp(),
        });
        const pubRef = doc(db, 'videos', vData.id);
        const pubSnap = await getDoc(pubRef);
        if (pubSnap.exists()) {
          batch.update(pubRef, {
            authorUsername: cleanUsername,
            authorDisplayName: cleanDisplayName,
            authorPhotoURL: cleanPhoto,
            authorIsPrivate: updates.isPrivate,
            updatedAt: serverTimestamp(),
          });
        } else if (!updates.isPrivate) {
          batch.set(pubRef, {
            ...vData,
            authorUsername: cleanUsername,
            authorDisplayName: cleanDisplayName,
            authorPhotoURL: cleanPhoto,
            authorIsPrivate: false,
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateUserSettings(
  uid: string,
  settings: Partial<{
    isPrivate: boolean;
    language: AppLanguage;
    theme: ThemeMode;
    dailyScreenTimeLimitMin: number;
    isDeactivated: boolean;
    restrictedMode: boolean;
    commentFilterKeywords: string[];
    allowDuet: boolean;
    allowStitch: boolean;
    allowDownloads: boolean;
    commentControl: AudienceControl;
    mentionControl: AudienceControl;
    preferredContentTags: string[];
    autoplay: boolean;
    loopVideos: boolean;
    dataSaver: boolean;
    highContrast: boolean;
    reducedMotion: boolean;
    captionsEnabled: boolean;
    pushNotificationsEnabled: boolean;
    twoFactorEnabled: boolean;
    familySafePinHash: string;
    liveAllowGifts: boolean;
    notifyLikes: boolean;
    notifyComments: boolean;
    notifyFollows: boolean;
    notifyMessages: boolean;
  }>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...settings,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function uploadFileToStorage(
  file: Blob | File,
  storagePath: string,
  onProgress?: (pct: number) => void,
): Promise<string> {
  const storageRef = ref(storage, storagePath);
  const task = uploadBytesResumable(storageRef, file);

  return new Promise((resolve, reject) => {
    task.on(
      'state_changed',
      (snapshot) => {
        if (onProgress && snapshot.totalBytes > 0) {
          onProgress(
            Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100),
          );
        }
      },
      (err) => {
        reject(err);
      },
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      },
    );
  });
}

export async function createVideoPost(params: {
  author: UserProfile;
  videoUrl: string;
  posterUrl: string;
  caption: string;
  soundName: string;
  soundId?: string;
  hashtags: string[];
  taggedUserIds?: string[];
  taggedUsernames?: string[];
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
}): Promise<VideoPost> {
  const now = Date.now();
  if (now - lastPostMs < 4000) {
    throw new Error('Please wait a few seconds before publishing again.');
  }
  lastPostMs = now;

  const videoId = newId('vid');
  const { author } = params;
  const payload: Record<string, unknown> = {
    id: videoId,
    authorId: author.uid,
    authorUsername: author.username.slice(0, 30),
    authorDisplayName: author.displayName.slice(0, 50),
    authorPhotoURL: author.photoURL.slice(0, 1000),
    authorIsPrivate: author.isPrivate,
    authorIsVerified: Boolean(author.isVerified),
    videoUrl: params.videoUrl.slice(0, 1500),
    posterUrl: params.posterUrl.slice(0, 1500),
    caption: params.caption.trim().slice(0, 300),
    soundName:
      params.soundName.trim().slice(0, 80) ||
      `Original Sound — ${author.displayName}`.slice(0, 80),
    hashtags: params.hashtags.slice(0, 10).map((t) => t.slice(0, 40)),
    likesCount: 0,
    commentsCount: 0,
    bookmarksCount: 0,
    sharesCount: 0,
    repostsCount: 0,
    viewsCount: 0,
    durationSec: Math.max(1, Math.round(params.durationSec)),
    filterPreset: params.filterPreset || 'none',
    playbackSpeed: params.playbackSpeed || 1,
    trimStartSec: Math.max(0, params.trimStartSec || 0),
    trimEndSec: Math.max(1, params.trimEndSec || params.durationSec),
    isAgeRestricted: Boolean(params.isAgeRestricted),
    moderationStatus: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.soundId) payload.soundId = params.soundId.slice(0, 128);
  if (params.taggedUserIds?.length) {
    payload.taggedUserIds = params.taggedUserIds.slice(0, 10);
  }
  if (params.taggedUsernames?.length) {
    payload.taggedUsernames = params.taggedUsernames
      .slice(0, 10)
      .map((u) => u.slice(0, 30));
  }
  if (params.editorEffects) {
    payload.editorEffects = params.editorEffects;
  }
  if (params.overlays?.length) {
    payload.overlays = params.overlays.slice(0, 20);
  }
  if (params.timedCaptions?.length) {
    payload.timedCaptions = params.timedCaptions.slice(0, 40);
  }
  if (params.duetFromVideoId) {
    payload.duetFromVideoId = params.duetFromVideoId.slice(0, 128);
    payload.duetFromUsername = (params.duetFromUsername || '').slice(0, 30);
    payload.duetVideoUrl = (params.duetVideoUrl || '').slice(0, 1500);
  }
  if (params.stitchFromVideoId) {
    payload.stitchFromVideoId = params.stitchFromVideoId.slice(0, 128);
    payload.stitchFromUsername = (params.stitchFromUsername || '').slice(0, 30);
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', author.uid, 'videos', videoId), payload);
    if (!author.isPrivate) {
      batch.set(doc(db, 'videos', videoId), payload);
    }
    await batch.commit();

    if (params.taggedUserIds?.length) {
      for (const taggedUid of params.taggedUserIds.slice(0, 5)) {
        if (taggedUid && taggedUid !== author.uid) {
          void createNotification({
            recipientId: taggedUid,
            actor: author,
            type: 'mention',
            videoId,
            videoPosterUrl: params.posterUrl,
            text: 'tagged you in a video',
          }).catch(() => undefined);
        }
      }
    }

    return {
      ...(payload as unknown as VideoPost),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `videos/${videoId}`);
  }
}

export async function updateOwnVideoDetails(
  video: VideoPost,
  uid: string,
  updates: { caption: string; soundName: string; isAgeRestricted?: boolean },
): Promise<void> {
  if (video.authorId !== uid || video.isShowcase) return;
  const caption = updates.caption.trim().slice(0, 300);
  const soundName = updates.soundName.trim().slice(0, 80) || video.soundName;
  const hashtags = Array.from(
    new Set(
      (caption.match(/#[a-zA-Z0-9_]{1,35}/g) || []).map((t) =>
        t.slice(1).toLowerCase(),
      ),
    ),
  ).slice(0, 10);

  const patch = {
    caption,
    soundName,
    hashtags,
    isAgeRestricted: Boolean(updates.isAgeRestricted),
    updatedAt: serverTimestamp(),
  };
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid, 'videos', video.id), patch);
  const pubSnap = await getDoc(doc(db, 'videos', video.id));
  if (pubSnap.exists()) {
    batch.update(doc(db, 'videos', video.id), patch);
  }
  await batch.commit();
}

export async function deleteVideoPost(
  video: VideoPost,
  uid: string,
): Promise<void> {
  if (video.authorId !== uid || video.isShowcase) return;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'videos', video.id));
    const pubSnap = await getDoc(doc(db, 'videos', video.id));
    if (pubSnap.exists()) {
      batch.delete(doc(db, 'videos', video.id));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `videos/${video.id}`);
  }
}

export async function searchUsersAndVideos(searchTerm: string): Promise<{
  users: UserProfile[];
  videos: VideoPost[];
}> {
  const qLower = searchTerm.trim().toLowerCase();
  try {
    const [usersSnap, videosSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'users'),
          where('followersCount', '>=', 0),
          limit(40),
        ),
      ),
      getDocs(
        query(
          collection(db, 'videos'),
          where('authorIsPrivate', '==', false),
          limit(40),
        ),
      ),
    ]);

    const realUsers = usersSnap.docs
      .map((d) => d.data() as UserProfile)
      .filter((u) => !u.isSuspended && !u.isDeactivated);
    const allUsers = [...realUsers, ...STARTER_CREATORS];
    const uniqueUsers = Array.from(
      new Map(allUsers.map((u) => [u.uid, u])).values(),
    );

    const realVideos = videosSnap.docs
      .map((d) => d.data() as VideoPost)
      .filter((v) => v.moderationStatus !== 'removed');
    const allVideos = [...realVideos, ...STARTER_VIDEOS];

    if (!qLower) {
      return {
        users: uniqueUsers.slice(0, 15),
        videos: allVideos.slice(0, 18),
      };
    }

    const cleanTag = qLower.startsWith('#') ? qLower.slice(1) : qLower;
    const filteredUsers = uniqueUsers.filter(
      (u) =>
        u.username.toLowerCase().includes(qLower) ||
        u.displayName.toLowerCase().includes(qLower) ||
        u.bio.toLowerCase().includes(qLower),
    );
    const filteredVideos = allVideos.filter(
      (v) =>
        v.caption.toLowerCase().includes(qLower) ||
        v.authorUsername.toLowerCase().includes(qLower) ||
        v.authorDisplayName.toLowerCase().includes(qLower) ||
        v.soundName.toLowerCase().includes(qLower) ||
        v.hashtags.some((h) => h.toLowerCase().includes(cleanTag)),
    );

    return { users: filteredUsers, videos: filteredVideos };
  } catch (error) {
    if (error instanceof Error && error.message.includes('permission')) {
      handleFirestoreError(error, OperationType.LIST, 'users');
    }
    return {
      users: STARTER_CREATORS.filter(
        (u) =>
          !qLower ||
          u.username.includes(qLower) ||
          u.displayName.toLowerCase().includes(qLower),
      ),
      videos: STARTER_VIDEOS.filter(
        (v) =>
          !qLower ||
          v.caption.toLowerCase().includes(qLower) ||
          v.hashtags.some((h) => h.includes(qLower)),
      ),
    };
  }
}

export async function createNotification(params: {
  recipientId: string;
  actor: UserProfile;
  type: NotificationType;
  videoId: string;
  videoPosterUrl: string;
  text: string;
}): Promise<void> {
  if (
    params.recipientId === params.actor.uid ||
    params.recipientId.startsWith('creator_')
  ) {
    return;
  }
  const notifId = newId('ntf');
  try {
    await setDoc(doc(db, 'notifications', notifId), {
      recipientId: params.recipientId,
      actorId: params.actor.uid,
      actorUsername: params.actor.username.slice(0, 30),
      actorDisplayName: params.actor.displayName.slice(0, 50),
      actorPhotoURL: params.actor.photoURL.slice(0, 1000),
      type: params.type,
      videoId: params.videoId.slice(0, 128),
      videoPosterUrl: params.videoPosterUrl.slice(0, 1500),
      text: params.text.slice(0, 200),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${notifId}`);
  }
}

export function subscribeToNotifications(
  uid: string,
  onData: (items: NotificationItem[]) => void,
): Unsubscribe {
  const path = 'notifications';
  const q = query(
    collection(db, path),
    where('recipientId', '==', uid),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<NotificationItem, 'id'>),
        }))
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
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function markNotificationsAsRead(
  items: NotificationItem[],
): Promise<void> {
  const unread = items.filter((n) => !n.read).slice(0, 20);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    unread.forEach((item) => {
      batch.update(doc(db, 'notifications', item.id), { read: true });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function getOrCreateConversation(
  currentUser: UserProfile,
  targetUser: UserProfile,
): Promise<Conversation> {
  const convId = buildConversationId(currentUser.uid, targetUser.uid);
  const convRef = doc(db, 'conversations', convId);

  try {
    const snap = await getDoc(convRef);
    if (snap.exists()) {
      return snap.data() as Conversation;
    }

    const sorted = [currentUser, targetUser].sort((a, b) =>
      a.uid.localeCompare(b.uid),
    );
    const [p1, p2] = sorted;
    const payload = {
      id: convId,
      participants: [p1.uid, p2.uid],
      p1Id: p1.uid,
      p1Name: p1.displayName.slice(0, 50),
      p1Username: p1.username.slice(0, 30),
      p1Photo: p1.photoURL.slice(0, 1000),
      p2Id: p2.uid,
      p2Name: p2.displayName.slice(0, 50),
      p2Username: p2.username.slice(0, 30),
      p2Photo: p2.photoURL.slice(0, 1000),
      lastMessage: '',
      lastSenderId: currentUser.uid,
      updatedAt: serverTimestamp(),
    };
    await setDoc(convRef, payload);
    return { ...payload, updatedAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${convId}`);
  }
}

export function subscribeToConversations(
  uid: string,
  onData: (conversations: Conversation[]) => void,
): Unsubscribe {
  const path = 'conversations';
  const q = query(
    collection(db, path),
    where('participants', 'array-contains', uid),
    limit(30),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as Conversation)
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
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeToMessages(
  conversationId: string,
  onData: (messages: DirectMessage[]) => void,
): Unsubscribe {
  const path = `conversations/${conversationId}/messages`;
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'asc'),
    limit(80),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DirectMessage, 'id'>),
        })),
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function sendDirectMessage(
  conversation: Conversation,
  sender: UserProfile,
  rawText: string,
  audioMeta?: { audioUrl?: string; audioDurationSec?: number },
): Promise<void> {
  const cleanText = rawText.trim().slice(0, 1000);
  const text = cleanText || (audioMeta?.audioUrl ? 'Voice message' : '');
  if (!text) return;

  const msgId = newId('msg');
  const recipientId =
    conversation.p1Id === sender.uid ? conversation.p2Id : conversation.p1Id;

  const msgPayload: Record<string, unknown> = {
    senderId: sender.uid,
    text,
    createdAt: serverTimestamp(),
  };
  if (audioMeta?.audioUrl) {
    msgPayload.audioUrl = audioMeta.audioUrl.slice(0, 1500);
    msgPayload.audioDurationSec = Math.max(
      1,
      Math.round(audioMeta.audioDurationSec || 1),
    );
  }

  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'conversations', conversation.id, 'messages', msgId),
      msgPayload,
    );
    batch.update(doc(db, 'conversations', conversation.id), {
      lastMessage: text.slice(0, 300),
      lastSenderId: sender.uid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    await createNotification({
      recipientId,
      actor: sender,
      type: 'message',
      videoId: '',
      videoPosterUrl: '',
      text: text.slice(0, 120),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `conversations/${conversation.id}/messages/${msgId}`,
    );
  }
}

export async function exportUserPersonalData(uid: string): Promise<string> {
  const [
    profileSnap,
    privateSnap,
    videosSnap,
    likesSnap,
    bookmarksSnap,
    followingSnap,
    followersSnap,
    txSnap,
  ] = await Promise.all([
    getDoc(doc(db, 'users', uid)),
    getDoc(doc(db, 'users', uid, 'private', 'info')).catch(() => null),
    getDocs(query(collection(db, 'users', uid, 'videos'), limit(100))),
    getDocs(query(collection(db, 'users', uid, 'likedVideos'), limit(100))),
    getDocs(query(collection(db, 'users', uid, 'bookmarks'), limit(100))),
    getDocs(query(collection(db, 'users', uid, 'following'), limit(100))),
    getDocs(query(collection(db, 'users', uid, 'followers'), limit(100))),
    getDocs(
      query(collection(db, 'transactions'), where('uid', '==', uid), limit(100)),
    ).catch(() => null),
  ]);

  const exportObj = {
    exportedAt: new Date().toISOString(),
    platform: 'TIKEO',
    profile: profileSnap.exists() ? profileSnap.data() : null,
    privateInfo: privateSnap?.exists() ? privateSnap.data() : null,
    videos: videosSnap.docs.map((d) => d.data()),
    likedVideoIds: likesSnap.docs.map((d) => d.id),
    savedVideoIds: bookmarksSnap.docs.map((d) => d.id),
    following: followingSnap.docs.map((d) => d.data()),
    followers: followersSnap.docs.map((d) => d.data()),
    transactions: txSnap ? txSnap.docs.map((d) => d.data()) : [],
  };

  return JSON.stringify(exportObj, null, 2);
}

export async function deleteAccountCompletely(uid: string): Promise<void> {
  const userVids = await getDocs(
    query(collection(db, 'users', uid, 'videos'), limit(50)),
  );
  const batch = writeBatch(db);
  for (const v of userVids.docs) {
    batch.delete(v.ref);
    batch.delete(doc(db, 'videos', v.id));
  }
  batch.delete(doc(db, 'users', uid, 'private', 'info'));
  batch.delete(doc(db, 'users', uid));
  await batch.commit();

  if (auth.currentUser && auth.currentUser.uid === uid) {
    await deleteUser(auth.currentUser);
  }
}
