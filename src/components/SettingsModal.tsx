import { useEffect, useState } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import {
  Accessibility,
  Ban,
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  Download,
  FileText,
  Globe,
  HelpCircle,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  MessageSquare,
  Moon,
  Play,
  Radio,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Users,
  UserX,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  AudienceControl,
  FollowEdge,
  LoginHistoryEntry,
  SupportTicket,
  ThemeMode,
  UserProfile,
} from '../types/tikeo';
import { auth } from '../lib/firebase';
import { formatTimeAgo } from '../lib/formatters';
import { LANGUAGE_OPTIONS } from '../lib/i18n';
import { requestPushNotificationPermission } from '../lib/pushNotifications';
import {
  clearRecaptcha,
  confirmPhoneLinkOtp,
  deleteAccountCompletely,
  exportUserPersonalData,
  fetchLoginHistory,
  linkEmailPasswordProvider,
  linkFacebookProvider,
  linkGoogleProvider,
  resendVerificationEmail,
  sendPhoneLinkOtp,
  updateUserSettings,
} from '../lib/tikeoService';
import {
  fetchBlockedUsers,
  fetchMutedUsers,
  fetchMySupportTickets,
  submitSupportTicket,
  unblockUserAccount,
  unmuteUserAccount,
} from '../lib/platformService';

const CONTENT_TOPIC_TAGS = [
  'Dance',
  'Comedy',
  'Music',
  'Cooking',
  'Tech',
  'Sports',
  'Travel',
  'Fashion',
  'Gaming',
] as const;

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const buf = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return btoa(input);
}

export function SettingsModal({
  open,
  onClose,
  currentUser,
  onUserUpdated,
  onSignOut,
  todayMinutes,
  onOpenAccountSwitcher,
  onOpenWallet,
  onOpenCreatorStudio,
}: {
  open: boolean;
  onClose: () => void;
  currentUser: UserProfile | null;
  onUserUpdated: (updated: UserProfile) => void;
  onSignOut: () => Promise<void>;
  todayMinutes: number;
  onOpenAccountSwitcher?: () => void;
  onOpenWallet?: () => void;
  onOpenCreatorStudio?: () => void;
}) {
  const [section, setSection] = useState<
    'account' | 'privacy' | 'playback' | 'wellbeing'
  >('account');
  const [blocked, setBlocked] = useState<FollowEdge[]>([]);
  const [muted, setMuted] = useState<FollowEdge[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loginHistory, setLoginHistory] = useState<LoginHistoryEntry[]>([]);

  // Provider linking states
  const [linkedProviderIds, setLinkedProviderIds] = useState<string[]>([]);
  const [linkingBusy, setLinkingBusy] = useState(false);
  const [showEmailLinkForm, setShowEmailLinkForm] = useState(false);
  const [linkEmail, setLinkEmail] = useState('');
  const [linkPassword, setLinkPassword] = useState('');
  const [showPhoneLinkForm, setShowPhoneLinkForm] = useState(false);
  const [linkPhone, setLinkPhone] = useState('');
  const [linkOtpCode, setLinkOtpCode] = useState('');
  const [phoneLinkConfirm, setPhoneLinkConfirm] =
    useState<ConfirmationResult | null>(null);

  // Family Safe PIN state
  const [familyPinInput, setFamilyPinInput] = useState('');

  // Privacy / Safety / Support state
  const [newKeyword, setNewKeyword] = useState('');
  const [ticketCat, setTicketCat] = useState('Bug / Playback');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [legalOpen, setLegalOpen] = useState<'privacy' | 'terms' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const syncLinkedProviders = () => {
    setLinkedProviderIds(
      (auth.currentUser?.providerData || []).map((p) => p.providerId),
    );
  };

  useEffect(() => {
    if (!open || !currentUser) return;
    setNotice(null);
    setError(null);
    setConfirmDelete(false);
    setShowEmailLinkForm(false);
    setShowPhoneLinkForm(false);
    setPhoneLinkConfirm(null);
    setLinkOtpCode('');
    setFamilyPinInput('');
    syncLinkedProviders();

    void Promise.all([
      fetchBlockedUsers(currentUser.uid),
      fetchMutedUsers(currentUser.uid),
      fetchMySupportTickets(currentUser.uid),
      fetchLoginHistory(currentUser.uid),
    ]).then(([b, m, t, h]) => {
      setBlocked(b);
      setMuted(m);
      setTickets(t);
      setLoginHistory(h);
    });

    return () => {
      clearRecaptcha();
    };
  }, [open, currentUser?.uid]);

  if (!open || !currentUser) return null;

  const patchSetting = async (
    patch: Parameters<typeof updateUserSettings>[1],
  ) => {
    setError(null);
    try {
      await updateUserSettings(currentUser.uid, patch);
      onUserUpdated({ ...currentUser, ...patch });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save setting.');
    }
  };

  const handleLinkGoogle = async () => {
    setLinkingBusy(true);
    setError(null);
    try {
      await linkGoogleProvider();
      syncLinkedProviders();
      setNotice('Google account linked to this TIKEO profile.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not link Google.');
    } finally {
      setLinkingBusy(false);
    }
  };

  const handleLinkFacebook = async () => {
    setLinkingBusy(true);
    setError(null);
    try {
      await linkFacebookProvider();
      syncLinkedProviders();
      setNotice('Facebook account linked to this TIKEO profile.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not link Facebook.',
      );
    } finally {
      setLinkingBusy(false);
    }
  };

  const handleLinkEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkEmail.trim() || linkPassword.length < 6) {
      setError('Enter a valid email and password (6+ chars).');
      return;
    }
    setLinkingBusy(true);
    setError(null);
    try {
      await linkEmailPasswordProvider(linkEmail, linkPassword);
      syncLinkedProviders();
      setShowEmailLinkForm(false);
      setLinkEmail('');
      setLinkPassword('');
      setNotice('Email & password linked to this TIKEO profile.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not link email login.',
      );
    } finally {
      setLinkingBusy(false);
    }
  };

  const handleSendLinkPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = linkPhone.trim();
    if (!cleaned.startsWith('+') || cleaned.length < 8) {
      setError('Enter phone in E.164 format (e.g. +14155550100).');
      return;
    }
    setLinkingBusy(true);
    setError(null);
    try {
      const conf = await sendPhoneLinkOtp(cleaned, 'tikeo-link-recaptcha');
      setPhoneLinkConfirm(conf);
      setNotice(`Verification SMS sent to ${cleaned}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not send phone OTP.',
      );
    } finally {
      setLinkingBusy(false);
    }
  };

  const handleConfirmLinkPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneLinkConfirm || linkOtpCode.trim().length < 4) return;
    setLinkingBusy(true);
    setError(null);
    try {
      await confirmPhoneLinkOtp(phoneLinkConfirm, linkOtpCode);
      syncLinkedProviders();
      setShowPhoneLinkForm(false);
      setPhoneLinkConfirm(null);
      setLinkPhone('');
      setLinkOtpCode('');
      setNotice('Phone number linked to this TIKEO profile.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Invalid verification code.',
      );
    } finally {
      setLinkingBusy(false);
    }
  };

  const handleSaveFamilyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = familyPinInput.replace(/\D/g, '');
    if (digits.length !== 4) {
      setError('Family Safety PIN must be exactly 4 digits.');
      return;
    }
    const hash = await sha256Hex(`${currentUser.uid}:${digits}`);
    await patchSetting({ familySafePinHash: hash, restrictedMode: true });
    setFamilyPinInput('');
    setNotice('Family Safety PIN enabled and Age-Safe Mode turned on.');
  };

  const handleTogglePushNotifications = async () => {
    const currentlyEnabled = Boolean(currentUser.pushNotificationsEnabled);
    if (currentlyEnabled) {
      await patchSetting({ pushNotificationsEnabled: false });
      setNotice('Browser push notifications disabled.');
      return;
    }
    const perm = await requestPushNotificationPermission();
    if (perm === 'granted') {
      await patchSetting({ pushNotificationsEnabled: true });
      setNotice('Browser push notifications enabled.');
    } else if (perm === 'unsupported') {
      setError('Browser notifications are not supported in this browser.');
    } else {
      setError(
        'Notification permission denied in browser settings. Enable it and try again.',
      );
    }
  };

  const handleToggleContentTag = async (tag: string) => {
    const current = currentUser.preferredContentTags || [];
    const next = current.includes(tag)
      ? current.filter((t) => t !== tag)
      : [...current, tag];
    await patchSetting({ preferredContentTags: next });
  };

  const handleDownloadData = async () => {
    setNotice('Preparing personal data export...');
    try {
      const json = await exportUserPersonalData(currentUser.uid);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tikeo_data_${currentUser.username}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setNotice('Personal data JSON downloaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Data export failed.');
    }
  };

  const handleDeactivate = async () => {
    await patchSetting({ isDeactivated: true });
    onClose();
    await onSignOut();
  };

  const handleDeleteAccount = async () => {
    try {
      await deleteAccountCompletely(currentUser.uid);
      onClose();
      await onSignOut();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Please sign out and sign back in recently before deleting your account.',
      );
    }
  };

  const handleAddKeyword = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newKeyword.trim().toLowerCase();
    if (!clean) return;
    const currentList = currentUser.commentFilterKeywords || [];
    if (currentList.includes(clean) || currentList.length >= 25) return;
    const nextList = [...currentList, clean];
    setNewKeyword('');
    await patchSetting({ commentFilterKeywords: nextList });
  };

  const handleRemoveKeyword = async (kw: string) => {
    const nextList = (currentUser.commentFilterKeywords || []).filter(
      (k) => k !== kw,
    );
    await patchSetting({ commentFilterKeywords: nextList });
  };

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await submitSupportTicket({
        user: currentUser,
        category: ticketCat,
        subject: ticketSubject,
        message: ticketMessage,
      });
      setTicketSubject('');
      setTicketMessage('');
      setNotice('Support ticket submitted. Thank you!');
      const updated = await fetchMySupportTickets(currentUser.uid);
      setTickets(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send report.');
    }
  };

  const renderToggle = (
    checked: boolean,
    onToggle: () => void,
    label: string,
    desc?: string,
  ) => (
    <div className="p-3.5 rounded-2xl bg-black border border-white/10 flex items-center justify-between gap-4">
      <div>
        <p className="text-sm font-semibold text-white">{label}</p>
        {desc && <p className="text-xs text-zinc-400 mt-0.5">{desc}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
          checked ? 'bg-[#FE2C55]' : 'bg-zinc-700'
        }`}
      >
        <span
          className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );

  const renderAudienceSelector = (
    label: string,
    value: AudienceControl,
    onChange: (next: AudienceControl) => void,
  ) => (
    <div className="p-3.5 rounded-2xl bg-black border border-white/10 space-y-2.5">
      <p className="text-sm font-semibold text-white">{label}</p>
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            ['everyone', 'Everyone'],
            ['followers', 'Followers'],
            ['none', 'No one'],
          ] as const
        ).map(([opt, text]) => (
          <button
            key={opt}
            type="button"
            onClick={() => onChange(opt)}
            className={`min-h-[38px] rounded-xl text-xs font-semibold border ${
              value === opt
                ? 'bg-[#FE2C55] border-[#FE2C55] text-white'
                : 'bg-zinc-900 border-white/10 text-zinc-300'
            }`}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Settings and privacy"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl h-[90dvh] sm:h-[700px] bg-[#121216] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">
            Settings & Privacy
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-zinc-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-4 border-b border-white/10 text-[11px] sm:text-xs font-semibold">
          {(
            [
              ['account', 'Account & Security'],
              ['privacy', 'Privacy & Safety'],
              ['playback', 'Playback & Alerts'],
              ['wellbeing', 'Wellbeing & Legal'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`min-h-[44px] px-1 relative truncate ${
                section === id ? 'text-white' : 'text-zinc-500'
              }`}
            >
              {label}
              {section === id && (
                <span className="absolute bottom-0 left-3 right-3 h-0.5 bg-[#FE2C55] rounded-full" />
              )}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {notice && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
              {notice}
            </div>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-[#FE2C55]/10 border border-[#FE2C55]/30 text-xs text-[#FE2C55]">
              {error}
            </div>
          )}

          {section === 'account' && (
            <div className="space-y-4">
              {/* Quick Shortcuts */}
              <div className="grid grid-cols-3 gap-2">
                {onOpenAccountSwitcher && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAccountSwitcher();
                    }}
                    className="min-h-[44px] px-2.5 rounded-xl bg-black border border-white/10 text-xs font-semibold text-white flex items-center justify-center gap-1.5 hover:border-white/25"
                  >
                    <Users className="w-3.5 h-3.5 text-[#25F4EE]" />
                    <span>Switch Account</span>
                  </button>
                )}
                {onOpenWallet && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenWallet();
                    }}
                    className="min-h-[44px] px-2.5 rounded-xl bg-black border border-white/10 text-xs font-semibold text-white flex items-center justify-center gap-1.5 hover:border-white/25"
                  >
                    <Coins className="w-3.5 h-3.5 text-amber-400" />
                    <span>Wallet</span>
                  </button>
                )}
                {onOpenCreatorStudio && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenCreatorStudio();
                    }}
                    className="min-h-[44px] px-2.5 rounded-xl bg-black border border-white/10 text-xs font-semibold text-white flex items-center justify-center gap-1.5 hover:border-white/25"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#FE2C55]" />
                    <span>Creator Studio</span>
                  </button>
                )}
              </div>

              {auth.currentUser?.email && !auth.currentUser?.emailVerified && (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-400/30 flex items-center justify-between gap-3">
                  <span className="text-xs text-amber-200">
                    Email not verified yet. Verify your email to unlock full
                    account recovery & wallet features.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void resendVerificationEmail()
                        .then(() => setNotice('Verification email resent!'))
                        .catch((err) =>
                          setError(
                            err instanceof Error
                              ? err.message
                              : 'Could not resend email.',
                          ),
                        );
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-400 text-black text-xs font-bold shrink-0"
                  >
                    Resend
                  </button>
                </div>
              )}

              {/* Linked Sign-In Providers */}
              <div className="p-4 rounded-2xl bg-black border border-white/10 space-y-3">
                <p className="text-sm font-bold text-white flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-[#25F4EE]" />
                  <span>Linked Sign-In Methods</span>
                </p>
                <p className="text-xs text-zinc-400">
                  Link multiple providers so you restore this exact TIKEO profile
                  no matter how you sign in.
                </p>

                <div className="grid grid-cols-2 gap-2">
                  {[
                    {
                      id: 'google.com',
                      label: 'Google',
                      onLink: () => void handleLinkGoogle(),
                    },
                    {
                      id: 'facebook.com',
                      label: 'Facebook',
                      onLink: () => void handleLinkFacebook(),
                    },
                    {
                      id: 'password',
                      label: 'Email & Password',
                      onLink: () => setShowEmailLinkForm((v) => !v),
                    },
                    {
                      id: 'phone',
                      label: 'Phone OTP',
                      onLink: () => setShowPhoneLinkForm((v) => !v),
                    },
                  ].map((prov) => {
                    const isLinked = linkedProviderIds.includes(prov.id);
                    return (
                      <div
                        key={prov.id}
                        className="p-2.5 rounded-xl bg-zinc-900/80 border border-white/10 flex items-center justify-between gap-2"
                      >
                        <span className="text-xs font-semibold text-white truncate">
                          {prov.label}
                        </span>
                        {isLinked ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 shrink-0">
                            <Check className="w-3 h-3" />
                            Linked
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={linkingBusy}
                            onClick={prov.onLink}
                            className="px-2.5 py-1 rounded-lg bg-white text-black text-[11px] font-bold shrink-0 disabled:opacity-50"
                          >
                            Link
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {showEmailLinkForm && (
                  <form
                    onSubmit={(e) => void handleLinkEmail(e)}
                    className="p-3 rounded-xl bg-zinc-900 border border-white/10 space-y-2"
                  >
                    <input
                      type="email"
                      required
                      value={linkEmail}
                      onChange={(e) => setLinkEmail(e.target.value)}
                      placeholder="Email address"
                      className="w-full min-h-[38px] px-3 rounded-lg bg-black border border-white/10 text-xs text-white"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={linkPassword}
                      onChange={(e) => setLinkPassword(e.target.value)}
                      placeholder="Password (min 6 characters)"
                      className="w-full min-h-[38px] px-3 rounded-lg bg-black border border-white/10 text-xs text-white"
                    />
                    <button
                      type="submit"
                      disabled={linkingBusy}
                      className="min-h-[36px] px-4 rounded-lg bg-[#FE2C55] text-white text-xs font-bold"
                    >
                      Save Email Login
                    </button>
                  </form>
                )}

                {showPhoneLinkForm && (
                  <div className="p-3 rounded-xl bg-zinc-900 border border-white/10 space-y-2">
                    <div id="tikeo-link-recaptcha" />
                    {!phoneLinkConfirm ? (
                      <form
                        onSubmit={(e) => void handleSendLinkPhoneOtp(e)}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="tel"
                          required
                          value={linkPhone}
                          onChange={(e) => setLinkPhone(e.target.value)}
                          placeholder="+14155550100"
                          className="flex-1 min-h-[38px] px-3 rounded-lg bg-black border border-white/10 text-xs text-white"
                        />
                        <button
                          type="submit"
                          disabled={linkingBusy}
                          className="min-h-[38px] px-3 rounded-lg bg-[#FE2C55] text-white text-xs font-bold shrink-0"
                        >
                          Send OTP
                        </button>
                      </form>
                    ) : (
                      <form
                        onSubmit={(e) => void handleConfirmLinkPhoneOtp(e)}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          required
                          maxLength={6}
                          value={linkOtpCode}
                          onChange={(e) =>
                            setLinkOtpCode(e.target.value.replace(/\D/g, ''))
                          }
                          placeholder="6-digit SMS code"
                          className="flex-1 min-h-[38px] px-3 rounded-lg bg-black border border-white/10 text-xs text-white font-mono-nums"
                        />
                        <button
                          type="submit"
                          disabled={linkingBusy}
                          className="min-h-[38px] px-3 rounded-lg bg-emerald-500 text-black text-xs font-bold shrink-0"
                        >
                          Verify
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>

              {/* 2FA & Family Safety PIN */}
              {renderToggle(
                Boolean(currentUser.twoFactorEnabled),
                () =>
                  void patchSetting({
                    twoFactorEnabled: !currentUser.twoFactorEnabled,
                  }),
                'Two-Factor Verification (2FA)',
                'Require extra verification confirmation on unrecognized devices.',
              )}

              <div className="p-4 rounded-2xl bg-black border border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-white flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#FE2C55]" />
                    <span>Family Safety PIN</span>
                  </p>
                  <span className="text-[11px] font-semibold text-zinc-400">
                    {currentUser.familySafePinHash ? 'PIN Active' : 'Not Set'}
                  </span>
                </div>
                <p className="text-xs text-zinc-400">
                  Lock Restricted / Age-Safe Mode and content controls with a
                  4-digit PIN.
                </p>
                <form
                  onSubmit={(e) => void handleSaveFamilyPin(e)}
                  className="flex items-center gap-2"
                >
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={familyPinInput}
                    onChange={(e) =>
                      setFamilyPinInput(e.target.value.replace(/\D/g, ''))
                    }
                    placeholder="4-digit PIN"
                    className="flex-1 min-h-[40px] px-3 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white font-mono-nums"
                  />
                  <button
                    type="submit"
                    className="min-h-[40px] px-4 rounded-xl bg-white text-black text-xs font-bold"
                  >
                    {currentUser.familySafePinHash ? 'Update PIN' : 'Set PIN'}
                  </button>
                  {currentUser.familySafePinHash && (
                    <button
                      type="button"
                      onClick={() =>
                        void patchSetting({ familySafePinHash: '' }).then(() =>
                          setNotice('Family Safety PIN cleared.'),
                        )
                      }
                      className="min-h-[40px] px-3 rounded-xl bg-zinc-900 border border-white/10 text-xs text-zinc-300"
                    >
                      Clear
                    </button>
                  )}
                </form>
              </div>

              {/* Login History */}
              <div className="p-4 rounded-2xl bg-black border border-white/10 space-y-2.5">
                <p className="text-sm font-bold text-white flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-[#25F4EE]" />
                  <span>Recent Login Sessions</span>
                </p>
                {loginHistory.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    No recent login sessions recorded yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                    {loginHistory.map((entry) => (
                      <div
                        key={entry.id}
                        className="p-2.5 rounded-xl bg-zinc-900/70 border border-white/5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-white truncate">
                            {entry.deviceLabel}
                          </p>
                          <p className="text-[11px] text-zinc-400 truncate">
                            Provider: {entry.provider}
                          </p>
                        </div>
                        <span className="text-[11px] text-zinc-500 shrink-0">
                          {formatTimeAgo(entry.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  void onSignOut();
                }}
                className="w-full min-h-[46px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-[#FE2C55] font-semibold text-sm flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign out</span>
              </button>
            </div>
          )}

          {section === 'privacy' && (
            <div className="space-y-4">
              {renderToggle(
                currentUser.isPrivate,
                () => void patchSetting({ isPrivate: !currentUser.isPrivate }),
                'Private Account',
                'Only approved followers can see your videos and follow lists.',
              )}

              {renderAudienceSelector(
                'Who can comment on your videos',
                currentUser.commentControl || 'everyone',
                (next) => void patchSetting({ commentControl: next }),
              )}

              {renderAudienceSelector(
                'Who can tag or @mention you',
                currentUser.mentionControl || 'everyone',
                (next) => void patchSetting({ mentionControl: next }),
              )}

              {renderToggle(
                currentUser.allowDuet !== false,
                () =>
                  void patchSetting({
                    allowDuet: !(currentUser.allowDuet !== false),
                  }),
                'Allow Duets',
                'Let other creators create split-screen Duets with your videos.',
              )}
              {renderToggle(
                currentUser.allowStitch !== false,
                () =>
                  void patchSetting({
                    allowStitch: !(currentUser.allowStitch !== false),
                  }),
                'Allow Stitch',
                'Let other creators stitch clips from your videos.',
              )}
              {renderToggle(
                currentUser.allowDownloads !== false,
                () =>
                  void patchSetting({
                    allowDownloads: !(currentUser.allowDownloads !== false),
                  }),
                'Allow Video Downloads',
                'Let viewers save your public reels to their device.',
              )}
              {renderToggle(
                Boolean(currentUser.restrictedMode),
                () =>
                  void patchSetting({
                    restrictedMode: !currentUser.restrictedMode,
                  }),
                'Restricted / Age-Safe Mode',
                'Hide 18+ or sensitive-tagged videos from your feeds.',
              )}

              {/* Comment Keyword Filters */}
              <div className="p-4 rounded-2xl bg-black border border-white/10 space-y-3">
                <p className="text-sm font-bold text-white flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#FE2C55]" />
                  <span>Comment Keyword Filter</span>
                </p>
                <p className="text-xs text-zinc-400">
                  Hide comments containing these words:
                </p>
                <form
                  onSubmit={(e) => void handleAddKeyword(e)}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={newKeyword}
                    onChange={(e) => setNewKeyword(e.target.value)}
                    maxLength={30}
                    placeholder="Add filtered word..."
                    className="flex-1 min-h-[40px] px-3 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="min-h-[40px] px-4 rounded-xl bg-white text-black text-xs font-bold"
                  >
                    Add
                  </button>
                </form>
                <div className="flex flex-wrap gap-1.5">
                  {(currentUser.commentFilterKeywords || []).map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => void handleRemoveKeyword(kw)}
                      className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-white/10 text-xs text-zinc-200 flex items-center gap-1"
                    >
                      <span>{kw}</span>
                      <X className="w-3 h-3 text-zinc-400" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Blocked & Muted Lists */}
              <div className="p-4 rounded-2xl bg-black border border-white/10 space-y-3">
                <p className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Ban className="w-3.5 h-3.5 text-[#FE2C55]" />
                  Blocked Accounts ({blocked.length})
                </p>
                {blocked.length === 0 ? (
                  <p className="text-xs text-zinc-500">No blocked accounts.</p>
                ) : (
                  blocked.map((b) => (
                    <div
                      key={b.userId}
                      className="flex items-center justify-between text-xs"
                    >
                      <span className="text-zinc-200">@{b.username}</span>
                      <button
                        type="button"
                        onClick={() => {
                          void unblockUserAccount(
                            currentUser.uid,
                            b.userId,
                          ).then(() =>
                            setBlocked((prev) =>
                              prev.filter((x) => x.userId !== b.userId),
                            ),
                          );
                        }}
                        className="text-[#25F4EE] font-semibold"
                      >
                        Unblock
                      </button>
                    </div>
                  ))
                )}

                <p className="text-xs font-bold text-white flex items-center gap-1.5 pt-2 border-t border-white/10">
                  <VolumeX className="w-3.5 h-3.5 text-zinc-400" />
                  Muted Accounts ({muted.length})
                </p>
                {muted.length === 0 ? (
                  <p className="text-xs text-zinc-500">No muted accounts.</p>
                ) : (
                  muted.map((m) => (
                    <div
                      key={m.userId}
                      className="flex items-center justify-between text-xs"
                    >
                      <span className="text-zinc-200">@{m.username}</span>
                      <button
                        type="button"
                        onClick={() => {
                          void unmuteUserAccount(
                            currentUser.uid,
                            m.userId,
                          ).then(() =>
                            setMuted((prev) =>
                              prev.filter((x) => x.userId !== m.userId),
                            ),
                          );
                        }}
                        className="text-[#25F4EE] font-semibold"
                      >
                        Unmute
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {section === 'playback' && (
            <div className="space-y-4">
              {/* Theme Switcher */}
              <div className="p-3.5 rounded-2xl bg-black border border-white/10 space-y-2.5">
                <p className="text-sm font-semibold text-white flex items-center gap-2">
                  {currentUser.theme === 'light' ? (
                    <Sun className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Moon className="w-4 h-4 text-[#25F4EE]" />
                  )}
                  <span>Appearance Theme</span>
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(['dark', 'light'] as ThemeMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => void patchSetting({ theme: mode })}
                      className={`min-h-[40px] rounded-xl text-xs font-semibold border capitalize ${
                        (currentUser.theme || 'dark') === mode
                          ? 'bg-[#FE2C55] border-[#FE2C55] text-white'
                          : 'bg-zinc-900 border-white/10 text-zinc-300'
                      }`}
                    >
                      {mode} Mode
                    </button>
                  ))}
                </div>
              </div>

              {/* Language Switcher */}
              <div className="p-3.5 rounded-2xl bg-black border border-white/10 space-y-2.5">
                <p className="text-sm font-semibold text-white flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#25F4EE]" />
                  <span>App Language</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() =>
                        void patchSetting({
                          language: opt.code as AppLanguage,
                        })
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                        (currentUser.language || 'en') === opt.code
                          ? 'bg-white text-black border-white'
                          : 'bg-zinc-900 border-white/10 text-zinc-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Content Preferences */}
              <div className="p-3.5 rounded-2xl bg-black border border-white/10 space-y-2.5">
                <p className="text-sm font-semibold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#FE2C55]" />
                  <span>Content Preferences</span>
                </p>
                <p className="text-xs text-zinc-400">
                  Pick topics you want prioritized in your For You feed:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {CONTENT_TOPIC_TAGS.map((tag) => {
                    const active = (
                      currentUser.preferredContentTags || []
                    ).includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => void handleToggleContentTag(tag)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                          active
                            ? 'bg-[#FE2C55] border-[#FE2C55] text-white'
                            : 'bg-zinc-900 border-white/10 text-zinc-300'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Playback & Data Saver */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Play className="w-3.5 h-3.5" />
                  Playback & Data Saver
                </p>
                {renderToggle(
                  currentUser.autoplay !== false,
                  () =>
                    void patchSetting({
                      autoplay: !(currentUser.autoplay !== false),
                    }),
                  'Autoplay Feed Videos',
                  'Automatically play reels as you swipe through For You & Following.',
                )}
                {renderToggle(
                  currentUser.loopVideos !== false,
                  () =>
                    void patchSetting({
                      loopVideos: !(currentUser.loopVideos !== false),
                    }),
                  'Loop Videos',
                  'Continuously loop the active video until you swipe.',
                )}
                {renderToggle(
                  Boolean(currentUser.dataSaver),
                  () =>
                    void patchSetting({
                      dataSaver: !currentUser.dataSaver,
                    }),
                  'Data Saver',
                  'Preload metadata only on mobile connections to reduce data usage.',
                )}
              </div>

              {/* Accessibility */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Accessibility className="w-3.5 h-3.5" />
                  Accessibility
                </p>
                {renderToggle(
                  Boolean(currentUser.highContrast),
                  () =>
                    void patchSetting({
                      highContrast: !currentUser.highContrast,
                    }),
                  'High Contrast UI',
                  'Boost borders and text legibility across screens.',
                )}
                {renderToggle(
                  Boolean(currentUser.reducedMotion),
                  () =>
                    void patchSetting({
                      reducedMotion: !currentUser.reducedMotion,
                    }),
                  'Reduced Motion',
                  'Minimize animations and spinning transitions.',
                )}
                {renderToggle(
                  currentUser.captionsEnabled !== false,
                  () =>
                    void patchSetting({
                      captionsEnabled: !(currentUser.captionsEnabled !== false),
                    }),
                  'Always Show Timed Captions',
                  'Display timed captions when available on videos.',
                )}
              </div>

              {/* LIVE & Push Notifications */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5" />
                  LIVE & Push Notifications
                </p>
                {renderToggle(
                  currentUser.liveAllowGifts !== false,
                  () =>
                    void patchSetting({
                      liveAllowGifts: !(currentUser.liveAllowGifts !== false),
                    }),
                  'Allow Gifts in LIVE Broadcasts',
                  'Let viewers send Coins & virtual gifts when you go LIVE.',
                )}
                {renderToggle(
                  Boolean(currentUser.pushNotificationsEnabled),
                  () => void handleTogglePushNotifications(),
                  'Browser Push Notifications',
                  'Show real-time alerts for likes, comments, follows & messages.',
                )}
              </div>

              {/* Granular Notification Preferences */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5" />
                  Notification Categories
                </p>
                {renderToggle(
                  currentUser.notifyLikes !== false,
                  () =>
                    void patchSetting({
                      notifyLikes: !(currentUser.notifyLikes !== false),
                    }),
                  'Likes & Reposts',
                )}
                {renderToggle(
                  currentUser.notifyComments !== false,
                  () =>
                    void patchSetting({
                      notifyComments: !(currentUser.notifyComments !== false),
                    }),
                  'Comments & Mentions',
                )}
                {renderToggle(
                  currentUser.notifyFollows !== false,
                  () =>
                    void patchSetting({
                      notifyFollows: !(currentUser.notifyFollows !== false),
                    }),
                  'New Followers',
                )}
                {renderToggle(
                  currentUser.notifyMessages !== false,
                  () =>
                    void patchSetting({
                      notifyMessages: !(currentUser.notifyMessages !== false),
                    }),
                  'Direct & Group Messages',
                )}
              </div>
            </div>
          )}

          {section === 'wellbeing' && (
            <div className="space-y-4">
              {/* Digital Wellbeing & Screen Time */}
              <div className="p-4 rounded-2xl bg-black border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold text-white flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#25F4EE]" />
                    <span>Digital Wellbeing</span>
                  </p>
                  <span className="text-xs font-mono-nums text-zinc-400">
                    Today: {todayMinutes} min
                  </span>
                </div>
                <p className="text-xs text-zinc-400">
                  Set a daily screen-time reminder limit:
                </p>
                <div className="flex flex-wrap gap-2">
                  {[30, 60, 90, 120, 180].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() =>
                        void patchSetting({ dailyScreenTimeLimitMin: mins })
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-mono-nums border ${
                        (currentUser.dailyScreenTimeLimitMin || 120) === mins
                          ? 'bg-[#FE2C55] border-[#FE2C55] text-white font-bold'
                          : 'bg-zinc-900 border-white/10 text-zinc-300'
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>

              {/* Download Personal Data */}
              <div className="p-4 rounded-2xl bg-black border border-white/10 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-white flex items-center gap-2">
                    <Download className="w-4 h-4 text-[#25F4EE]" />
                    Download Personal Data
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Export profile, videos, likes, follows & receipts as JSON.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadData()}
                  className="min-h-[40px] px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold shrink-0"
                >
                  Export JSON
                </button>
              </div>

              {/* Help Center & Report a Problem */}
              <form
                onSubmit={(e) => void handleSupportSubmit(e)}
                className="p-4 rounded-2xl bg-black border border-white/10 space-y-3"
              >
                <p className="text-sm font-bold text-white flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-[#25F4EE]" />
                  Help Center & Report a Problem
                </p>
                <select
                  value={ticketCat}
                  onChange={(e) => setTicketCat(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white"
                >
                  <option>Bug / Playback</option>
                  <option>Account & Verification</option>
                  <option>Coins & Payments</option>
                  <option>Safety & Abuse</option>
                </select>
                <input
                  type="text"
                  required
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  maxLength={100}
                  placeholder="Subject"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white"
                />
                <textarea
                  required
                  value={ticketMessage}
                  onChange={(e) => setTicketMessage(e.target.value)}
                  maxLength={600}
                  rows={3}
                  placeholder="Describe the issue..."
                  className="w-full p-3 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white resize-none"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-xl bg-[#FE2C55] text-white text-xs font-semibold"
                >
                  Send to Support
                </button>
                {tickets.length > 0 && (
                  <div className="pt-2 space-y-1 border-t border-white/10">
                    {tickets.map((t) => (
                      <p key={t.id} className="text-[11px] text-zinc-400">
                        {t.subject} ·{' '}
                        <strong className="text-white uppercase">
                          {t.status}
                        </strong>
                      </p>
                    ))}
                  </div>
                )}
              </form>

              {/* Privacy Policy & Terms of Service */}
              <div className="p-4 rounded-2xl bg-black border border-white/10 space-y-2.5">
                <p className="text-sm font-bold text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#25F4EE]" />
                  <span>Legal & Policies</span>
                </p>

                <button
                  type="button"
                  onClick={() =>
                    setLegalOpen((p) => (p === 'privacy' ? null : 'privacy'))
                  }
                  className="w-full p-3 rounded-xl bg-zinc-900/80 border border-white/10 flex items-center justify-between text-xs font-semibold text-white"
                >
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#25F4EE]" />
                    TIKEO Privacy Policy
                  </span>
                  {legalOpen === 'privacy' ? (
                    <ChevronUp className="w-4 h-4 text-zinc-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-zinc-400" />
                  )}
                </button>
                {legalOpen === 'privacy' && (
                  <div className="p-3 rounded-xl bg-zinc-950 border border-white/10 text-[11px] text-zinc-300 leading-relaxed space-y-1.5">
                    <p>
                      TIKEO collects only the profile details, videos, audio
                      messages, and interaction records needed to operate your
                      account and feeds.
                    </p>
                    <p>
                      Private contact info (email, phone number, linked sign-in
                      providers, and login sessions) is stored in your
                      owner-only Firebase records and is never shared publicly.
                    </p>
                    <p>
                      You can export all personal data in JSON format or delete
                      your account permanently at any time above.
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setLegalOpen((p) => (p === 'terms' ? null : 'terms'))
                  }
                  className="w-full p-3 rounded-xl bg-zinc-900/80 border border-white/10 flex items-center justify-between text-xs font-semibold text-white"
                >
                  <span className="flex items-center gap-2">
                    <Shield className="w-3.5 h-3.5 text-[#FE2C55]" />
                    TIKEO Terms of Service & Community Guidelines
                  </span>
                  {legalOpen === 'terms' ? (
                    <ChevronUp className="w-4 h-4 text-zinc-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-zinc-400" />
                  )}
                </button>
                {legalOpen === 'terms' && (
                  <div className="p-3 rounded-xl bg-zinc-950 border border-white/10 text-[11px] text-zinc-300 leading-relaxed space-y-1.5">
                    <p>
                      By posting videos, stories, LIVE streams, or messages on
                      TIKEO, you confirm you own or have rights to the media and
                      agree to follow community safety rules.
                    </p>
                    <p>
                      Harassment, non-consensual content, fraud, and abuse of
                      virtual gifts or coins are prohibited and subject to
                      moderation removal.
                    </p>
                    <p>
                      Virtual Coins and Creator Earnings are verified with
                      cryptographic server receipts before wallet credits apply.
                    </p>
                  </div>
                )}
              </div>

              {/* Deactivate & Delete Account */}
              <div className="p-4 rounded-2xl bg-black border border-[#FE2C55]/30 space-y-3">
                <p className="text-sm font-bold text-[#FE2C55] flex items-center gap-2">
                  <Lock className="w-4 h-4" />
                  Account Lifecycle
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDeactivate()}
                    className="min-h-[40px] px-4 rounded-xl bg-zinc-900 border border-white/10 text-xs font-semibold text-zinc-200 flex items-center gap-1.5"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    Deactivate Temporarily
                  </button>
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="min-h-[40px] px-4 rounded-xl bg-[#FE2C55]/15 border border-[#FE2C55]/40 text-xs font-semibold text-[#FE2C55] flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Account Permanently
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleDeleteAccount()}
                      className="min-h-[40px] px-4 rounded-xl bg-[#FE2C55] text-xs font-bold text-white"
                    >
                      Confirm Permanent Deletion
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
