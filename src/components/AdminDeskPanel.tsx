import {useState} from 'react';
import {
  Check,
  Copy,
  FolderPlus,
  MessageCircle,
  Megaphone,
  Plus,
  Send,
  Share2,
  Trash2,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  UserX,
  TrendingUp,
} from 'lucide-react';
import type {
  AdminClientRecord,
  AdminEmployeeRecord,
  AdminFeedItem,
  CallAction,
  CallBlock,
  CallSegment,
  FeedSummary,
} from '../types';
import {QUICK_FILL_PRESETS} from '../data/marketData';
import {apiRequest} from '../lib/api';

interface AdminDeskPanelProps {
  blocks: CallBlock[];
  clients: AdminClientRecord[];
  employees: AdminEmployeeRecord[];
  presence: {onlineCount: number; totalActiveClients: number};
  onRefreshClients: () => Promise<void>;
  onRefreshEmployees: () => Promise<void>;
  onOpenChat: () => void;
  onItemCreated: (item: AdminFeedItem, summary?: FeedSummary) => void;
  onBlocksChanged: () => Promise<void>;
}

type DeskSubTab = 'broadcast' | 'call' | 'blocks' | 'clients' | 'employees';

export function AdminDeskPanel({
  blocks,
  clients,
  employees,
  presence,
  onRefreshClients,
  onRefreshEmployees,
  onOpenChat,
  onItemCreated,
  onBlocksChanged,
}: AdminDeskPanelProps) {
  const [subTab, setSubTab] = useState<DeskSubTab>('broadcast');
  const [feedback, setFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);

  // Broadcast form
  const [msgTarget, setMsgTarget] = useState('all');
  const [msgTitle, setMsgTitle] = useState('');
  const [msgNote, setMsgNote] = useState('');
  const [msgBusy, setMsgBusy] = useState(false);

  // Trade Call form
  const [blockId, setBlockId] = useState(blocks[1]?.id || blocks[0]?.id || 'inbox');
  const [symbol, setSymbol] = useState('');
  const [segment, setSegment] = useState<CallSegment>('Intraday');
  const [action, setAction] = useState<CallAction>('BUY');
  const [advisorName, setAdvisorName] = useState('Brahmastra Research');
  const [entryPrice, setEntryPrice] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [callNote, setCallNote] = useState('');
  const [broadcastCall, setBroadcastCall] = useState(true);
  const [callBusy, setCallBusy] = useState(false);

  // Block manager
  const [newBlockName, setNewBlockName] = useState('');
  const [newBlockDesc, setNewBlockDesc] = useState('');

  // Client manager
  const [newClientName, setNewClientName] = useState('');
  const [newClientMobile, setNewClientMobile] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  // Employee manager
  const [empName, setEmpName] = useState('');
  const [empMobile, setEmpMobile] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empPassword, setEmpPassword] = useState('');

  const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const shareText = `Install BRAHMASTRA (Market Intelligence) on Android & iPhone:\n${shareUrl}\n\nOpen link → Tap "Install App" (Android) or Share → "Add to Home Screen" (iPhone). Log in with your 10-digit mobile & email.`;

  const showToast = (type: 'ok' | 'err', text: string) => {
    setFeedback({type, text});
    setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgNote.trim()) {
      showToast('err', 'Enter a message before broadcasting.');
      return;
    }
    setMsgBusy(true);
    try {
      const res = await apiRequest<{item: AdminFeedItem; confirmation: string}>(
        '/api/desk/messages',
        {
          method: 'POST',
          body: JSON.stringify({
            target: msgTarget,
            title: msgTitle.trim() || 'Market Desk Update',
            note: msgNote.trim(),
          }),
        }
      );
      setMsgTitle('');
      setMsgNote('');
      onItemCreated(res.item);
      showToast('ok', res.confirmation);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setMsgBusy(false);
    }
  };

  const handlePublishCall = async (e: React.FormEvent) => {
    e.preventDefault();
    const entry = Number(entryPrice);
    const target = Number(targetPrice);
    const sl = Number(stopLoss);

    if (!symbol.trim()) {
      showToast('err', 'Enter a stock symbol or strike.');
      return;
    }
    if (!Number.isFinite(entry) || !Number.isFinite(target) || !Number.isFinite(sl) || entry <= 0 || target <= 0 || sl <= 0) {
      showToast('err', 'Entry, Target, and Stop Loss must be positive numbers.');
      return;
    }
    if (action === 'BUY' && !(target > entry && entry > sl)) {
      showToast('err', 'BUY call validation: Target must be > Entry > Stop Loss.');
      return;
    }
    if (action === 'SELL' && !(target < entry && entry < sl)) {
      showToast('err', 'SELL call validation: Target must be < Entry < Stop Loss.');
      return;
    }

    setCallBusy(true);
    try {
      const res = await apiRequest<{
        item: AdminFeedItem;
        summary: FeedSummary;
        confirmation: string;
      }>('/api/desk/calls', {
        method: 'POST',
        body: JSON.stringify({
          blockId,
          symbol: symbol.trim().toUpperCase(),
          segment,
          action,
          advisorName: advisorName.trim() || 'Brahmastra Research',
          entryPrice: entry,
          targetPrice: target,
          stopLoss: sl,
          note: callNote.trim(),
          broadcastAll: broadcastCall,
        }),
      });
      setSymbol('');
      setEntryPrice('');
      setTargetPrice('');
      setStopLoss('');
      setCallNote('');
      onItemCreated(res.item, res.summary);
      showToast('ok', res.confirmation);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not publish call.');
    } finally {
      setCallBusy(false);
    }
  };

  const applyPreset = (p: (typeof QUICK_FILL_PRESETS)[number]) => {
    setSymbol(p.symbol);
    setSegment(p.segment);
    setAction(p.action);
    setEntryPrice(String(p.entryPrice));
    setTargetPrice(String(p.targetPrice));
    setStopLoss(String(p.stopLoss));
    setCallNote(p.note);
  };

  const handleAddBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/desk/blocks', {
        method: 'POST',
        body: JSON.stringify({name: newBlockName, description: newBlockDesc}),
      });
      setNewBlockName('');
      setNewBlockDesc('');
      await onBlocksChanged();
      showToast('ok', 'New call block created.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not create block.');
    }
  };

  const handleDeleteBlock = async (id: string) => {
    try {
      await apiRequest(`/api/desk/blocks/${id}`, {method: 'DELETE'});
      await onBlocksChanged();
      showToast('ok', 'Call block removed.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not delete block.');
    }
  };

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/desk/clients', {
        method: 'POST',
        body: JSON.stringify({
          name: newClientName,
          mobile: newClientMobile,
          email: newClientEmail,
        }),
      });
      setNewClientName('');
      setNewClientMobile('');
      setNewClientEmail('');
      await onRefreshClients();
      showToast('ok', 'Client ID created and activated.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not add client.');
    }
  };

  const handleToggleClient = async (c: AdminClientRecord) => {
    try {
      await apiRequest(`/api/desk/clients/${c.id}`, {
        method: 'PATCH',
        body: JSON.stringify({active: !c.active}),
      });
      await onRefreshClients();
      showToast('ok', `${c.id} ${!c.active ? 'activated' : 'blocked'}.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleDeleteClient = async (id: string) => {
    try {
      await apiRequest(`/api/desk/clients/${id}`, {method: 'DELETE'});
      await onRefreshClients();
      showToast('ok', `${id} deleted.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleAssignEmployee = async (clientId: string, employeeId: string) => {
    try {
      await apiRequest(`/api/desk/clients/${clientId}`, {
        method: 'PATCH',
        body: JSON.stringify({assignedEmployeeId: employeeId || null}),
      });
      await Promise.all([onRefreshClients(), onRefreshEmployees()]);
      showToast('ok', employeeId ? `Assigned ${clientId} to ${employeeId}.` : `${clientId} moved to shared inbox.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Assignment failed.');
    }
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{employee: AdminEmployeeRecord}>('/api/desk/employees', {
        method: 'POST',
        body: JSON.stringify({
          name: empName,
          mobile: empMobile,
          email: empEmail,
          password: empPassword,
        }),
      });
      setEmpName('');
      setEmpMobile('');
      setEmpEmail('');
      setEmpPassword('');
      await onRefreshEmployees();
      showToast('ok', `Employee ${res.employee.id} created.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not add employee.');
    }
  };

  const handleToggleEmployee = async (emp: AdminEmployeeRecord) => {
    try {
      await apiRequest(`/api/desk/employees/${emp.id}`, {
        method: 'PATCH',
        body: JSON.stringify({active: !emp.active}),
      });
      await onRefreshEmployees();
      showToast('ok', `${emp.id} ${!emp.active ? 'activated' : 'deactivated'}.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleDeleteEmployee = async (id: string) => {
    try {
      await apiRequest(`/api/desk/employees/${id}`, {method: 'DELETE'});
      await Promise.all([onRefreshEmployees(), onRefreshClients()]);
      showToast('ok', `${id} removed.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const copyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      showToast('err', 'Copy failed. Select the link manually.');
    }
  };

  return (
    <section className="bg-[#07142B] text-white rounded-2xl border border-[#FBBF24]/35 overflow-hidden">
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-mono text-[#FBBF24]">Admin Desk Console</p>
          <h3 className="font-display text-base font-bold text-white">
            Multi-Client Broadcast &amp; Control
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onOpenChat}
            className="min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5 text-[#FBBF24]" />
            Client Chats
          </button>
          <div className="font-mono tabular-nums text-xs font-semibold text-[#FCD34D] bg-[#FBBF24]/15 border border-[#FBBF24]/35 rounded-xl px-3 py-1.5">
            {presence.onlineCount} / {presence.totalActiveClients} Online
          </div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex gap-1.5 p-2.5 bg-[#0A1E46] border-b border-white/10 overflow-x-auto no-scrollbar">
        {[
          {id: 'broadcast' as const, label: 'Broadcast', icon: Megaphone},
          {id: 'call' as const, label: 'New Trade Call', icon: TrendingUp},
          {id: 'blocks' as const, label: 'Call Blocks', icon: FolderPlus},
          {id: 'clients' as const, label: `Clients (${clients.length})`, icon: Users},
          {id: 'employees' as const, label: `Employees (${employees.length})`, icon: UserCog},
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#FBBF24] text-[#07142B]'
                  : 'text-white/75 hover:text-white hover:bg-white/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Confirmation / Error Strip */}
      {feedback && (
        <div
          className={`mx-4 mt-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold ${
            feedback.type === 'ok'
              ? 'bg-[#059669]/20 text-[#6EE7B7] border border-[#059669]/40'
              : 'bg-[#E11D48]/20 text-[#FDA4AF] border border-[#E11D48]/40'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="p-4 sm:p-5">
        {/* 1. Broadcast Message Bar */}
        {subTab === 'broadcast' && (
          <form onSubmit={handleSendBroadcast} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-white/70 mb-1">Target Audience</label>
                <select
                  value={msgTarget}
                  onChange={(e) => setMsgTarget(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 text-sm text-white focus:outline-none focus:border-[#FBBF24]"
                >
                  <option value="all" className="text-[#0F172A]">
                    All Clients (Broadcast to All)
                  </option>
                  {blocks.map((b) => (
                    <option key={b.id} value={b.id} className="text-[#0F172A]">
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-white/70 mb-1">Headline</label>
                <input
                  type="text"
                  value={msgTitle}
                  onChange={(e) => setMsgTitle(e.target.value)}
                  placeholder="Market Desk Update"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FBBF24]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-white/70 mb-1">Message / Info Note</label>
              <textarea
                rows={3}
                value={msgNote}
                onChange={(e) => setMsgNote(e.target.value)}
                placeholder="Type real-time market alert or expiry update to push to all active clients…"
                className="w-full px-3 py-2.5 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FBBF24]"
              />
            </div>
            <button
              type="submit"
              disabled={msgBusy}
              className="min-h-[46px] px-5 rounded-xl bg-[#FBBF24] hover:bg-[#FCD34D] text-[#07142B] text-sm font-bold flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {msgBusy ? 'Broadcasting…' : 'Broadcast to Clients'}
            </button>
          </form>
        )}

        {/* 2. Structured Trade Call Form */}
        {subTab === 'call' && (
          <form onSubmit={handlePublishCall} className="space-y-3.5">
            <div>
              <p className="text-xs text-white/70 mb-1.5">Quick Fill Presets</p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_FILL_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className="min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-[#FCD34D] transition-colors cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-white/70 mb-1">Target Block</label>
                <select
                  value={blockId}
                  onChange={(e) => setBlockId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 text-sm text-white focus:outline-none focus:border-[#FBBF24]"
                >
                  {blocks.map((b) => (
                    <option key={b.id} value={b.id} className="text-[#0F172A]">
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-white/70 mb-1">Symbol / Strike</label>
                <input
                  type="text"
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value)}
                  placeholder="NIFTY 24800 CE"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 text-sm text-white uppercase placeholder:text-white/40 focus:outline-none focus:border-[#FBBF24]"
                />
              </div>
              <div>
                <label className="block text-xs text-white/70 mb-1">Segment</label>
                <select
                  value={segment}
                  onChange={(e) => setSegment(e.target.value as CallSegment)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 text-sm text-white focus:outline-none focus:border-[#FBBF24]"
                >
                  {(['Intraday', 'F&O', 'Cash', 'Positional'] as CallSegment[]).map((s) => (
                    <option key={s} value={s} className="text-[#0F172A]">
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-white/70 mb-1">Action</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAction('BUY')}
                    className={`min-h-[44px] rounded-xl text-sm font-bold border transition-colors cursor-pointer ${
                      action === 'BUY'
                        ? 'bg-[#059669] border-[#059669] text-white'
                        : 'bg-white/5 border-white/15 text-white/70'
                    }`}
                  >
                    BUY
                  </button>
                  <button
                    type="button"
                    onClick={() => setAction('SELL')}
                    className={`min-h-[44px] rounded-xl text-sm font-bold border transition-colors cursor-pointer ${
                      action === 'SELL'
                        ? 'bg-[#E11D48] border-[#E11D48] text-white'
                        : 'bg-white/5 border-white/15 text-white/70'
                    }`}
                  >
                    SELL
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs text-white/70 mb-1">Advisor Name</label>
                <input
                  type="text"
                  value={advisorName}
                  onChange={(e) => setAdvisorName(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 text-sm text-white focus:outline-none focus:border-[#FBBF24]"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs text-white/70 mb-1">Entry (₹)</label>
                <input
                  type="number"
                  step="any"
                  value={entryPrice}
                  onChange={(e) => setEntryPrice(e.target.value)}
                  placeholder="145"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 font-mono tabular-nums text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FBBF24]"
                />
              </div>
              <div>
                <label className="block text-xs text-white/70 mb-1">Target (₹)</label>
                <input
                  type="number"
                  step="any"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  placeholder="195"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 font-mono tabular-nums text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FBBF24]"
                />
              </div>
              <div>
                <label className="block text-xs text-white/70 mb-1">Stop Loss (₹)</label>
                <input
                  type="number"
                  step="any"
                  value={stopLoss}
                  onChange={(e) => setStopLoss(e.target.value)}
                  placeholder="118"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 font-mono tabular-nums text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FBBF24]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-white/70 mb-1">Message / Note</label>
              <textarea
                rows={2}
                value={callNote}
                onChange={(e) => setCallNote(e.target.value)}
                placeholder="Rationale, trailing SL note, or expiry caution…"
                className="w-full px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FBBF24]"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-white/90 cursor-pointer min-h-[40px]">
              <input
                type="checkbox"
                checked={broadcastCall}
                onChange={(e) => setBroadcastCall(e.target.checked)}
                className="w-4 h-4 accent-[#FBBF24] rounded"
              />
              Also broadcast this trade call to ALL active clients
            </label>

            <button
              type="submit"
              disabled={callBusy}
              className="min-h-[46px] px-5 rounded-xl bg-[#FBBF24] hover:bg-[#FCD34D] text-[#07142B] text-sm font-bold flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {callBusy ? 'Publishing…' : 'Publish Trade Call'}
            </button>
          </form>
        )}

        {/* 3. Call Block Manager */}
        {subTab === 'blocks' && (
          <div className="space-y-4">
            <form onSubmit={handleAddBlock} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={newBlockName}
                onChange={(e) => setNewBlockName(e.target.value)}
                placeholder="New block name"
                className="min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FBBF24]"
              />
              <input
                type="text"
                value={newBlockDesc}
                onChange={(e) => setNewBlockDesc(e.target.value)}
                placeholder="Short description"
                className="min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FBBF24]"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-[#FBBF24] hover:bg-[#FCD34D] text-[#07142B] text-sm font-bold cursor-pointer"
              >
                Add Block
              </button>
            </form>
            <div className="divide-y divide-white/10 border border-white/10 rounded-xl overflow-hidden">
              {blocks.map((b) => (
                <div key={b.id} className="px-3.5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{b.name}</p>
                    <p className="text-xs text-white/60 truncate">{b.description}</p>
                  </div>
                  <button
                    onClick={() => handleDeleteBlock(b.id)}
                    disabled={blocks.length <= 1}
                    className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-white/65 hover:text-[#FDA4AF] hover:bg-[#E11D48]/15 disabled:opacity-30 cursor-pointer"
                    aria-label={`Delete ${b.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. Client Login ID Manager & Invite Share Links */}
        {subTab === 'clients' && (
          <div className="space-y-4">
            {/* Admin-only share app link bar */}
            <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#FCD34D]">
                  Share Install Link (Android &amp; iPhone)
                </p>
                <p className="text-xs text-white/65 truncate font-mono mt-0.5">{shareUrl}</p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  onClick={copyShare}
                  className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-[#6EE7B7]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedLink ? 'Copied' : 'Copy Link'}
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3 rounded-xl bg-[#059669] hover:bg-[#047857] text-xs font-semibold text-white flex items-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  WhatsApp
                </a>
                <a
                  href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent('Install BRAHMASTRA Market Intelligence on Android & iPhone')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3 rounded-xl bg-[#155EEF] hover:bg-[#1049BE] text-xs font-semibold text-white flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  Telegram
                </a>
              </div>
            </div>

            {/* Add client manually */}
            <form onSubmit={handleAddClient} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                type="text"
                value={newClientName}
                onChange={(e) => setNewClientName(e.target.value)}
                placeholder="Client Name"
                className="min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FBBF24]"
              />
              <input
                type="tel"
                value={newClientMobile}
                onChange={(e) => setNewClientMobile(e.target.value)}
                placeholder="10-digit Mobile"
                className="min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 font-mono text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FBBF24]"
              />
              <input
                type="email"
                value={newClientEmail}
                onChange={(e) => setNewClientEmail(e.target.value)}
                placeholder="client@email.com"
                className="min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FBBF24]"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-[#FBBF24] hover:bg-[#FCD34D] text-[#07142B] text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                Add Client
              </button>
            </form>

            {/* Client Roster */}
            <div className="divide-y divide-white/10 border border-white/10 rounded-xl overflow-hidden">
              {clients.length === 0 ? (
                <p className="p-5 text-center text-sm text-white/60">
                  No clients registered yet. Clients are auto-assigned BRH-1001, BRH-1002… on first login or add one above.
                </p>
              ) : (
                clients.map((c) => (
                  <div
                    key={c.id}
                    className="px-3.5 py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white font-mono tabular-nums">
                        {c.id}{' '}
                        <span className="font-sans font-medium text-white/90">
                          · {c.name}
                        </span>{' '}
                        <span
                          className={`text-xs font-sans font-semibold ${
                            !c.active
                              ? 'text-[#FDA4AF]'
                              : c.online
                                ? 'text-[#6EE7B7]'
                                : 'text-white/55'
                          }`}
                        >
                          · {!c.active ? 'Blocked' : c.online ? 'Online' : 'Offline'}
                        </span>
                      </p>
                      <p className="text-xs text-white/60 font-mono truncate">
                        +91 {c.mobile} · {c.email}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <select
                        value={c.assignedEmployeeId || ''}
                        onChange={(e) => handleAssignEmployee(c.id, e.target.value)}
                        aria-label={`Assign ${c.id}`}
                        className="min-h-[38px] px-2.5 rounded-xl bg-white/10 border border-white/15 text-xs text-white focus:outline-none focus:border-[#FBBF24]"
                      >
                        <option value="" className="text-[#0F172A]">
                          Shared Inbox
                        </option>
                        {employees.map((emp) => (
                          <option key={emp.id} value={emp.id} className="text-[#0F172A]">
                            {emp.name} ({emp.id})
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() => handleToggleClient(c)}
                        className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                          c.active
                            ? 'bg-[#E11D48]/20 text-[#FDA4AF] hover:bg-[#E11D48]/30'
                            : 'bg-[#059669]/25 text-[#6EE7B7] hover:bg-[#059669]/35'
                        }`}
                      >
                        {c.active ? (
                          <>
                            <UserX className="w-3.5 h-3.5" /> Block
                          </>
                        ) : (
                          <>
                            <UserCheck className="w-3.5 h-3.5" /> Activate
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => handleDeleteClient(c.id)}
                        className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-white/60 hover:text-[#FDA4AF] hover:bg-[#E11D48]/15 cursor-pointer"
                        aria-label={`Delete ${c.id}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 5. Employees Manager (for multi-employee ↔ multi-client chat) */}
        {subTab === 'employees' && (
          <div className="space-y-4">
            <p className="text-xs text-white/70">
              Create staff logins (EMP-101, EMP-102…) so employees can sign in under Desk Console → Employee Login and chat directly with assigned or shared-inbox clients.
            </p>
            <form onSubmit={handleAddEmployee} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
              <input
                type="text"
                value={empName}
                onChange={(e) => setEmpName(e.target.value)}
                placeholder="Employee Name"
                className="min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FBBF24]"
                required
              />
              <input
                type="tel"
                value={empMobile}
                onChange={(e) => setEmpMobile(e.target.value)}
                placeholder="10-digit Mobile"
                className="min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 font-mono text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FBBF24]"
                required
              />
              <input
                type="email"
                value={empEmail}
                onChange={(e) => setEmpEmail(e.target.value)}
                placeholder="staff@email.com"
                className="min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FBBF24]"
                required
              />
              <input
                type="password"
                value={empPassword}
                onChange={(e) => setEmpPassword(e.target.value)}
                placeholder="Password (6+ chars)"
                className="min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FBBF24]"
                required
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-[#FBBF24] hover:bg-[#FCD34D] text-[#07142B] text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                Add Staff
              </button>
            </form>

            <div className="divide-y divide-white/10 border border-white/10 rounded-xl overflow-hidden">
              {employees.length === 0 ? (
                <p className="p-5 text-center text-sm text-white/60">
                  No employees added yet. Add staff above to let them chat with clients and share screenshots or stock cards.
                </p>
              ) : (
                employees.map((emp) => (
                  <div
                    key={emp.id}
                    className="px-3.5 py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white font-mono tabular-nums">
                        {emp.id}{' '}
                        <span className="font-sans font-medium text-white/90">
                          · {emp.name}
                        </span>{' '}
                        <span
                          className={`text-xs font-sans font-semibold ${
                            !emp.active
                              ? 'text-[#FDA4AF]'
                              : emp.online
                                ? 'text-[#6EE7B7]'
                                : 'text-white/55'
                          }`}
                        >
                          · {!emp.active ? 'Paused' : emp.online ? 'Online' : 'Offline'}
                        </span>
                      </p>
                      <p className="text-xs text-white/60 font-mono truncate">
                        +91 {emp.mobile} · {emp.email} · {emp.assignedCount} assigned
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleToggleEmployee(emp)}
                        className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                          emp.active
                            ? 'bg-[#E11D48]/20 text-[#FDA4AF] hover:bg-[#E11D48]/30'
                            : 'bg-[#059669]/25 text-[#6EE7B7] hover:bg-[#059669]/35'
                        }`}
                      >
                        {emp.active ? (
                          <>
                            <UserX className="w-3.5 h-3.5" /> Pause
                          </>
                        ) : (
                          <>
                            <UserCheck className="w-3.5 h-3.5" /> Activate
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => handleDeleteEmployee(emp.id)}
                        className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-white/60 hover:text-[#FDA4AF] hover:bg-[#E11D48]/15 cursor-pointer"
                        aria-label={`Delete ${emp.id}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
