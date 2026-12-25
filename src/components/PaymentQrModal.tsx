import {useEffect, useState} from 'react';
import {
  Check,
  Clock,
  Copy,
  LogOut,
  MessageCircle,
  QrCode,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type {ClientProfile, PaymentConfig} from '../types';
import {apiRequest} from '../lib/api';
import {formatINR} from '../lib/audio';

interface PaymentQrModalProps {
  open: boolean;
  forced?: boolean;
  client: ClientProfile;
  onClose: () => void;
  onSubmitted: (updatedClient: ClientProfile) => void;
  onOpenChat: () => void;
  onLogout: () => void;
}

export function PaymentQrModal({
  open,
  forced = false,
  client,
  onClose,
  onSubmitted,
  onOpenChat,
  onLogout,
}: PaymentQrModalProps) {
  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [loading, setLoading] = useState(false);
  const [utr, setUtr] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError('');
    setJustSubmitted(false);
    apiRequest<PaymentConfig>('/api/payment/info')
      .then((res) => {
        if (active) setConfig(res);
      })
      .catch(() => {
        if (active) setError('Could not load payment details right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const isPending = client.paymentStatus === 'pending' || justSubmitted;
  const upiHref =
    config && config.upiId
      ? `upi://pay?pa=${encodeURIComponent(config.upiId)}&pn=${encodeURIComponent(config.payeeName || 'BRAHMASTRA')}&am=${encodeURIComponent(String(config.monthlyAmount || 999))}&cu=INR&tn=${encodeURIComponent(`BRAHMASTRA ${client.id}`)}`
      : '';

  const copyUpi = async () => {
    if (!config?.upiId) return;
    try {
      await navigator.clipboard.writeText(config.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest<{ok: boolean; client: ClientProfile}>('/api/payment/submit', {
        method: 'POST',
        body: JSON.stringify({utr: utr.trim()}),
      });
      setJustSubmitted(true);
      setUtr('');
      onSubmitted(res.client);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit payment confirmation.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#07142B]/85 backdrop-blur-sm p-0 sm:p-4 overflow-y-auto">
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl animate-sheet-up my-auto">
        {/* Header */}
        <div className="bg-[#07142B] px-5 py-4 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#FBBF24]/15 border border-[#FBBF24]/50 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5 text-[#FBBF24]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-white truncate">
                {forced
                  ? client.plan === 'demo'
                    ? '3-Day Demo Completed'
                    : 'Monthly Plan Expired'
                  : 'Upgrade to 30-Day Plan'}
              </h2>
              <p className="text-xs text-[#FCD34D] truncate font-mono tabular-nums">
                {client.id} · {client.name}
              </p>
            </div>
          </div>
          {!forced && (
            <button
              onClick={onClose}
              aria-label="Close payment window"
              className="min-w-[38px] min-h-[38px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {forced && (
            <div className="rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/25 p-3 text-xs font-semibold text-[#BE123C]">
              {client.plan === 'demo'
                ? 'Your 3-day free demo window has ended. Pay via QR below to continue with full 30-day access.'
                : 'Your 30-day monthly plan has expired. Renew via QR below to resume live trade calls.'}
            </div>
          )}

          {loading ? (
            <div className="py-10 text-center text-sm text-[#64748B]">
              Loading payment QR…
            </div>
          ) : (
            <>
              {/* Plan Price Summary */}
              <div className="rounded-2xl bg-[#F4F6FA] border border-[#E2E8F0] p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#64748B]">
                    {config?.planLabel || 'Monthly Paid Plan (30 Days)'}
                  </p>
                  <p className="text-xs text-[#0F172A]/80 truncate mt-0.5">
                    {config?.payeeName || 'BRAHMASTRA Desk'}
                  </p>
                </div>
                <p className="font-mono tabular-nums text-2xl font-extrabold text-[#0F3D8A] shrink-0">
                  {formatINR(config?.monthlyAmount || 999, 0)}
                </p>
              </div>

              {/* QR Image */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 flex flex-col items-center justify-center text-center gap-3">
                {config?.qrImageUrl ? (
                  <img
                    src={config.qrImageUrl}
                    alt="Payment QR Code"
                    className="w-52 h-52 object-contain rounded-xl border border-[#E2E8F0] bg-white"
                  />
                ) : (
                  <div className="w-48 h-48 rounded-xl border-2 border-dashed border-[#CBD5E1] bg-[#F4F6FA] flex flex-col items-center justify-center px-4 gap-2 text-[#64748B]">
                    <QrCode className="w-10 h-10 text-[#0F3D8A]/60" />
                    <p className="text-xs leading-snug">
                      QR image not uploaded yet. Use the UPI ID below or contact Brahmastra Desk on Chat.
                    </p>
                  </div>
                )}

                {config?.upiId && (
                  <div className="w-full flex items-center justify-between gap-2 rounded-xl bg-[#F4F6FA] border border-[#E2E8F0] px-3 py-2">
                    <div className="min-w-0 text-left">
                      <p className="text-[10px] font-medium text-[#64748B]">UPI ID</p>
                      <p className="font-mono text-xs font-bold text-[#0F172A] truncate">
                        {config.upiId}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={copyUpi}
                      className="min-h-[34px] px-2.5 rounded-lg bg-white border border-[#E2E8F0] text-xs font-semibold text-[#0F3D8A] flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      {copiedUpi ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#059669]" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                )}

                {upiHref && (
                  <a
                    href={upiHref}
                    className="w-full min-h-[44px] rounded-xl bg-[#0F3D8A] hover:bg-[#0A2C66] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Smartphone className="w-4 h-4" />
                    Open UPI App (Pay {formatINR(config?.monthlyAmount || 999, 0)})
                  </a>
                )}
              </div>

              {config?.note && (
                <p className="text-xs text-[#64748B] leading-relaxed text-center">
                  {config.note}
                </p>
              )}

              {/* Payment Confirmation / Pending State */}
              {isPending ? (
                <div className="rounded-2xl bg-[#059669]/10 border border-[#059669]/25 p-4 space-y-1.5 text-center">
                  <div className="flex items-center justify-center gap-1.5 text-[#047857] font-display text-sm font-bold">
                    <Clock className="w-4 h-4" />
                    Payment Verification Pending
                  </div>
                  <p className="text-xs text-[#047857]/90">
                    Your confirmation{client.paymentRef ? ` (${client.paymentRef})` : ''} has been sent to Brahmastra Desk. Once verified, this screen unlocks automatically for 30 days.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-2.5">
                  {error && (
                    <div className="p-2.5 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/25 text-xs font-semibold text-[#BE123C]">
                      {error}
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                      UTR / Transaction Ref No. (Optional)
                    </label>
                    <input
                      type="text"
                      value={utr}
                      onChange={(e) => setUtr(e.target.value)}
                      placeholder="e.g. 432198765432"
                      maxLength={64}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E2E8F0] bg-[#F4F6FA] focus:bg-white font-mono text-sm text-[#0F172A] focus:outline-none focus:border-[#155EEF]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[46px] rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {busy ? 'Submitting…' : 'I Have Paid — Activate 30 Days'}
                  </button>
                </form>
              )}

              {/* Quick actions: Send screenshot in chat / Sign Out */}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={onOpenChat}
                  className="flex-1 min-h-[42px] rounded-xl bg-[#F4F6FA] hover:bg-[#E2E8F0] border border-[#E2E8F0] text-xs font-semibold text-[#0F3D8A] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Send Screenshot
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="min-h-[42px] px-4 rounded-xl bg-white hover:bg-[#E11D48]/10 border border-[#E2E8F0] text-xs font-semibold text-[#64748B] hover:text-[#BE123C] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
