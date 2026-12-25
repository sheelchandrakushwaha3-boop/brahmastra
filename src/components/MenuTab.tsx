import {
  Bookmark,
  ChevronRight,
  Download,
  Layers,
  MessageSquare,
  Radio,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  TrendingUp,
} from 'lucide-react';
import type {TabId} from '../types';

interface MenuTabProps {
  onNavigate: (tab: TabId) => void;
  onOpenInstall: () => void;
  isInstalled: boolean;
  canInstallNative: boolean;
  isIOS: boolean;
  onNativeInstall: () => void;
  role: 'guest' | 'client' | 'employee' | 'admin';
  onOpenDeskLogin: () => void;
}

const DIRECTORY: {tab: TabId; title: string; subtitle: string; icon: typeof TrendingUp}[] = [
  {
    tab: 'market',
    title: 'Market Overview',
    subtitle: 'Indices, FII/DII flows, sector rotation, news & IPOs',
    icon: TrendingUp,
  },
  {
    tab: 'calls',
    title: 'Live Trade Calls',
    subtitle: 'Structured call blocks & real-time desk updates',
    icon: Radio,
  },
  {
    tab: 'scans',
    title: 'Stock Scanners',
    subtitle: 'RSI momentum, 52W highs, high delivery & value P/E',
    icon: SlidersHorizontal,
  },
  {
    tab: 'ai',
    title: 'Brahmastra AI',
    subtitle: 'Concise Indian equity market Q&A and risk notes',
    icon: MessageSquare,
  },
  {
    tab: 'watch',
    title: 'Personal Watchlist',
    subtitle: 'Saved NSE equities with quick price tracking',
    icon: Bookmark,
  },
  {
    tab: 'mf',
    title: 'Mutual Funds',
    subtitle: 'Explore direct plans and compare historical returns',
    icon: Layers,
  },
];

export function MenuTab({
  onNavigate,
  onOpenInstall,
  isInstalled,
  canInstallNative,
  isIOS,
  onNativeInstall,
  role,
  onOpenDeskLogin,
}: MenuTabProps) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          App Directory
        </h2>
        <p className="text-sm text-[#64748B] mt-0.5">
          Jump to any BRAHMASTRA module or install the app on your phone.
        </p>
      </div>

      {/* Install on Android & iPhone Card */}
      {!isInstalled && (
        <section className="bg-[#07142B] text-white rounded-2xl p-5 border border-[#FBBF24]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#FBBF24]/15 border border-[#FBBF24]/40 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5 text-[#FBBF24]" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Install BRAHMASTRA on Mobile
              </h3>
              <p className="text-sm text-white/75 mt-0.5">
                {isIOS
                  ? 'Add to your iPhone Home Screen from Safari for full-screen alerts.'
                  : 'Install as a native app on Android & iPhone for instant alerts.'}
              </p>
            </div>
          </div>
          <div className="flex gap-2 shrink-0">
            {canInstallNative ? (
              <button
                onClick={onNativeInstall}
                className="min-h-[44px] px-4 rounded-xl bg-[#FBBF24] hover:bg-[#FCD34D] text-[#07142B] text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Install App
              </button>
            ) : (
              <button
                onClick={onOpenInstall}
                className="min-h-[44px] px-4 rounded-xl bg-[#FBBF24] hover:bg-[#FCD34D] text-[#07142B] text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Install Guide
              </button>
            )}
          </div>
        </section>
      )}

      {/* Quick Modules Directory */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl divide-y divide-[#E2E8F0]">
        {DIRECTORY.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.tab}
              onClick={() => onNavigate(item.tab)}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F4F6FA]/70 transition-colors text-left min-h-[60px] cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#0F3D8A]/[0.08] text-[#0F3D8A] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-[#0F172A] truncate">
                    {item.title}
                  </p>
                  <p className="text-xs text-[#64748B] truncate">{item.subtitle}</p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#64748B] shrink-0" />
            </button>
          );
        })}
      </div>

      {/* Desk Access — strictly NEVER shown when signed in as a Client or Employee */}
      {role === 'guest' && (
        <button
          onClick={onOpenDeskLogin}
          className="w-full px-4 py-3.5 rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#0F3D8A]/40 flex items-center justify-between gap-3 transition-colors text-left min-h-[56px] cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#07142B] text-[#FBBF24] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-[#0F172A]">
                Desk Console Sign In
              </p>
              <p className="text-xs text-[#64748B]">
                Owner &amp; Staff login
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#64748B] shrink-0" />
        </button>
      )}
    </div>
  );
}
