import {Bookmark, Trash2} from 'lucide-react';
import {STOCKS} from '../data/marketData';
import type {StockItem} from '../types';
import {formatINR} from '../lib/audio';
import {Sparkline} from './Sparkline';

interface WatchTabProps {
  watchlist: string[];
  onToggleWatch: (symbol: string) => void;
  onSelectStock: (stock: StockItem) => void;
  onExploreMarket: () => void;
}

export function WatchTab({
  watchlist,
  onToggleWatch,
  onSelectStock,
  onExploreMarket,
}: WatchTabProps) {
  const items = STOCKS.filter((s) => watchlist.includes(s.symbol));

  return (
    <div className="space-y-5">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
            <Bookmark className="w-5 h-5 text-[#0F3D8A]" />
            Personal Watchlist
          </h2>
          <p className="text-sm text-[#64748B] mt-0.5">
            Track your saved NSE equities in one place.
          </p>
        </div>
        <span className="font-mono tabular-nums text-xs text-[#64748B]">
          {items.length} saved
        </span>
      </div>

      {items.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 text-center">
          <p className="font-display text-base font-bold text-[#0F172A]">
            Your watchlist is empty
          </p>
          <p className="text-sm text-[#64748B] mt-1 max-w-sm mx-auto">
            Bookmark stocks from Market or Scans to keep their price action handy.
          </p>
          <button
            onClick={onExploreMarket}
            className="mt-4 min-h-[44px] px-5 rounded-xl bg-[#155EEF] hover:bg-[#1049BE] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Browse Market
          </button>
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl divide-y divide-[#E2E8F0]">
          {items.map((s) => {
            const up = s.changePct >= 0;
            return (
              <div
                key={s.symbol}
                className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#F4F6FA]/70 transition-colors"
              >
                <button
                  onClick={() => onSelectStock(s)}
                  className="flex-1 min-w-0 flex items-center justify-between gap-3 text-left min-h-[44px] cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold text-[#0F172A] truncate">
                      {s.symbol}
                    </p>
                    <p className="text-xs text-[#64748B] truncate">{s.name}</p>
                  </div>
                  <div className="hidden sm:block">
                    <Sparkline data={s.spark} positive={up} width={72} height={24} />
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
                  aria-label={`Remove ${s.symbol}`}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#64748B] hover:text-[#E11D48] hover:bg-[#E11D48]/10 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
