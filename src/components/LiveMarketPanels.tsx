import {useCallback, useEffect, useState} from 'react';
import {
  AlertCircle,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  RefreshCw,
  Search,
  Tv,
} from 'lucide-react';
import type {
  LiveFiiDiiResult,
  LiveQuoteResult,
  LiveTvCallsResult,
  SourceCitation,
} from '../types';
import {apiRequest} from '../lib/api';
import {FII_DII_FLOWS} from '../data/marketData';
import {formatINR, formatTimeAgo} from '../lib/audio';

function SourceLinks({sources}: {sources: SourceCitation[]}) {
  if (!sources || sources.length === 0) return null;
  return (
    <div className="pt-2.5 border-t border-[#E2E8F0] flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <span className="text-[11px] font-medium text-[#64748B]">Sources:</span>
      {sources.slice(0, 4).map((s) => {
        let host = s.title || '';
        if (!host) {
          try {
            host = new URL(s.url).hostname.replace(/^www\./, '');
          } catch {
            host = 'Source';
          }
        }
        return (
          <a
            key={s.url}
            href={s.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] font-semibold text-[#155EEF] hover:text-[#1049BE] inline-flex items-center gap-1 max-w-[180px] truncate"
          >
            <span className="truncate">{host}</span>
            <ExternalLink className="w-3 h-3 shrink-0" />
          </a>
        );
      })}
    </div>
  );
}

// ---- 1. Live NSE / BSE Share Price Checker ----

const QUICK_SYMBOLS = ['RELIANCE', 'HDFCBANK', 'TCS', 'TATAMOTORS', 'ZOMATO', 'IRCTC'];

interface LiveQuoteCheckerProps {
  initialQuery?: string;
}

export function LiveQuoteChecker({initialQuery = ''}: LiveQuoteCheckerProps) {
  const [query, setQuery] = useState(initialQuery);
  const [result, setResult] = useState<LiveQuoteResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const lookup = useCallback(async (rawSymbol: string, refresh = false) => {
    const sym = rawSymbol.trim();
    if (sym.length < 2) {
      setError('Enter an NSE/BSE stock symbol or name (e.g. RELIANCE, TCS, ZOMATO).');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest<LiveQuoteResult>(
        `/api/market/quote?symbol=${encodeURIComponent(sym)}${refresh ? '&refresh=1' : ''}`
      );
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch live quote.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialQuery && initialQuery.trim().length >= 2) {
      setQuery(initialQuery);
      lookup(initialQuery, false);
    }
  }, [initialQuery, lookup]);

  return (
    <section className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 space-y-3.5">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-bold text-[#0F172A]">
            Live NSE / BSE Share Price Check
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Search any listed stock to fetch latest web-grounded market price and key levels.
          </p>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          lookup(query, false);
        }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type symbol or company (e.g. RELIANCE, ZOMATO, IRCTC)…"
            className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-[#F4F6FA] border border-[#E2E8F0] focus:bg-white focus:border-[#155EEF] focus:outline-none text-sm text-[#0F172A] placeholder:text-[#64748B]"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="min-h-[44px] px-4 rounded-xl bg-[#155EEF] hover:bg-[#1049BE] text-white text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 disabled:opacity-50 transition-colors cursor-pointer"
        >
          {loading ? 'Checking…' : 'Check Price'}
        </button>
      </form>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {QUICK_SYMBOLS.map((sym) => (
          <button
            key={sym}
            type="button"
            onClick={() => {
              setQuery(sym);
              lookup(sym, false);
            }}
            disabled={loading}
            className="min-h-[34px] px-3 rounded-lg bg-[#F4F6FA] hover:bg-[#E2E8F0]/80 text-xs font-mono font-semibold text-[#0F3D8A] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
          >
            {sym}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/25 text-xs font-semibold text-[#BE123C] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="rounded-xl bg-[#F4F6FA] border border-[#E2E8F0] p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-[#64748B]">
                {result.exchange} · {result.asOf}
              </p>
              <h3 className="font-display text-lg font-extrabold text-[#0F172A]">
                {result.symbol}{' '}
                <span className="font-sans text-xs font-medium text-[#64748B]">
                  {result.companyName}
                </span>
              </h3>
            </div>
            <div className="text-right font-mono tabular-nums">
              <p className="text-2xl font-bold text-[#0F172A]">{result.price}</p>
              <p
                className={`text-xs font-bold ${
                  result.isPositive ? 'text-[#059669]' : 'text-[#E11D48]'
                }`}
              >
                {result.change}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums">
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-2.5">
              <p className="font-sans text-[10px] text-[#64748B]">Day Range</p>
              <p className="text-xs font-bold text-[#0F172A] mt-0.5 truncate">{result.dayRange}</p>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-2.5">
              <p className="font-sans text-[10px] text-[#64748B]">52W Range</p>
              <p className="text-xs font-bold text-[#0F172A] mt-0.5 truncate">{result.week52Range}</p>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-2.5">
              <p className="font-sans text-[10px] text-[#64748B]">Market Cap</p>
              <p className="text-xs font-bold text-[#0F172A] mt-0.5 truncate">{result.marketCap}</p>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-2.5">
              <p className="font-sans text-[10px] text-[#64748B]">P/E Ratio</p>
              <p className="text-xs font-bold text-[#0F172A] mt-0.5 truncate">{result.peRatio}</p>
            </div>
          </div>

          {result.note && (
            <p className="text-xs text-[#0F172A]/85 leading-relaxed">{result.note}</p>
          )}

          <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
            <span>Updated {formatTimeAgo(result.updatedAt)}</span>
            <button
              type="button"
              onClick={() => lookup(result.query, true)}
              disabled={loading}
              className="font-semibold text-[#0F3D8A] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
          <SourceLinks sources={result.sources} />
        </div>
      )}
    </section>
  );
}

// ---- 2. Live Daily FII / DII Activity Card ----

export function LiveFiiDiiCard() {
  const [live, setLive] = useState<LiveFiiDiiResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadLive = async (refresh = false) => {
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest<LiveFiiDiiResult>(
        `/api/market/fii-dii${refresh ? '?refresh=1' : ''}`
      );
      setLive(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch live FII/DII report.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-bold text-[#0F172A]">
            FII / DII Daily Report
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            {live ? `${live.sessionDate} · Updated ${formatTimeAgo(live.updatedAt)}` : `${FII_DII_FLOWS.date} snapshot`}
          </p>
        </div>
        <button
          onClick={() => loadLive(Boolean(live))}
          disabled={loading}
          className="min-h-[38px] px-3 rounded-xl bg-[#0F3D8A] hover:bg-[#0A2C66] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Fetching…' : live ? 'Refresh Live' : 'Load Live Report'}
        </button>
      </div>

      {error && (
        <div className="p-2.5 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/25 text-xs font-semibold text-[#BE123C]">
          {error}
        </div>
      )}

      {live ? (
        <>
          <div className="grid grid-cols-2 gap-4 pt-2 border-t border-[#E2E8F0]">
            <div>
              <p className="text-xs text-[#64748B]">FII Net Cash</p>
              <p
                className={`font-mono tabular-nums text-xl font-bold mt-1 ${
                  live.fiiCashCr.trim().startsWith('-') ? 'text-[#E11D48]' : 'text-[#059669]'
                }`}
              >
                {live.fiiCashCr}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-[#64748B] mt-0.5">
                Buy {live.fiiBuyCr} · Sell {live.fiiSellCr}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">DII Net Cash</p>
              <p
                className={`font-mono tabular-nums text-xl font-bold mt-1 ${
                  live.diiCashCr.trim().startsWith('-') ? 'text-[#E11D48]' : 'text-[#059669]'
                }`}
              >
                {live.diiCashCr}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-[#64748B] mt-0.5">
                Buy {live.diiBuyCr} · Sell {live.diiSellCr}
              </p>
            </div>
          </div>
          {live.summary && (
            <p className="text-xs text-[#0F172A]/85 leading-relaxed">{live.summary}</p>
          )}
          <SourceLinks sources={live.sources} />
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 pt-1 border-t border-[#E2E8F0]">
            <div>
              <p className="text-xs text-[#64748B]">FII Cash</p>
              <p className="font-mono tabular-nums text-xl font-bold text-[#E11D48] mt-1">
                {formatINR(FII_DII_FLOWS.fiiCashCr, 1)} Cr
              </p>
              <p className="text-xs text-[#64748B] font-mono tabular-nums mt-0.5">
                MTD {formatINR(FII_DII_FLOWS.mtdFiiCr, 0)} Cr
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">DII Cash</p>
              <p className="font-mono tabular-nums text-xl font-bold text-[#059669] mt-1">
                +{formatINR(FII_DII_FLOWS.diiCashCr, 1)} Cr
              </p>
              <p className="text-xs text-[#64748B] font-mono tabular-nums mt-0.5">
                MTD +{formatINR(FII_DII_FLOWS.mtdDiiCr, 0)} Cr
              </p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[#E2E8F0]">
            <div>
              <p className="text-xs text-[#64748B]">Index Fut</p>
              <p className="font-mono tabular-nums text-sm font-semibold text-[#059669] mt-0.5">
                +₹{FII_DII_FLOWS.fiiIndexFutCr} Cr
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Stock Fut</p>
              <p className="font-mono tabular-nums text-sm font-semibold text-[#E11D48] mt-0.5">
                ₹{FII_DII_FLOWS.fiiStockFutCr} Cr
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Index Opt</p>
              <p className="font-mono tabular-nums text-sm font-semibold text-[#059669] mt-0.5">
                +₹{FII_DII_FLOWS.fiiIndexOptCr} Cr
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ---- 3. Zee Business & CNBC Awaaz Reported Stock Calls ----

interface LiveTvCallsSectionProps {
  compact?: boolean;
  onViewAll?: () => void;
}

export function LiveTvCallsSection({compact = false, onViewAll}: LiveTvCallsSectionProps) {
  const [channel, setChannel] = useState<'all' | 'zee' | 'cnbc'>('all');
  const [data, setData] = useState<LiveTvCallsResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [autoLive, setAutoLive] = useState(true);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const fetchCalls = useCallback(async (ch: 'all' | 'zee' | 'cnbc', refresh = false) => {
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<LiveTvCallsResult>(
        `/api/market/tv-calls?channel=${ch}${refresh ? '&refresh=1' : ''}`
      );
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch live TV calls.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCalls(channel, false);
  }, [channel, fetchCalls]);

  // Auto-refresh every 2 minutes while visible
  useEffect(() => {
    if (!autoLive || compact) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchCalls(channel, true);
      }
    }, 120_000);
    return () => window.clearInterval(id);
  }, [autoLive, compact, channel, fetchCalls]);

  const copyTvCall = async (
    item: LiveTvCallsResult['items'][number],
    idx: number
  ) => {
    const text = `${item.channel} — ${item.action} ${item.symbol}\nTarget: ${item.target}\nStop Loss: ${item.stopLoss}\nAnalyst: ${item.analyst}\nTimeframe: ${item.timeframe}${item.note ? `\nNote: ${item.note}` : ''}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx((curr) => (curr === idx ? null : curr)), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const visibleItems = data ? (compact ? data.items.slice(0, 4) : data.items) : [];

  return (
    <section className="space-y-4">
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
            <Tv className="w-5 h-5 text-[#0F3D8A]" />
            Zee Business &amp; CNBC Awaaz Calls
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Latest publicly reported Buy / Sell stock calls &amp; share info with source links.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 p-1 bg-[#F4F6FA] rounded-xl border border-[#E2E8F0]">
            {([
              {id: 'all', label: 'All'},
              {id: 'zee', label: 'Zee Business'},
              {id: 'cnbc', label: 'CNBC Awaaz'},
            ] as const).map((c) => (
              <button
                key={c.id}
                onClick={() => setChannel(c.id)}
                className={`min-h-[34px] px-2.5 sm:px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  channel === c.id
                    ? 'bg-[#0F3D8A] text-white'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {!compact && (
            <button
              onClick={() => setAutoLive((v) => !v)}
              className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                autoLive
                  ? 'bg-[#059669]/10 border-[#059669]/30 text-[#047857]'
                  : 'bg-white border-[#E2E8F0] text-[#64748B]'
              }`}
            >
              {autoLive ? 'Auto-Live: On' : 'Auto-Live: Off'}
            </button>
          )}

          <button
            onClick={() => fetchCalls(channel, true)}
            disabled={loading}
            className="min-h-[38px] px-3 rounded-xl bg-[#155EEF] hover:bg-[#1049BE] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          {compact && onViewAll && (
            <button
              onClick={onViewAll}
              className="min-h-[38px] px-2.5 rounded-xl text-xs font-semibold text-[#155EEF] flex items-center gap-0.5 cursor-pointer hover:bg-[#155EEF]/10"
            >
              View all <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-[#E11D48]/10 border border-[#E11D48]/25 text-xs font-semibold text-[#BE123C] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 text-center text-sm text-[#64748B]">
          Fetching latest Zee Business &amp; CNBC Awaaz recommendations…
        </div>
      )}

      {data && (
        <div className="space-y-3">
          {visibleItems.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {visibleItems.map((item, idx) => {
                const isBuy = item.action === 'BUY';
                const isSell = item.action === 'SELL';
                return (
                  <article
                    key={`${item.symbol}_${idx}`}
                    className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-[#64748B]">
                          {item.channel} · {item.timeframe} · {item.published}
                        </p>
                        <h3 className="font-display text-base font-extrabold text-[#0F172A] mt-0.5 flex items-center gap-2">
                          <span
                            className={
                              isBuy
                                ? 'text-[#059669]'
                                : isSell
                                  ? 'text-[#E11D48]'
                                  : 'text-[#0F3D8A]'
                            }
                          >
                            {item.action}
                          </span>
                          <span className="truncate">{item.symbol}</span>
                        </h3>
                        {item.analyst && (
                          <p className="text-[11px] text-[#64748B] truncate mt-0.5">
                            {item.analyst}
                          </p>
                        )}
                      </div>
                      <button
                        onClick={() => copyTvCall(item, idx)}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#F4F6FA] hover:bg-[#E2E8F0] text-[11px] font-semibold text-[#0F172A] flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        {copiedIdx === idx ? (
                          <>
                            <Check className="w-3 h-3 text-[#059669]" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" /> Copy
                          </>
                        )}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                      <div className="rounded-xl bg-[#059669]/[0.07] border border-[#059669]/20 p-2.5">
                        <p className="font-sans text-[10px] text-[#047857]">Target</p>
                        <p className="text-sm font-bold text-[#047857] mt-0.5 truncate">
                          {item.target}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#E11D48]/[0.07] border border-[#E11D48]/20 p-2.5">
                        <p className="font-sans text-[10px] text-[#BE123C]">Stop Loss</p>
                        <p className="text-sm font-bold text-[#BE123C] mt-0.5 truncate">
                          {item.stopLoss}
                        </p>
                      </div>
                    </div>

                    {item.note && (
                      <p className="text-xs text-[#0F172A]/85 leading-relaxed">{item.note}</p>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 text-sm text-[#0F172A]/85 whitespace-pre-line leading-relaxed">
              {data.rawSummary || 'No structured calls returned right now. Please check the linked sources below.'}
            </div>
          )}

          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 space-y-2">
            <p className="text-[11px] text-[#64748B]">
              Updated {formatTimeAgo(data.updatedAt)} · Summarized from public news reports attributed to Zee Business &amp; CNBC Awaaz. Verify live prices and consult your financial advisor before trading.
            </p>
            <SourceLinks sources={data.sources} />
          </div>
        </div>
      )}
    </section>
  );
}
