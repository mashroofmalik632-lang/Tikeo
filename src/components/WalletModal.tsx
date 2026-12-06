import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  CheckCircle2,
  Coins,
  CreditCard,
  Crown,
  DollarSign,
  Receipt,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  PaymentTransaction,
  PayoutRequest,
  SubscriptionRecord,
  UserProfile,
  VerificationApplication,
} from '../types/tikeo';
import {
  createSandboxCheckout,
  fetchPaymentCatalog,
  verifyReceiptOnServer,
  verifySandboxCheckout,
  type SandboxCatalogItem,
} from '../lib/apiClient';
import {
  applyVerifiedPaymentReceipt,
  cancelSubscription,
  fetchMyVerificationApplications,
  fetchUserPayouts,
  fetchUserSubscriptions,
  fetchUserTransactions,
  requestCreatorPayout,
  submitVerificationApplication,
} from '../lib/platformService';
import { formatTimeAgo } from '../lib/formatters';

export function WalletModal({
  open,
  onClose,
  currentUser,
  onUserPatched,
}: {
  open: boolean;
  onClose: () => void;
  currentUser: UserProfile | null;
  onUserPatched: (patch: Partial<UserProfile>) => void;
}) {
  const [tab, setTab] = useState<
    'coins' | 'subscriptions' | 'earnings' | 'history'
  >('coins');
  const [catalog, setCatalog] = useState<SandboxCatalogItem[]>([]);
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [payouts, setPayouts] = useState<PayoutRequest[]>([]);
  const [verifiedSub, setVerifiedSub] = useState<SubscriptionRecord | null>(
    null,
  );
  const [membershipSub, setMembershipSub] =
    useState<SubscriptionRecord | null>(null);
  const [badgeApps, setBadgeApps] = useState<VerificationApplication[]>([]);

  // Sandbox Checkout state
  const [pendingOrder, setPendingOrder] = useState<{
    orderId: string;
    checkoutToken: string;
    item: SandboxCatalogItem;
  } | null>(null);
  const [processing, setProcessing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [verifiedChecks, setVerifiedChecks] = useState<Record<string, string>>(
    {},
  );

  // Payout form
  const [payoutCoins, setPayoutCoins] = useState('100');
  const [payoutDest, setPayoutDest] = useState('');

  // Free Blue Badge application form
  const [appCategory, setAppCategory] = useState('Creator / Video');
  const [appReason, setAppReason] = useState('');
  const [appRefUrl, setAppRefUrl] = useState('');

  const [stripeEnabled, setStripeEnabled] = useState(false);

  const loadWalletData = async () => {
    if (!currentUser) return;
    const [catRes, txList, subs, appList, payList] = await Promise.all([
      fetchPaymentCatalog().catch(() => ({
        mode: 'sandbox',
        stripeEnabled: false,
        items: [],
      })),
      fetchUserTransactions(currentUser.uid),
      fetchUserSubscriptions(currentUser.uid),
      fetchMyVerificationApplications(currentUser.uid),
      fetchUserPayouts(currentUser.uid),
    ]);
    setStripeEnabled(Boolean(catRes.stripeEnabled));
    setCatalog(catRes.items);
    setTransactions(txList);
    setVerifiedSub(subs.verifiedSub);
    setMembershipSub(subs.membershipSub);
    setBadgeApps(appList);
    setPayouts(payList);
  };

  useEffect(() => {
    if (!open || !currentUser) return;
    setStatusMsg(null);
    setErrorMsg(null);
    setPendingOrder(null);
    void loadWalletData();

    // Verify Stripe Checkout return parameters if redirected back from Stripe
    const params = new URLSearchParams(window.location.search);
    const stripeOrder = params.get('stripe_order');
    const stripeSessionId = params.get('session_id');
    if (stripeOrder && stripeSessionId) {
      setProcessing(true);
      void verifySandboxCheckout({
        orderId: stripeOrder,
        stripeSessionId,
      })
        .then(async (receipt) => {
          const patch = await applyVerifiedPaymentReceipt(currentUser, receipt);
          onUserPatched(patch);
          setStatusMsg(
            `Verified Stripe payment ${receipt.receiptId} for ${receipt.label}.`,
          );
          const nextUrl = new URL(window.location.href);
          nextUrl.searchParams.delete('stripe_order');
          nextUrl.searchParams.delete('session_id');
          window.history.replaceState({}, '', nextUrl.toString());
          await loadWalletData();
        })
        .catch((err) => {
          setErrorMsg(
            err instanceof Error ? err.message : 'Stripe verification failed.',
          );
        })
        .finally(() => setProcessing(false));
    }
  }, [open, currentUser?.uid]);

  if (!open || !currentUser) return null;

  const handleStartCheckout = async (sku: string, preferSandbox = false) => {
    setProcessing(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const session = await createSandboxCheckout(sku, preferSandbox);
      if (session.mode === 'stripe' && session.checkoutUrl) {
        window.location.assign(session.checkoutUrl);
        return;
      }
      setPendingOrder({
        orderId: session.orderId,
        checkoutToken: session.checkoutToken,
        item: session.item,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to start checkout.',
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmSandboxPayment = async () => {
    if (!pendingOrder) return;
    setProcessing(true);
    setErrorMsg(null);
    try {
      const receipt = await verifySandboxCheckout({
        orderId: pendingOrder.orderId,
        checkoutToken: pendingOrder.checkoutToken,
      });
      const patch = await applyVerifiedPaymentReceipt(currentUser, receipt);
      onUserPatched(patch);
      setStatusMsg(
        `Verified sandbox receipt ${receipt.receiptId} for ${receipt.label}.`,
      );
      setPendingOrder(null);
      await loadWalletData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Payment verification failed.',
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleVerifyReceipt = async (tx: PaymentTransaction) => {
    try {
      const res = await verifyReceiptOnServer({
        receiptId: tx.receiptId,
        uid: tx.uid,
        sku: tx.sku,
        amountUsd: tx.amountUsd,
        coins: Math.max(0, tx.coinsDelta),
        verifiedAt:
          tx.createdAt && typeof tx.createdAt === 'object' && 'toDate' in tx.createdAt
            ? (tx.createdAt as { toDate: () => Date }).toDate().toISOString()
            : new Date().toISOString(),
        provider: tx.provider,
        receiptSignature: tx.receiptSignature,
      });
      setVerifiedChecks((prev) => ({
        ...prev,
        [tx.id]: res.valid ? 'Verified Signature' : res.note,
      }));
    } catch (err) {
      setVerifiedChecks((prev) => ({
        ...prev,
        [tx.id]: err instanceof Error ? err.message : 'Check failed',
      }));
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setProcessing(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const amt = Number(payoutCoins);
      await requestCreatorPayout({
        user: currentUser,
        coinsAmount: amt,
        destination: payoutDest,
      });
      onUserPatched({
        earningsBalance: Math.max(0, (currentUser.earningsBalance || 0) - amt),
      });
      setStatusMsg(`Payout request for ${amt} coins submitted.`);
      setPayoutDest('');
      await loadWalletData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Payout failed.');
    } finally {
      setProcessing(false);
    }
  };

  const handleSubmitBadgeApp = async (e: React.FormEvent) => {
    e.preventDefault();
    setProcessing(true);
    setErrorMsg(null);
    try {
      await submitVerificationApplication({
        user: currentUser,
        category: appCategory,
        reason: appReason,
        referenceUrl: appRefUrl,
      });
      setAppReason('');
      setAppRefUrl('');
      setStatusMsg('Blue Verified Badge application submitted for Admin review.');
      await loadWalletData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Application failed.',
      );
    } finally {
      setProcessing(false);
    }
  };

  const coinPacks = catalog.filter((c) => c.type === 'coin_pack');

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Wallet and Subscriptions"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl h-[88dvh] sm:h-[680px] bg-[#121216] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Coins className="w-5 h-5 text-amber-400" />
              <span>TIKEO Wallet & Subscriptions</span>
            </h2>
            <p className="text-[11px] text-zinc-400">
              {stripeEnabled
                ? 'Stripe Checkout Live · Server-verified receipts'
                : 'Sandbox Payment Mode · Server-signed HMAC-SHA256 verification'}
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

        {/* Wallet Balances Banner */}
        <div className="px-5 py-3 bg-black/60 border-b border-white/10 grid grid-cols-2 gap-3">
          <div className="p-3 rounded-2xl bg-[#0F0F12] border border-white/10">
            <p className="text-[11px] text-zinc-400">Coins Balance</p>
            <p className="font-display text-xl font-bold text-amber-400 font-mono-nums">
              {(currentUser.coinBalance || 0).toLocaleString()}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-[#0F0F12] border border-white/10">
            <p className="text-[11px] text-zinc-400">Creator Gift Earnings</p>
            <p className="font-display text-xl font-bold text-[#25F4EE] font-mono-nums">
              {(currentUser.earningsBalance || 0).toLocaleString()} coins
            </p>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="grid grid-cols-4 border-b border-white/10 text-xs font-semibold">
          {(
            [
              ['coins', 'Coins'],
              ['subscriptions', 'Verified & Pro'],
              ['earnings', 'Earnings'],
              ['history', 'Receipts'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`min-h-[44px] relative transition-colors ${
                tab === id ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {label}
              {tab === id && (
                <span className="absolute bottom-0 left-1/4 right-1/4 h-0.5 bg-[#FE2C55] rounded-full" />
              )}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {statusMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="p-3 rounded-xl bg-[#FE2C55]/10 border border-[#FE2C55]/30 text-xs text-[#FE2C55]">
              {errorMsg}
            </div>
          )}

          {/* Sandbox Checkout Confirmation Box */}
          {pendingOrder && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/40 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4" />
                  Sandbox Payment Authorization
                </span>
                <span className="text-xs font-mono-nums text-white">
                  ${pendingOrder.item.amountUsd.toFixed(2)} USD
                </span>
              </div>
              <p className="text-xs text-zinc-200">
                Item: <strong>{pendingOrder.item.label}</strong> · Order{' '}
                <span className="font-mono-nums text-zinc-400">
                  {pendingOrder.orderId}
                </span>
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => void handleConfirmSandboxPayment()}
                  className="flex-1 min-h-[42px] rounded-xl bg-[#FE2C55] text-white text-xs font-semibold"
                >
                  {processing
                    ? 'Verifying on Server...'
                    : 'Authorize Sandbox Payment'}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingOrder(null)}
                  className="min-h-[42px] px-4 rounded-xl bg-zinc-900 border border-white/10 text-xs text-zinc-300"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {tab === 'coins' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {coinPacks.map((pack) => (
                <div
                  key={pack.sku}
                  className="p-4 rounded-2xl bg-black border border-white/10 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-bold text-white flex items-center gap-1.5">
                      <Coins className="w-4 h-4 text-amber-400" />
                      {pack.label}
                    </p>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {pack.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => void handleStartCheckout(pack.sku)}
                    className="min-h-[40px] px-4 rounded-xl bg-[#FE2C55] text-white text-xs font-semibold font-mono-nums shrink-0"
                  >
                    ${pack.amountUsd.toFixed(2)}
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === 'subscriptions' && (
            <div className="space-y-5">
              {/* Paid Blue Verified Subscription */}
              <div className="p-4 rounded-2xl bg-black border border-white/10 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                      <BadgeCheck className="w-4 h-4 text-[#25F4EE]" />
                      <span>TIKEO Blue Verified Subscription</span>
                    </h3>
                    <p className="text-xs text-zinc-400 mt-1">
                      Verified badge on your profile, feed reels & comments ·
                      $4.99/mo
                    </p>
                  </div>
                  {currentUser.isVerified ? (
                    <span className="text-xs font-semibold text-[#25F4EE]">
                      Active
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() =>
                        void handleStartCheckout('verified_monthly')
                      }
                      className="min-h-[40px] px-4 rounded-xl bg-[#25F4EE] text-black text-xs font-bold shrink-0"
                    >
                      Subscribe $4.99
                    </button>
                  )}
                </div>
                {verifiedSub?.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => {
                      void cancelSubscription(currentUser.uid, 'verified').then(
                        () => {
                          onUserPatched({ isVerified: false });
                          void loadWalletData();
                        },
                      );
                    }}
                    className="text-xs text-[#FE2C55] hover:underline"
                  >
                    Cancel Verified Subscription
                  </button>
                )}
              </div>

              {/* Premium Membership */}
              <div className="p-4 rounded-2xl bg-black border border-white/10 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                      <Crown className="w-4 h-4 text-amber-400" />
                      <span>TIKEO Premium Membership</span>
                    </h3>
                    <p className="text-xs text-zinc-400 mt-1">
                      HD video downloads, 200 bonus Coins monthly & priority
                      creator tools · $9.99/mo
                    </p>
                  </div>
                  {currentUser.membershipTier === 'premium' ? (
                    <span className="text-xs font-semibold text-amber-400">
                      Active
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() =>
                        void handleStartCheckout('premium_monthly')
                      }
                      className="min-h-[40px] px-4 rounded-xl bg-amber-400 text-black text-xs font-bold shrink-0"
                    >
                      Upgrade $9.99
                    </button>
                  )}
                </div>
                {membershipSub?.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => {
                      void cancelSubscription(
                        currentUser.uid,
                        'membership',
                      ).then(() => {
                        onUserPatched({ membershipTier: 'free' });
                        void loadWalletData();
                      });
                    }}
                    className="text-xs text-[#FE2C55] hover:underline"
                  >
                    Cancel Premium Membership
                  </button>
                )}
              </div>

              {/* Free Creator Verification Application */}
              {!currentUser.isVerified && (
                <form
                  onSubmit={(e) => void handleSubmitBadgeApp(e)}
                  className="p-4 rounded-2xl bg-black border border-white/10 space-y-3"
                >
                  <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#25F4EE]" />
                    <span>Apply for Creator Verification (Free Review)</span>
                  </h3>
                  <input
                    type="text"
                    value={appCategory}
                    onChange={(e) => setAppCategory(e.target.value)}
                    placeholder="Category (e.g., Musician, Athlete, Filmmaker)"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white"
                  />
                  <input
                    type="url"
                    value={appRefUrl}
                    onChange={(e) => setAppRefUrl(e.target.value)}
                    placeholder="Portfolio / press URL (optional)"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white"
                  />
                  <textarea
                    value={appReason}
                    onChange={(e) => setAppReason(e.target.value)}
                    required
                    minLength={10}
                    rows={2}
                    placeholder="Why should your TIKEO account be verified?"
                    className="w-full p-3 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white resize-none"
                  />
                  <button
                    type="submit"
                    disabled={processing}
                    className="min-h-[42px] px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold"
                  >
                    Submit Application
                  </button>
                  {badgeApps.length > 0 && (
                    <div className="pt-2 space-y-1">
                      {badgeApps.map((app) => (
                        <p key={app.id} className="text-[11px] text-zinc-400">
                          Application ({app.category}):{' '}
                          <strong className="text-white uppercase">
                            {app.status}
                          </strong>
                        </p>
                      ))}
                    </div>
                  )}
                </form>
              )}
            </div>
          )}

          {tab === 'earnings' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-black border border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white flex items-center gap-1.5">
                    <DollarSign className="w-4 h-4 text-emerald-400" />
                    Creator Earnings Withdrawals
                  </span>
                  <span className="text-xs text-zinc-400 font-mono-nums">
                    Rate: 200 coins = $1.00 USD
                  </span>
                </div>
                <p className="text-xs text-zinc-400">
                  Estimated value: $
                  {((currentUser.earningsBalance || 0) * 0.005).toFixed(2)} USD
                </p>
              </div>

              <form
                onSubmit={(e) => void handleRequestPayout(e)}
                className="p-4 rounded-2xl bg-black border border-white/10 space-y-3"
              >
                <p className="text-xs font-semibold text-white">
                  Request Payout (Min. 100 coins)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    min={100}
                    max={Math.max(100, currentUser.earningsBalance || 0)}
                    value={payoutCoins}
                    onChange={(e) => setPayoutCoins(e.target.value)}
                    placeholder="Coins to withdraw"
                    className="min-h-[42px] px-3 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white font-mono-nums"
                  />
                  <input
                    type="text"
                    required
                    value={payoutDest}
                    onChange={(e) => setPayoutDest(e.target.value)}
                    placeholder="Payout destination (PayPal / Bank ref)"
                    className="min-h-[42px] px-3 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={
                    processing || (currentUser.earningsBalance || 0) < 100
                  }
                  className="min-h-[42px] px-4 rounded-xl bg-[#25F4EE] disabled:bg-zinc-800 disabled:text-zinc-500 text-black text-xs font-bold"
                >
                  Request Payout
                </button>
              </form>

              {payouts.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-zinc-400">
                    Payout History
                  </p>
                  {payouts.map((p) => (
                    <div
                      key={p.id}
                      className="p-3 rounded-xl bg-black border border-white/10 flex items-center justify-between text-xs"
                    >
                      <span className="text-white font-mono-nums">
                        {p.coinsAmount} coins (${p.usdValue.toFixed(2)}) ·{' '}
                        {p.destination}
                      </span>
                      <span className="uppercase font-semibold text-amber-400">
                        {p.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'history' && (
            <div className="space-y-2.5">
              {transactions.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <Receipt className="w-8 h-8 text-zinc-600 mx-auto" />
                  <p className="text-sm font-semibold text-white">
                    No receipts yet
                  </p>
                  <p className="text-xs text-zinc-500">
                    Verified purchases and gift transactions appear here.
                  </p>
                </div>
              ) : (
                transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="p-3.5 rounded-2xl bg-black border border-white/10 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">
                        {tx.label}
                      </span>
                      <span className="text-xs font-mono-nums text-emerald-400">
                        {tx.amountUsd > 0
                          ? `$${tx.amountUsd.toFixed(2)}`
                          : `${tx.coinsDelta} coins`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-500">
                      <span className="font-mono-nums truncate max-w-[220px]">
                        {tx.receiptId} · {tx.provider}
                      </span>
                      <span>{formatTimeAgo(tx.createdAt)}</span>
                    </div>
                    {tx.provider === 'sandbox' && (
                      <div className="pt-1 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => void handleVerifyReceipt(tx)}
                          className="text-[11px] font-semibold text-[#25F4EE] hover:underline"
                        >
                          Verify HMAC Signature on Server
                        </button>
                        {verifiedChecks[tx.id] && (
                          <span className="text-[11px] text-zinc-300">
                            {verifiedChecks[tx.id]}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
