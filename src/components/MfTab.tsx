import {useState} from 'react';
import {Check, Layers} from 'lucide-react';
import {MUTUAL_FUNDS} from '../data/marketData';
import type {MutualFundItem} from '../types';

const CATEGORIES = ['All', 'Large Cap', 'Flexi Cap', 'Mid Cap', 'Small Cap', 'Index', 'Hybrid'] as const;

export function MfTab() {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [compareIds, setCompareIds] = useState<string[]>(['mf1', 'mf2']);

  const filtered =
    category === 'All'
      ? MUTUAL_FUNDS
      : MUTUAL_FUNDS.filter((f) => f.category === category);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const comparedFunds: MutualFundItem[] = MUTUAL_FUNDS.filter((f) =>
    compareIds.includes(f.id)
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
          <Layers className="w-5 h-5 text-[#0F3D8A]" />
          Mutual Funds Explorer
        </h2>
        <p className="text-sm text-[#64748B] mt-0.5">
          Compare direct-plan returns, expense ratios, and AUM across categories.
        </p>
      </div>

      {/* Category Filter */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
        {CATEGORIES.map((cat) => {
          const active = category === cat;
          return (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`min-h-[40px] px-3.5 rounded-xl text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F3D8A] text-white'
                  : 'bg-white text-[#64748B] border border-[#E2E8F0] hover:text-[#0F172A]'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Comparison Table */}
      {comparedFunds.length >= 2 && (
        <section className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              Side-by-Side Comparison
            </h3>
            <button
              onClick={() => setCompareIds([])}
              className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              Clear
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-xs text-[#64748B]">
                  <th className="px-4 py-2.5 font-medium">Fund</th>
                  <th className="px-3 py-2.5 font-medium text-right">1Y</th>
                  <th className="px-3 py-2.5 font-medium text-right">3Y</th>
                  <th className="px-3 py-2.5 font-medium text-right">5Y</th>
                  <th className="px-4 py-2.5 font-medium text-right">ER</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] font-mono tabular-nums">
                {comparedFunds.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-2.5 font-sans font-semibold text-[#0F172A] whitespace-nowrap">
                      {f.name.replace(' Direct', '')}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#059669] font-semibold">
                      +{f.return1Y.toFixed(1)}%
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#059669] font-semibold">
                      +{f.return3Y.toFixed(1)}%
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#059669] font-semibold">
                      +{f.return5Y.toFixed(1)}%
                    </td>
                    <td className="px-4 py-2.5 text-right text-[#64748B]">
                      {f.expenseRatio.toFixed(2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Funds List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.map((f) => {
          const selected = compareIds.includes(f.id);
          return (
            <div
              key={f.id}
              className={`bg-white rounded-2xl p-4 border transition-colors ${
                selected ? 'border-[#155EEF]' : 'border-[#E2E8F0]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-[#64748B]">
                    {f.category} · {f.amc} · {f.risk}
                  </p>
                  <h3 className="font-display text-sm font-bold text-[#0F172A] mt-0.5 leading-snug">
                    {f.name}
                  </h3>
                </div>
                <button
                  onClick={() => toggleCompare(f.id)}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#155EEF] text-white'
                      : 'bg-[#F4F6FA] text-[#0F172A] hover:bg-[#E2E8F0]/70'
                  }`}
                >
                  {selected && <Check className="w-3.5 h-3.5" />}
                  {selected ? 'Comparing' : 'Compare'}
                </button>
              </div>
              <div className="grid grid-cols-4 gap-2 pt-3 mt-3 border-t border-[#E2E8F0] font-mono tabular-nums">
                <div>
                  <p className="text-[11px] font-sans text-[#64748B]">1Y CAGR</p>
                  <p className="text-sm font-bold text-[#059669]">+{f.return1Y}%</p>
                </div>
                <div>
                  <p className="text-[11px] font-sans text-[#64748B]">3Y CAGR</p>
                  <p className="text-sm font-bold text-[#059669]">+{f.return3Y}%</p>
                </div>
                <div>
                  <p className="text-[11px] font-sans text-[#64748B]">Expense</p>
                  <p className="text-sm font-bold text-[#0F172A]">{f.expenseRatio}%</p>
                </div>
                <div>
                  <p className="text-[11px] font-sans text-[#64748B]">Min SIP</p>
                  <p className="text-sm font-bold text-[#0F172A]">₹{f.minSip}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
