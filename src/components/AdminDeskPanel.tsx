import {useEffect, useState} from 'react';
import {
  Ban,
  Check,
  Copy,
  FolderPlus,
  LogOut,
  MessageCircle,
  Megaphone,
  Plus,
  QrCode,
  Send,
  Share2,
  Trash2,
  Upload,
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
  ClientPlan,
  FeedSummary,
  PaymentConfig,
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

type DeskSubTab = 'broadcast' | 'call' | 'blocks' | 'clients' | 'employees' | 'payments';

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
  const [newClientPlan, setNewClientPlan] = useState<ClientPlan>('paid');
  const [copiedLink, setCopiedLink] = useState(false);

  // Employee manager
  const [empName, setEmpName] = useState('');
  const [empMobile, setEmpMobile] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empPassword, setEmpPassword] = useState('');

  // Payment & QR manager
  const [payCfg, setPayCfg] = useState<PaymentConfig>({
    upiId: '',
    payeeName: 'BRAHMASTRA Desk',
    monthlyAmount: 999,
    planLabel: 'Monthly Paid Plan (30 Days)',
    qrImageUrl: '',
    note: '',
    updatedAt: '',
  });
  const [payBusy, setPayBusy] = useState(false);

  // Permanent blacklist manager
  const [blacklist, setBlacklist] = useState<
    {mobile: string; email: string; clientId: string; name: string; reason: string; bannedAt: string}[]
  >([]);

  const fetchBlacklist = async () => {
    try {
      const res = await apiRequest<{
        blacklist: {mobile: string; email: string; clientId: string; name: string; reason: string; bannedAt: string}[];
      }>('/api/desk/blacklist');
      setBlacklist(res.blacklist || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (subTab === 'clients') {
      fetchBlacklist();
    }
    if (subTab !== 'payments') return;
    apiRequest<PaymentConfig>('/api/payment/info')
      .then((res) => setPayCfg(res))
      .catch(() => {
        // ignore
      });
  }, [subTab]);

  const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const shareText = `BRAHMASTRA — Market Intelligence App\n${shareUrl}\n\n1. Link Chrome (Android) ya Safari (iPhone) me kholein\n2. "Install App" button par tap karke install karein\n3. "Demo (3 Days Free)" ya "Paid (30 Days)" choose karke Mobile + Email se login karein (No OTP)!`;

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
          plan: newClientPlan,
        }),
      });
      setNewClientName('');
      setNewClientMobile('');
      setNewClientEmail('');
      await onRefreshClients();
      showToast(
        'ok',
        `Client ID created (${newClientPlan === 'paid' ? '30-Day Paid' : '3-Day Demo'}).`
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not add client.');
    }
  };

  const handleUpdateClientPlan = async (
    c: AdminClientRecord,
    payload: {plan?: ClientPlan; extendDays?: number; paymentStatus?: 'verified'}
  ) => {
    try {
      await apiRequest(`/api/desk/clients/${c.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      await onRefreshClients();
      showToast(
        'ok',
        payload.extendDays
          ? `${c.id} extended +${payload.extendDays} days (Paid).`
          : payload.plan === 'paid'
            ? `${c.id} activated on 30-Day Paid Plan.`
            : `${c.id} set to 3-Day Demo.`
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not update plan.');
    }
  };

  const handleSavePaymentConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayBusy(true);
    try {
      const res = await apiRequest<{paymentConfig: PaymentConfig}>('/api/desk/payment-config', {
        method: 'PUT',
        body: JSON.stringify({
          upiId: payCfg.upiId,
          payeeName: payCfg.payeeName,
          monthlyAmount: Number(payCfg.monthlyAmount),
          planLabel: payCfg.planLabel,
          note: payCfg.note,
        }),
      });
      setPayCfg(res.paymentConfig);
      showToast('ok', 'Payment QR details saved.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not save payment details.');
    } finally {
      setPayBusy(false);
    }
  };

  const handleQrFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      showToast('err', 'Upload a PNG, JPG, or WEBP QR image.');
      return;
    }
    if (file.size > 3.5 * 1024 * 1024) {
      showToast('err', 'QR image must be under 3.5 MB.');
      return;
    }
    setPayBusy(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Read failed'));
        reader.readAsDataURL(file);
      });
      const res = await apiRequest<{paymentConfig: PaymentConfig}>('/api/desk/payment-qr', {
        method: 'POST',
        body: JSON.stringify({dataUrl}),
      });
      setPayCfg(res.paymentConfig);
      showToast('ok', 'Payment QR image uploaded successfully.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'QR upload failed.');
    } finally {
      setPayBusy(false);
    }
  };

  const handleClearQr = async () => {
    try {
      const res = await apiRequest<{paymentConfig: PaymentConfig}>('/api/desk/payment-config', {
        method: 'PUT',
        body: JSON.stringify({clearQr: true}),
      });
      setPayCfg(res.paymentConfig);
      showToast('ok', 'QR image removed.');
    } catch {
      showToast('err', 'Could not remove QR image.');
    }
  };

  const handleToggleClient = async (c: AdminClientRecord) => {
    try {
      await apiRequest(`/api/desk/clients/${c.id}`, {
        method: 'PATCH',
        body: JSON.stringify({active: !c.active}),
      });
      await onRefreshClients();
      showToast(
        'ok',
        !c.active
          ? `${c.id} reactivated.`
          : `${c.id} deactivated — session revoked & local app cache wipe triggered.`
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleForceLogout = async (c: AdminClientRecord) => {
    try {
      await apiRequest(`/api/desk/clients/${c.id}/force-logout`, {
        method: 'POST',
      });
      await onRefreshClients();
      showToast('ok', `${c.id} logged out from all devices.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Force logout failed.');
    }
  };

  const handleBanClient = async (c: AdminClientRecord) => {
    try {
      await apiRequest(`/api/desk/clients/${c.id}/ban`, {
        method: 'POST',
        body: JSON.stringify({reason: 'Permanently revoked by admin'}),
      });
      await Promise.all([onRefreshClients(), fetchBlacklist()]);
      showToast('ok', `${c.id} permanently banned, logged out & local data wiped.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Permanent ban failed.');
    }
  };

  const handleUnban = async (mobile: string) => {
    try {
      await apiRequest(`/api/desk/blacklist/${encodeURIComponent(mobile)}`, {
        method: 'DELETE',
      });
      await Promise.all([onRefreshClients(), fetchBlacklist()]);
      showToast('ok', `Unbanned +91 ${mobile}.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unban failed.');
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
          {
            id: 'payments' as const,
            label: `Payments & QR${clients.filter((c) => c.paymentStatus === 'pending').length > 0 ? ` (${clients.filter((c) => c.paymentStatus === 'pending').length})` : ''}`,
            icon: QrCode,
          },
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

            {/* Add client manually (choose Demo 3d or Paid 30d) */}
            <form onSubmit={handleAddClient} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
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
              <select
                value={newClientPlan}
                onChange={(e) => setNewClientPlan(e.target.value as ClientPlan)}
                aria-label="Client plan"
                className="min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 text-sm text-white focus:outline-none focus:border-[#FBBF24]"
              >
                <option value="paid" className="text-[#0F172A]">Paid (30 Days)</option>
                <option value="demo" className="text-[#0F172A]">Demo (3 Days)</option>
              </select>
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
                clients.map((c) => {
                  const isBanned = blacklist.some(
                    (b) => b.mobile === c.mobile || (c.email && b.email === c.email.toLowerCase())
                  );
                  return (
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
                            isBanned
                              ? 'text-[#FB7185]'
                              : !c.active
                                ? 'text-[#FDA4AF]'
                                : c.online
                                  ? 'text-[#6EE7B7]'
                                  : 'text-white/55'
                          }`}
                        >
                          · {isBanned ? 'Permanently Banned' : !c.active ? 'Blocked' : c.online ? 'Online' : 'Offline'}
                        </span>
                      </p>
                      <p className="text-xs text-white/60 font-mono truncate">
                        +91 {c.mobile} · {c.email}
                      </p>
                      <p className="text-[11px] font-semibold mt-0.5 flex flex-wrap items-center gap-x-2">
                        <span
                          className={
                            c.isExpired
                              ? 'text-[#FDA4AF]'
                              : c.plan === 'paid'
                                ? 'text-[#6EE7B7]'
                                : 'text-[#FCD34D]'
                          }
                        >
                          {c.plan === 'paid' ? 'Paid Plan' : 'Demo Plan'} ·{' '}
                          {c.isExpired ? 'Expired (QR Shown)' : `${c.daysLeft ?? 0}d left`}
                        </span>
                        {c.paymentStatus === 'pending' && (
                          <span className="text-[#FBBF24]">
                            · Payment Pending{c.paymentRef ? ` (${c.paymentRef})` : ''}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        onClick={() => handleUpdateClientPlan(c, {extendDays: 30})}
                        className="min-h-[38px] px-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold cursor-pointer"
                        title="Activate or extend Paid Plan by 30 days"
                      >
                        {c.paymentStatus === 'pending'
                          ? 'Approve 30d'
                          : c.plan === 'paid'
                            ? '+30d Paid'
                            : 'Activate 30d'}
                      </button>
                      <button
                        onClick={() => handleUpdateClientPlan(c, {plan: 'demo'})}
                        className="min-h-[38px] px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#FCD34D] text-xs font-semibold cursor-pointer"
                        title="Reset to 3-day Demo"
                      >
                        3d Demo
                      </button>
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
                      <a
                        href={`https://wa.me/91${c.mobile}?text=${encodeURIComponent(
                          `Namaste ${c.name},\n\nAapka BRAHMASTRA account ready hai (ID: ${c.id} · ${c.plan === 'paid' ? 'Paid 30-Day Plan' : '3-Day Free Demo'}).\n\nApp install aur start karne ke liye:\n1. Ye link Chrome (Android) ya Safari (iPhone) me kholein:\n${shareUrl}\n2. "Install App" par tap karke phone me install karein\n3. "${c.plan === 'paid' ? 'Paid (30 Days)' : 'Demo (3 Days Free)'}" tab me Mobile: ${c.mobile} aur Email: ${c.email} daal kar login karein (No OTP)\n\nLogin karte hi live trade calls & desk chat turant shuru ho jayega!`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Send invite to ${c.name} on WhatsApp`}
                        className="min-h-[38px] px-2.5 rounded-xl bg-[#059669]/25 text-[#6EE7B7] hover:bg-[#059669]/35 text-xs font-semibold flex items-center gap-1"
                      >
                        <Share2 className="w-3.5 h-3.5" /> Invite
                      </a>
                      {c.active && (
                        <button
                          onClick={() => handleForceLogout(c)}
                          title={`Force logout ${c.id} from all devices`}
                          className="min-h-[38px] px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white/90 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" /> Logout
                        </button>
                      )}
                      {!isBanned && (
                        <button
                          onClick={() => handleToggleClient(c)}
                          className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                            c.active
                              ? 'bg-[#E11D48]/20 text-[#FDA4AF] hover:bg-[#E11D48]/30'
                              : 'bg-[#059669]/25 text-[#6EE7B7] hover:bg-[#059669]/35'
                          }`}
                          title={
                            c.active
                              ? 'Deactivate client, clear local app data & show uninstall notice'
                              : 'Reactivate client account'
                          }
                        >
                          {c.active ? (
                            <>
                              <UserX className="w-3.5 h-3.5" /> Deactivate
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3.5 h-3.5" /> Activate
                            </>
                          )}
                        </button>
                      )}
                      {!isBanned && (
                        <button
                          onClick={() => handleBanClient(c)}
                          title="Permanently ban & wipe device — cannot log in again"
                          className="min-h-[38px] px-2.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" /> Ban
                        </button>
                      )}
                      <button
                        onClick={() => handleDeleteClient(c.id)}
                        className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-white/60 hover:text-[#FDA4AF] hover:bg-[#E11D48]/15 cursor-pointer"
                        aria-label={`Delete ${c.id}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  );
                })
              )}
            </div>

            {/* Permanently Blocked (Blacklist) */}
            {blacklist.length > 0 && (
              <div className="rounded-xl border border-[#E11D48]/40 bg-[#E11D48]/10 overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-[#E11D48]/25 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Ban className="w-4 h-4 text-[#FDA4AF]" />
                    <p className="text-xs font-bold text-[#FDA4AF]">
                      Permanently Blocked (Blacklist) · {blacklist.length}
                    </p>
                  </div>
                  <p className="text-[11px] text-white/65">
                    Cannot log in again (Demo or Paid)
                  </p>
                </div>
                <div className="divide-y divide-[#E11D48]/20">
                  {blacklist.map((b) => (
                    <div
                      key={`${b.mobile}-${b.email}`}
                      className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white font-mono">
                          {b.clientId || 'BLOCKED'}{' '}
                          <span className="font-sans font-medium text-white/90">
                            · {b.name || 'Client'}
                          </span>
                        </p>
                        <p className="text-[11px] text-white/70 font-mono truncate">
                          +91 {b.mobile}
                          {b.email ? ` · ${b.email}` : ''}
                        </p>
                      </div>
                      <button
                        onClick={() => handleUnban(b.mobile)}
                        className="min-h-[34px] px-3 rounded-lg bg-white/10 hover:bg-white/20 text-[#6EE7B7] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5" /> Unban
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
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

        {/* 6. Payments & QR Manager */}
        {subTab === 'payments' && (
          <div className="space-y-5">
            {/* Pending Approvals */}
            {clients.some((c) => c.paymentStatus === 'pending') && (
              <div className="rounded-xl bg-[#FBBF24]/10 border border-[#FBBF24]/40 p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-[#FCD34D]">
                  Pending Payment Confirmations
                </p>
                <div className="space-y-2">
                  {clients
                    .filter((c) => c.paymentStatus === 'pending')
                    .map((c) => (
                      <div
                        key={c.id}
                        className="flex flex-wrap items-center justify-between gap-2 bg-[#07142B]/70 rounded-xl p-3 border border-white/10"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white font-mono">
                            {c.id} · {c.name} (+91 {c.mobile})
                          </p>
                          <p className="text-[11px] text-[#FCD34D] truncate">
                            Ref: {c.paymentRef || 'QR Paid'}
                          </p>
                        </div>
                        <button
                          onClick={() => handleUpdateClientPlan(c, {extendDays: 30})}
                          className="min-h-[36px] px-3.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold cursor-pointer"
                        >
                          Approve 30 Days
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* QR Image Upload */}
            <div className="rounded-xl bg-white/5 border border-white/10 p-4 flex flex-col sm:flex-row items-center gap-4">
              {payCfg.qrImageUrl ? (
                <img
                  src={payCfg.qrImageUrl}
                  alt="Uploaded payment QR"
                  className="w-28 h-28 rounded-xl bg-white object-contain border border-white/20 shrink-0"
                />
              ) : (
                <div className="w-28 h-28 rounded-xl border-2 border-dashed border-white/25 flex flex-col items-center justify-center text-white/50 text-[11px] text-center px-2 shrink-0">
                  <QrCode className="w-7 h-7 mb-1" />
                  No QR uploaded
                </div>
              )}
              <div className="space-y-2 text-center sm:text-left">
                <p className="text-sm font-bold text-white">
                  Auto Payment QR Image
                </p>
                <p className="text-xs text-white/65">
                  Shown automatically to Demo clients after 3 days (and expired monthly clients) so they can scan, pay, and continue.
                </p>
                <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                  <label className="min-h-[40px] px-3.5 rounded-xl bg-[#FBBF24] hover:bg-[#FCD34D] text-[#07142B] text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Upload QR (PNG/JPG)
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleQrFileChange}
                      className="sr-only"
                    />
                  </label>
                  {payCfg.qrImageUrl && (
                    <button
                      type="button"
                      onClick={handleClearQr}
                      className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-[#E11D48]/30 text-xs font-semibold text-white cursor-pointer"
                    >
                      Remove QR
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* UPI Details & Pricing Form */}
            <form onSubmit={handleSavePaymentConfig} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-white/70 mb-1">UPI ID</label>
                  <input
                    type="text"
                    value={payCfg.upiId}
                    onChange={(e) => setPayCfg((p) => ({...p, upiId: e.target.value}))}
                    placeholder="yourname@upi"
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 font-mono text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FBBF24]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-white/70 mb-1">Monthly Amount (₹)</label>
                  <input
                    type="number"
                    min={1}
                    value={payCfg.monthlyAmount}
                    onChange={(e) =>
                      setPayCfg((p) => ({...p, monthlyAmount: Number(e.target.value) || 0}))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 font-mono text-sm text-white focus:outline-none focus:border-[#FBBF24]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-white/70 mb-1">Payee Name</label>
                  <input
                    type="text"
                    value={payCfg.payeeName}
                    onChange={(e) => setPayCfg((p) => ({...p, payeeName: e.target.value}))}
                    placeholder="BRAHMASTRA Desk"
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 text-sm text-white focus:outline-none focus:border-[#FBBF24]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-white/70 mb-1">Plan Label</label>
                  <input
                    type="text"
                    value={payCfg.planLabel}
                    onChange={(e) => setPayCfg((p) => ({...p, planLabel: e.target.value}))}
                    placeholder="Monthly Paid Plan (30 Days)"
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white/10 border border-white/15 text-sm text-white focus:outline-none focus:border-[#FBBF24]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-white/70 mb-1">Payment Note for Clients</label>
                <textarea
                  rows={2}
                  value={payCfg.note}
                  onChange={(e) => setPayCfg((p) => ({...p, note: e.target.value}))}
                  placeholder="Instructions shown under the QR code..."
                  className="w-full px-3 py-2.5 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#FBBF24]"
                />
              </div>
              <button
                type="submit"
                disabled={payBusy}
                className="min-h-[44px] px-5 rounded-xl bg-[#FBBF24] hover:bg-[#FCD34D] text-[#07142B] text-sm font-bold disabled:opacity-50 cursor-pointer"
              >
                {payBusy ? 'Saving…' : 'Save Payment & QR Settings'}
              </button>
            </form>
          </div>
        )}
      </div>
    </section>
  );
}
