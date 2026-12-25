import {useMemo, useState} from 'react';
import {
  Bell,
  BellOff,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  LogOut,
  Search,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AdminClientRecord,
  AdminEmployeeRecord,
  AdminFeedItem,
  CallBlock,
  CallStatus,
  FeedItem,
  FeedSummary,
  SessionState,
} from '../types';
import {formatINR, formatTimeAgo} from '../lib/audio';
import {apiRequest} from '../lib/api';
import {AdminDeskPanel} from './AdminDeskPanel';

interface CallsTabProps {
  session: SessionState;
  blocks: CallBlock[];
  items: (FeedItem | AdminFeedItem)[];
  summary: FeedSummary;
  presence: {onlineCount: number; totalActiveClients: number};
  clients: AdminClientRecord[];
  employees: AdminEmployeeRecord[];
  soundOn: boolean;
  onToggleSound: () => void;
  pushPermission: NotificationPermission | 'unsupported';
  onRequestPush: () => void;
  onLogout: () => void;
  onOpenClientLogin: () => void;
  onOpenChat: () => void;
  onRefreshClients: () => Promise<void>;
  onRefreshEmployees: () => Promise<void>;
  onRefreshFeed: () => Promise<void>;
  onItemCreated: (item: AdminFeedItem, summary?: FeedSummary) => void;
  onItemUpdated: (item: AdminFeedItem, summary?: FeedSummary) => void;
  onItemDeleted: (id: string, summary?: FeedSummary) => void;
}

type KindFilter = 'all' | 'call' | 'message';
type StatusFilter = 'All' | CallStatus;

export function CallsTab({
  session,
  blocks,
  items,
  summary,
  presence,
  clients,
  employees,
  soundOn,
  onToggleSound,
  pushPermission,
  onRequestPush,
  onLogout,
  onOpenClientLogin,
  onOpenChat,
  onRefreshClients,
  onRefreshEmployees,
  onRefreshFeed,
  onItemCreated,
  onItemUpdated,
  onItemDeleted,
}: CallsTabProps) {
  const isDesk = session.role === 'admin';
  const [selectedBlockId, setSelectedBlockId] = useState<string>('all');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(null);

  const blockMap = useMemo(() => {
    const m = new Map<string, string>();
    blocks.forEach((b) => m.set(b.id, b.name));
    return m;
  }, [blocks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      // Broadcast messages always appear across all blocks in real time
      if (selectedBlockId !== 'all' && !item.broadcastAll && item.blockId !== selectedBlockId) {
        return false;
      }
      if (kindFilter !== 'all' && item.kind !== kindFilter) {
        return false;
      }
      if (statusFilter !== 'All') {
        if (item.kind !== 'call' || item.status !== statusFilter) return false;
      }
      if (q) {
        const hay =
          item.kind === 'call'
            ? `${item.symbol} ${item.segment} ${item.action} ${item.note} ${item.advisorName}`
            : `${item.title} ${item.note}`;
        if (!hay.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [items, selectedBlockId, kindFilter, statusFilter, search]);

  const copyItem = async (item: FeedItem) => {
    const text =
      item.kind === 'call'
        ? `BRAHMASTRA Desk Call\n${item.action} ${item.symbol} (${item.segment})\nEntry: ${formatINR(item.entryPrice)}\nTarget: ${formatINR(item.targetPrice)}\nStop Loss: ${formatINR(item.stopLoss)}\nStatus: ${item.status}${item.note ? `\nNote: ${item.note}` : ''}`
        : `BRAHMASTRA Desk Update\n${item.title}\n${item.note}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleStatusChange = async (id: string, status: CallStatus) => {
    if (!isDesk) return;
    try {
      const res = await apiRequest<{item: AdminFeedItem; summary: FeedSummary}>(
        `/api/desk/calls/${id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({status}),
        }
      );
      onItemUpdated(res.item, res.summary);
    } catch {
      // handled cleanly by state refresh
    }
  };

  const handleDeleteItem = async (id: string) => {
    if (!isDesk) return;
    try {
      const res = await apiRequest<{summary: FeedSummary}>(`/api/desk/items/${id}`, {
        method: 'DELETE',
      });
      onItemDeleted(id, res.summary);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      {/* Admin Desk Control Deck — strictly ONLY rendered when authenticated with Desk role */}
      {isDesk && (
        <AdminDeskPanel
          blocks={blocks}
          clients={clients}
          employees={employees}
          presence={presence}
          onRefreshClients={onRefreshClients}
          onRefreshEmployees={onRefreshEmployees}
          onOpenChat={onOpenChat}
          onItemCreated={onItemCreated}
          onBlocksChanged={onRefreshFeed}
        />
      )}

      {/* Client / Guest Sign-in Prompt Banner (strictly NO admin wording) */}
      {session.role === 'guest' && (
        <section className="bg-[#07142B] text-white rounded-2xl p-4 sm:p-5 border border-[#FBBF24]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-white">
              Sign in for Live Trade Alerts
            </h2>
            <p className="text-sm text-white/75 mt-0.5">
              Instant access with your 10-digit mobile number and email. No OTP required.
            </p>
          </div>
          <button
            onClick={onOpenClientLogin}
            className="min-h-[44px] px-5 rounded-xl bg-[#FBBF24] hover:bg-[#FCD34D] text-[#07142B] text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            Client Login
          </button>
        </section>
      )}

      {/* Utility Toolbar for Client / Desk */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0F172A]">
            Live Trade Calls &amp; Updates
          </h2>
          {session.role === 'client' && session.client && (
            <p className="text-xs text-[#64748B] font-mono tabular-nums mt-0.5">
              Signed in as {session.client.id} · {session.client.name}
            </p>
          )}
          {session.role === 'employee' && session.employee && (
            <p className="text-xs text-[#64748B] font-mono tabular-nums mt-0.5">
              Staff Desk · {session.employee.id} · {session.employee.name}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {session.role === 'employee' && (
            <button
              onClick={onOpenChat}
              className="min-h-[40px] px-3 rounded-xl bg-[#0F3D8A] hover:bg-[#0A2C66] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              Client Chats
            </button>
          )}
          <button
            onClick={onToggleSound}
            className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              soundOn
                ? 'bg-white border-[#0F3D8A]/30 text-[#0F3D8A]'
                : 'bg-white border-[#E2E8F0] text-[#64748B]'
            }`}
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            {soundOn ? 'Sound On' : 'Muted'}
          </button>
          {pushPermission !== 'unsupported' && pushPermission !== 'granted' && (
            <button
              onClick={onRequestPush}
              className="min-h-[40px] px-3 rounded-xl bg-[#155EEF] hover:bg-[#1049BE] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              Enable Alerts
            </button>
          )}
          {pushPermission === 'granted' && (
            <span className="min-h-[40px] px-3 rounded-xl bg-[#059669]/10 text-[#047857] text-xs font-semibold flex items-center gap-1.5">
              <BellOff className="w-3.5 h-3.5 hidden" />
              Alerts Active
            </span>
          )}
          {session.authenticated && (
            <button
              onClick={onLogout}
              className="min-h-[40px] px-3 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#E11D48]/40 text-[#0F172A] hover:text-[#E11D48] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          )}
        </div>
      </div>

      {/* Accuracy & Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-3.5">
          <p className="text-xs text-[#64748B]">Total Calls</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#0F172A] mt-0.5">
            {summary.totalCalls}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-3.5">
          <p className="text-xs text-[#64748B]">Active Calls</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#155EEF] mt-0.5">
            {summary.activeCalls}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-3.5">
          <p className="text-xs text-[#64748B]">Targets / SL Hit</p>
          <p className="font-mono tabular-nums text-2xl font-bold mt-0.5">
            <span className="text-[#059669]">{summary.targetHitCount}</span>
            <span className="text-[#64748B] font-normal mx-1">/</span>
            <span className="text-[#E11D48]">{summary.slHitCount}</span>
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-3.5">
          <p className="text-xs text-[#64748B]">Call Accuracy</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#047857] mt-0.5">
            {summary.accuracyPct}%
          </p>
        </div>
      </div>

      {/* Call Block Tabs */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
        <button
          onClick={() => setSelectedBlockId('all')}
          className={`min-h-[40px] px-3.5 rounded-xl text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            selectedBlockId === 'all'
              ? 'bg-[#0F3D8A] text-white'
              : 'bg-white border border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A]'
          }`}
        >
          All Blocks
        </button>
        {blocks.map((b) => (
          <button
            key={b.id}
            onClick={() => setSelectedBlockId(b.id)}
            className={`min-h-[40px] px-3.5 rounded-xl text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              selectedBlockId === b.id
                ? 'bg-[#0F3D8A] text-white'
                : 'bg-white border border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {b.name}
          </button>
        ))}
      </div>

      {/* Feed Filters & Search */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="flex gap-1 p-1 bg-white border border-[#E2E8F0] rounded-xl shrink-0">
          {([
            {id: 'all', label: 'All Feed'},
            {id: 'call', label: 'Calls'},
            {id: 'message', label: 'Info'},
          ] as const).map((k) => (
            <button
              key={k.id}
              onClick={() => setKindFilter(k.id)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                kindFilter === k.id
                  ? 'bg-[#0F3D8A] text-white'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>

        <div className="flex-1 relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search symbol, strike, or note…"
            className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-white border border-[#E2E8F0] text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#155EEF]/25 focus:border-[#155EEF]"
          />
        </div>
      </div>

      {/* Status Filter Strip */}
      {kindFilter !== 'message' && (
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
          {(['All', 'Active', 'Target Hit', 'SL Hit', 'Closed'] as StatusFilter[]).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#155EEF] text-white'
                  : 'bg-white border border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      )}

      {/* Feed Cards */}
      <div className="space-y-3.5">
        {filtered.length === 0 ? (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 text-center">
            <p className="font-display text-base font-bold text-[#0F172A]">
              No matching calls or messages
            </p>
            <p className="text-sm text-[#64748B] mt-1">
              Try clearing filters or selecting another call block.
            </p>
          </div>
        ) : (
          filtered.map((item) => {
            const blockName = blockMap.get(item.blockId) || 'Desk Inbox';
            const adminMeta = isDesk ? (item as AdminFeedItem) : null;
            const receiptOpen = expandedReceiptId === item.id;

            if (item.kind === 'message') {
              return (
                <article
                  key={item.id}
                  className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-[#64748B]">
                        {item.sender} · {item.tag || 'Broadcast'} · {formatTimeAgo(item.createdAt)}
                      </p>
                      <h3 className="font-display text-base font-bold text-[#0F172A] mt-0.5">
                        {item.title}
                      </h3>
                    </div>
                    <button
                      onClick={() => copyItem(item)}
                      className="min-h-[40px] px-3 rounded-xl bg-[#F4F6FA] hover:bg-[#E2E8F0] text-xs font-semibold text-[#0F172A] flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#059669]" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copy Message
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-sm text-[#0F172A]/90 leading-relaxed whitespace-pre-line">
                    {item.note}
                  </p>

                  {/* Desk-only Delivery Receipt & Delete */}
                  {adminMeta && (
                    <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                      <button
                        onClick={() =>
                          setExpandedReceiptId(receiptOpen ? null : item.id)
                        }
                        className="min-h-[36px] text-xs font-mono tabular-nums font-semibold text-[#0F3D8A] flex items-center gap-1 cursor-pointer"
                      >
                        Delivered: {adminMeta.deliveredClientIds.length} / {adminMeta.targetClientCount}
                        {receiptOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        onClick={() => handleDeleteItem(item.id)}
                        className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-[#BE123C] hover:bg-[#E11D48]/10 flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                      {receiptOpen && (
                        <div className="w-full mt-1 p-3 rounded-xl bg-[#F4F6FA] text-xs font-mono text-[#0F172A]">
                          {adminMeta.deliveredClientIds.length > 0
                            ? adminMeta.deliveredClientIds.join(', ')
                            : 'No client delivery confirmations recorded yet.'}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            }

            const isBuy = item.action === 'BUY';
            const statusColor =
              item.status === 'Target Hit'
                ? 'text-[#047857]'
                : item.status === 'SL Hit'
                  ? 'text-[#BE123C]'
                  : item.status === 'Closed'
                    ? 'text-[#64748B]'
                    : 'text-[#155EEF]';

            return (
              <article
                key={item.id}
                className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 space-y-3.5"
              >
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-[#64748B]">
                      {item.segment} · {blockName}
                      {item.broadcastAll ? ' · Broadcast' : ''} · {formatTimeAgo(item.createdAt)}
                    </p>
                    <h3 className="font-display text-lg font-extrabold text-[#0F172A] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className={isBuy ? 'text-[#059669]' : 'text-[#E11D48]'}>
                        {item.action}
                      </span>
                      <span>{item.symbol}</span>
                    </h3>
                    <p className="text-xs font-semibold mt-0.5 flex items-center gap-2">
                      <span className={statusColor}>{item.status}</span>
                      {typeof item.returnPct === 'number' && (
                        <span
                          className={`font-mono tabular-nums ${
                            item.returnPct >= 0 ? 'text-[#047857]' : 'text-[#BE123C]'
                          }`}
                        >
                          {item.returnPct >= 0 ? '+' : ''}
                          {item.returnPct.toFixed(2)}%
                        </span>
                      )}
                      <span className="text-[#64748B] font-normal">
                        · {item.advisorName}
                      </span>
                    </p>
                  </div>

                  <button
                    onClick={() => copyItem(item)}
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#0F3D8A] hover:bg-[#0A2C66] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#FCD34D]" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy Call
                      </>
                    )}
                  </button>
                </div>

                {/* Large Entry / Target / Stop Loss Price Boxes */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl bg-[#F4F6FA] border border-[#E2E8F0] p-3">
                    <p className="text-[11px] font-medium text-[#64748B]">Entry</p>
                    <p className="font-mono tabular-nums text-base sm:text-lg font-bold text-[#0F172A] mt-0.5">
                      {formatINR(item.entryPrice)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#059669]/[0.07] border border-[#059669]/25 p-3">
                    <p className="text-[11px] font-medium text-[#047857]">Target</p>
                    <p className="font-mono tabular-nums text-base sm:text-lg font-bold text-[#047857] mt-0.5">
                      {formatINR(item.targetPrice)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#E11D48]/[0.07] border border-[#E11D48]/25 p-3">
                    <p className="text-[11px] font-medium text-[#BE123C]">Stop Loss</p>
                    <p className="font-mono tabular-nums text-base sm:text-lg font-bold text-[#BE123C] mt-0.5">
                      {formatINR(item.stopLoss)}
                    </p>
                  </div>
                </div>

                {item.note && (
                  <p className="text-sm text-[#0F172A]/85 leading-relaxed">{item.note}</p>
                )}

                {/* Desk-only Controls & Delivery Receipts */}
                {adminMeta && (
                  <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {(['Active', 'Target Hit', 'SL Hit', 'Closed'] as CallStatus[]).map(
                          (st) => (
                            <button
                              key={st}
                              onClick={() => handleStatusChange(item.id, st)}
                              className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                item.status === st
                                  ? st === 'Target Hit'
                                    ? 'bg-[#059669] border-[#059669] text-white'
                                    : st === 'SL Hit'
                                      ? 'bg-[#E11D48] border-[#E11D48] text-white'
                                      : 'bg-[#0F3D8A] border-[#0F3D8A] text-white'
                                  : 'bg-white border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A]'
                              }`}
                            >
                              {st}
                            </button>
                          )
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() =>
                            setExpandedReceiptId(receiptOpen ? null : item.id)
                          }
                          className="min-h-[36px] text-xs font-mono tabular-nums font-semibold text-[#0F3D8A] flex items-center gap-1 cursor-pointer"
                        >
                          Delivered: {adminMeta.deliveredClientIds.length} / {adminMeta.targetClientCount}
                          {receiptOpen ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          onClick={() => handleDeleteItem(item.id)}
                          aria-label={`Delete ${item.symbol}`}
                          className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[#BE123C] hover:bg-[#E11D48]/10 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {receiptOpen && (
                      <div className="p-3 rounded-xl bg-[#F4F6FA] text-xs font-mono text-[#0F172A]">
                        {adminMeta.deliveredClientIds.length > 0
                          ? adminMeta.deliveredClientIds.join(', ')
                          : 'No client delivery confirmations recorded yet.'}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      {/* Persistent Compliance Footer Note */}
      <p className="text-xs text-[#64748B] text-center leading-relaxed pt-2">
        Educational market calls from BRAHMASTRA Desk. Always maintain your Stop Loss and manage position size according to your risk.
      </p>
    </div>
  );
}
