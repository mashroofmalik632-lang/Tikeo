import { useEffect, useState } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  Phone,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { SavedDeviceAccount } from '../types/tikeo';
import { Avatar } from './Avatar';

const COUNTRY_CODES = [
  { code: '+1', label: 'US/CA (+1)' },
  { code: '+92', label: 'PK (+92)' },
  { code: '+91', label: 'IN (+91)' },
  { code: '+44', label: 'UK (+44)' },
  { code: '+971', label: 'UAE (+971)' },
  { code: '+966', label: 'SA (+966)' },
  { code: '+61', label: 'AU (+61)' },
  { code: '+81', label: 'JP (+81)' },
];

interface AuthSheetProps {
  open: boolean;
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  onFacebookSignIn: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (
    email: string,
    password: string,
    displayName: string,
  ) => Promise<void>;
  onSendPhoneOtp: (
    fullPhone: string,
    recaptchaId: string,
  ) => Promise<ConfirmationResult>;
  onConfirmPhoneOtp: (
    confirmation: ConfirmationResult,
    code: string,
  ) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  resetOobCode?: string | null;
  resetEmailHint?: string | null;
  onConfirmPasswordReset?: (oobCode: string, newPassword: string) => Promise<void>;
  onClearResetCode?: () => void;
  savedAccounts?: SavedDeviceAccount[];
  currentUid?: string | null;
  onRemoveSavedAccount?: (uid: string) => void;
  loading: boolean;
  error: string | null;
  reason?: string;
}

export function AuthSheet({
  open,
  onClose,
  onGoogleSignIn,
  onFacebookSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onSendPhoneOtp,
  onConfirmPhoneOtp,
  onResetPassword,
  resetOobCode,
  resetEmailHint,
  onConfirmPasswordReset,
  onClearResetCode,
  savedAccounts = [],
  currentUid,
  onRemoveSavedAccount,
  loading,
  error,
  reason,
}: AuthSheetProps) {
  const [authChannel, setAuthChannel] = useState<'email' | 'phone' | 'saved'>(
    savedAccounts.length > 0 && !currentUid ? 'saved' : 'email',
  );
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');

  // Phone OTP state
  const [countryCode, setCountryCode] = useState('+1');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [phoneConfirmation, setPhoneConfirmation] =
    useState<ConfirmationResult | null>(null);

  // Reset password completion (?oobCode=...)
  const [newPassword, setNewPassword] = useState('');
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setPhoneConfirmation(null);
      setOtpCode('');
      setLocalError(null);
      return;
    }
    if (savedAccounts.length > 0 && !currentUid && !resetOobCode) {
      setAuthChannel('saved');
    } else {
      setAuthChannel('email');
    }
  }, [open, resetOobCode]);

  if (!open) return null;

  const displayedError = localError || error;

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoMsg(null);
    setLocalError(null);
    if (mode === 'signin') {
      await onEmailSignIn(email.trim(), password);
    } else if (mode === 'signup') {
      await onEmailSignUp(email.trim(), password, displayName.trim());
      setInfoMsg(
        'Account created. Check your email inbox and click the verification link before posting.',
      );
    } else {
      await onResetPassword(email.trim());
      setInfoMsg('Password reset link sent to your email.');
    }
  };

  const handleSendOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoMsg(null);
    setLocalError(null);
    const cleaned = phoneDigits.replace(/[^0-9]/g, '');
    if (cleaned.length < 7) {
      setLocalError('Enter a valid phone number.');
      return;
    }
    const fullNumber = phoneDigits.trim().startsWith('+')
      ? phoneDigits.trim()
      : `${countryCode}${cleaned}`;
    try {
      const conf = await onSendPhoneOtp(fullNumber, 'tikeo-phone-recaptcha');
      setPhoneConfirmation(conf);
      setInfoMsg(`6-digit OTP sent to ${fullNumber}.`);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Unable to send SMS OTP.',
      );
    }
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneConfirmation) return;
    setInfoMsg(null);
    setLocalError(null);
    try {
      await onConfirmPhoneOtp(phoneConfirmation, otpCode);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Invalid or expired OTP code.',
      );
    }
  };

  const handleCompleteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetOobCode || !onConfirmPasswordReset) return;
    setLocalError(null);
    try {
      await onConfirmPasswordReset(resetOobCode, newPassword);
      setInfoMsg('Password updated! You can sign in now with your new password.');
      setNewPassword('');
      onClearResetCode?.();
      setAuthChannel('email');
      setMode('signin');
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Could not reset password.',
      );
    }
  };

  const handleSelectSavedAccount = (acct: SavedDeviceAccount) => {
    setInfoMsg(null);
    setLocalError(null);
    if (acct.primaryProvider === 'google.com') {
      void onGoogleSignIn();
    } else if (acct.primaryProvider === 'facebook.com') {
      void onFacebookSignIn();
    } else if (acct.primaryProvider === 'phone' && acct.phoneNumber) {
      setAuthChannel('phone');
      setPhoneDigits(acct.phoneNumber);
      setInfoMsg(`Verify ${acct.phoneNumber} via OTP to switch to @${acct.username}.`);
    } else {
      setAuthChannel('email');
      setMode('signin');
      setEmail(acct.email || '');
      setInfoMsg(`Enter your password for @${acct.username}.`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tikeo-auth-title"
    >
      <div className="w-full sm:max-w-md bg-[#121216] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl p-6 pb-8 space-y-4 max-h-[92dvh] overflow-y-auto relative">
        <div className="w-10 h-1 bg-zinc-700 rounded-full mx-auto sm:hidden absolute left-1/2 -translate-x-1/2 top-3" />

        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2 h-5 rounded-sm bg-[#FE2C55] shadow-[-2px_0_0_#25F4EE]" />
            <span className="font-display text-xl font-extrabold tracking-tight text-white">
              TIKEO
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Complete Password Reset Flow (?mode=resetPassword&oobCode=...) */}
        {resetOobCode ? (
          <form onSubmit={(e) => void handleCompleteReset(e)} className="space-y-4">
            <div className="space-y-1">
              <h2
                id="tikeo-auth-title"
                className="font-display text-xl font-bold text-white flex items-center gap-2"
              >
                <KeyRound className="w-5 h-5 text-[#25F4EE]" />
                <span>Set New Password</span>
              </h2>
              <p className="text-xs text-zinc-400">
                {resetEmailHint
                  ? `Resetting password for ${resetEmailHint}`
                  : 'Choose a strong new password for your TIKEO account.'}
              </p>
            </div>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min. 6 characters)"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-black border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/30"
            />
            {displayedError && (
              <div className="text-xs text-[#FE2C55] bg-[#FE2C55]/10 border border-[#FE2C55]/30 rounded-xl px-3.5 py-2.5">
                {displayedError}
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 min-h-[46px] rounded-xl bg-[#FE2C55] text-white font-semibold text-sm"
              >
                {loading ? 'Updating...' : 'Save New Password'}
              </button>
              <button
                type="button"
                onClick={() => onClearResetCode?.()}
                className="min-h-[46px] px-4 rounded-xl bg-zinc-900 border border-white/10 text-xs text-zinc-300"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="space-y-1">
              <h2
                id="tikeo-auth-title"
                className="font-display text-2xl font-bold text-white"
              >
                {authChannel === 'saved'
                  ? 'Switch TIKEO Account'
                  : authChannel === 'phone'
                    ? 'Phone OTP Sign In'
                    : mode === 'signin'
                      ? 'Sign in to TIKEO'
                      : mode === 'signup'
                        ? 'Create your account'
                        : 'Reset password'}
              </h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {reason ||
                  'Sign in with Phone OTP, Email, Google, or Facebook. Same verified accounts stay linked without duplicates.'}
              </p>
            </div>

            {/* Channel Tabs: Saved | Email | Phone */}
            <div
              className={`grid ${
                savedAccounts.length > 0 ? 'grid-cols-3' : 'grid-cols-2'
              } p-1 rounded-xl bg-black border border-white/10 text-xs font-semibold`}
            >
              {savedAccounts.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setAuthChannel('saved');
                    setInfoMsg(null);
                    setLocalError(null);
                  }}
                  className={`min-h-[36px] rounded-lg flex items-center justify-center gap-1.5 transition-colors ${
                    authChannel === 'saved'
                      ? 'bg-[#FE2C55] text-white'
                      : 'text-zinc-400'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Saved ({savedAccounts.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setAuthChannel('email');
                  setInfoMsg(null);
                  setLocalError(null);
                }}
                className={`min-h-[36px] rounded-lg flex items-center justify-center gap-1.5 transition-colors ${
                  authChannel === 'email'
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Email</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthChannel('phone');
                  setInfoMsg(null);
                  setLocalError(null);
                }}
                className={`min-h-[36px] rounded-lg flex items-center justify-center gap-1.5 transition-colors ${
                  authChannel === 'phone'
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Phone OTP</span>
              </button>
            </div>

            {authChannel === 'saved' && (
              <div className="space-y-2.5">
                {savedAccounts.map((acct) => {
                  const isActive = currentUid === acct.uid;
                  return (
                    <div
                      key={acct.uid}
                      className={`p-3 rounded-2xl bg-black border flex items-center justify-between gap-2.5 ${
                        isActive ? 'border-[#25F4EE]/50' : 'border-white/10'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectSavedAccount(acct)}
                        disabled={loading || isActive}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <Avatar
                          src={acct.photoURL}
                          alt={acct.displayName}
                          size="md"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate flex items-center gap-1.5">
                            <span>{acct.displayName}</span>
                            {isActive && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#25F4EE] shrink-0" />
                            )}
                          </p>
                          <p className="text-xs text-zinc-400 truncate">
                            @{acct.username} ·{' '}
                            {acct.primaryProvider === 'google.com'
                              ? 'Google'
                              : acct.primaryProvider === 'facebook.com'
                                ? 'Facebook'
                                : acct.primaryProvider === 'phone'
                                  ? acct.phoneNumber || 'Phone'
                                  : acct.email || 'Email'}
                          </p>
                        </div>
                      </button>
                      {onRemoveSavedAccount && (
                        <button
                          type="button"
                          onClick={() => onRemoveSavedAccount(acct.uid)}
                          aria-label={`Remove @${acct.username} from device`}
                          className="min-h-[38px] min-w-[38px] rounded-xl bg-zinc-900 border border-white/10 text-zinc-400 hover:text-[#FE2C55] flex items-center justify-center shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setAuthChannel('email');
                    setMode('signin');
                  }}
                  className="w-full min-h-[42px] rounded-xl bg-zinc-900 border border-white/10 text-xs font-semibold text-white hover:bg-zinc-800"
                >
                  + Add or Sign in to Another Account
                </button>
              </div>
            )}

            {authChannel === 'email' && (
              <>
                <div className="grid grid-cols-3 p-1 rounded-xl bg-black/70 border border-white/10 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setInfoMsg(null);
                      setLocalError(null);
                    }}
                    className={`min-h-[34px] rounded-lg transition-colors ${
                      mode === 'signin'
                        ? 'bg-zinc-800 text-white'
                        : 'text-zinc-400'
                    }`}
                  >
                    Log in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setInfoMsg(null);
                      setLocalError(null);
                    }}
                    className={`min-h-[34px] rounded-lg transition-colors ${
                      mode === 'signup'
                        ? 'bg-zinc-800 text-white'
                        : 'text-zinc-400'
                    }`}
                  >
                    Sign up
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reset');
                      setInfoMsg(null);
                      setLocalError(null);
                    }}
                    className={`min-h-[34px] rounded-lg transition-colors ${
                      mode === 'reset'
                        ? 'bg-zinc-800 text-white'
                        : 'text-zinc-400'
                    }`}
                  >
                    Forgot
                  </button>
                </div>

                <form
                  onSubmit={(e) => void handleEmailSubmit(e)}
                  className="space-y-3"
                >
                  {mode === 'signup' && (
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      maxLength={50}
                      required
                      placeholder="Full name"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-black border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/30"
                    />
                  )}

                  <div className="relative">
                    <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      placeholder="Email address"
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-black border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/30"
                    />
                  </div>

                  {mode !== 'reset' && (
                    <div className="relative">
                      <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        minLength={6}
                        placeholder="Password (min. 6 characters)"
                        className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-black border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/30"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[46px] rounded-xl bg-[#FE2C55] hover:bg-[#ff3b63] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
                  >
                    {mode === 'signup' ? (
                      <UserPlus className="w-4 h-4" />
                    ) : (
                      <LogIn className="w-4 h-4" />
                    )}
                    <span>
                      {loading
                        ? 'Please wait...'
                        : mode === 'signin'
                          ? 'Sign in with Email'
                          : mode === 'signup'
                            ? 'Create TIKEO Account'
                            : 'Send Recovery Email'}
                    </span>
                  </button>
                </form>
              </>
            )}

            {authChannel === 'phone' && (
              <div className="space-y-3">
                {!phoneConfirmation ? (
                  <form
                    onSubmit={(e) => void handleSendOtpSubmit(e)}
                    className="space-y-3"
                  >
                    <div className="flex gap-2">
                      <select
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        aria-label="Country code"
                        className="min-h-[44px] px-2.5 rounded-xl bg-black border border-white/10 text-xs font-semibold text-white"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <div className="relative flex-1">
                        <Phone className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="tel"
                          value={phoneDigits}
                          onChange={(e) => setPhoneDigits(e.target.value)}
                          required
                          placeholder="Phone number"
                          className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-black border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/30"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full min-h-[46px] rounded-xl bg-[#FE2C55] hover:bg-[#ff3b63] disabled:opacity-60 text-white font-semibold text-sm"
                    >
                      {loading ? 'Sending SMS...' : 'Send Verification OTP'}
                    </button>
                  </form>
                ) : (
                  <form
                    onSubmit={(e) => void handleVerifyOtpSubmit(e)}
                    className="space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          setPhoneConfirmation(null);
                          setOtpCode('');
                        }}
                        className="text-xs text-zinc-400 hover:text-white flex items-center gap-1"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Change number</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder="Enter 6-digit SMS OTP"
                      className="w-full min-h-[46px] px-4 rounded-xl bg-black border border-white/10 text-center tracking-[0.35em] font-mono-nums text-base font-bold text-white focus:outline-none focus:border-[#25F4EE]"
                    />
                    <button
                      type="submit"
                      disabled={loading || otpCode.trim().length < 6}
                      className="w-full min-h-[46px] rounded-xl bg-[#25F4EE] text-black font-bold text-sm"
                    >
                      {loading ? 'Verifying...' : 'Verify OTP & Sign In'}
                    </button>
                  </form>
                )}
              </div>
            )}

            <div id="tikeo-phone-recaptcha" />

            {infoMsg && (
              <div className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3.5 py-2.5">
                {infoMsg}
              </div>
            )}

            {displayedError && (
              <div className="text-xs text-[#FE2C55] bg-[#FE2C55]/10 border border-[#FE2C55]/30 rounded-xl px-3.5 py-2.5">
                {displayedError}
              </div>
            )}

            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-white/10" />
              <span className="text-[11px] text-zinc-500 uppercase tracking-wider">
                social sign in
              </span>
              <div className="flex-1 h-px bg-white/10" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void onGoogleSignIn()}
                disabled={loading}
                className="min-h-[44px] rounded-xl bg-white hover:bg-zinc-200 disabled:opacity-60 text-black font-semibold text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
              >
                <ShieldCheck className="w-4 h-4 text-[#FE2C55]" />
                <span>Google</span>
              </button>
              <button
                type="button"
                onClick={() => void onFacebookSignIn()}
                disabled={loading}
                className="min-h-[44px] rounded-xl bg-[#1877F2] hover:bg-[#1a6ed8] disabled:opacity-60 text-white font-semibold text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
              >
                <Users className="w-4 h-4" />
                <span>Facebook</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
