import type { SavedDeviceAccount, UserProfile } from '../types/tikeo';
import type { User } from 'firebase/auth';

const STORAGE_KEY = 'tikeo_saved_accounts_v1';

function detectPrimaryProvider(
  fbUser: User,
): SavedDeviceAccount['primaryProvider'] {
  const ids = fbUser.providerData.map((p) => p.providerId);
  if (ids.includes('google.com')) return 'google.com';
  if (ids.includes('facebook.com')) return 'facebook.com';
  if (ids.includes('phone') || fbUser.phoneNumber) return 'phone';
  return 'password';
}

export function getRememberedAccounts(): SavedDeviceAccount[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedDeviceAccount =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as SavedDeviceAccount).uid === 'string' &&
          typeof (item as SavedDeviceAccount).username === 'string',
      )
      .sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0))
      .slice(0, 8);
  } catch {
    return [];
  }
}

export function saveRememberedAccount(
  profile: UserProfile,
  fbUser: User,
): SavedDeviceAccount[] {
  const existing = getRememberedAccounts().filter((a) => a.uid !== profile.uid);
  const entry: SavedDeviceAccount = {
    uid: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    photoURL: profile.photoURL,
    email: fbUser.email || undefined,
    phoneNumber: fbUser.phoneNumber || undefined,
    primaryProvider: detectPrimaryProvider(fbUser),
    lastUsedAt: Date.now(),
  };
  const next = [entry, ...existing].slice(0, 8);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function removeRememberedAccount(uid: string): SavedDeviceAccount[] {
  const next = getRememberedAccounts().filter((a) => a.uid !== uid);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage error
  }
  return next;
}

export function buildDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'TIKEO Web';
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'Android Mobile Browser';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS Mobile Browser';
  if (/Mac/i.test(ua)) return 'macOS Desktop';
  if (/Windows/i.test(ua)) return 'Windows Desktop';
  if (/Linux/i.test(ua)) return 'Linux Desktop';
  return 'Web Browser';
}
