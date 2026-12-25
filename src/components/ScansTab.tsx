import {useState} from 'react';
import {Bookmark, SlidersHorizontal} from 'lucide-react';
import {SCANNER_PRESETS, STOCKS} from '../data/marketData';
import type {StockItem} from '../types';
import {formatINR} from '../lib/audio';

interface ScansTabProps {
  watchlist: string[];
  onToggleWatch: (symbol: string) => void;
  onSelectStock: (stock: StockItem) => void;
}

export function ScansTab({watchlist, onToggleWatch, onSelectStock}: ScansTabProps) {
  const [presetId, setPresetId] = useState(SCANNER_PRESETS[0].id);
  const activePreset =
    SCANNER_PRESETS.find((p) => p.id === presetId) || SCANNER_PRESETS[0];
  const results = STOCKS.filter(activePreset.filter);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
          <SlidersHorizontal className="w-5 h-5 text-[#0F3D8A]" />
          Technical &amp; Fundamental Scans
        </h2>
        <p className="text-sm text-[#64748B] mt-0.5">
          Filter NSE stocks by momentum, delivery accumulation, ROE, and valuation.
        </p>
      </div>

      {/* Preset Selector Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {SCANNER_PRESETS.map((preset) => {
          const active = preset.id === presetId;
          const count = STOCKS.filter(preset.filter).length;
          return (
            <button
              key={preset.id}
              onClick={() => setPresetId(preset.id)}
              className={`min-h-[64px] text-left rounded-2xl p-3.5 border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F3D8A] text-white border-[#0F3D8A]'
                  : 'bg-white text-[#0F172A] border-[#E2E8F0] hover:border-[#0F3D8A]/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm font-bold truncate">
                  {preset.name}
                </span>
                <span
                  className={`font-mono tabular-nums text-xs font-semibold ${
                    active ? 'text-[#FCD34D]' : 'text-[#64748B]'
                  }`}
                >
                  {count}
                </span>
              </div>
              <p
                className={`text-xs mt-1 line-clamp-1 ${
                  active ? 'text-white/80' : 'text-[#64748B]'
                }`}
              >
                {preset.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* Matching Stocks */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
          <p className="font-display text-sm font-bold text-[#0F172A]">
            {activePreset.name} Matches
          </p>
          <span className="text-xs font-mono tabular-nums text-[#64748B]">
            {results.length} stocks
          </span>
        </div>
        <div className="divide-y divide-[#E2E8F0]">
          {results.map((s) => {
            const up = s.changePct >= 0;
            const saved = watchlist.includes(s.symbol);
            return (
              <div
                key={s.symbol}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#F4F6FA]/70 transition-colors"
              >
                <button
                  onClick={() => onSelectStock(s)}
                  className="flex-1 min-w-0 flex items-center justify-between gap-4 text-left min-h-[44px] cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold text-[#0F172A] truncate">
                      {s.symbol}
                    </p>
                    <p className="text-xs font-mono tabular-nums text-[#64748B] truncate mt-0.5">
                      RSI {s.rsi.toFixed(1)} · Del {s.deliveryPct.toFixed(0)}% · P/E {s.pe} · ROE {s.roe}%
                    </p>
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
                  aria-label={`Toggle ${s.symbol} in watchlist`}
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
          {results.length === 0 && (
            <p className="p-6 text-center text-sm text-[#64748B]">
              No equities currently match this preset.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
