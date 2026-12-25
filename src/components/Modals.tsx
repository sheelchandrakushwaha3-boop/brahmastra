import {useEffect, useState} from 'react';
import {
  Bookmark,
  Check,
  Search,
  Share,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {HERO_BG_SRC, LOGO_SRC, STOCKS} from '../data/marketData';
import type {ClientProfile, StockItem} from '../types';
import {apiRequest} from '../lib/api';
import {formatINR} from '../lib/audio';
import {Sparkline} from './Sparkline';

// ---- Client Login Modal (Two Separate Windows: 3-Day Demo & Paid 30-Day Client, NO OTP) ----

interface ClientLoginModalProps {
  open: boolean;
  initialMode?: 'demo' | 'paid';
  onClose: () => void;
  onSuccess: (client: ClientProfile) => void;
}

export function ClientLoginModal({
  open,
  initialMode = 'demo',
  onClose,
  onSuccess,
}: ClientLoginModalProps) {
  const [mode, setMode] = useState<'demo' | 'paid'>(initialMode);
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError('');
    }
  }, [open, initialMode]);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const digits = mobile.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(digits)) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{client: ClientProfile}>('/api/auth/client-login', {
        method: 'POST',
        body: JSON.stringify({
          mobile: digits,
          email: email.trim().toLowerCase(),
          name: name.trim(),
          mode,
        }),
      });
      setMobile('');
      setEmail('');
      setName('');
      onSuccess(res.client);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in right now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#07142B]/70 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl animate-sheet-up">
        <div
          className="relative px-6 pt-5 pb-4 text-white"
          style={{
            backgroundColor: '#07142B',
            backgroundImage: `linear-gradient(180deg, rgba(7,20,43,0.78), rgba(7,20,43,0.96)), url(${HERO_BG_SRC})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        >
          <button
            onClick={onClose}
            aria-label="Close login"
            className="absolute top-3 right-3 min-w-[40px] min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={LOGO_SRC}
            alt="BRAHMASTRA logo"
            referrerPolicy="no-referrer"
            className="w-11 h-11 rounded-xl border border-[#FBBF24]/60 object-cover"
          />
          <h2 className="font-display text-xl font-bold mt-2.5">
            {mode === 'demo' ? '3-Day Free Demo Access' : 'Paid Client Sign In'}
          </h2>
          <p className="text-xs text-white/75 mt-1 leading-relaxed">
            {mode === 'demo'
              ? 'Try BRAHMASTRA free for 3 days with just Mobile & Email (No OTP). After 3 days, Payment QR opens automatically to continue.'
              : 'Registered monthly clients (30-day active plan). Enter your registered Mobile & Email — No OTP required.'}
          </p>

          {/* Two Separate Window Tabs */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-white/10 rounded-xl mt-3.5 border border-white/10">
            <button
              type="button"
              onClick={() => {
                setMode('demo');
                setError('');
              }}
              className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mode === 'demo'
                  ? 'bg-[#FBBF24] text-[#07142B]'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              Demo (3 Days Free)
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('paid');
                setError('');
              }}
              className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mode === 'paid'
                  ? 'bg-[#059669] text-white'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              Paid (30 Days)
            </button>
          </div>
        </div>

        <form onSubmit={submit} className="p-5 sm:p-6 space-y-3.5">
          {error && (
            <div className="p-3 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/25 text-xs font-semibold text-[#BE123C]">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              10-Digit Indian Mobile Number
            </label>
            <div className="flex items-center rounded-xl border border-[#E2E8F0] bg-[#F4F6FA] focus-within:bg-white focus-within:border-[#155EEF] focus-within:ring-2 focus-within:ring-[#155EEF]/20 overflow-hidden">
              <span className="px-3 text-sm font-mono font-semibold text-[#64748B] border-r border-[#E2E8F0]">
                +91
              </span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="9876543210"
                className="flex-1 min-h-[46px] px-3 bg-transparent font-mono tabular-nums text-sm text-[#0F172A] focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Email Address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E2E8F0] bg-[#F4F6FA] focus:bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#155EEF] focus:ring-2 focus:ring-[#155EEF]/20"
              required
            />
          </div>

          {mode === 'demo' && (
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Full Name (Optional)
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E2E8F0] bg-[#F4F6FA] focus:bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#155EEF] focus:ring-2 focus:ring-[#155EEF]/20"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className={`w-full min-h-[48px] mt-1 rounded-xl text-white text-sm font-bold transition-colors disabled:opacity-50 cursor-pointer ${
              mode === 'demo'
                ? 'bg-[#155EEF] hover:bg-[#1049BE]'
                : 'bg-[#059669] hover:bg-[#047857]'
            }`}
          >
            {busy
              ? 'Signing In…'
              : mode === 'demo'
                ? 'Start 3-Day Free Demo'
                : 'Sign In to Paid Account'}
          </button>

          <p className="text-[11px] text-[#64748B] text-center">
            {mode === 'demo'
              ? 'No OTP required · Instant ID (BRH-1001…) · Auto Payment QR after 3 days.'
              : 'Registered monthly clients stay signed in for 30 days (No OTP).'}
          </p>
        </form>
      </div>
    </div>
  );
}

// ---- Desk Console Login / First-Run Setup Modal (Never shown to signed-in Clients) ----

interface DeskLoginModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onEmployeeSuccess: (employee: {id: string; name: string; mobile: string; email: string}) => void;
}

export function DeskLoginModal({
  open,
  onClose,
  onSuccess,
  onEmployeeSuccess,
}: DeskLoginModalProps) {
  const [mode, setMode] = useState<'owner' | 'employee'>('owner');
  const [setupRequired, setSetupRequired] = useState<boolean | null>(null);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setPassword('');
    setConfirm('');
    setIdentifier('');
    setMode('owner');
    apiRequest<{setupRequired: boolean}>('/api/desk/status')
      .then((res) => setSetupRequired(res.setupRequired))
      .catch(() => setSetupRequired(false));
  }, [open]);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (mode === 'employee') {
      if (!identifier.trim() || password.length < 6) {
        setError('Enter your Employee ID/email and password.');
        return;
      }
      setBusy(true);
      try {
        const res = await apiRequest<{
          employee: {id: string; name: string; mobile: string; email: string};
        }>('/api/desk/employee-login', {
          method: 'POST',
          body: JSON.stringify({identifier: identifier.trim(), password}),
        });
        setPassword('');
        setIdentifier('');
        onEmployeeSuccess(res.employee);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Employee sign in failed.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (setupRequired && password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await apiRequest(setupRequired ? '/api/desk/setup' : '/api/desk/login', {
        method: 'POST',
        body: JSON.stringify({password}),
      });
      setPassword('');
      setConfirm('');
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#07142B]/75 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl animate-sheet-up">
        <div className="bg-[#07142B] px-6 py-5 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#FBBF24]" />
            <h2 className="font-display text-lg font-bold">
              {mode === 'employee'
                ? 'Employee Sign In'
                : setupRequired
                  ? 'Set Up Desk Password'
                  : 'Desk Console Sign In'}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="min-w-[38px] min-h-[38px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="p-6 space-y-3.5">
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F6FA] rounded-xl border border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => {
                setMode('owner');
                setError('');
              }}
              className={`min-h-[36px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mode === 'owner' ? 'bg-[#0F3D8A] text-white' : 'text-[#64748B]'
              }`}
            >
              Owner Desk
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('employee');
                setError('');
              }}
              className={`min-h-[36px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mode === 'employee' ? 'bg-[#0F3D8A] text-white' : 'text-[#64748B]'
              }`}
            >
              Employee Login
            </button>
          </div>

          {mode === 'owner' && setupRequired && (
            <p className="text-xs text-[#64748B] leading-relaxed">
              Create the Desk password (minimum 6 characters). This locks setup immediately and keeps all permissions restricted to this password.
            </p>
          )}
          {mode === 'employee' && (
            <p className="text-xs text-[#64748B] leading-relaxed">
              Sign in with your assigned Employee ID (e.g. EMP-101) or email to chat with clients and share screenshots or stock cards.
            </p>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/25 text-xs font-semibold text-[#BE123C]">
              {error}
            </div>
          )}
          {mode === 'employee' && (
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Employee ID or Email
              </label>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="EMP-101 or staff@email.com"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E2E8F0] bg-[#F4F6FA] focus:bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#0F3D8A]"
                required
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              {mode === 'owner' && setupRequired ? 'New Password' : 'Password'}
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E2E8F0] bg-[#F4F6FA] focus:bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#0F3D8A]"
              required
            />
          </div>
          {mode === 'owner' && setupRequired && (
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Confirm Password
              </label>
              <input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Re-enter password"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E2E8F0] bg-[#F4F6FA] focus:bg-white text-sm text-[#0F172A] focus:outline-none focus:border-[#0F3D8A]"
                required
              />
            </div>
          )}
          <button
            type="submit"
            disabled={busy || (mode === 'owner' && setupRequired === null)}
            className="w-full min-h-[48px] rounded-xl bg-[#0F3D8A] hover:bg-[#0A2C66] text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
          >
            {busy
              ? 'Verifying…'
              : mode === 'employee'
                ? 'Sign In to Chats'
                : setupRequired
                  ? 'Save Password & Sign In'
                  : 'Unlock Desk'}
          </button>
        </form>
      </div>
    </div>
  );
}

// ---- Global Search Modal ----

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelectStock: (stock: StockItem) => void;
  onCheckLivePrice?: (symbol: string) => void;
}

export function SearchModal({
  open,
  onClose,
  onSelectStock,
  onCheckLivePrice,
}: SearchModalProps) {
  const [query, setQuery] = useState('');
  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matches = STOCKS.filter(
    (s) =>
      !q ||
      s.symbol.toLowerCase().includes(q) ||
      s.name.toLowerCase().includes(q) ||
      s.sector.toLowerCase().includes(q)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-[#07142B]/65 backdrop-blur-sm p-3 sm:pt-16">
      <div className="w-full max-w-lg bg-white rounded-3xl overflow-hidden shadow-2xl animate-sheet-up">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-[#E2E8F0]">
          <Search className="w-5 h-5 text-[#64748B] shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any NSE/BSE stock, symbol, sector…"
            className="flex-1 min-h-[40px] text-sm text-[#0F172A] focus:outline-none"
          />
          <button
            onClick={onClose}
            aria-label="Close search"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#64748B] hover:bg-[#F4F6FA] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {onCheckLivePrice && query.trim().length >= 2 && (
          <button
            onClick={() => {
              onCheckLivePrice(query.trim().toUpperCase());
              setQuery('');
              onClose();
            }}
            className="w-full px-4 py-3 bg-[#0F3D8A]/[0.06] hover:bg-[#0F3D8A]/[0.12] border-b border-[#E2E8F0] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
          >
            <span className="text-sm font-bold text-[#0F3D8A] truncate">
              Check live NSE/BSE price for &ldquo;{query.trim().toUpperCase()}&rdquo;
            </span>
            <span className="text-xs font-semibold text-[#155EEF] shrink-0">Live lookup</span>
          </button>
        )}
        <div className="max-h-[60vh] overflow-y-auto divide-y divide-[#E2E8F0]">
          {matches.map((s) => (
            <button
              key={s.symbol}
              onClick={() => {
                onSelectStock(s);
                onClose();
              }}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F4F6FA] text-left min-h-[56px] cursor-pointer"
            >
              <div className="min-w-0">
                <p className="font-display text-sm font-bold text-[#0F172A]">{s.symbol}</p>
                <p className="text-xs text-[#64748B] truncate">
                  {s.name} · {s.sector}
                </p>
              </div>
              <div className="text-right font-mono tabular-nums shrink-0">
                <p className="text-sm font-bold text-[#0F172A]">{formatINR(s.price)}</p>
                <p
                  className={`text-xs font-semibold ${
                    s.changePct >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
                  }`}
                >
                  {s.changePct >= 0 ? '+' : ''}
                  {s.changePct.toFixed(2)}%
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---- Stock Detail Modal ----

interface StockDetailModalProps {
  stock: StockItem | null;
  saved: boolean;
  onToggleWatch: (symbol: string) => void;
  onClose: () => void;
}

export function StockDetailModal({
  stock,
  saved,
  onToggleWatch,
  onClose,
}: StockDetailModalProps) {
  if (!stock) return null;
  const up = stock.changePct >= 0;
  const rangePct = Math.max(
    0,
    Math.min(100, ((stock.price - stock.low52w) / (stock.high52w - stock.low52w || 1)) * 100)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#07142B]/70 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl animate-sheet-up">
        <div className="px-6 pt-5 pb-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
          <div>
            <p className="text-xs text-[#64748B]">
              {stock.exchange} · {stock.sector}
            </p>
            <h2 className="font-display text-xl font-extrabold text-[#0F172A]">
              {stock.symbol}
            </h2>
            <p className="text-xs text-[#64748B]">{stock.name}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close detail"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-[#F4F6FA] flex items-center justify-center text-[#0F172A] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-mono tabular-nums text-3xl font-bold text-[#0F172A]">
                {formatINR(stock.price)}
              </p>
              <p
                className={`font-mono tabular-nums text-sm font-bold mt-0.5 ${
                  up ? 'text-[#059669]' : 'text-[#E11D48]'
                }`}
              >
                {up ? '+' : ''}
                {stock.change.toFixed(2)} ({up ? '+' : ''}
                {stock.changePct.toFixed(2)}%)
              </p>
            </div>
            <Sparkline data={stock.spark} positive={up} width={112} height={42} />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-mono tabular-nums text-[#64748B]">
              <span>52W Low {formatINR(stock.low52w, 0)}</span>
              <span>52W High {formatINR(stock.high52w, 0)}</span>
            </div>
            <div className="h-2 rounded-full bg-[#E2E8F0] relative overflow-hidden">
              <div
                className="h-full bg-[#0F3D8A] rounded-full"
                style={{width: `${rangePct}%`}}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 font-mono tabular-nums">
            <div className="rounded-xl bg-[#F4F6FA] p-3">
              <p className="font-sans text-[11px] text-[#64748B]">RSI (14)</p>
              <p className="text-sm font-bold text-[#0F172A] mt-0.5">{stock.rsi}</p>
            </div>
            <div className="rounded-xl bg-[#F4F6FA] p-3">
              <p className="font-sans text-[11px] text-[#64748B]">Delivery %</p>
              <p className="text-sm font-bold text-[#0F172A] mt-0.5">{stock.deliveryPct}%</p>
            </div>
            <div className="rounded-xl bg-[#F4F6FA] p-3">
              <p className="font-sans text-[11px] text-[#64748B]">P/E · ROE</p>
              <p className="text-sm font-bold text-[#0F172A] mt-0.5">
                {stock.pe} · {stock.roe}%
              </p>
            </div>
          </div>

          <p className="text-sm text-[#0F172A]/85 leading-relaxed">{stock.summary}</p>

          <button
            onClick={() => onToggleWatch(stock.symbol)}
            className={`w-full min-h-[46px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              saved
                ? 'bg-[#059669] text-white hover:bg-[#047857]'
                : 'bg-[#0F3D8A] text-white hover:bg-[#0A2C66]'
            }`}
          >
            {saved ? (
              <>
                <Check className="w-4 h-4" /> Saved in Watchlist
              </>
            ) : (
              <>
                <Bookmark className="w-4 h-4" /> Add to Watchlist
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---- Android & iPhone Install Guide Modal ----

interface InstallGuideModalProps {
  open: boolean;
  onClose: () => void;
  isInstallable?: boolean;
  isIOS?: boolean;
  onNativeInstall?: () => void;
}

export function InstallGuideModal({
  open,
  onClose,
  isInstallable,
  isIOS,
  onNativeInstall,
}: InstallGuideModalProps) {
  const [copiedLink, setCopiedLink] = useState(false);

  if (!open) return null;

  const copyCurrentUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#07142B]/70 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl animate-sheet-up">
        <div className="bg-[#07142B] px-6 py-5 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-5 h-5 text-[#FBBF24]" />
            <h2 className="font-display text-lg font-bold">Install BRAHMASTRA App</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="min-w-[38px] min-h-[38px] rounded-xl bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 space-y-4">
          {isInstallable && onNativeInstall && (
            <button
              onClick={() => {
                onNativeInstall();
                onClose();
              }}
              className="w-full min-h-[48px] rounded-xl bg-[#FBBF24] hover:bg-[#FCD34D] text-[#07142B] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Smartphone className="w-4 h-4" />
              Install Now (1-Tap)
            </button>
          )}

          <div className={`space-y-1.5 ${isIOS ? 'opacity-75' : ''}`}>
            <h3 className="font-display text-sm font-bold text-[#0F3D8A]">
              Android (Chrome Browser)
            </h3>
            <ol className="text-sm text-[#0F172A]/85 space-y-1 list-decimal list-inside">
              <li>Open this link in <strong>Google Chrome</strong>.</li>
              <li>Tap the <strong>3 dots (⋮)</strong> menu in the top-right corner.</li>
              <li>Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>).</li>
              <li>Confirm <strong>Install</strong> — app icon appears on your home screen.</li>
            </ol>
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] space-y-1.5">
            <h3 className="font-display text-sm font-bold text-[#0F3D8A] flex items-center gap-1.5">
              iPhone / iPad (Safari Browser)
              <Share className="w-3.5 h-3.5" />
            </h3>
            <ol className="text-sm text-[#0F172A]/85 space-y-1 list-decimal list-inside">
              <li>Open this link in <strong>Safari</strong>.</li>
              <li>Tap the <strong>Share (□↑)</strong> button at the bottom.</li>
              <li>Tap <strong>Add to Home Screen</strong> → <strong>Add</strong>.</li>
            </ol>
          </div>

          <div className="pt-2 flex gap-2.5">
            <button
              onClick={copyCurrentUrl}
              className="flex-1 min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#F4F6FA] hover:bg-[#E2E8F0] text-[#0F172A] text-sm font-semibold cursor-pointer transition-colors"
            >
              {copiedLink ? 'Link Copied!' : 'Copy App Link'}
            </button>
            <button
              onClick={onClose}
              className="flex-1 min-h-[44px] rounded-xl bg-[#0F3D8A] hover:bg-[#0A2C66] text-white text-sm font-bold cursor-pointer transition-colors"
            >
              Got It
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
