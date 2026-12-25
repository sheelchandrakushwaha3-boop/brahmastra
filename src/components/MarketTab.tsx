import {useEffect, useState} from 'react';
import {
  ArrowUpRight,
  ArrowDownRight,
  Bookmark,
  ChevronRight,
  TrendingUp,
} from 'lucide-react';
import {
  BULK_DEALS,
  INDICES,
  INVESTMENT_CASES,
  MARKET_NEWS,
  QUARTERLY_RESULTS,
  SECTOR_ROTATION,
  SME_ZONE,
  STOCKS,
  SUPERSTAR_INVESTORS,
  UPCOMING_IPOS,
} from '../data/marketData';
import type {StockItem} from '../types';
import {formatINR} from '../lib/audio';
import {Sparkline} from './Sparkline';
import {
  LiveFiiDiiCard,
  LiveQuoteChecker,
  LiveTvCallsSection,
} from './LiveMarketPanels';

type MarketSection =
  | 'overview'
  | 'tv-calls'
  | 'news'
  | 'deals'
  | 'results'
  | 'ipos'
  | 'cases'
  | 'investors'
  | 'sme';

interface MarketTabProps {
  watchlist: string[];
  onToggleWatch: (symbol: string) => void;
  onSelectStock: (stock: StockItem) => void;
  liveQuoteQuery?: string;
}

const SECTION_TABS: {id: MarketSection; label: string}[] = [
  {id: 'overview', label: 'Overview'},
  {id: 'tv-calls', label: 'TV Calls'},
  {id: 'news', label: 'News'},
  {id: 'deals', label: 'Bulk Deals'},
  {id: 'results', label: 'Results'},
  {id: 'ipos', label: 'IPOs'},
  {id: 'cases', label: 'Cases'},
  {id: 'investors', label: 'Investors'},
  {id: 'sme', label: 'SME Zone'},
];

export function MarketTab({
  watchlist,
  onToggleWatch,
  onSelectStock,
  liveQuoteQuery = '',
}: MarketTabProps) {
  const [section, setSection] = useState<MarketSection>('overview');

  useEffect(() => {
    if (liveQuoteQuery) setSection('overview');
  }, [liveQuoteQuery]);

  return (
    <div className="space-y-5">
      {/* Horizontal Section Selector */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
        {SECTION_TABS.map((t) => {
          const active = section === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setSection(t.id)}
              className={`min-h-[40px] px-3.5 rounded-xl text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F3D8A] text-white'
                  : 'bg-white text-[#64748B] border border-[#E2E8F0] hover:text-[#0F172A]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Live Indices Grid */}
      {section === 'overview' && (
        <>
          <section className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                NSE &amp; BSE Indices
              </h2>
              <span className="text-xs text-[#64748B] font-mono tabular-nums">
                Session Snapshot
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {INDICES.map((idx) => {
                const up = idx.change >= 0;
                return (
                  <div
                    key={idx.symbol}
                    className="bg-white border border-[#E2E8F0] rounded-2xl p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-[#64748B] truncate">{idx.name}</p>
                      <p className="font-display text-sm font-bold text-[#0F172A] mt-0.5 truncate">
                        {idx.symbol}
                      </p>
                      <p className="font-mono tabular-nums text-lg font-bold text-[#0F172A] mt-1">
                        {idx.value.toLocaleString('en-IN', {minimumFractionDigits: 2})}
                      </p>
                      <p
                        className={`font-mono tabular-nums text-xs font-semibold flex items-center gap-0.5 mt-0.5 ${
                          up ? 'text-[#059669]' : 'text-[#E11D48]'
                        }`}
                      >
                        {up ? (
                          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
                        )}
                        {up ? '+' : ''}
                        {idx.change.toFixed(2)} ({up ? '+' : ''}
                        {idx.changePct.toFixed(2)}%)
                      </p>
                    </div>
                    <Sparkline data={idx.spark} positive={up} />
                  </div>
                );
              })}
            </div>
          </section>

          {/* Live NSE / BSE Share Price Checker */}
          <LiveQuoteChecker initialQuery={liveQuoteQuery} />

          {/* FII / DII Cash & Futures Activity */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <LiveFiiDiiCard />

            {/* Sector Rotation */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  Sector Rotation
                </h2>
                <span className="text-xs text-[#64748B]">Adv / Total</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                {SECTOR_ROTATION.map((sec) => {
                  const up = sec.changePct >= 0;
                  return (
                    <div
                      key={sec.name}
                      className={`rounded-xl p-3 border ${
                        up
                          ? 'bg-[#059669]/[0.06] border-[#059669]/20'
                          : 'bg-[#E11D48]/[0.06] border-[#E11D48]/20'
                      }`}
                    >
                      <p className="text-xs font-semibold text-[#0F172A] truncate">
                        {sec.name}
                      </p>
                      <p
                        className={`font-mono tabular-nums text-sm font-bold mt-1 ${
                          up ? 'text-[#047857]' : 'text-[#BE123C]'
                        }`}
                      >
                        {up ? '+' : ''}
                        {sec.changePct.toFixed(2)}%
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-[#64748B] mt-0.5">
                        {sec.breadth}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Trending Stocks */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-[#0F3D8A]" />
                Trending Equities
              </h2>
              <span className="text-xs text-[#64748B]">Tap any stock for details</span>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-2xl divide-y divide-[#E2E8F0]">
              {STOCKS.slice(0, 8).map((s) => {
                const up = s.change >= 0;
                const saved = watchlist.includes(s.symbol);
                return (
                  <div
                    key={s.symbol}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#F4F6FA]/70 transition-colors"
                  >
                    <button
                      onClick={() => onSelectStock(s)}
                      className="flex-1 min-w-0 flex items-center justify-between gap-3 text-left min-h-[44px] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="font-display text-sm font-bold text-[#0F172A] truncate">
                          {s.symbol}
                        </p>
                        <p className="text-xs text-[#64748B] truncate">
                          {s.sector} · Vol {s.volume}
                        </p>
                      </div>
                      <div className="hidden sm:block">
                        <Sparkline data={s.spark} positive={up} width={68} height={24} />
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono tabular-nums text-sm font-bold text-[#0F172A]">
                          {formatINR(s.price)}
                        </p>
                        <p
                          className={`font-mono tabular-nums text-xs font-semibold ${
                            up ? 'text-[#059669]' : 'text-[#E11D48]'
                          }`}
                        >
                          {up ? '+' : ''}
                          {s.changePct.toFixed(2)}%
                        </p>
                      </div>
                    </button>
                    <button
                      onClick={() => onToggleWatch(s.symbol)}
                      aria-label={saved ? `Remove ${s.symbol} from watchlist` : `Save ${s.symbol} to watchlist`}
                      className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                        saved
                          ? 'text-[#0F3D8A] bg-[#155EEF]/10'
                          : 'text-[#64748B] hover:bg-[#F4F6FA]'
                      }`}
                    >
                      <Bookmark className="w-4 h-4" fill={saved ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Live Zee Business & CNBC Awaaz Calls Preview */}
          <LiveTvCallsSection compact onViewAll={() => setSection('tv-calls')} />

          {/* Compact Market Insights Strip */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Desk Headlines
                </h3>
                <button
                  onClick={() => setSection('news')}
                  className="text-xs font-semibold text-[#155EEF] flex items-center gap-0.5 cursor-pointer"
                >
                  View all <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="divide-y divide-[#E2E8F0]">
                {MARKET_NEWS.slice(0, 3).map((item) => (
                  <div key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="text-xs text-[#64748B]">
                      {item.tag} · {item.source} · {item.time}
                    </p>
                    <p className="text-sm font-medium text-[#0F172A] mt-0.5 leading-snug">
                      {item.title}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Upcoming IPOs &amp; Themes
                </h3>
                <button
                  onClick={() => setSection('ipos')}
                  className="text-xs font-semibold text-[#155EEF] flex items-center gap-0.5 cursor-pointer"
                >
                  Explore <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="divide-y divide-[#E2E8F0]">
                {UPCOMING_IPOS.map((ipo) => (
                  <div key={ipo.name} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0F172A] truncate">{ipo.name}</p>
                      <p className="text-xs text-[#64748B]">
                        {ipo.segment} · {ipo.status} · Band {ipo.band}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-bold text-[#059669] shrink-0">
                      GMP {ipo.gmp}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </>
      )}

      {section === 'tv-calls' && <LiveTvCallsSection />}

      {section === 'news' && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl divide-y divide-[#E2E8F0]">
          {MARKET_NEWS.map((item) => (
            <article key={item.id} className="p-4 sm:p-5">
              <p className="text-xs text-[#64748B]">
                {item.tag} · {item.source} · {item.time}
              </p>
              <h3 className="font-display text-base font-bold text-[#0F172A] mt-1 leading-snug">
                {item.title}
              </h3>
            </article>
          ))}
        </div>
      )}

      {section === 'deals' && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl divide-y divide-[#E2E8F0]">
          {BULK_DEALS.map((d) => (
            <div key={d.symbol + d.client} className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="font-display text-sm font-bold text-[#0F172A]">
                  {d.symbol} ·{' '}
                  <span className={d.type === 'BUY' ? 'text-[#059669]' : 'text-[#E11D48]'}>
                    {d.type}
                  </span>
                </p>
                <p className="text-xs text-[#64748B] mt-0.5">{d.client}</p>
              </div>
              <div className="text-right font-mono tabular-nums">
                <p className="text-sm font-bold text-[#0F172A]">{formatINR(d.price)}</p>
                <p className="text-xs text-[#64748B]">Qty {d.qty}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {section === 'results' && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl divide-y divide-[#E2E8F0]">
          {QUARTERLY_RESULTS.map((r) => (
            <div key={r.symbol} className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="font-display text-sm font-bold text-[#0F172A]">
                  {r.symbol} · {r.period}
                </p>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Rev {r.revGrowth} · PAT {r.patGrowth}
                </p>
              </div>
              <span
                className={`text-xs font-bold font-mono ${
                  r.verdict === 'Beat' ? 'text-[#059669]' : 'text-[#0F3D8A]'
                }`}
              >
                {r.verdict}
              </span>
            </div>
          ))}
        </div>
      )}

      {section === 'ipos' && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl divide-y divide-[#E2E8F0]">
          {UPCOMING_IPOS.map((ipo) => (
            <div key={ipo.name} className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="font-display text-sm font-bold text-[#0F172A]">{ipo.name}</p>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {ipo.segment} · {ipo.status} · Price Band {ipo.band}
                </p>
              </div>
              <span className="font-mono tabular-nums text-sm font-bold text-[#059669]">
                {ipo.gmp}
              </span>
            </div>
          ))}
        </div>
      )}

      {section === 'cases' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {INVESTMENT_CASES.map((c) => (
            <div key={c.title} className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
              <p className="text-xs text-[#64748B]">Horizon {c.horizon}</p>
              <h3 className="font-display text-base font-bold text-[#0F172A] mt-1">{c.title}</h3>
              <p className="font-mono tabular-nums text-xl font-bold text-[#059669] mt-2">
                {c.cagr}
              </p>
              <p className="text-xs text-[#64748B] mt-1">Key names: {c.stocks}</p>
            </div>
          ))}
        </div>
      )}

      {section === 'investors' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {SUPERSTAR_INVESTORS.map((inv) => (
            <div key={inv.name} className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
              <p className="text-xs text-[#64748B]">{inv.focus}</p>
              <h3 className="font-display text-base font-bold text-[#0F172A] mt-1">{inv.name}</h3>
              <p className="text-xs text-[#64748B] mt-2 font-mono tabular-nums">
                {inv.holdings} disclosed holdings · Top: {inv.topPick}
              </p>
            </div>
          ))}
        </div>
      )}

      {section === 'sme' && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl divide-y divide-[#E2E8F0]">
          {SME_ZONE.map((s) => (
            <div key={s.symbol} className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="font-display text-sm font-bold text-[#0F172A]">{s.symbol}</p>
                <p className="text-xs text-[#64748B] font-mono tabular-nums">
                  Lot Size {s.lotSize}
                </p>
              </div>
              <div className="text-right font-mono tabular-nums">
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
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
