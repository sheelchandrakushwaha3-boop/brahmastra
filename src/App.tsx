import {useCallback, useEffect, useRef, useState} from 'react';
import {
  Bell,
  Bookmark,
  Bot,
  Download,
  IndianRupee,
  Layers,
  Menu,
  MessageCircle,
  Radio,
  Search,
  SlidersHorizontal,
  TrendingUp,
  WifiOff,
  X,
} from 'lucide-react';
import {FII_DII_FLOWS, HERO_BG_SRC, INDICES, LOGO_SRC} from './data/marketData';
import type {
  AdminClientRecord,
  AdminEmployeeRecord,
  AdminFeedItem,
  CallBlock,
  ChatMessage,
  ClientProfile,
  EmployeeProfile,
  FeedItem,
  FeedSummary,
  SessionState,
  StockItem,
  TabId,
} from './types';
import {apiRequest} from './lib/api';
import {formatINR, playAlertChime} from './lib/audio';
import {useOnlineStatus, usePWAInstall} from './lib/usePWAInstall';
import {MarketTab} from './components/MarketTab';
import {ScansTab} from './components/ScansTab';
import {CallsTab} from './components/CallsTab';
import {AiTab} from './components/AiTab';
import {WatchTab} from './components/WatchTab';
import {MfTab} from './components/MfTab';
import {MenuTab} from './components/MenuTab';
import {ChatDrawer} from './components/ChatDrawer';
import {PaymentQrModal} from './components/PaymentQrModal';
import {
  ClientLoginModal,
  DeskLoginModal,
  InstallGuideModal,
  SearchModal,
  StockDetailModal,
} from './components/Modals';

interface ToastAlert {
  id: string;
  label: string;
  title: string;
  actionLabel: string;
}

const NAV_TABS: {id: TabId; label: string; icon: typeof TrendingUp}[] = [
  {id: 'market', label: 'Market', icon: TrendingUp},
  {id: 'scans', label: 'Scans', icon: SlidersHorizontal},
  {id: 'calls', label: 'Calls', icon: Radio},
  {id: 'ai', label: 'AI', icon: Bot},
  {id: 'watch', label: 'Watch', icon: Bookmark},
  {id: 'mf', label: 'MF', icon: Layers},
  {id: 'menu', label: 'Menu', icon: Menu},
];

const TAB_TITLES: Record<TabId, string> = {
  market: 'Market',
  scans: 'Scans',
  calls: 'Calls',
  ai: 'Brahmastra AI',
  watch: 'Watchlist',
  mf: 'Mutual Funds',
  menu: 'Menu',
};

const EMPTY_SUMMARY: FeedSummary = {
  totalCalls: 0,
  activeCalls: 0,
  targetHitCount: 0,
  slHitCount: 0,
  closedCount: 0,
  accuracyPct: 0,
};

export default function App() {
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>('calls');
  const [session, setSession] = useState<SessionState>({authenticated: false, role: 'guest'});
  const [blocks, setBlocks] = useState<CallBlock[]>([]);
  const [items, setItems] = useState<(FeedItem | AdminFeedItem)[]>([]);
  const [summary, setSummary] = useState<FeedSummary>(EMPTY_SUMMARY);
  const [presence, setPresence] = useState({onlineCount: 0, totalActiveClients: 0});
  const [clients, setClients] = useState<AdminClientRecord[]>([]);
  const [employees, setEmployees] = useState<AdminEmployeeRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showChat, setShowChat] = useState(false);
  const [chatUnread, setChatUnread] = useState(0);
  const [latestChatEvent, setLatestChatEvent] = useState<
    | {type: 'new'; msg: ChatMessage}
    | {type: 'delete'; id: string; threadClientId: string}
    | null
  >(null);

  // Local preferences (UI only)
  const [watchlist, setWatchlist] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('brh_watchlist');
      return raw ? (JSON.parse(raw) as string[]) : ['RELIANCE', 'HDFCBANK', 'TCS'];
    } catch {
      return ['RELIANCE', 'HDFCBANK', 'TCS'];
    }
  });
  const [soundOn, setSoundOn] = useState<boolean>(() => {
    try {
      return localStorage.getItem('brh_sound') !== 'muted';
    } catch {
      return true;
    }
  });
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(
    () => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported')
  );

  // Modals & Popovers
  const [showClientLogin, setShowClientLogin] = useState(false);
  const [loginMode, setLoginMode] = useState<'demo' | 'paid'>('demo');
  const [showPaymentQr, setShowPaymentQr] = useState(false);
  const [showDeskLogin, setShowDeskLogin] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showRupee, setShowRupee] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [installDismissed, setInstallDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('brh_install_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [deactivatedNotice, setDeactivatedNotice] = useState<string | null>(() => {
    try {
      return localStorage.getItem('brh_deactivated_notice');
    } catch {
      return null;
    }
  });
  const [selectedStock, setSelectedStock] = useState<StockItem | null>(null);
  const [liveQuoteQuery, setLiveQuoteQuery] = useState('');
  const [toast, setToast] = useState<ToastAlert | null>(null);

  const isOnline = useOnlineStatus();
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const soundRef = useRef(soundOn);
  const roleRef = useRef(session.role);
  const tabRef = useRef(activeTab);
  const chatOpenRef = useRef(showChat);
  const sessionClientIdRef = useRef(session.client?.id);
  const sessionEmployeeIdRef = useRef(session.employee?.id);

  useEffect(() => {
    soundRef.current = soundOn;
  }, [soundOn]);
  useEffect(() => {
    roleRef.current = session.role;
    sessionClientIdRef.current = session.client?.id;
    sessionEmployeeIdRef.current = session.employee?.id;
  }, [session.role, session.client?.id, session.employee?.id]);
  useEffect(() => {
    chatOpenRef.current = showChat;
    if (showChat) setChatUnread(0);
  }, [showChat]);
  useEffect(() => {
    tabRef.current = activeTab;
    if (activeTab === 'calls') setUnreadCount(0);
  }, [activeTab]);

  // Persist watchlist & sound locally
  useEffect(() => {
    try {
      localStorage.setItem('brh_watchlist', JSON.stringify(watchlist));
    } catch {
      // ignore
    }
  }, [watchlist]);

  useEffect(() => {
    try {
      localStorage.setItem('brh_sound', soundOn ? 'on' : 'muted');
    } catch {
      // ignore
    }
  }, [soundOn]);

  const acknowledgeItems = useCallback(async (itemIds: string[]) => {
    if (roleRef.current !== 'client' || itemIds.length === 0) return;
    try {
      await apiRequest('/api/calls/ack', {
        method: 'POST',
        body: JSON.stringify({itemIds}),
      });
    } catch {
      // idempotent retry happens on next sync/reconnect
    }
  }, []);

  const refreshClients = useCallback(async () => {
    if (roleRef.current !== 'admin') return;
    try {
      const data = await apiRequest<{
        clients: AdminClientRecord[];
        presence: {onlineCount: number; totalActiveClients: number};
      }>('/api/desk/clients');
      setClients(data.clients);
      setPresence(data.presence);
    } catch {
      // ignore
    }
  }, []);

  const refreshEmployees = useCallback(async () => {
    if (roleRef.current !== 'admin') return;
    try {
      const data = await apiRequest<{employees: AdminEmployeeRecord[]}>('/api/desk/employees');
      setEmployees(data.employees);
    } catch {
      // ignore
    }
  }, []);

  const refreshFeed = useCallback(async () => {
    try {
      const data = await apiRequest<{
        blocks: CallBlock[];
        items: (FeedItem | AdminFeedItem)[];
        summary: FeedSummary;
        presence?: {onlineCount: number; totalActiveClients: number};
      }>('/api/calls');
      setBlocks(data.blocks);
      setItems(data.items);
      setSummary(data.summary);
      if (data.presence && roleRef.current === 'admin') {
        setPresence(data.presence);
      }
      if (roleRef.current === 'client' && data.items.length > 0) {
        acknowledgeItems(data.items.map((i) => i.id));
      }
    } catch {
      // keep existing cached state
    }
  }, [acknowledgeItems]);

  const wipeLocalAppData = useCallback(async (message: string) => {
    try {
      localStorage.clear();
      sessionStorage.clear();
      localStorage.setItem('brh_deactivated_notice', message);
    } catch {
      // ignore
    }
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // ignore
    }
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      // ignore
    }
    setDeactivatedNotice(message);
    setSession({authenticated: false, role: 'guest'});
    roleRef.current = 'guest';
    setShowChat(false);
    setShowPaymentQr(false);
    setChatUnread(0);
    setClients([]);
    setEmployees([]);
    setItems([]);
  }, []);

  const checkSession = useCallback(async () => {
    try {
      const me = await apiRequest<SessionState>('/api/auth/me');
      if (me.deactivated) {
        await wipeLocalAppData(
          me.message ||
            'Your account has been deactivated by Brahmastra Desk. Local app data and cached files have been cleared from this device. Please remove/uninstall this app icon from your home screen.'
        );
        return me;
      }
      setSession(me);
      roleRef.current = me.role;
      return me;
    } catch {
      const guest: SessionState = {authenticated: false, role: 'guest'};
      setSession(guest);
      roleRef.current = 'guest';
      return guest;
    }
  }, [wipeLocalAppData]);

  // Boot sequence: restore persistent 30-day session + initial feed
  useEffect(() => {
    let active = true;
    (async () => {
      const me = await checkSession();
      if (!active) return;
      await refreshFeed();
      if (me.role === 'admin') {
        await Promise.all([refreshClients(), refreshEmployees()]);
      }
      setTimeout(() => {
        if (active) setBooting(false);
      }, 380);
    })();
    return () => {
      active = false;
    };
  }, [checkSession, refreshFeed, refreshClients, refreshEmployees]);

  // Real-time SSE stream + reconnect sync on visibilitychange
  useEffect(() => {
    if (booting) return;

    const showIncomingToast = (item: FeedItem, isUpdate = false) => {
      const label =
        item.kind === 'call'
          ? isUpdate
            ? `Status Updated: ${item.status}`
            : `New ${item.action} Call`
          : 'Market Broadcast';
      const title =
        item.kind === 'call'
          ? `${item.symbol} · Entry ${formatINR(item.entryPrice)}`
          : item.title;
      const actionLabel = item.kind === 'call' ? 'View Call' : 'View Message';

      setToast({id: `${item.id}_${Date.now()}`, label, title, actionLabel});
      setTimeout(() => {
        setToast((curr) => (curr && curr.title === title ? null : curr));
      }, 6500);

      if (tabRef.current !== 'calls') {
        setUnreadCount((c) => c + 1);
      }
      if (soundRef.current) {
        playAlertChime(isUpdate ? 'status' : item.kind);
      }
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification(`BRAHMASTRA — ${label}`, {
            body: title,
            icon: '/pwa-192x192.png',
          });
        } catch {
          // ignore sandbox notification errors
        }
      }
    };

    const es = new EventSource('/api/stream', {withCredentials: true});

    es.addEventListener('item:new', (evt) => {
      try {
        const incoming = JSON.parse((evt as MessageEvent).data) as FeedItem | AdminFeedItem;
        setItems((prev) => {
          if (prev.some((x) => x.id === incoming.id)) return prev;
          return [incoming, ...prev];
        });
        if (incoming.kind === 'call') {
          setSummary((prev) => ({
            ...prev,
            totalCalls: prev.totalCalls + 1,
            activeCalls: prev.activeCalls + 1,
          }));
        }
        if (roleRef.current === 'client') {
          acknowledgeItems([incoming.id]);
        }
        showIncomingToast(incoming, false);
      } catch {
        // ignore parse errors
      }
    });

    es.addEventListener('item:update', (evt) => {
      try {
        const updated = JSON.parse((evt as MessageEvent).data) as FeedItem | AdminFeedItem;
        setItems((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
        refreshFeed();
        showIncomingToast(updated, true);
      } catch {
        // ignore
      }
    });

    es.addEventListener('item:delete', (evt) => {
      try {
        const {id} = JSON.parse((evt as MessageEvent).data) as {id: string};
        setItems((prev) => prev.filter((x) => x.id !== id));
        refreshFeed();
      } catch {
        // ignore
      }
    });

    es.addEventListener('blocks:update', (evt) => {
      try {
        const nextBlocks = JSON.parse((evt as MessageEvent).data) as CallBlock[];
        setBlocks(nextBlocks);
      } catch {
        // ignore
      }
    });

    // Only received by authenticated Desk connections
    es.addEventListener('presence', (evt) => {
      if (roleRef.current !== 'admin') return;
      try {
        const stats = JSON.parse((evt as MessageEvent).data) as {
          onlineCount: number;
          totalActiveClients: number;
        };
        setPresence(stats);
        refreshClients();
      } catch {
        // ignore
      }
    });

    es.addEventListener('item:delivered', (evt) => {
      if (roleRef.current !== 'admin') return;
      try {
        const data = JSON.parse((evt as MessageEvent).data) as {
          itemId: string;
          deliveredClientIds: string[];
          targetClientCount: number;
        };
        setItems((prev) =>
          prev.map((it) =>
            it.id === data.itemId
              ? {
                  ...it,
                  deliveredClientIds: data.deliveredClientIds,
                  targetClientCount: data.targetClientCount,
                }
              : it
          )
        );
      } catch {
        // ignore
      }
    });

    es.addEventListener('chat:message', (evt) => {
      try {
        const msg = JSON.parse((evt as MessageEvent).data) as ChatMessage;
        setLatestChatEvent({type: 'new', msg});

        const isSelf =
          (roleRef.current === 'client' && msg.senderRole === 'client' && msg.senderId === sessionClientIdRef.current) ||
          (roleRef.current === 'employee' && msg.senderRole === 'employee' && msg.senderId === sessionEmployeeIdRef.current) ||
          (roleRef.current === 'admin' && msg.senderRole === 'admin');

        if (!isSelf && !chatOpenRef.current) {
          setChatUnread((c) => c + 1);
          const label = `New Chat · ${msg.senderName}`;
          const preview =
            msg.type === 'image'
              ? msg.text || 'Sent a photo / screenshot'
              : msg.type === 'stock' && msg.stockCard
                ? `${msg.stockCard.symbol}${msg.stockCard.action ? ` · ${msg.stockCard.action}` : ''}`
                : msg.text;
          setToast({
            id: `chat_${msg.id}_${Date.now()}`,
            label,
            title: preview || 'New message',
            actionLabel: 'Open Chat',
          });
          setTimeout(() => {
            setToast((curr) => (curr && curr.id.startsWith(`chat_${msg.id}_`) ? null : curr));
          }, 6500);
          if (soundRef.current) {
            playAlertChime('message');
          }
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try {
              new Notification(`BRAHMASTRA — ${msg.senderName}`, {
                body: preview,
                icon: '/pwa-192x192.png',
              });
            } catch {
              // ignore sandbox notification errors
            }
          }
        }
      } catch {
        // ignore
      }
    });

    es.addEventListener('chat:delete', (evt) => {
      try {
        const payload = JSON.parse((evt as MessageEvent).data) as {
          id: string;
          threadClientId: string;
        };
        setLatestChatEvent({type: 'delete', id: payload.id, threadClientId: payload.threadClientId});
      } catch {
        // ignore
      }
    });

    es.addEventListener('client:plan_updated', (evt) => {
      if (roleRef.current !== 'client') return;
      try {
        const updated = JSON.parse((evt as MessageEvent).data) as ClientProfile;
        setSession((prev) =>
          prev.role === 'client' ? {...prev, client: updated} : prev
        );
        if (!updated.isExpired) {
          setShowPaymentQr(false);
          refreshFeed();
          setToast({
            id: `plan_${Date.now()}`,
            label: updated.plan === 'paid' ? 'Paid Plan Activated' : 'Plan Updated',
            title: `${updated.plan === 'paid' ? '30-Day Monthly Plan' : '3-Day Demo'} · ${updated.daysLeft ?? 0} days active`,
            actionLabel: 'View Calls',
          });
          if (soundRef.current) playAlertChime('status');
        }
      } catch {
        // ignore
      }
    });

    es.addEventListener('payment:pending', (evt) => {
      if (roleRef.current !== 'admin') return;
      try {
        const info = JSON.parse((evt as MessageEvent).data) as {
          clientId: string;
          name: string;
          paymentRef: string;
        };
        refreshClients();
        setToast({
          id: `pay_${info.clientId}_${Date.now()}`,
          label: 'Payment Confirmation',
          title: `${info.clientId} · ${info.name}${info.paymentRef ? ` (${info.paymentRef})` : ''}`,
          actionLabel: 'View Call',
        });
        if (soundRef.current) playAlertChime('message');
      } catch {
        // ignore
      }
    });

    es.addEventListener('session:revoked', (evt) => {
      try {
        const data = JSON.parse((evt as MessageEvent).data || '{}') as {
          wipe?: boolean;
          reason?: string;
        };
        if (data.wipe) {
          wipeLocalAppData(
            data.reason ||
              'Your account has been deactivated by Brahmastra Desk. All local app data and cached files have been cleared. Please remove/uninstall this app from your home screen.'
          );
          return;
        }
        setToast({
          id: `logout_${Date.now()}`,
          label: 'Signed Out',
          title: data.reason || 'You have been signed out from Brahmastra Desk.',
          actionLabel: 'View Call',
        });
      } catch {
        // ignore
      }
      setSession({authenticated: false, role: 'guest'});
      roleRef.current = 'guest';
      setShowChat(false);
      setShowPaymentQr(false);
      setChatUnread(0);
      setClients([]);
      setEmployees([]);
      refreshFeed();
    });

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshFeed();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      es.close();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [booting, session.role, session.client?.id, session.employee?.id, acknowledgeItems, refreshFeed, refreshClients, wipeLocalAppData]);

  const handleRequestPush = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const perm = await Notification.requestPermission();
      setPushPermission(perm);
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', {method: 'POST'});
    } catch {
      // ignore
    }
    setSession({authenticated: false, role: 'guest'});
    roleRef.current = 'guest';
    setClients([]);
    setEmployees([]);
    setShowChat(false);
    setChatUnread(0);
    setPresence({onlineCount: 0, totalActiveClients: 0});
    await refreshFeed();
  };

  const handleClientLoginSuccess = async (client: ClientProfile) => {
    setShowClientLogin(false);
    setSession({authenticated: true, role: 'client', client});
    roleRef.current = 'client';
    await refreshFeed();
    setActiveTab('calls');
  };

  const handleDeskLoginSuccess = async () => {
    setShowDeskLogin(false);
    setSession({authenticated: true, role: 'admin'});
    roleRef.current = 'admin';
    await Promise.all([refreshFeed(), refreshClients(), refreshEmployees()]);
    setActiveTab('calls');
  };

  const handleEmployeeLoginSuccess = async (employee: EmployeeProfile) => {
    setShowDeskLogin(false);
    setSession({authenticated: true, role: 'employee', employee});
    roleRef.current = 'employee';
    await refreshFeed();
    setActiveTab('calls');
    setShowChat(true);
    setChatUnread(0);
  };

  const toggleWatch = (symbol: string) => {
    setWatchlist((prev) =>
      prev.includes(symbol) ? prev.filter((s) => s !== symbol) : [...prev, symbol]
    );
  };

  const handleInstallClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setShowInstallGuide(true);
  };

  const dismissInstallBanner = () => {
    setInstallDismissed(true);
    try {
      sessionStorage.setItem('brh_install_dismissed', '1');
    } catch {
      // ignore
    }
  };

  const nifty = INDICES[0];

  // Deep Navy Splash Screen
  if (booting) {
    return (
      <div
        className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#07142B] text-white"
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(7,20,43,0.75), rgba(7,20,43,0.96)), url(${HERO_BG_SRC})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <img
          src={LOGO_SRC}
          alt="BRAHMASTRA"
          referrerPolicy="no-referrer"
          className="w-24 h-24 rounded-3xl border border-[#FBBF24]/70 shadow-2xl object-cover"
        />
        <h1 className="font-display text-3xl font-extrabold tracking-tight mt-5 text-white">
          BRAHMASTRA
        </h1>
        <p className="text-sm font-medium tracking-wide text-[#FCD34D] mt-1">
          Market Intelligence
        </p>
      </div>
    );
  }

  // Full-screen locked notice when Admin deactivates a client & wipes local app data
  if (deactivatedNotice) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#07142B] text-white p-5"
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(7,20,43,0.88), rgba(7,20,43,0.97)), url(${HERO_BG_SRC})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div className="w-full max-w-md bg-white text-[#0F172A] rounded-3xl p-6 shadow-2xl space-y-4 text-center">
          <img
            src={LOGO_SRC}
            alt="BRAHMASTRA"
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-2xl border border-[#E11D48]/50 object-cover mx-auto"
          />
          <h1 className="font-display text-xl font-extrabold text-[#BE123C]">
            Account Deactivated
          </h1>
          <p className="text-sm text-[#0F172A]/85 leading-relaxed">
            {deactivatedNotice}
          </p>
          <div className="rounded-2xl bg-[#F4F6FA] border border-[#E2E8F0] p-4 text-left space-y-1.5">
            <p className="text-xs font-bold text-[#0F3D8A]">
              How to delete this app from your mobile:
            </p>
            <p className="text-xs text-[#0F172A]/80">
              • <strong>Android:</strong> Long-press the BRAHMASTRA icon on your home screen → tap <strong>Uninstall / Remove</strong>.
            </p>
            <p className="text-xs text-[#0F172A]/80">
              • <strong>iPhone:</strong> Long-press the BRAHMASTRA icon → tap <strong>Remove App / Delete Bookmark</strong>.
            </p>
          </div>
          <button
            onClick={() => {
              try {
                localStorage.removeItem('brh_deactivated_notice');
              } catch {
                // ignore
              }
              setDeactivatedNotice(null);
              window.location.reload();
            }}
            className="w-full min-h-[46px] rounded-xl bg-[#0F3D8A] hover:bg-[#0A2C66] text-white text-sm font-bold cursor-pointer"
          >
            Check Account Status
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-[#0F172A] flex flex-col relative">
      {/* Subtle Brahmastra Arrow Watermark Backdrop across the entire app */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden"
      >
        <img
          src={HERO_BG_SRC}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center opacity-[0.44] saturate-[1.1] contrast-[1.06]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#07142B]/22 via-[#07142B]/12 to-[#07142B]/28" />
      </div>

      {/* In-App Dark Navy Toast Alert */}
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-24px)] max-w-md animate-toast-slide">
          <div className="bg-[#0A1E46] text-white rounded-2xl border border-[#FBBF24]/60 shadow-2xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#FBBF24]">{toast.label}</p>
              <p className="text-sm font-bold text-white truncate">{toast.title}</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => {
                  if (toast.actionLabel === 'Open Chat') {
                    setShowChat(true);
                    setChatUnread(0);
                  } else {
                    setActiveTab('calls');
                    setUnreadCount(0);
                  }
                  setToast(null);
                }}
                className="min-h-[36px] px-3 rounded-xl bg-[#FBBF24] text-[#07142B] text-xs font-bold cursor-pointer"
              >
                {toast.actionLabel}
              </button>
              <button
                onClick={() => setToast(null)}
                aria-label="Dismiss notification"
                className="min-w-[32px] min-h-[32px] flex items-center justify-center text-white/65 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Sticky Header (compact 56px, respects 15% mobile sticky cap with bottom nav) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] pt-safe">
        <div className="max-w-6xl mx-auto h-14 px-3 sm:px-5 flex items-center justify-between gap-2">
          {/* Left: Logo + Current Title */}
          <button
            onClick={() => setActiveTab('market')}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
          >
            <img
              src={LOGO_SRC}
              alt="BRAHMASTRA"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg border border-[#FBBF24]/70 object-cover shrink-0"
            />
            <div className="min-w-0 leading-tight">
              <p className="font-display text-sm font-extrabold text-[#07142B] truncate whitespace-nowrap">
                {TAB_TITLES[activeTab]}
              </p>
              <p className="text-[10px] font-semibold text-[#64748B] tracking-wide truncate hidden sm:block">
                BRAHMASTRA
              </p>
            </div>
          </button>

          {/* Right: Rupee Snapshot, Search, Bell, Auth */}
          <div className="flex items-center gap-1 shrink-0">
            <div className="relative">
              <button
                onClick={() => setShowRupee((v) => !v)}
                aria-label="Market snapshot"
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#0F3D8A] hover:bg-[#F4F6FA] transition-colors cursor-pointer"
              >
                <IndianRupee className="w-4 h-4" />
              </button>
              {showRupee && (
                <div className="absolute right-0 mt-2 w-64 bg-white border border-[#E2E8F0] rounded-2xl shadow-xl p-4 z-40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="font-display text-xs font-bold text-[#0F172A]">
                      Market Snapshot
                    </p>
                    <button
                      onClick={() => setShowRupee(false)}
                      className="text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                      aria-label="Close snapshot"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="pt-2 border-t border-[#E2E8F0] flex justify-between items-baseline">
                    <span className="text-xs text-[#64748B]">NIFTY 50</span>
                    <span className="font-mono tabular-nums text-sm font-bold text-[#059669]">
                      {nifty.value.toLocaleString('en-IN')} (+{nifty.changePct}%)
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline">
                    <span className="text-xs text-[#64748B]">FII Cash</span>
                    <span className="font-mono tabular-nums text-xs font-bold text-[#E11D48]">
                      {formatINR(FII_DII_FLOWS.fiiCashCr, 0)} Cr
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline">
                    <span className="text-xs text-[#64748B]">DII Cash</span>
                    <span className="font-mono tabular-nums text-xs font-bold text-[#059669]">
                      +{formatINR(FII_DII_FLOWS.diiCashCr, 0)} Cr
                    </span>
                  </div>
                </div>
              )}
            </div>

            {!isInstalled && (
              <button
                onClick={handleInstallClick}
                aria-label="Install app"
                title="Install BRAHMASTRA App"
                className="min-h-[38px] px-2 sm:px-2.5 rounded-xl bg-[#07142B] text-[#FBBF24] border border-[#FBBF24]/50 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer hover:bg-[#0A1E46] transition-colors"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Install</span>
              </button>
            )}

            <button
              onClick={() => setShowSearch(true)}
              aria-label="Search stocks"
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#0F172A] hover:bg-[#F4F6FA] transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              onClick={() => {
                setShowChat(true);
                setChatUnread(0);
              }}
              aria-label="Open chat"
              className="relative min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#0F172A] hover:bg-[#F4F6FA] transition-colors cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
              {chatUnread > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#059669] text-white text-[10px] font-mono font-bold flex items-center justify-center">
                  {chatUnread > 9 ? '9+' : chatUnread}
                </span>
              )}
            </button>

            <button
              onClick={() => {
                setActiveTab('calls');
                setUnreadCount(0);
              }}
              aria-label="Trade alerts"
              className="relative min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#0F172A] hover:bg-[#F4F6FA] transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#E11D48] text-white text-[10px] font-mono font-bold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {session.role === 'guest' && (
              <button
                onClick={() => setShowClientLogin(true)}
                className="min-h-[38px] px-3 rounded-xl bg-[#155EEF] hover:bg-[#1049BE] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                Login
              </button>
            )}

            {session.role === 'client' && session.client && (
              <button
                onClick={handleLogout}
                title="Sign out"
                className="min-h-[38px] px-2.5 rounded-xl bg-[#0F3D8A]/[0.08] text-[#0F3D8A] font-mono tabular-nums text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {session.client.id}
              </button>
            )}

            {session.role === 'employee' && session.employee && (
              <button
                onClick={handleLogout}
                title="Sign out"
                className="min-h-[38px] px-2.5 rounded-xl bg-[#07142B] text-[#FCD34D] border border-[#FBBF24]/40 font-mono tabular-nums text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {session.employee.id} · Out
              </button>
            )}

            {session.role === 'admin' && (
              <button
                onClick={handleLogout}
                title="Sign out of Desk"
                className="min-h-[38px] px-2.5 rounded-xl bg-[#07142B] text-[#FBBF24] border border-[#FBBF24]/40 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Desk · Sign Out
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-3 sm:px-5 pt-4 pb-24">
        {!isInstalled && !installDismissed && (
          <div className="mb-4 bg-[#07142B] text-white rounded-2xl border border-[#FBBF24]/45 px-4 py-3 flex items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={LOGO_SRC}
                alt="BRAHMASTRA"
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-xl border border-[#FBBF24]/60 object-cover shrink-0"
              />
              <div className="min-w-0">
                <p className="font-display text-sm font-bold text-white truncate">
                  Install BRAHMASTRA App
                </p>
                <p className="text-xs text-white/75 truncate">
                  {isInstallable
                    ? '1-tap install for full-screen mobile alerts'
                    : isIOS
                      ? 'Add to iPhone Home Screen in 2 taps'
                      : 'Install on Android & iPhone home screen'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={handleInstallClick}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#FBBF24] hover:bg-[#FCD34D] text-[#07142B] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Install App
              </button>
              <button
                onClick={dismissInstallBanner}
                aria-label="Hide install banner"
                className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-white/60 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
        {activeTab === 'market' && (
          <MarketTab
            watchlist={watchlist}
            onToggleWatch={toggleWatch}
            onSelectStock={setSelectedStock}
            liveQuoteQuery={liveQuoteQuery}
          />
        )}
        {activeTab === 'scans' && (
          <ScansTab
            watchlist={watchlist}
            onToggleWatch={toggleWatch}
            onSelectStock={setSelectedStock}
          />
        )}
        {activeTab === 'calls' && (
          <CallsTab
            session={session}
            blocks={blocks}
            items={items}
            summary={summary}
            presence={presence}
            clients={clients}
            employees={employees}
            soundOn={soundOn}
            onToggleSound={() => setSoundOn((s) => !s)}
            pushPermission={pushPermission}
            onRequestPush={handleRequestPush}
            onLogout={handleLogout}
            onOpenClientLogin={(mode = 'demo') => {
              setLoginMode(mode);
              setShowClientLogin(true);
            }}
            onOpenPaymentQr={() => setShowPaymentQr(true)}
            onOpenChat={() => {
              setShowChat(true);
              setChatUnread(0);
            }}
            onRefreshClients={refreshClients}
            onRefreshEmployees={refreshEmployees}
            onRefreshFeed={refreshFeed}
            onItemCreated={(item, nextSummary) => {
              setItems((prev) => (prev.some((x) => x.id === item.id) ? prev : [item, ...prev]));
              if (nextSummary) setSummary(nextSummary);
            }}
            onItemUpdated={(item, nextSummary) => {
              setItems((prev) => prev.map((x) => (x.id === item.id ? item : x)));
              if (nextSummary) setSummary(nextSummary);
            }}
            onItemDeleted={(id, nextSummary) => {
              setItems((prev) => prev.filter((x) => x.id !== id));
              if (nextSummary) setSummary(nextSummary);
            }}
          />
        )}
        {activeTab === 'ai' && <AiTab />}
        {activeTab === 'watch' && (
          <WatchTab
            watchlist={watchlist}
            onToggleWatch={toggleWatch}
            onSelectStock={setSelectedStock}
            onExploreMarket={() => setActiveTab('market')}
          />
        )}
        {activeTab === 'mf' && <MfTab />}
        {activeTab === 'menu' && (
          <MenuTab
            onNavigate={setActiveTab}
            onOpenInstall={() => setShowInstallGuide(true)}
            isInstalled={isInstalled}
            canInstallNative={isInstallable}
            isIOS={isIOS}
            onNativeInstall={install}
            role={session.role}
            onOpenDeskLogin={() => setShowDeskLogin(true)}
          />
        )}
      </main>

      {/* Offline Connectivity Banner */}
      {!isOnline && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-40 px-3.5 py-2 rounded-xl bg-[#0A1E46] text-[#FCD34D] border border-[#FBBF24]/50 text-xs font-semibold flex items-center gap-2 shadow-lg">
          <WifiOff className="w-3.5 h-3.5" />
          Offline Mode — Showing cached market data
        </div>
      )}

      {/* 7 Compact Bottom Navigation Tabs */}
      <nav
        aria-label="Primary"
        className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E2E8F0] pb-safe"
      >
        <div className="max-w-6xl mx-auto grid grid-cols-7 items-center h-14">
          {NAV_TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors relative cursor-pointer ${
                  active ? 'text-[#0F3D8A]' : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <div className="relative">
                  <Icon className="w-[18px] h-[18px]" strokeWidth={active ? 2.4 : 1.9} />
                  {t.id === 'calls' && unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1.5 w-2 h-2 rounded-full bg-[#E11D48]" />
                  )}
                </div>
                <span
                  className={`text-[10px] leading-none whitespace-nowrap ${
                    active ? 'font-bold text-[#0F3D8A]' : 'font-medium'
                  }`}
                >
                  {t.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      <ClientLoginModal
        open={showClientLogin}
        initialMode={loginMode}
        onClose={() => setShowClientLogin(false)}
        onSuccess={handleClientLoginSuccess}
      />
      {session.role === 'client' && session.client && (
        <PaymentQrModal
          open={showPaymentQr || (Boolean(session.client.isExpired) && !showChat)}
          forced={Boolean(session.client.isExpired)}
          client={session.client}
          onClose={() => setShowPaymentQr(false)}
          onSubmitted={(updatedClient) => {
            setSession((prev) =>
              prev.role === 'client' ? {...prev, client: updatedClient} : prev
            );
          }}
          onOpenChat={() => {
            setShowPaymentQr(false);
            setShowChat(true);
            setChatUnread(0);
          }}
          onLogout={handleLogout}
        />
      )}
      <DeskLoginModal
        open={showDeskLogin}
        onClose={() => setShowDeskLogin(false)}
        onSuccess={handleDeskLoginSuccess}
        onEmployeeSuccess={handleEmployeeLoginSuccess}
      />
      <ChatDrawer
        open={showChat}
        onClose={() => setShowChat(false)}
        session={session}
        latestEvent={latestChatEvent}
        onOpenClientLogin={() => {
          setShowChat(false);
          setLoginMode('demo');
          setShowClientLogin(true);
        }}
      />
      <SearchModal
        open={showSearch}
        onClose={() => setShowSearch(false)}
        onSelectStock={setSelectedStock}
        onCheckLivePrice={(sym) => {
          setLiveQuoteQuery(sym);
          setActiveTab('market');
        }}
      />
      <StockDetailModal
        stock={selectedStock}
        saved={selectedStock ? watchlist.includes(selectedStock.symbol) : false}
        onToggleWatch={toggleWatch}
        onClose={() => setSelectedStock(null)}
      />
      <InstallGuideModal
        open={showInstallGuide}
        onClose={() => setShowInstallGuide(false)}
        isInstallable={isInstallable}
        isIOS={isIOS}
        onNativeInstall={handleInstallClick}
      />
    </div>
  );
}
