import { useState } from 'react';
import { Flag, X } from 'lucide-react';
import type { UserProfile } from '../types/tikeo';
import { submitReport } from '../lib/platformService';

const REASONS = [
  'Spam or misleading',
  'Harassment or hate speech',
  'Nudity or unsafe content',
  'Impersonation or fake account',
  'Intellectual property violation',
  'Other safety concern',
];

export function ReportModal({
  target,
  currentUser,
  onClose,
  onRequireAuth,
  onSubmitted,
}: {
  target: {
    type: 'video' | 'user' | 'live';
    id: string;
    label: string;
  } | null;
  currentUser: UserProfile | null;
  onClose: () => void;
  onRequireAuth: (reason: string) => void;
  onSubmitted: (msg: string) => void;
}) {
  const [reason, setReason] = useState(REASONS[0]);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth('Sign in to submit a safety report.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await submitReport({
        reporter: currentUser,
        targetType: target.type,
        targetId: target.id,
        targetLabel: target.label,
        reason,
        details,
      });
      setDetails('');
      onSubmitted('Report submitted for moderation review.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Report content"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-[#121216] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-3xl p-5 pb-safe space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-[#FE2C55]" />
            <h3 className="font-display text-base font-bold text-white">
              Report {target.type}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-zinc-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-zinc-400">
          Reporting: <strong className="text-white">{target.label}</strong>
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div className="space-y-1.5">
            {REASONS.map((r) => (
              <label
                key={r}
                className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer ${
                  reason === r
                    ? 'bg-[#FE2C55]/10 border-[#FE2C55]/50 text-white'
                    : 'bg-black border-white/10 text-zinc-300'
                }`}
              >
                <input
                  type="radio"
                  name="report-reason"
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="accent-[#FE2C55]"
                />
                <span>{r}</span>
              </label>
            ))}
          </div>

          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            maxLength={400}
            rows={3}
            placeholder="Optional details for our safety moderators..."
            className="w-full p-3 rounded-xl bg-black border border-white/10 text-xs text-white placeholder:text-zinc-500 resize-none focus:outline-none"
          />

          {error && (
            <div className="text-xs text-[#FE2C55] bg-[#FE2C55]/10 border border-[#FE2C55]/30 rounded-xl px-3 py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[46px] rounded-xl bg-[#FE2C55] disabled:opacity-60 text-white font-semibold text-sm"
          >
            {submitting ? 'Submitting...' : 'Submit Report'}
          </button>
        </form>
      </div>
    </div>
  );
}
