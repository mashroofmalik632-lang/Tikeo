import { useState } from 'react';
import { Coins, Gift, Sparkles, X } from 'lucide-react';
import type { UserProfile } from '../types/tikeo';
import { VIRTUAL_GIFTS, type VirtualGiftItem } from '../lib/soundsLibrary';

export function GiftSheet({
  open,
  onClose,
  recipientLabel,
  currentUser,
  onRequireAuth,
  onOpenWallet,
  onSendGift,
}: {
  open: boolean;
  onClose: () => void;
  recipientLabel: string;
  currentUser: UserProfile | null;
  onRequireAuth: (reason: string) => void;
  onOpenWallet: () => void;
  onSendGift: (gift: VirtualGiftItem) => Promise<void>;
}) {
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const balance = currentUser?.coinBalance || 0;

  const handleGift = async (gift: VirtualGiftItem) => {
    if (!currentUser) {
      onRequireAuth('Sign in to send virtual gifts to creators.');
      return;
    }
    if (balance < gift.coins) {
      setError(`You need ${gift.coins} coins. Recharge in your Wallet.`);
      return;
    }
    setSendingId(gift.id);
    setError(null);
    try {
      await onSendGift(gift);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send gift.');
    } finally {
      setSendingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Send virtual gift"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-[#121216] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl p-5 pb-safe space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Gift className="w-4 h-4 text-[#FE2C55]" />
              <span>Send Gift to {recipientLabel}</span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              100% of gift value credits the creator&apos;s earnings balance.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between p-3 rounded-2xl bg-black border border-white/10">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Coins className="w-4 h-4 text-amber-400" />
            <span className="font-mono-nums">{balance.toLocaleString()} Coins</span>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenWallet();
            }}
            className="min-h-[36px] px-3.5 rounded-xl bg-[#FE2C55] text-white text-xs font-semibold"
          >
            Recharge
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {VIRTUAL_GIFTS.map((gift) => (
            <button
              key={gift.id}
              type="button"
              disabled={sendingId !== null}
              onClick={() => void handleGift(gift)}
              className="p-3 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 flex flex-col items-center gap-1.5 text-center active:scale-95 transition-transform"
            >
              <Sparkles className={`w-6 h-6 ${gift.accent}`} />
              <span className="text-xs font-semibold text-white">
                {gift.name}
              </span>
              <span className="text-[11px] text-amber-400 font-mono-nums">
                {sendingId === gift.id ? 'Sending...' : `${gift.coins} coins`}
              </span>
            </button>
          ))}
        </div>

        {error && (
          <div className="text-xs text-[#FE2C55] bg-[#FE2C55]/10 border border-[#FE2C55]/30 rounded-xl px-3.5 py-2.5">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}
