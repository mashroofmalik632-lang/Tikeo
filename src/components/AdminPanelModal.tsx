import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Ban,
  Check,
  Flag,
  Radio,
  Receipt,
  ShieldAlert,
  Users,
  Video,
  X,
} from 'lucide-react';
import type {
  LiveStreamSession,
  ModerationReport,
  PaymentTransaction,
  PayoutRequest,
  SupportTicket,
  UserProfile,
  VerificationApplication,
  VideoPost,
} from '../types/tikeo';
import {
  adminCloseSupportTicket,
  adminCompletePayout,
  adminResolveReport,
  adminReviewVerificationApp,
  adminSetUserSuspended,
  adminSetUserVerified,
  adminUpdateVideoModeration,
  endLiveStream,
  fetchAdminDashboardData,
} from '../lib/platformService';
import { verifyReceiptOnServer } from '../lib/apiClient';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

export function AdminPanelModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<
    'overview' | 'users' | 'badges' | 'moderation' | 'payments' | 'live'
  >('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [videos, setVideos] = useState<VideoPost[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [apps, setApps] = useState<VerificationApplication[]>([]);
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [liveStreams, setLiveStreams] = useState<LiveStreamSession[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [payouts, setPayouts] = useState<PayoutRequest[]>([]);
  const [sigResults, setSigResults] = useState<Record<string, string>>({});

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminDashboardData();
      setUsers(data.users);
      setVideos(data.videos);
      setReports(data.reports);
      setApps(data.applications);
      setTransactions(data.transactions);
      setLiveStreams(data.liveStreams);
      setTickets(data.tickets);
      setPayouts(data.payouts);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Admin permissions required.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    void loadAll();
  }, [open]);

  if (!open) return null;

  const totalRevenueUsd = transactions
    .filter((t) => t.amountUsd > 0 && t.status === 'verified')
    .reduce((sum, t) => sum + t.amountUsd, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Admin Panel"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-4xl h-[90dvh] sm:h-[720px] bg-[#121216] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-[#FE2C55]" />
              <span>TIKEO Admin Control Center</span>
            </h2>
            <p className="text-xs text-zinc-400">
              RBAC-enforced platform governance, verification, payments & LIVE moderation
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-zinc-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center overflow-x-auto no-scrollbar border-b border-white/10 text-xs font-semibold px-2">
          {(
            [
              ['overview', 'Analytics'],
              ['users', `Users (${users.length})`],
              ['badges', `Badges (${apps.filter((a) => a.status === 'pending').length})`],
              ['moderation', `Reports (${reports.filter((r) => r.status === 'open').length})`],
              ['payments', 'Payments'],
              ['live', `LIVE (${liveStreams.filter((l) => l.status === 'live').length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`min-h-[44px] px-4 whitespace-nowrap relative ${
                tab === id ? 'text-white' : 'text-zinc-500'
              }`}
            >
              {label}
              {tab === id && (
                <span className="absolute bottom-0 left-3 right-3 h-0.5 bg-[#FE2C55] rounded-full" />
              )}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading ? (
            <p className="text-sm text-zinc-400 text-center py-12">
              Loading platform telemetry...
            </p>
          ) : error ? (
            <div className="p-4 rounded-2xl bg-[#FE2C55]/10 border border-[#FE2C55]/30 text-xs text-[#FE2C55]">
              {error}
            </div>
          ) : (
            <>
              {tab === 'overview' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="p-4 rounded-2xl bg-black border border-white/10">
                      <p className="text-xs text-zinc-400 flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-[#25F4EE]" />
                        Registered Users
                      </p>
                      <p className="font-display text-2xl font-bold text-white font-mono-nums mt-1">
                        {users.length}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-black border border-white/10">
                      <p className="text-xs text-zinc-400 flex items-center gap-1.5">
                        <Video className="w-4 h-4 text-[#FE2C55]" />
                        Public Videos
                      </p>
                      <p className="font-display text-2xl font-bold text-white font-mono-nums mt-1">
                        {videos.length}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-black border border-white/10">
                      <p className="text-xs text-zinc-400 flex items-center gap-1.5">
                        <Receipt className="w-4 h-4 text-emerald-400" />
                        Sandbox Revenue
                      </p>
                      <p className="font-display text-2xl font-bold text-emerald-400 font-mono-nums mt-1">
                        ${totalRevenueUsd.toFixed(2)}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-black border border-white/10">
                      <p className="text-xs text-zinc-400">Verified Accounts</p>
                      <p className="font-display text-2xl font-bold text-[#25F4EE] font-mono-nums mt-1">
                        {users.filter((u) => u.isVerified).length}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-black border border-white/10">
                      <p className="text-xs text-zinc-400">Open Reports</p>
                      <p className="font-display text-2xl font-bold text-amber-400 font-mono-nums mt-1">
                        {reports.filter((r) => r.status === 'open').length}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-black border border-white/10">
                      <p className="text-xs text-zinc-400">Active LIVE Rooms</p>
                      <p className="font-display text-2xl font-bold text-[#FE2C55] font-mono-nums mt-1">
                        {liveStreams.filter((l) => l.status === 'live').length}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {tab === 'users' && (
                <div className="space-y-2.5">
                  {users.map((u) => (
                    <div
                      key={u.uid}
                      className="p-3.5 rounded-2xl bg-black border border-white/10 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar src={u.photoURL} alt={u.displayName} size="md" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-bold text-white truncate">
                              {u.displayName}
                            </span>
                            <VerifiedBadge verified={u.isVerified} size="xs" />
                            {u.isSuspended && (
                              <span className="text-[10px] text-[#FE2C55] font-bold uppercase">
                                Suspended
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-400 truncate">
                            @{u.username} · {u.followersCount} followers ·{' '}
                            {u.coinBalance || 0} coins
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const next = !u.isVerified;
                            void adminSetUserVerified(u.uid, next).then(() =>
                              setUsers((prev) =>
                                prev.map((x) =>
                                  x.uid === u.uid ? { ...x, isVerified: next } : x,
                                ),
                              ),
                            );
                          }}
                          className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 ${
                            u.isVerified
                              ? 'bg-zinc-800 text-zinc-200'
                              : 'bg-[#25F4EE] text-black'
                          }`}
                        >
                          <BadgeCheck className="w-3.5 h-3.5" />
                          <span>{u.isVerified ? 'Revoke Badge' : 'Verify'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = !u.isSuspended;
                            void adminSetUserSuspended(u.uid, next).then(() =>
                              setUsers((prev) =>
                                prev.map((x) =>
                                  x.uid === u.uid ? { ...x, isSuspended: next } : x,
                                ),
                              ),
                            );
                          }}
                          className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 ${
                            u.isSuspended
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-[#FE2C55]/20 text-[#FE2C55]'
                          }`}
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>{u.isSuspended ? 'Unsuspend' : 'Suspend'}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {tab === 'badges' && (
                <div className="space-y-3">
                  {apps.length === 0 ? (
                    <p className="text-xs text-zinc-500 text-center py-8">
                      No Blue Badge applications yet.
                    </p>
                  ) : (
                    apps.map((app) => (
                      <div
                        key={app.id}
                        className="p-4 rounded-2xl bg-black border border-white/10 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-white">
                            @{app.username} · {app.category}
                          </span>
                          <span className="text-xs uppercase font-semibold text-[#25F4EE]">
                            {app.status}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-300">{app.reason}</p>
                        {app.referenceUrl && (
                          <p className="text-[11px] text-zinc-500 truncate">
                            Ref: {app.referenceUrl}
                          </p>
                        )}
                        {app.status === 'pending' && (
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                void adminReviewVerificationApp(
                                  app,
                                  'approved',
                                  'Approved by TIKEO Admin',
                                ).then(() => void loadAll());
                              }}
                              className="min-h-[36px] px-3.5 rounded-xl bg-emerald-500 text-black text-xs font-bold flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Approve & Grant Badge
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void adminReviewVerificationApp(
                                  app,
                                  'rejected',
                                  'Does not meet criteria yet',
                                ).then(() => void loadAll());
                              }}
                              className="min-h-[36px] px-3.5 rounded-xl bg-zinc-800 text-zinc-200 text-xs font-semibold"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {tab === 'moderation' && (
                <div className="space-y-5">
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Flag className="w-3.5 h-3.5 text-[#FE2C55]" />
                      Safety Reports ({reports.length})
                    </h3>
                    {reports.map((r) => (
                      <div
                        key={r.id}
                        className="p-3.5 rounded-2xl bg-black border border-white/10 space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-white">
                            [{r.targetType.toUpperCase()}] {r.targetLabel}
                          </span>
                          <span className="uppercase text-amber-400 font-semibold">
                            {r.status}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-300">
                          Reason: {r.reason} · By @{r.reporterUsername}
                        </p>
                        {r.details && (
                          <p className="text-xs text-zinc-400">{r.details}</p>
                        )}
                        {r.status === 'open' && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                void adminResolveReport(r, 'resolved_removed').then(
                                  () => void loadAll(),
                                )
                              }
                              className="min-h-[34px] px-3 rounded-xl bg-[#FE2C55] text-white text-xs font-semibold"
                            >
                              Remove / Suspend Target
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void adminResolveReport(r, 'dismissed').then(
                                  () => void loadAll(),
                                )
                              }
                              className="min-h-[34px] px-3 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-semibold"
                            >
                              Dismiss
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                      Video Moderation ({videos.length})
                    </h3>
                    {videos.slice(0, 20).map((v) => (
                      <div
                        key={v.id}
                        className="p-3 rounded-2xl bg-black border border-white/10 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-white truncate">
                            @{v.authorUsername}: {v.caption || 'Untitled'}
                          </p>
                          <p className="text-[11px] text-zinc-400">
                            Status: {v.moderationStatus || 'active'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              void adminUpdateVideoModeration(
                                v,
                                v.moderationStatus === 'removed'
                                  ? 'active'
                                  : 'removed',
                              ).then(() => void loadAll())
                            }
                            className="min-h-[34px] px-3 rounded-xl bg-zinc-800 text-white text-xs"
                          >
                            {v.moderationStatus === 'removed'
                              ? 'Restore'
                              : 'Remove'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {tickets.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                        Support Tickets ({tickets.length})
                      </h3>
                      {tickets.map((t) => (
                        <div
                          key={t.id}
                          className="p-3 rounded-2xl bg-black border border-white/10 flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-white">
                              @{t.username}: {t.subject}
                            </p>
                            <p className="text-zinc-400">{t.message}</p>
                          </div>
                          {t.status === 'open' && (
                            <button
                              type="button"
                              onClick={() =>
                                void adminCloseSupportTicket(t.id).then(
                                  () => void loadAll(),
                                )
                              }
                              className="min-h-[34px] px-3 rounded-xl bg-emerald-500 text-black font-bold shrink-0"
                            >
                              Resolve
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === 'payments' && (
                <div className="space-y-4">
                  <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                    Verified Payment Receipts ({transactions.length})
                  </h3>
                  {transactions.map((tx) => (
                    <div
                      key={tx.id}
                      className="p-3.5 rounded-2xl bg-black border border-white/10 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">{tx.label}</span>
                        <span className="font-mono-nums text-emerald-400">
                          {tx.amountUsd > 0
                            ? `$${tx.amountUsd.toFixed(2)}`
                            : `${tx.coinsDelta} coins`}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 font-mono-nums">
                        UID: {tx.uid} · Receipt: {tx.receiptId}
                      </p>
                      {tx.provider === 'sandbox' && (
                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              void verifyReceiptOnServer({
                                receiptId: tx.receiptId,
                                uid: tx.uid,
                                sku: tx.sku,
                                amountUsd: tx.amountUsd,
                                coins: Math.max(0, tx.coinsDelta),
                                verifiedAt:
                                  tx.createdAt &&
                                  typeof tx.createdAt === 'object' &&
                                  'toDate' in tx.createdAt
                                    ? (tx.createdAt as { toDate: () => Date })
                                        .toDate()
                                        .toISOString()
                                    : new Date().toISOString(),
                                provider: tx.provider,
                                receiptSignature: tx.receiptSignature,
                              }).then((res) =>
                                setSigResults((prev) => ({
                                  ...prev,
                                  [tx.id]: res.valid ? 'HMAC Valid' : res.note,
                                })),
                              );
                            }}
                            className="text-[#25F4EE] font-semibold hover:underline"
                          >
                            Verify Server Signature
                          </button>
                          {sigResults[tx.id] && (
                            <span className="text-zinc-300">
                              {sigResults[tx.id]}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}

                  {payouts.length > 0 && (
                    <div className="space-y-2 pt-3 border-t border-white/10">
                      <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                        Creator Payout Requests
                      </h3>
                      {payouts.map((p) => (
                        <div
                          key={p.id}
                          className="p-3 rounded-2xl bg-black border border-white/10 flex items-center justify-between text-xs"
                        >
                          <span className="text-white">
                            @{p.username}: {p.coinsAmount} coins ($
                            {p.usdValue.toFixed(2)}) → {p.destination}
                          </span>
                          {p.status === 'pending' ? (
                            <button
                              type="button"
                              onClick={() =>
                                void adminCompletePayout(p.id).then(
                                  () => void loadAll(),
                                )
                              }
                              className="min-h-[34px] px-3 rounded-xl bg-emerald-500 text-black font-bold"
                            >
                              Mark Paid
                            </button>
                          ) : (
                            <span className="text-emerald-400 uppercase font-semibold">
                              Completed
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === 'live' && (
                <div className="space-y-2.5">
                  {liveStreams.length === 0 ? (
                    <p className="text-xs text-zinc-500 text-center py-8">
                      No LIVE sessions recorded yet.
                    </p>
                  ) : (
                    liveStreams.map((s) => (
                      <div
                        key={s.id}
                        className="p-3.5 rounded-2xl bg-black border border-white/10 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-bold text-white flex items-center gap-1.5">
                            <Radio
                              className={`w-3.5 h-3.5 ${
                                s.status === 'live'
                                  ? 'text-[#FE2C55]'
                                  : 'text-zinc-500'
                              }`}
                            />
                            {s.title}
                          </p>
                          <p className="text-zinc-400 mt-0.5">
                            @{s.hostUsername} · {s.status.toUpperCase()} ·{' '}
                            {s.giftsCoinsTotal} gift coins
                          </p>
                        </div>
                        {s.status === 'live' && (
                          <button
                            type="button"
                            onClick={() =>
                              void endLiveStream(s.id).then(() => void loadAll())
                            }
                            className="min-h-[34px] px-3 rounded-xl bg-[#FE2C55] text-white font-semibold"
                          >
                            End Stream
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
