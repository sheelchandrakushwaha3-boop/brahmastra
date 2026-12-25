import {useCallback, useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  Image as ImageIcon,
  MessageCircle,
  Send,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  ChatStockCard,
  ChatThread,
  SessionState,
} from '../types';
import {STOCKS} from '../data/marketData';
import {apiRequest} from '../lib/api';
import {formatTimeAgo} from '../lib/audio';

interface ChatDrawerProps {
  open: boolean;
  onClose: () => void;
  session: SessionState;
  latestEvent: {type: 'new'; msg: ChatMessage} | {type: 'delete'; id: string; threadClientId: string} | null;
  onOpenClientLogin: () => void;
}

export function ChatDrawer({
  open,
  onClose,
  session,
  latestEvent,
  onOpenClientLogin,
}: ChatDrawerProps) {
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeClientId, setActiveClientId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  // Pending image / screenshot
  const [pendingImageDataUrl, setPendingImageDataUrl] = useState<string | null>(null);
  const [pendingImageName, setPendingImageName] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Stock card composer
  const [showStockForm, setShowStockForm] = useState(false);
  const [stockSymbol, setStockSymbol] = useState('');
  const [stockPrice, setStockPrice] = useState('');
  const [stockChange, setStockChange] = useState('');
  const [stockAction, setStockAction] = useState<'BUY' | 'SELL' | 'WATCH'>('BUY');
  const [stockTarget, setStockTarget] = useState('');
  const [stockSL, setStockSL] = useState('');
  const [stockNote, setStockNote] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const isStaff = session.role === 'admin' || session.role === 'employee';

  const loadThreads = useCallback(async () => {
    if (!session.authenticated) return;
    setLoadingThreads(true);
    try {
      const res = await apiRequest<{threads: ChatThread[]}>('/api/chat/threads');
      setThreads(res.threads);
      if (session.role === 'client' && session.client) {
        setActiveClientId(session.client.id);
      } else if (res.threads.length > 0 && !activeClientId) {
        // Keep unselected on narrow screens or select first on wide screens
        if (window.innerWidth >= 768) {
          setActiveClientId(res.threads[0].clientId);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load chats.');
    } finally {
      setLoadingThreads(false);
    }
  }, [session.authenticated, session.role, session.client, activeClientId]);

  const loadMessages = useCallback(async (clientId: string) => {
    setLoadingMsgs(true);
    setError('');
    try {
      const res = await apiRequest<{messages: ChatMessage[]}>(
        `/api/chat/threads/${encodeURIComponent(clientId)}/messages`
      );
      setMessages(res.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load messages.');
    } finally {
      setLoadingMsgs(false);
    }
  }, []);

  useEffect(() => {
    if (open && session.authenticated) {
      loadThreads();
    }
  }, [open, session.authenticated, loadThreads]);

  useEffect(() => {
    if (open && session.authenticated && activeClientId) {
      loadMessages(activeClientId);
    }
  }, [open, session.authenticated, activeClientId, loadMessages]);

  useEffect(() => {
    if (!latestEvent || !open) return;
    if (latestEvent.type === 'new') {
      const msg = latestEvent.msg;
      if (msg.threadClientId === activeClientId) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
      setThreads((prev) => {
        const idx = prev.findIndex((t) => t.clientId === msg.threadClientId);
        const preview =
          msg.type === 'image'
            ? 'Photo / Screenshot'
            : msg.type === 'stock'
              ? `Stock: ${msg.stockCard?.symbol || ''}`
              : msg.text.slice(0, 70);
        if (idx === -1) {
          loadThreads();
          return prev;
        }
        const updated = {
          ...prev[idx],
          lastMessageAt: msg.createdAt,
          lastPreview: preview,
          messageCount: prev[idx].messageCount + 1,
        };
        return [updated, ...prev.filter((_, i) => i !== idx)];
      });
    } else if (latestEvent.type === 'delete') {
      setMessages((prev) => prev.filter((m) => m.id !== latestEvent.id));
    }
  }, [latestEvent, open, activeClientId, loadThreads]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({behavior: 'smooth'});
    }
  }, [messages.length, open]);

  if (!open) return null;

  const activeThread = threads.find((t) => t.clientId === activeClientId) || null;

  const handlePickImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Please select a PNG, JPG, or WEBP image/screenshot.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Please choose an image smaller than 4 MB.');
      return;
    }
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPendingImageDataUrl(reader.result);
        setPendingImageName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const sendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeClientId || sending) return;
    if (!pendingImageDataUrl && !text.trim()) return;

    setSending(true);
    setError('');
    try {
      let imageUrl: string | undefined;
      if (pendingImageDataUrl) {
        const up = await apiRequest<{imageUrl: string}>('/api/chat/upload', {
          method: 'POST',
          body: JSON.stringify({
            threadClientId: activeClientId,
            dataUrl: pendingImageDataUrl,
          }),
        });
        imageUrl = up.imageUrl;
      }

      const res = await apiRequest<{message: ChatMessage}>(
        `/api/chat/threads/${encodeURIComponent(activeClientId)}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({
            type: imageUrl ? 'image' : 'text',
            text: text.trim(),
            imageUrl,
          }),
        }
      );

      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setText('');
      setPendingImageDataUrl(null);
      setPendingImageName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Message failed to send.');
    } finally {
      setSending(false);
    }
  };

  const sendStockCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClientId || sending) return;
    if (!stockSymbol.trim() || !stockPrice.trim()) {
      setError('Enter stock symbol and price.');
      return;
    }
    setSending(true);
    setError('');
    try {
      const stockCard: ChatStockCard = {
        symbol: stockSymbol.trim().toUpperCase(),
        exchange: 'NSE',
        price: stockPrice.trim(),
        changePct: stockChange.trim() || undefined,
        action: stockAction,
        target: stockTarget.trim() || undefined,
        stopLoss: stockSL.trim() || undefined,
        note: stockNote.trim() || undefined,
      };
      const res = await apiRequest<{message: ChatMessage}>(
        `/api/chat/threads/${encodeURIComponent(activeClientId)}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({type: 'stock', stockCard, text: stockNote.trim()}),
        }
      );
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setShowStockForm(false);
      setStockSymbol('');
      setStockPrice('');
      setStockChange('');
      setStockTarget('');
      setStockSL('');
      setStockNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not share stock card.');
    } finally {
      setSending(false);
    }
  };

  const deleteMessage = async (id: string) => {
    try {
      await apiRequest(`/api/chat/messages/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      setMessages((prev) => prev.filter((m) => m.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const isMine = (m: ChatMessage) => {
    if (session.role === 'client') return m.senderRole === 'client';
    if (session.role === 'employee') return m.senderId === session.employee?.id;
    return m.senderRole === 'admin';
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#07142B]/75 backdrop-blur-sm flex items-center justify-center p-0 md:p-4">
      <div className="w-full h-full md:max-w-5xl md:h-[86vh] bg-[#F4F6FA] md:rounded-3xl overflow-hidden flex flex-col shadow-2xl">
        {/* Top Bar */}
        <div className="h-14 px-4 bg-[#07142B] text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {isStaff && activeClientId && (
              <button
                onClick={() => setActiveClientId(null)}
                className="md:hidden min-w-[38px] min-h-[38px] rounded-xl bg-white/10 flex items-center justify-center cursor-pointer"
                aria-label="Back to chats"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <MessageCircle className="w-5 h-5 text-[#FBBF24] shrink-0" />
            <div className="min-w-0 leading-tight">
              <p className="font-display text-sm font-bold truncate">
                {activeThread && isStaff
                  ? `${activeThread.clientName} (${activeThread.clientId})`
                  : session.role === 'client'
                    ? activeThread?.advisorName || 'Brahmastra Desk Chat'
                    : 'Client Support Chat'}
              </p>
              <p className="text-[11px] text-[#FCD34D] truncate">
                {session.role === 'employee'
                  ? `Employee · ${session.employee?.id}`
                  : session.role === 'admin'
                    ? 'All Conversations'
                    : 'Share photos, screenshots & stock notes'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close chat"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Guest state */}
        {!session.authenticated ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-white">
            <MessageCircle className="w-10 h-10 text-[#0F3D8A] mb-3" />
            <h3 className="font-display text-lg font-bold text-[#0F172A]">
              Direct Desk Chat
            </h3>
            <p className="text-sm text-[#64748B] max-w-sm mt-1">
              Sign in with your 10-digit mobile number &amp; email to chat directly, share screenshots, and receive stock info cards.
            </p>
            <button
              onClick={() => {
                onClose();
                onOpenClientLogin();
              }}
              className="mt-4 min-h-[46px] px-6 rounded-xl bg-[#155EEF] hover:bg-[#1049BE] text-white text-sm font-bold cursor-pointer"
            >
              Client Login
            </button>
          </div>
        ) : (
          <div className="flex-1 flex overflow-hidden">
            {/* Staff Thread List Sidebar */}
            {isStaff && (
              <aside
                className={`${
                  activeClientId ? 'hidden md:flex' : 'flex'
                } flex-col w-full md:w-80 bg-white border-r border-[#E2E8F0] shrink-0 overflow-hidden`}
              >
                <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
                  <p className="font-display text-xs font-bold text-[#0F172A]">
                    Client Conversations ({threads.length})
                  </p>
                  <button
                    onClick={loadThreads}
                    className="text-xs font-semibold text-[#155EEF] cursor-pointer"
                  >
                    Refresh
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto divide-y divide-[#E2E8F0]">
                  {loadingThreads && threads.length === 0 ? (
                    <p className="p-4 text-xs text-[#64748B]">Loading chats…</p>
                  ) : threads.length === 0 ? (
                    <p className="p-5 text-xs text-[#64748B] text-center">
                      No clients available yet. Once clients sign in or are added, they appear here.
                    </p>
                  ) : (
                    threads.map((t) => {
                      const active = t.clientId === activeClientId;
                      return (
                        <button
                          key={t.clientId}
                          onClick={() => setActiveClientId(t.clientId)}
                          className={`w-full px-4 py-3 text-left transition-colors cursor-pointer ${
                            active ? 'bg-[#0F3D8A]/[0.08]' : 'hover:bg-[#F4F6FA]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-display text-sm font-bold text-[#0F172A] truncate">
                              {t.clientName}{' '}
                              <span className="font-mono text-[11px] font-medium text-[#64748B]">
                                {t.clientId}
                              </span>
                            </p>
                            <span className="text-[10px] text-[#64748B] shrink-0">
                              {formatTimeAgo(t.lastMessageAt)}
                            </span>
                          </div>
                          <p className="text-xs text-[#64748B] truncate mt-0.5">
                            {t.lastPreview}
                          </p>
                          <p className="text-[10px] font-semibold mt-0.5 flex items-center gap-1.5">
                            <span className={t.clientOnline ? 'text-[#059669]' : 'text-[#64748B]'}>
                              {t.clientOnline ? 'Online' : 'Offline'}
                            </span>
                            <span className="text-[#64748B]">· {t.advisorName}</span>
                          </p>
                        </button>
                      );
                    })
                  )}
                </div>
              </aside>
            )}

            {/* Active Conversation Pane */}
            <div
              className={`${
                isStaff && !activeClientId ? 'hidden md:flex' : 'flex'
              } flex-1 flex-col bg-[#EDF1F7] overflow-hidden`}
            >
              {!activeClientId ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-[#64748B]">
                  <MessageCircle className="w-8 h-8 mb-2 opacity-50" />
                  <p className="text-sm font-semibold text-[#0F172A]">Select a client chat</p>
                  <p className="text-xs mt-0.5">
                    Send messages, screenshots, or stock cards in real time.
                  </p>
                </div>
              ) : (
                <>
                  {/* Messages Area */}
                  <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5">
                    {loadingMsgs && messages.length === 0 ? (
                      <p className="text-center text-xs text-[#64748B] py-8">
                        Loading messages…
                      </p>
                    ) : messages.length === 0 ? (
                      <div className="bg-white/80 border border-[#E2E8F0] rounded-2xl p-5 text-center max-w-sm mx-auto mt-6">
                        <p className="text-sm font-bold text-[#0F172A]">Start conversation</p>
                        <p className="text-xs text-[#64748B] mt-1">
                          Send a message, upload a chart screenshot, or share a stock card.
                        </p>
                      </div>
                    ) : (
                      messages.map((m) => {
                        const mine = isMine(m);
                        const canDel =
                          session.role === 'admin' ||
                          (session.role === 'employee' && m.senderId === session.employee?.id);
                        return (
                          <div
                            key={m.id}
                            className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                          >
                            <div
                              className={`max-w-[85%] sm:max-w-[72%] rounded-2xl p-3 space-y-1.5 shadow-sm ${
                                mine
                                  ? 'bg-[#0F3D8A] text-white rounded-br-sm'
                                  : 'bg-white text-[#0F172A] border border-[#E2E8F0] rounded-bl-sm'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-3">
                                <span
                                  className={`text-[10px] font-semibold ${
                                    mine ? 'text-[#FCD34D]' : 'text-[#0F3D8A]'
                                  }`}
                                >
                                  {m.senderName}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`text-[10px] ${
                                      mine ? 'text-white/65' : 'text-[#64748B]'
                                    }`}
                                  >
                                    {formatTimeAgo(m.createdAt)}
                                  </span>
                                  {canDel && (
                                    <button
                                      onClick={() => deleteMessage(m.id)}
                                      aria-label="Delete message"
                                      className={`cursor-pointer ${
                                        mine
                                          ? 'text-white/60 hover:text-[#FDA4AF]'
                                          : 'text-[#64748B] hover:text-[#E11D48]'
                                      }`}
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Image / Screenshot */}
                              {m.type === 'image' && m.imageUrl && (
                                <button
                                  type="button"
                                  onClick={() => setLightboxUrl(m.imageUrl || null)}
                                  className="block rounded-xl overflow-hidden cursor-pointer"
                                >
                                  <img
                                    src={m.imageUrl}
                                    alt="Shared screenshot"
                                    referrerPolicy="no-referrer"
                                    className="max-h-64 w-full object-cover rounded-xl"
                                  />
                                </button>
                              )}

                              {/* Stock Info Card */}
                              {m.type === 'stock' && m.stockCard && (
                                <div
                                  className={`rounded-xl p-3 space-y-1.5 ${
                                    mine
                                      ? 'bg-white/10 border border-white/15'
                                      : 'bg-[#F4F6FA] border border-[#E2E8F0]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-3">
                                    <div>
                                      <p
                                        className={`text-[10px] ${
                                          mine ? 'text-white/70' : 'text-[#64748B]'
                                        }`}
                                      >
                                        {m.stockCard.exchange || 'NSE'}
                                        {m.stockCard.action ? ` · ${m.stockCard.action}` : ''}
                                      </p>
                                      <p className="font-display text-sm font-extrabold">
                                        {m.stockCard.symbol}
                                      </p>
                                    </div>
                                    <div className="text-right font-mono tabular-nums">
                                      <p className="text-sm font-bold">{m.stockCard.price}</p>
                                      {m.stockCard.changePct && (
                                        <p
                                          className={`text-[11px] font-semibold ${
                                            m.stockCard.changePct.startsWith('-')
                                              ? mine
                                                ? 'text-[#FDA4AF]'
                                                : 'text-[#E11D48]'
                                              : mine
                                                ? 'text-[#6EE7B7]'
                                                : 'text-[#059669]'
                                          }`}
                                        >
                                          {m.stockCard.changePct}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                  {(m.stockCard.target || m.stockCard.stopLoss) && (
                                    <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-current/10 font-mono tabular-nums text-[11px]">
                                      <div>Target: {m.stockCard.target || '—'}</div>
                                      <div>SL: {m.stockCard.stopLoss || '—'}</div>
                                    </div>
                                  )}
                                </div>
                              )}

                              {m.text && (
                                <p className="text-sm whitespace-pre-line leading-relaxed break-words">
                                  {m.text}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={endRef} />
                  </div>

                  {/* Error Strip */}
                  {error && (
                    <div className="mx-3 mb-2 px-3 py-2 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/25 text-xs font-semibold text-[#BE123C]">
                      {error}
                    </div>
                  )}

                  {/* Stock Info Card Composer */}
                  {showStockForm && (
                    <form
                      onSubmit={sendStockCard}
                      className="mx-3 mb-2 p-3 bg-white border border-[#E2E8F0] rounded-2xl space-y-2 shadow-lg"
                    >
                      <div className="flex items-center justify-between">
                        <p className="font-display text-xs font-bold text-[#0F3D8A]">
                          Share Stock Info Card
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowStockForm(false)}
                          className="text-[#64748B] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                        {STOCKS.slice(0, 5).map((s) => (
                          <button
                            key={s.symbol}
                            type="button"
                            onClick={() => {
                              setStockSymbol(s.symbol);
                              setStockPrice(`₹${s.price}`);
                              setStockChange(`${s.changePct >= 0 ? '+' : ''}${s.changePct.toFixed(2)}%`);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#F4F6FA] text-[11px] font-mono font-semibold text-[#0F3D8A] whitespace-nowrap cursor-pointer"
                          >
                            {s.symbol}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={stockSymbol}
                          onChange={(e) => setStockSymbol(e.target.value)}
                          placeholder="Symbol"
                          className="min-h-[38px] px-2.5 rounded-lg bg-[#F4F6FA] border border-[#E2E8F0] text-xs uppercase focus:outline-none"
                          required
                        />
                        <input
                          type="text"
                          value={stockPrice}
                          onChange={(e) => setStockPrice(e.target.value)}
                          placeholder="₹ Price"
                          className="min-h-[38px] px-2.5 rounded-lg bg-[#F4F6FA] border border-[#E2E8F0] font-mono text-xs focus:outline-none"
                          required
                        />
                        <select
                          value={stockAction}
                          onChange={(e) =>
                            setStockAction(e.target.value as 'BUY' | 'SELL' | 'WATCH')
                          }
                          className="min-h-[38px] px-2 rounded-lg bg-[#F4F6FA] border border-[#E2E8F0] text-xs font-semibold"
                        >
                          <option value="BUY">BUY</option>
                          <option value="SELL">SELL</option>
                          <option value="WATCH">WATCH</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={stockTarget}
                          onChange={(e) => setStockTarget(e.target.value)}
                          placeholder="Target"
                          className="min-h-[38px] px-2.5 rounded-lg bg-[#F4F6FA] border border-[#E2E8F0] font-mono text-xs focus:outline-none"
                        />
                        <input
                          type="text"
                          value={stockSL}
                          onChange={(e) => setStockSL(e.target.value)}
                          placeholder="Stop Loss"
                          className="min-h-[38px] px-2.5 rounded-lg bg-[#F4F6FA] border border-[#E2E8F0] font-mono text-xs focus:outline-none"
                        />
                        <input
                          type="text"
                          value={stockChange}
                          onChange={(e) => setStockChange(e.target.value)}
                          placeholder="+1.4%"
                          className="min-h-[38px] px-2.5 rounded-lg bg-[#F4F6FA] border border-[#E2E8F0] font-mono text-xs focus:outline-none"
                        />
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={stockNote}
                          onChange={(e) => setStockNote(e.target.value)}
                          placeholder="Short rationale / note…"
                          className="flex-1 min-h-[38px] px-2.5 rounded-lg bg-[#F4F6FA] border border-[#E2E8F0] text-xs focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={sending}
                          className="min-h-[38px] px-4 rounded-lg bg-[#0F3D8A] text-white text-xs font-bold cursor-pointer"
                        >
                          Share Card
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Pending Photo / Screenshot Preview */}
                  {pendingImageDataUrl && (
                    <div className="mx-3 mb-2 p-2.5 bg-white border border-[#E2E8F0] rounded-2xl flex items-center gap-3">
                      <img
                        src={pendingImageDataUrl}
                        alt="Selected upload"
                        className="w-12 h-12 rounded-lg object-cover border border-[#E2E8F0]"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-[#0F172A] truncate">
                          {pendingImageName || 'Screenshot ready'}
                        </p>
                        <p className="text-[11px] text-[#64748B]">Add caption &amp; press Send</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingImageDataUrl(null);
                          setPendingImageName('');
                        }}
                        className="min-w-[34px] min-h-[34px] rounded-lg bg-[#F4F6FA] flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4 text-[#64748B]" />
                      </button>
                    </div>
                  )}

                  {/* WhatsApp-style Input Bar */}
                  <form
                    onSubmit={sendMessage}
                    className="p-2.5 bg-white border-t border-[#E2E8F0] flex items-center gap-1.5 shrink-0 pb-safe"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={handlePickImage}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="Share photo or screenshot"
                      className="min-w-[42px] min-h-[42px] rounded-xl bg-[#F4F6FA] hover:bg-[#E2E8F0] text-[#0F3D8A] flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <ImageIcon className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowStockForm((v) => !v)}
                      aria-label="Share stock info card"
                      className="min-w-[42px] min-h-[42px] rounded-xl bg-[#F4F6FA] hover:bg-[#E2E8F0] text-[#0F3D8A] flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <TrendingUp className="w-5 h-5" />
                    </button>
                    <input
                      type="text"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder={
                        pendingImageDataUrl ? 'Add a caption…' : 'Type a message…'
                      }
                      className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#F4F6FA] border border-[#E2E8F0] text-sm text-[#0F172A] focus:outline-none focus:border-[#155EEF]"
                    />
                    <button
                      type="submit"
                      disabled={sending || (!text.trim() && !pendingImageDataUrl)}
                      aria-label="Send message"
                      className="min-w-[44px] min-h-[42px] rounded-xl bg-[#155EEF] hover:bg-[#1049BE] disabled:opacity-45 text-white flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Fullscreen Image Lightbox */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4 cursor-pointer"
        >
          <button
            onClick={() => setLightboxUrl(null)}
            aria-label="Close image"
            className="absolute top-4 right-4 min-w-[44px] min-h-[44px] rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full screenshot view"
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[88vh] rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
