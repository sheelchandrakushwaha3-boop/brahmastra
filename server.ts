import 'dotenv/config';
import express from 'express';
import type {Request, Response, NextFunction} from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {GoogleGenAI} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const SESSION_COOKIE_NAME = 'brh_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days persistent login
const STORE_DIR = path.join(__dirname, 'data');
const STORE_FILE = path.join(STORE_DIR, 'brahmastra-store.json');
const UPLOADS_DIR = path.join(STORE_DIR, 'uploads');
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB max decoded image

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
});

// --------------- Types (erasable syntax for Node 22 compat) ---------------

interface StoredClient {
  id: string;
  name: string;
  mobile: string;
  email: string;
  active: boolean;
  assignedEmployeeId?: string | null;
  plan?: 'demo' | 'paid';
  planExpiresAt?: string | null;
  paymentStatus?: 'none' | 'pending' | 'verified';
  paymentRef?: string;
  paymentSubmittedAt?: string | null;
  createdAt: string;
  lastSeenAt: string | null;
}

interface StoredPaymentConfig {
  upiId: string;
  payeeName: string;
  monthlyAmount: number;
  planLabel: string;
  qrImageUrl: string;
  note: string;
  updatedAt: string;
}

interface StoredEmployee {
  id: string;
  name: string;
  mobile: string;
  email: string;
  passwordHash: string;
  active: boolean;
  createdAt: string;
  lastSeenAt: string | null;
}

interface StoredStockCard {
  symbol: string;
  exchange?: string;
  price: string;
  changePct?: string;
  action?: 'BUY' | 'SELL' | 'WATCH';
  target?: string;
  stopLoss?: string;
  note?: string;
}

interface StoredChatMessage {
  id: string;
  threadClientId: string;
  senderRole: 'client' | 'employee' | 'admin';
  senderId: string;
  senderName: string;
  type: 'text' | 'image' | 'stock';
  text: string;
  imageUrl?: string;
  stockCard?: StoredStockCard;
  createdAt: string;
}

interface StoredBlock {
  id: string;
  name: string;
  description: string;
  order: number;
}

interface StoredFeedItem {
  id: string;
  kind: 'call' | 'message';
  blockId: string;
  broadcastAll: boolean;
  sender: string;
  title?: string;
  symbol?: string;
  segment?: 'Intraday' | 'F&O' | 'Cash' | 'Positional';
  action?: 'BUY' | 'SELL';
  advisorName?: string;
  entryPrice?: number;
  targetPrice?: number;
  stopLoss?: number;
  note: string;
  status?: 'Active' | 'Target Hit' | 'SL Hit' | 'Closed';
  returnPct?: number | null;
  createdAt: string;
  updatedAt: string;
  deliveredClientIds: string[];
}

interface StoredSession {
  tokenHash: string;
  role: 'client' | 'employee' | 'admin';
  clientId?: string;
  employeeId?: string;
  createdAt: number;
  expiresAt: number;
}

interface StoredBannedRecord {
  mobile: string;
  email: string;
  clientId: string;
  name: string;
  reason: string;
  bannedAt: string;
}

interface StoreData {
  adminPasswordHash: string;
  nextClientNumber: number;
  nextEmployeeNumber: number;
  clients: StoredClient[];
  employees: StoredEmployee[];
  blocks: StoredBlock[];
  items: StoredFeedItem[];
  chatMessages: StoredChatMessage[];
  sessions: StoredSession[];
  blacklist: StoredBannedRecord[];
  paymentConfig: StoredPaymentConfig;
}

const DEMO_DAYS = 3;
const PAID_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

function createDefaultPaymentConfig(): StoredPaymentConfig {
  return {
    upiId: '',
    payeeName: 'BRAHMASTRA Desk',
    monthlyAmount: 999,
    planLabel: 'Monthly Paid Plan (30 Days)',
    qrImageUrl: '',
    note: 'Scan the QR or pay to the UPI ID below, then enter your UTR / Ref No. and tap I Have Paid. Our desk verifies and activates your 30-day access.',
    updatedAt: new Date().toISOString(),
  };
}

// --------------- Default Seed Data ---------------

const DEFAULT_BLOCKS: StoredBlock[] = [
  {
    id: 'inbox',
    name: 'Client Calls & Info Inbox',
    description: 'All desk updates, market commentary, and priority alerts',
    order: 1,
  },
  {
    id: 'fno',
    name: 'NIFTY & BankNifty F&O',
    description: 'Index options, futures momentum, and hedged setups',
    order: 2,
  },
  {
    id: 'intraday',
    name: 'Intraday Equity Block',
    description: 'High-liquidity NSE cash momentum calls for the day',
    order: 3,
  },
  {
    id: 'swing',
    name: 'Swing & Positional Block',
    description: 'Multi-day breakout setups with defined risk-reward',
    order: 4,
  },
  {
    id: 'btst',
    name: 'BTST & Expiry Special',
    description: 'Overnight momentum and weekly expiry action plans',
    order: 5,
  },
];

function createInitialStore(): StoreData {
  const now = Date.now();
  const min = 60 * 1000;
  return {
    adminPasswordHash: '',
    nextClientNumber: 1001,
    clients: [],
    blocks: DEFAULT_BLOCKS.map((b) => ({...b})),
    items: [
      {
        id: 'call_seed_1',
        kind: 'call',
        blockId: 'fno',
        broadcastAll: true,
        sender: 'Brahmastra Desk',
        symbol: 'NIFTY 24800 CE',
        segment: 'F&O',
        action: 'BUY',
        advisorName: 'Brahmastra Research',
        entryPrice: 142,
        targetPrice: 198,
        stopLoss: 116,
        note: 'Sustaining above VWAP with strong call-writing unwind at 24800. Trail SL to cost above 170.',
        status: 'Active',
        returnPct: null,
        createdAt: new Date(now - 18 * min).toISOString(),
        updatedAt: new Date(now - 18 * min).toISOString(),
        deliveredClientIds: [],
      },
      {
        id: 'msg_seed_1',
        kind: 'message',
        blockId: 'inbox',
        broadcastAll: true,
        sender: 'Brahmastra Desk',
        title: 'Opening Bell Desk Note',
        note: 'Nifty holding firm above 24,680 support zone with PSU Banks and Auto leading breadth. Stick strictly to defined Stop Loss levels and avoid over-leveraging near weekly expiry.',
        createdAt: new Date(now - 42 * min).toISOString(),
        updatedAt: new Date(now - 42 * min).toISOString(),
        deliveredClientIds: [],
      },
      {
        id: 'call_seed_2',
        kind: 'call',
        blockId: 'intraday',
        broadcastAll: false,
        sender: 'Brahmastra Desk',
        symbol: 'HDFCBANK',
        segment: 'Intraday',
        action: 'BUY',
        advisorName: 'Brahmastra Equity',
        entryPrice: 1742,
        targetPrice: 1778,
        stopLoss: 1722,
        note: 'Fresh breakout above 15-min opening range with volume 1.8x average.',
        status: 'Target Hit',
        returnPct: 2.07,
        createdAt: new Date(now - 115 * min).toISOString(),
        updatedAt: new Date(now - 55 * min).toISOString(),
        deliveredClientIds: [],
      },
      {
        id: 'call_seed_3',
        kind: 'call',
        blockId: 'swing',
        broadcastAll: false,
        sender: 'Brahmastra Desk',
        symbol: 'TATAMOTORS',
        segment: 'Positional',
        action: 'BUY',
        advisorName: 'Brahmastra Swing',
        entryPrice: 924,
        targetPrice: 988,
        stopLoss: 892,
        note: 'Demand recovery near 50-DMA with bullish RSI divergence on daily chart. Horizon 5-10 sessions.',
        status: 'Active',
        returnPct: null,
        createdAt: new Date(now - 240 * min).toISOString(),
        updatedAt: new Date(now - 240 * min).toISOString(),
        deliveredClientIds: [],
      },
      {
        id: 'call_seed_4',
        kind: 'call',
        blockId: 'btst',
        broadcastAll: false,
        sender: 'Brahmastra Desk',
        symbol: 'BANKNIFTY FUT',
        segment: 'F&O',
        action: 'SELL',
        advisorName: 'Brahmastra Derivatives',
        entryPrice: 52640,
        targetPrice: 52180,
        stopLoss: 52890,
        note: 'Rejection from supply zone near 52,700 with weak breadth across private lenders.',
        status: 'SL Hit',
        returnPct: -0.47,
        createdAt: new Date(now - 420 * min).toISOString(),
        updatedAt: new Date(now - 310 * min).toISOString(),
        deliveredClientIds: [],
      },
    ],
    nextEmployeeNumber: 101,
    employees: [],
    chatMessages: [],
    sessions: [],
    blacklist: [],
    paymentConfig: createDefaultPaymentConfig(),
  };
}

// --------------- Store Persistence ---------------

let store: StoreData = loadStore();

function loadStore(): StoreData {
  try {
    fs.mkdirSync(STORE_DIR, {recursive: true});
    fs.mkdirSync(UPLOADS_DIR, {recursive: true});
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      const initial = createInitialStore();
      const loaded: StoreData = {
        adminPasswordHash: typeof parsed.adminPasswordHash === 'string' ? parsed.adminPasswordHash : '',
        nextClientNumber: typeof parsed.nextClientNumber === 'number' && parsed.nextClientNumber >= 1001 ? parsed.nextClientNumber : 1001,
        nextEmployeeNumber: typeof parsed.nextEmployeeNumber === 'number' && parsed.nextEmployeeNumber >= 101 ? parsed.nextEmployeeNumber : 101,
        clients: Array.isArray(parsed.clients) ? parsed.clients : [],
        employees: Array.isArray(parsed.employees) ? parsed.employees : [],
        blocks: Array.isArray(parsed.blocks) && parsed.blocks.length > 0 ? parsed.blocks : initial.blocks,
        items: Array.isArray(parsed.items) ? parsed.items : initial.items,
        chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
        sessions: Array.isArray(parsed.sessions)
          ? parsed.sessions.filter((s) => s && typeof s.expiresAt === 'number' && s.expiresAt > Date.now())
          : [],
        blacklist: Array.isArray(parsed.blacklist) ? parsed.blacklist : [],
        paymentConfig:
          parsed.paymentConfig && typeof parsed.paymentConfig === 'object'
            ? {...createDefaultPaymentConfig(), ...parsed.paymentConfig}
            : createDefaultPaymentConfig(),
      };
      return loaded;
    }
  } catch {
    // Fall back to fresh store if corrupted
  }
  const fresh = createInitialStore();
  saveStore(fresh);
  return fresh;
}

function saveStore(next: StoreData = store): void {
  try {
    fs.mkdirSync(STORE_DIR, {recursive: true});
    const tmp = `${STORE_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf8');
    fs.renameSync(tmp, STORE_FILE);
  } catch (err) {
    console.error('Failed to persist store:', err);
  }
}

// --------------- Crypto & Auth Helpers ---------------

function sha256(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex');
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function safeStringEqual(a: string, b: string): boolean {
  const ah = crypto.createHash('sha256').update(a).digest();
  const bh = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ah, bh);
}

function getEnvAdminPasscode(): string {
  const v = process.env.ADMIN_PASSCODE;
  return typeof v === 'string' && v.trim().length > 0 ? v.trim() : '';
}

function isAdminSetupRequired(): boolean {
  return getEnvAdminPasscode() === '' && store.adminPasswordHash === '';
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function issueSessionCookie(res: Response, req: Request, token: string): void {
  const isSecure = req.secure || String(req.headers['x-forwarded-proto'] || '').includes('https');
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSec}`,
    `Expires=${new Date(Date.now() + SESSION_TTL_MS).toUTCString()}`,
  ];
  if (isSecure) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(res: Response, req: Request): void {
  const isSecure = req.secure || String(req.headers['x-forwarded-proto'] || '').includes('https');
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
  ];
  if (isSecure) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function createSession(
  role: 'client' | 'employee' | 'admin',
  ids?: {clientId?: string; employeeId?: string}
): string {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  store.sessions = store.sessions.filter((s) => s.expiresAt > now);
  store.sessions.push({
    tokenHash: sha256(rawToken),
    role,
    clientId: ids?.clientId,
    employeeId: ids?.employeeId,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  });
  saveStore();
  return rawToken;
}

function resolveSession(req: Request): StoredSession | null {
  const cookies = parseCookies(req);
  let raw = cookies[SESSION_COOKIE_NAME] || '';
  if (!raw && typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ')) {
    raw = req.headers.authorization.slice(7).trim();
  }
  if (!raw) return null;
  const hash = sha256(raw);
  const now = Date.now();
  const session = store.sessions.find((s) => s.tokenHash === hash && s.expiresAt > now);
  if (!session) return null;
  if (session.role === 'client') {
    const client = store.clients.find((c) => c.id === session.clientId);
    if (!client || !client.active) return null;
  }
  if (session.role === 'employee') {
    const emp = store.employees.find((e) => e.id === session.employeeId);
    if (!emp || !emp.active) return null;
  }
  return session;
}

function requireCsrfSafe(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  const hasCustomHeader = req.headers['x-requested-with'] === 'brahmastra';
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  if (hasCustomHeader) {
    next();
    return;
  }
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // fall through to reject
    }
  }
  res.status(403).json({error: 'Request origin could not be verified.'});
}

// --------------- Real-Time SSE Hub ---------------

const clientSockets = new Map<string, Set<Response>>();
const employeeSockets = new Map<string, Set<Response>>();
const adminSockets = new Set<Response>();
const guestSockets = new Set<Response>();

function sanitizeChatMessageForClient(msg: StoredChatMessage) {
  return {
    id: msg.id,
    threadClientId: msg.threadClientId,
    senderRole: msg.senderRole === 'client' ? 'client' : 'desk',
    senderName: msg.senderRole === 'client' ? msg.senderName : (msg.senderRole === 'admin' ? 'Brahmastra Desk' : msg.senderName),
    type: msg.type,
    text: msg.text,
    imageUrl: msg.imageUrl,
    stockCard: msg.stockCard,
    createdAt: msg.createdAt,
  };
}

function emitChatEvent(
  eventType: 'chat:message' | 'chat:delete',
  threadClientId: string,
  payload: unknown
): void {
  const client = store.clients.find((c) => c.id === threadClientId);
  const cSockets = clientSockets.get(threadClientId);
  const clientPayload =
    eventType === 'chat:message'
      ? sanitizeChatMessageForClient(payload as StoredChatMessage)
      : payload;

  if (cSockets) {
    for (const r of cSockets) writeSse(r, eventType, clientPayload);
  }
  for (const r of adminSockets) {
    writeSse(r, eventType, payload);
  }
  const assignedEmpId = client?.assignedEmployeeId;
  if (assignedEmpId) {
    const eSet = employeeSockets.get(assignedEmpId);
    if (eSet) {
      for (const r of eSet) writeSse(r, eventType, payload);
    }
  } else {
    for (const eSet of employeeSockets.values()) {
      for (const r of eSet) writeSse(r, eventType, payload);
    }
  }
}

function writeSse(res: Response, event: string, data: unknown): void {
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {
    // closed socket will clean up on close event
  }
}

function getPresenceStats(): {onlineCount: number; totalActiveClients: number} {
  const activeClients = store.clients.filter((c) => c.active);
  let onlineCount = 0;
  for (const c of activeClients) {
    const set = clientSockets.get(c.id);
    if (set && set.size > 0) onlineCount += 1;
  }
  return {onlineCount, totalActiveClients: activeClients.length};
}

function isClientPlanExpired(client: StoredClient): boolean {
  if (!client.planExpiresAt) return false;
  const ts = Date.parse(client.planExpiresAt);
  if (Number.isNaN(ts)) return false;
  return Date.now() > ts;
}

function getClientDaysLeft(client: StoredClient): number {
  if (!client.planExpiresAt) return 30;
  const ts = Date.parse(client.planExpiresAt);
  if (Number.isNaN(ts)) return 0;
  return Math.max(0, Math.ceil((ts - Date.now()) / DAY_MS));
}

function serializeClientProfile(client: StoredClient) {
  const plan: 'demo' | 'paid' = client.plan === 'paid' ? 'paid' : 'demo';
  const expired = isClientPlanExpired(client);
  return {
    id: client.id,
    name: client.name,
    mobile: client.mobile,
    email: client.email,
    plan,
    planExpiresAt: client.planExpiresAt || null,
    isExpired: expired,
    daysLeft: expired ? 0 : getClientDaysLeft(client),
    paymentStatus: client.paymentStatus || 'none',
    paymentRef: client.paymentRef || '',
  };
}

function emitClientPlanUpdate(client: StoredClient): void {
  const set = clientSockets.get(client.id);
  if (!set) return;
  const payload = serializeClientProfile(client);
  for (const r of set) {
    writeSse(r, 'client:plan_updated', payload);
  }
}

function emitPaymentPendingToDesk(client: StoredClient): void {
  const payload = {
    clientId: client.id,
    name: client.name,
    mobile: client.mobile,
    paymentRef: client.paymentRef || '',
    paymentSubmittedAt: client.paymentSubmittedAt || new Date().toISOString(),
  };
  for (const r of adminSockets) {
    writeSse(r, 'payment:pending', payload);
  }
}

function broadcastPresenceToDesk(): void {
  const stats = getPresenceStats();
  for (const res of adminSockets) {
    writeSse(res, 'presence', stats);
  }
}

function sanitizeItemForClient(item: StoredFeedItem) {
  const base = {
    id: item.id,
    kind: item.kind,
    blockId: item.blockId,
    broadcastAll: Boolean(item.broadcastAll),
    sender: 'Brahmastra Desk',
    tag: item.broadcastAll ? 'Broadcast' : undefined,
    note: item.note,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
  if (item.kind === 'call') {
    return {
      ...base,
      symbol: item.symbol || '',
      segment: item.segment || 'Intraday',
      action: item.action || 'BUY',
      advisorName: item.advisorName || 'Brahmastra Research',
      entryPrice: Number(item.entryPrice || 0),
      targetPrice: Number(item.targetPrice || 0),
      stopLoss: Number(item.stopLoss || 0),
      status: item.status || 'Active',
      returnPct: typeof item.returnPct === 'number' ? item.returnPct : null,
    };
  }
  return {
    ...base,
    title: item.title || 'Market Update',
  };
}

function formatItemForAdmin(item: StoredFeedItem) {
  const activeIds = new Set(store.clients.filter((c) => c.active).map((c) => c.id));
  return {
    ...sanitizeItemForClient(item),
    deliveredClientIds: item.deliveredClientIds.slice(),
    targetClientCount: activeIds.size,
  };
}

function computeSummary(items: StoredFeedItem[]) {
  const calls = items.filter((i) => i.kind === 'call');
  const activeCalls = calls.filter((c) => (c.status || 'Active') === 'Active').length;
  const targetHitCount = calls.filter((c) => c.status === 'Target Hit').length;
  const slHitCount = calls.filter((c) => c.status === 'SL Hit').length;
  const closedCount = calls.filter((c) => c.status === 'Closed').length;
  const decided = targetHitCount + slHitCount;
  const accuracyPct = decided > 0 ? Number(((targetHitCount / decided) * 100).toFixed(1)) : 0;
  return {
    totalCalls: calls.length,
    activeCalls,
    targetHitCount,
    slHitCount,
    closedCount,
    accuracyPct,
  };
}

function broadcastItemEvent(eventType: 'item:new' | 'item:update' | 'item:delete', item: StoredFeedItem | {id: string}): void {
  if (eventType === 'item:delete') {
    for (const set of clientSockets.values()) {
      for (const res of set) writeSse(res, eventType, {id: item.id});
    }
    for (const res of guestSockets) writeSse(res, eventType, {id: item.id});
    for (const res of adminSockets) writeSse(res, eventType, {id: item.id});
    return;
  }
  const full = item as StoredFeedItem;
  const clientPayload = sanitizeItemForClient(full);
  const deskPayload = formatItemForAdmin(full);
  for (const [cid, set] of clientSockets.entries()) {
    const c = store.clients.find((x) => x.id === cid);
    if (!c || !c.active || isBlacklisted(c.mobile, c.email) || isClientPlanExpired(c)) continue;
    for (const res of set) writeSse(res, eventType, clientPayload);
  }
  for (const res of adminSockets) writeSse(res, eventType, deskPayload);
}

function broadcastBlocksUpdate(): void {
  const sorted = store.blocks.slice().sort((a, b) => a.order - b.order);
  for (const set of clientSockets.values()) {
    for (const res of set) writeSse(res, 'blocks:update', sorted);
  }
  for (const res of guestSockets) writeSse(res, 'blocks:update', sorted);
  for (const res of adminSockets) writeSse(res, 'blocks:update', sorted);
}

function computeReturnPct(item: StoredFeedItem, status: 'Active' | 'Target Hit' | 'SL Hit' | 'Closed', exitPrice?: number): number | null {
  const entry = Number(item.entryPrice || 0);
  if (!entry || entry <= 0) return null;
  const dir = item.action === 'SELL' ? -1 : 1;
  if (status === 'Target Hit') {
    const target = Number(item.targetPrice || entry);
    return Number((((target - entry) / entry) * 100 * dir).toFixed(2));
  }
  if (status === 'SL Hit') {
    const sl = Number(item.stopLoss || entry);
    return Number((((sl - entry) / entry) * 100 * dir).toFixed(2));
  }
  if (status === 'Closed' && typeof exitPrice === 'number' && Number.isFinite(exitPrice) && exitPrice > 0) {
    return Number((((exitPrice - entry) / entry) * 100 * dir).toFixed(2));
  }
  if (status === 'Closed') {
    return 0;
  }
  return null;
}

// --------------- Validation Helpers ---------------

function isValidIndianMobile(mobile: string): boolean {
  return /^[6-9]\d{9}$/.test(mobile);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

// --------------- Express App ---------------

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({limit: '7mb'}));
app.use('/api', requireCsrfSafe);

function isBlacklisted(mobile: string, email: string): StoredBannedRecord | undefined {
  const m = String(mobile || '').replace(/\D/g, '').slice(-10);
  const e = String(email || '').trim().toLowerCase();
  return store.blacklist.find((b) => (m && b.mobile === m) || (e && b.email === e));
}

function requireAuthorizedAppAccess(req: Request, res: Response): StoredSession | null {
  const session = resolveSession(req);
  if (!session) {
    res.status(401).json({error: 'Please sign in to access BRAHMASTRA data.'});
    return null;
  }
  if (session.role === 'admin') return session;
  if (session.role === 'employee') {
    const emp = store.employees.find((e) => e.id === session.employeeId);
    if (!emp || !emp.active) {
      res.status(403).json({error: 'Employee account inactive.'});
      return null;
    }
    return session;
  }
  const client = store.clients.find((c) => c.id === session.clientId);
  if (!client || !client.active || isBlacklisted(client.mobile, client.email)) {
    res.status(403).json({
      code: 'BANNED',
      error: 'Your access has been revoked by Brahmastra Desk.',
    });
    return null;
  }
  if (isClientPlanExpired(client)) {
    res.status(402).json({
      code: 'PLAN_EXPIRED',
      error: 'Your plan has expired. Please complete payment via QR to continue.',
    });
    return null;
  }
  return session;
}

// --- Auth & Session ---

app.get('/api/auth/me', (req: Request, res: Response) => {
  const session = resolveSession(req);
  if (!session) {
    res.json({authenticated: false, role: 'guest'});
    return;
  }
  if (session.role === 'admin') {
    res.json({authenticated: true, role: 'admin'});
    return;
  }
  if (session.role === 'employee') {
    const emp = store.employees.find((e) => e.id === session.employeeId);
    if (!emp || !emp.active) {
      res.json({authenticated: false, role: 'guest'});
      return;
    }
    res.json({
      authenticated: true,
      role: 'employee',
      employee: {
        id: emp.id,
        name: emp.name,
        email: emp.email,
        mobile: emp.mobile,
      },
    });
    return;
  }
  const client = store.clients.find((c) => c.id === session.clientId);
  const banned = client ? isBlacklisted(client.mobile, client.email) : undefined;
  if (!client || !client.active || banned) {
    res.json({
      authenticated: false,
      role: 'guest',
      deactivated: Boolean((client && !client.active) || banned),
      message:
        banned
          ? 'Your access has been permanently revoked by Brahmastra Desk. You cannot sign in again from this number/email. All local app data has been wiped.'
          : client && !client.active
            ? 'Your account has been deactivated by Brahmastra Desk. Local app data and cached files have been cleared from this device. Please remove/uninstall this app icon from your home screen.'
            : undefined,
    });
    return;
  }
  res.json({
    authenticated: true,
    role: 'client',
    client: serializeClientProfile(client),
  });
});

// Client direct instant login (10-digit Indian mobile + valid email, NO OTP)
// Supports two separate windows:
//   mode: 'demo' → 3-day free trial (auto-prompts Payment QR after 3 days; cannot reset)
//   mode: 'paid' → Registered 30-day monthly paid clients
app.post('/api/auth/client-login', (req: Request, res: Response) => {
  const mobile = String(req.body?.mobile || '').replace(/\D/g, '').slice(-10);
  const email = String(req.body?.email || '').trim().toLowerCase();
  const nameRaw = String(req.body?.name || '').trim().slice(0, 80);
  const mode: 'demo' | 'paid' = req.body?.mode === 'paid' ? 'paid' : 'demo';

  if (!isValidIndianMobile(mobile)) {
    res.status(400).json({error: 'Enter a valid 10-digit Indian mobile number starting with 6–9.'});
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({error: 'Enter a valid email address.'});
    return;
  }

  // Check permanent blacklist BEFORE allowing Demo or Paid login
  const bannedEntry = isBlacklisted(mobile, email);
  if (bannedEntry) {
    res.status(403).json({
      code: 'BANNED',
      error:
        'This mobile number / email has been permanently blocked by Brahmastra Desk and cannot sign in again.',
    });
    return;
  }

  let client = store.clients.find((c) => c.mobile === mobile || c.email === email);
  if (client) {
    if (!client.active) {
      res.status(403).json({
        code: 'DEACTIVATED',
        error:
          'Your account has been deactivated by Brahmastra Desk. Local app data has been cleared. Please remove/uninstall this app from your home screen.',
      });
      return;
    }
    // Backfill legacy clients with no planExpiry
    if (!client.plan) {
      client.plan = 'paid';
    }
    client.lastSeenAt = new Date().toISOString();
    if (nameRaw && (!client.name || client.name === `Client ${client.id}`)) {
      client.name = nameRaw;
    }
    saveStore();
  } else {
    if (mode === 'paid') {
      res.status(403).json({
        error: 'This mobile/email is not registered as a Paid Client yet. Switch to 3-Day Free Demo or contact Brahmastra Desk after payment.',
      });
      return;
    }
    const newId = `BRH-${store.nextClientNumber}`;
    store.nextClientNumber += 1;
    client = {
      id: newId,
      name: nameRaw || email.split('@')[0].replace(/[._-]+/g, ' ').slice(0, 40) || newId,
      mobile,
      email,
      active: true,
      plan: 'demo',
      planExpiresAt: new Date(Date.now() + DEMO_DAYS * DAY_MS).toISOString(),
      paymentStatus: 'none',
      paymentRef: '',
      paymentSubmittedAt: null,
      createdAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
    };
    store.clients.push(client);
    saveStore();
    broadcastPresenceToDesk();
  }

  const token = createSession('client', {clientId: client.id});
  issueSessionCookie(res, req, token);
  res.json({
    authenticated: true,
    role: 'client',
    client: serializeClientProfile(client),
  });
});

// Desk status (only fetched when user opens the dedicated Desk sign-in sheet)
app.get('/api/desk/status', (_req: Request, res: Response) => {
  res.json({setupRequired: isAdminSetupRequired()});
});

// One-time Admin Desk password setup (when env ADMIN_PASSCODE unset and no hash saved)
app.post('/api/desk/setup', (req: Request, res: Response) => {
  if (!isAdminSetupRequired()) {
    res.status(409).json({error: 'Desk password is already configured.'});
    return;
  }
  const password = String(req.body?.password || '');
  if (password.length < 6) {
    res.status(400).json({error: 'Password must be at least 6 characters.'});
    return;
  }
  store.adminPasswordHash = hashPassword(password);
  saveStore();
  const token = createSession('admin');
  issueSessionCookie(res, req, token);
  res.json({authenticated: true, role: 'admin'});
});

// Admin Desk login
app.post('/api/desk/login', (req: Request, res: Response) => {
  const password = String(req.body?.password || '');
  if (!password) {
    res.status(400).json({error: 'Enter your Desk password.'});
    return;
  }
  const envPass = getEnvAdminPasscode();
  let ok = false;
  if (envPass) {
    ok = safeStringEqual(password, envPass);
  } else if (store.adminPasswordHash) {
    ok = verifyPassword(password, store.adminPasswordHash);
  } else {
    res.status(409).json({error: 'Initial Desk setup is required first.', setupRequired: true});
    return;
  }
  if (!ok) {
    res.status(401).json({error: 'Incorrect password. Please try again.'});
    return;
  }
  const token = createSession('admin');
  issueSessionCookie(res, req, token);
  res.json({authenticated: true, role: 'admin'});
});

// Sign out (clears persistent 30-day session on server and cookie)
app.post('/api/auth/logout', (req: Request, res: Response) => {
  const cookies = parseCookies(req);
  const raw = cookies[SESSION_COOKIE_NAME] || '';
  if (raw) {
    const hash = sha256(raw);
    store.sessions = store.sessions.filter((s) => s.tokenHash !== hash);
    saveStore();
  }
  clearSessionCookie(res, req);
  res.json({authenticated: false, role: 'guest'});
});

// --- Feed & Blocks (Strictly Role-Scoped) ---

app.get('/api/calls', (req: Request, res: Response) => {
  const session = resolveSession(req);
  const sortedBlocks = store.blocks.slice().sort((a, b) => a.order - b.order);
  const sortedItems = store.items
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  if (session?.role === 'admin') {
    res.json({
      blocks: sortedBlocks,
      items: sortedItems.map(formatItemForAdmin),
      summary: computeSummary(sortedItems),
      presence: getPresenceStats(),
    });
    return;
  }

  // Unauthenticated guests NEVER receive live trade calls or market info
  if (!session) {
    res.json({
      blocks: sortedBlocks,
      items: [],
      summary: computeSummary(sortedItems),
      accessExpired: false,
      loginRequired: true,
    });
    return;
  }

  if (session.role === 'client' && session.clientId) {
    const client = store.clients.find((c) => c.id === session.clientId);
    if (!client || !client.active || isBlacklisted(client.mobile, client.email)) {
      res.json({
        blocks: sortedBlocks,
        items: [],
        summary: {totalCalls: 0, activeCalls: 0, targetHitCount: 0, slHitCount: 0, closedCount: 0, accuracyPct: 0},
        accessExpired: false,
        loginRequired: true,
      });
      return;
    }
    if (isClientPlanExpired(client)) {
      res.json({
        blocks: sortedBlocks,
        items: [],
        summary: computeSummary(sortedItems),
        accessExpired: true,
      });
      return;
    }
  }

  // Strictly clean active client / employee response — never leaks deliveredClientIds, counts, or word "admin"
  res.json({
    blocks: sortedBlocks,
    items: sortedItems.map(sanitizeItemForClient),
    summary: computeSummary(sortedItems),
    accessExpired: false,
    loginRequired: false,
  });
});

// Idempotent delivery acknowledgement — ALWAYS uses server-verified session clientId
app.post('/api/calls/ack', (req: Request, res: Response) => {
  const session = resolveSession(req);
  if (!session || session.role !== 'client' || !session.clientId) {
    res.status(401).json({error: 'Client sign-in required.'});
    return;
  }
  const client = store.clients.find((c) => c.id === session.clientId);
  if (!client || !client.active) {
    res.status(403).json({error: 'Account inactive.'});
    return;
  }

  const rawIds = Array.isArray(req.body?.itemIds) ? req.body.itemIds : [];
  const itemIds = new Set(rawIds.filter((x: unknown): x is string => typeof x === 'string'));
  let changed = false;

  for (const item of store.items) {
    if (itemIds.size === 0 || itemIds.has(item.id)) {
      if (!item.deliveredClientIds.includes(client.id)) {
        item.deliveredClientIds.push(client.id);
        changed = true;
        const formatted = formatItemForAdmin(item);
        for (const adminRes of adminSockets) {
          writeSse(adminRes, 'item:delivered', {
            itemId: item.id,
            deliveredClientIds: formatted.deliveredClientIds,
            targetClientCount: formatted.targetClientCount,
          });
        }
      }
    }
  }

  client.lastSeenAt = new Date().toISOString();
  if (changed) {
    saveStore();
  }
  res.json({ok: true});
});

// --- Real-Time SSE Stream ---

app.get('/api/stream', (req: Request, res: Response) => {
  const session = resolveSession(req);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  writeSse(res, 'connected', {ok: true});

  let cleanup: () => void;

  if (session?.role === 'admin') {
    adminSockets.add(res);
    writeSse(res, 'presence', getPresenceStats());
    cleanup = () => {
      adminSockets.delete(res);
    };
  } else if (session?.role === 'employee' && session.employeeId) {
    const eid = session.employeeId;
    const set = employeeSockets.get(eid) || new Set<Response>();
    set.add(res);
    employeeSockets.set(eid, set);
    const emp = store.employees.find((e) => e.id === eid);
    if (emp) emp.lastSeenAt = new Date().toISOString();
    cleanup = () => {
      const existing = employeeSockets.get(eid);
      if (existing) {
        existing.delete(res);
        if (existing.size === 0) employeeSockets.delete(eid);
      }
    };
  } else if (session?.role === 'client' && session.clientId) {
    const cid = session.clientId;
    const set = clientSockets.get(cid) || new Set<Response>();
    set.add(res);
    clientSockets.set(cid, set);
    const client = store.clients.find((c) => c.id === cid);
    if (client) {
      client.lastSeenAt = new Date().toISOString();
    }
    broadcastPresenceToDesk();
    cleanup = () => {
      const existing = clientSockets.get(cid);
      if (existing) {
        existing.delete(res);
        if (existing.size === 0) clientSockets.delete(cid);
      }
      broadcastPresenceToDesk();
    };
  } else {
    guestSockets.add(res);
    cleanup = () => {
      guestSockets.delete(res);
    };
  }

  const ping = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(ping);
      cleanup();
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(ping);
    cleanup();
  });
});

// --- Protected Admin Desk Routes ---

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const session = resolveSession(req);
  if (!session || session.role !== 'admin') {
    res.status(403).json({error: 'Restricted action. Please sign in to the Desk.'});
    return;
  }
  next();
}

// List clients
app.get('/api/desk/clients', requireAdmin, (_req: Request, res: Response) => {
  const clients = store.clients
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((c) => {
      const prof = serializeClientProfile(c);
      return {
        ...c,
        plan: prof.plan,
        planExpiresAt: prof.planExpiresAt,
        isExpired: prof.isExpired,
        daysLeft: prof.daysLeft,
        paymentStatus: prof.paymentStatus,
        paymentRef: prof.paymentRef,
        paymentSubmittedAt: c.paymentSubmittedAt || null,
        online: (clientSockets.get(c.id)?.size || 0) > 0,
      };
    });
  res.json({clients, presence: getPresenceStats()});
});

// Add client manually (Admin can choose Demo 3d or Paid 30d)
app.post('/api/desk/clients', requireAdmin, (req: Request, res: Response) => {
  const mobile = String(req.body?.mobile || '').replace(/\D/g, '').slice(-10);
  const email = String(req.body?.email || '').trim().toLowerCase();
  const name = String(req.body?.name || '').trim().slice(0, 80);
  const plan: 'demo' | 'paid' = req.body?.plan === 'demo' ? 'demo' : 'paid';
  const durationDays =
    typeof req.body?.durationDays === 'number' && req.body.durationDays > 0 && req.body.durationDays <= 365
      ? Math.round(req.body.durationDays)
      : plan === 'demo'
        ? DEMO_DAYS
        : PAID_DAYS;

  if (!isValidIndianMobile(mobile)) {
    res.status(400).json({error: 'Enter a valid 10-digit Indian mobile number.'});
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({error: 'Enter a valid email address.'});
    return;
  }
  if (store.clients.some((c) => c.mobile === mobile || c.email === email)) {
    res.status(409).json({error: 'A client with this mobile number or email already exists.'});
    return;
  }

  const id = `BRH-${store.nextClientNumber}`;
  store.nextClientNumber += 1;
  const record: StoredClient = {
    id,
    name: name || email.split('@')[0] || id,
    mobile,
    email,
    active: true,
    plan,
    planExpiresAt: new Date(Date.now() + durationDays * DAY_MS).toISOString(),
    paymentStatus: plan === 'paid' ? 'verified' : 'none',
    paymentRef: '',
    paymentSubmittedAt: null,
    createdAt: new Date().toISOString(),
    lastSeenAt: null,
  };
  store.clients.push(record);
  saveStore();
  broadcastPresenceToDesk();
  const prof = serializeClientProfile(record);
  res.status(201).json({
    client: {
      ...record,
      isExpired: prof.isExpired,
      daysLeft: prof.daysLeft,
      online: false,
    },
    presence: getPresenceStats(),
  });
});

// Toggle active/blocked, assign employee, or update Demo/Paid plan & expiry
app.patch('/api/desk/clients/:id', requireAdmin, (req: Request, res: Response) => {
  const client = store.clients.find((c) => c.id === req.params.id);
  if (!client) {
    res.status(404).json({error: 'Client not found.'});
    return;
  }
  let planChanged = false;
  if (typeof req.body?.active === 'boolean') {
    client.active = req.body.active;
    if (!client.active) {
      store.sessions = store.sessions.filter((s) => s.clientId !== client.id);
      const set = clientSockets.get(client.id);
      if (set) {
        for (const r of set) {
          writeSse(r, 'session:revoked', {
            wipe: true,
            reason:
              'Your account has been deactivated by Brahmastra Desk. All local app data and cached files have been cleared. Please remove/uninstall this app from your home screen.',
          });
          try {
            r.end();
          } catch {
            // ignore
          }
        }
        clientSockets.delete(client.id);
      }
    }
  }
  if (typeof req.body?.name === 'string' && req.body.name.trim()) {
    client.name = req.body.name.trim().slice(0, 80);
  }
  if ('assignedEmployeeId' in (req.body || {})) {
    const empId = req.body.assignedEmployeeId;
    if (empId === null || empId === '') {
      client.assignedEmployeeId = null;
    } else if (typeof empId === 'string' && store.employees.some((e) => e.id === empId)) {
      client.assignedEmployeeId = empId;
    }
  }
  if (req.body?.plan === 'demo' || req.body?.plan === 'paid') {
    client.plan = req.body.plan;
    const days =
      typeof req.body?.durationDays === 'number' && req.body.durationDays > 0 && req.body.durationDays <= 365
        ? Math.round(req.body.durationDays)
        : req.body.plan === 'demo'
          ? DEMO_DAYS
          : PAID_DAYS;
    client.planExpiresAt = new Date(Date.now() + days * DAY_MS).toISOString();
    client.paymentStatus = req.body.plan === 'paid' ? 'verified' : 'none';
    planChanged = true;
  } else if (typeof req.body?.extendDays === 'number' && req.body.extendDays > 0 && req.body.extendDays <= 365) {
    const baseMs =
      client.planExpiresAt && Date.parse(client.planExpiresAt) > Date.now()
        ? Date.parse(client.planExpiresAt)
        : Date.now();
    client.plan = 'paid';
    client.planExpiresAt = new Date(baseMs + Math.round(req.body.extendDays) * DAY_MS).toISOString();
    client.paymentStatus = 'verified';
    planChanged = true;
  }
  if (
    req.body?.paymentStatus === 'none' ||
    req.body?.paymentStatus === 'pending' ||
    req.body?.paymentStatus === 'verified'
  ) {
    client.paymentStatus = req.body.paymentStatus;
    planChanged = true;
  }
  saveStore();
  broadcastPresenceToDesk();
  if (planChanged) {
    emitClientPlanUpdate(client);
  }
  const prof = serializeClientProfile(client);
  res.json({
    client: {
      ...client,
      plan: prof.plan,
      planExpiresAt: prof.planExpiresAt,
      isExpired: prof.isExpired,
      daysLeft: prof.daysLeft,
      paymentStatus: prof.paymentStatus,
      paymentRef: prof.paymentRef,
      paymentSubmittedAt: client.paymentSubmittedAt || null,
      online: (clientSockets.get(client.id)?.size || 0) > 0,
    },
    presence: getPresenceStats(),
  });
});

// Remote Force Logout (keeps account active, signs out all devices immediately)
app.post('/api/desk/clients/:id/force-logout', requireAdmin, (req: Request, res: Response) => {
  const client = store.clients.find((c) => c.id === req.params.id);
  if (!client) {
    res.status(404).json({error: 'Client not found.'});
    return;
  }
  store.sessions = store.sessions.filter((s) => s.clientId !== client.id);
  const set = clientSockets.get(client.id);
  if (set) {
    for (const r of set) {
      writeSse(r, 'session:revoked', {
        wipe: false,
        reason: 'You have been signed out from Brahmastra Desk.',
      });
      try {
        r.end();
      } catch {
        // ignore
      }
    }
    clientSockets.delete(client.id);
  }
  saveStore();
  broadcastPresenceToDesk();
  res.json({ok: true, clientId: client.id});
});

// Permanent Ban / Blacklist (revokes sessions, wipes device data, blocks mobile & email forever)
app.post('/api/desk/clients/:id/ban', requireAdmin, (req: Request, res: Response) => {
  const client = store.clients.find((c) => c.id === req.params.id);
  if (!client) {
    res.status(404).json({error: 'Client not found.'});
    return;
  }
  const reason =
    String(req.body?.reason || '').trim().slice(0, 200) ||
    'Your access has been permanently revoked by Brahmastra Desk. You cannot sign in again.';
  client.active = false;
  if (!isBlacklisted(client.mobile, client.email)) {
    store.blacklist.push({
      mobile: client.mobile,
      email: client.email,
      clientId: client.id,
      name: client.name,
      reason,
      bannedAt: new Date().toISOString(),
    });
  }
  store.sessions = store.sessions.filter((s) => s.clientId !== client.id);
  const set = clientSockets.get(client.id);
  if (set) {
    for (const r of set) {
      writeSse(r, 'session:revoked', {
        wipe: true,
        permanent: true,
        reason:
          'Your access has been permanently revoked by Brahmastra Desk. All local app data has been wiped and you cannot sign in again.',
      });
      try {
        r.end();
      } catch {
        // ignore
      }
    }
    clientSockets.delete(client.id);
  }
  saveStore();
  broadcastPresenceToDesk();
  res.json({ok: true, clientId: client.id, blacklistCount: store.blacklist.length});
});

app.get('/api/desk/blacklist', requireAdmin, (_req: Request, res: Response) => {
  res.json({blacklist: store.blacklist});
});

app.delete('/api/desk/blacklist/:mobile', requireAdmin, (req: Request, res: Response) => {
  const mobile = String(req.params.mobile || '').replace(/\D/g, '').slice(-10);
  const idx = store.blacklist.findIndex((b) => b.mobile === mobile);
  if (idx === -1) {
    res.status(404).json({error: 'Banned entry not found.'});
    return;
  }
  const removed = store.blacklist[idx];
  store.blacklist.splice(idx, 1);
  const existing = store.clients.find((c) => c.mobile === mobile || c.email === removed.email);
  if (existing) existing.active = true;
  saveStore();
  broadcastPresenceToDesk();
  res.json({ok: true, blacklist: store.blacklist});
});

// Delete client
app.delete('/api/desk/clients/:id', requireAdmin, (req: Request, res: Response) => {
  const idx = store.clients.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({error: 'Client not found.'});
    return;
  }
  const [removed] = store.clients.splice(idx, 1);
  store.sessions = store.sessions.filter((s) => s.clientId !== removed.id);
  const set = clientSockets.get(removed.id);
  if (set) {
    for (const r of set) {
      try {
        r.end();
      } catch {
        // ignore
      }
    }
    clientSockets.delete(removed.id);
  }
  saveStore();
  broadcastPresenceToDesk();
  res.json({ok: true, presence: getPresenceStats()});
});

// Create block
app.post('/api/desk/blocks', requireAdmin, (req: Request, res: Response) => {
  const name = String(req.body?.name || '').trim().slice(0, 60);
  const description = String(req.body?.description || '').trim().slice(0, 140);
  if (name.length < 2) {
    res.status(400).json({error: 'Block name must be at least 2 characters.'});
    return;
  }
  const id = `blk_${crypto.randomBytes(4).toString('hex')}`;
  const maxOrder = store.blocks.reduce((m, b) => Math.max(m, b.order), 0);
  const block: StoredBlock = {
    id,
    name,
    description: description || 'Curated calls and desk alerts',
    order: maxOrder + 1,
  };
  store.blocks.push(block);
  saveStore();
  broadcastBlocksUpdate();
  res.status(201).json({block});
});

// Delete block (keep at least 1 active)
app.delete('/api/desk/blocks/:id', requireAdmin, (req: Request, res: Response) => {
  if (store.blocks.length <= 1) {
    res.status(400).json({error: 'At least one call block must remain active.'});
    return;
  }
  const idx = store.blocks.findIndex((b) => b.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({error: 'Block not found.'});
    return;
  }
  store.blocks.splice(idx, 1);
  saveStore();
  broadcastBlocksUpdate();
  res.json({ok: true});
});

// Create broadcast message
app.post('/api/desk/messages', requireAdmin, (req: Request, res: Response) => {
  const target = String(req.body?.target || 'all');
  const title = String(req.body?.title || '').trim().slice(0, 80) || 'Market Desk Update';
  const note = String(req.body?.note || '').trim().slice(0, 1200);
  if (!note) {
    res.status(400).json({error: 'Message text cannot be empty.'});
    return;
  }
  const broadcastAll = target === 'all';
  const blockId = broadcastAll ? (store.blocks[0]?.id || 'inbox') : target;
  if (!broadcastAll && !store.blocks.some((b) => b.id === blockId)) {
    res.status(400).json({error: 'Selected block does not exist.'});
    return;
  }

  const now = new Date().toISOString();
  const item: StoredFeedItem = {
    id: `msg_${crypto.randomBytes(6).toString('hex')}`,
    kind: 'message',
    blockId,
    broadcastAll: true, // Always reaches active clients in real time
    sender: 'Brahmastra Desk',
    title,
    note,
    createdAt: now,
    updatedAt: now,
    deliveredClientIds: [],
  };
  store.items.unshift(item);
  saveStore();
  broadcastItemEvent('item:new', item);
  const stats = getPresenceStats();
  res.status(201).json({
    item: formatItemForAdmin(item),
    confirmation: `Sent to ALL ${stats.totalActiveClients} active clients — ${stats.onlineCount} online now`,
    presence: stats,
  });
});

// Create structured trade call
app.post('/api/desk/calls', requireAdmin, (req: Request, res: Response) => {
  const blockId = String(req.body?.blockId || '');
  const symbol = String(req.body?.symbol || '').trim().toUpperCase().slice(0, 40);
  const segment = String(req.body?.segment || 'Intraday') as 'Intraday' | 'F&O' | 'Cash' | 'Positional';
  const action = String(req.body?.action || 'BUY') as 'BUY' | 'SELL';
  const advisorName = String(req.body?.advisorName || 'Brahmastra Research').trim().slice(0, 60);
  const entryPrice = Number(req.body?.entryPrice);
  const targetPrice = Number(req.body?.targetPrice);
  const stopLoss = Number(req.body?.stopLoss);
  const note = String(req.body?.note || '').trim().slice(0, 800);
  const broadcastAll = Boolean(req.body?.broadcastAll);

  if (!store.blocks.some((b) => b.id === blockId)) {
    res.status(400).json({error: 'Select a valid target block.'});
    return;
  }
  if (!symbol) {
    res.status(400).json({error: 'Symbol or strike is required.'});
    return;
  }
  if (!['Intraday', 'F&O', 'Cash', 'Positional'].includes(segment)) {
    res.status(400).json({error: 'Select a valid segment.'});
    return;
  }
  if (action !== 'BUY' && action !== 'SELL') {
    res.status(400).json({error: 'Select BUY or SELL action.'});
    return;
  }
  if (!Number.isFinite(entryPrice) || !Number.isFinite(targetPrice) || !Number.isFinite(stopLoss) || entryPrice <= 0 || targetPrice <= 0 || stopLoss <= 0) {
    res.status(400).json({error: 'Entry, Target, and Stop Loss must be positive numbers.'});
    return;
  }
  if (action === 'BUY' && !(targetPrice > entryPrice && entryPrice > stopLoss)) {
    res.status(400).json({error: 'For BUY calls, Target must be above Entry, and Entry above Stop Loss.'});
    return;
  }
  if (action === 'SELL' && !(targetPrice < entryPrice && entryPrice < stopLoss)) {
    res.status(400).json({error: 'For SELL calls, Target must be below Entry, and Entry below Stop Loss.'});
    return;
  }

  const now = new Date().toISOString();
  const item: StoredFeedItem = {
    id: `call_${crypto.randomBytes(6).toString('hex')}`,
    kind: 'call',
    blockId,
    broadcastAll,
    sender: 'Brahmastra Desk',
    symbol,
    segment,
    action,
    advisorName: advisorName || 'Brahmastra Research',
    entryPrice,
    targetPrice,
    stopLoss,
    note,
    status: 'Active',
    returnPct: null,
    createdAt: now,
    updatedAt: now,
    deliveredClientIds: [],
  };
  store.items.unshift(item);
  saveStore();
  broadcastItemEvent('item:new', item);
  const stats = getPresenceStats();
  res.status(201).json({
    item: formatItemForAdmin(item),
    summary: computeSummary(store.items),
    confirmation: broadcastAll
      ? `Broadcast to ALL ${stats.totalActiveClients} active clients — ${stats.onlineCount} online now`
      : `Published to ${store.blocks.find((b) => b.id === blockId)?.name || 'block'}`,
    presence: stats,
  });
});

// Update call status (Target Hit / SL Hit / Closed / Active)
app.patch('/api/desk/calls/:id', requireAdmin, (req: Request, res: Response) => {
  const item = store.items.find((i) => i.id === req.params.id && i.kind === 'call');
  if (!item) {
    res.status(404).json({error: 'Trade call not found.'});
    return;
  }
  const status = String(req.body?.status || '') as 'Active' | 'Target Hit' | 'SL Hit' | 'Closed';
  if (!['Active', 'Target Hit', 'SL Hit', 'Closed'].includes(status)) {
    res.status(400).json({error: 'Invalid call status.'});
    return;
  }
  const exitPrice = req.body?.exitPrice !== undefined ? Number(req.body.exitPrice) : undefined;
  item.status = status;
  item.returnPct = computeReturnPct(item, status, exitPrice);
  item.updatedAt = new Date().toISOString();
  saveStore();
  broadcastItemEvent('item:update', item);
  res.json({
    item: formatItemForAdmin(item),
    summary: computeSummary(store.items),
  });
});

// Delete call or message
app.delete('/api/desk/items/:id', requireAdmin, (req: Request, res: Response) => {
  const idx = store.items.findIndex((i) => i.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({error: 'Item not found.'});
    return;
  }
  const [removed] = store.items.splice(idx, 1);
  saveStore();
  broadcastItemEvent('item:delete', {id: removed.id});
  res.json({ok: true, summary: computeSummary(store.items)});
});

// --- Brahmastra AI Market Assistant ---

app.post('/api/ai/ask', async (req: Request, res: Response) => {
  if (!requireAuthorizedAppAccess(req, res)) return;
  const question = String(req.body?.question || '').trim().slice(0, 800);
  if (!question) {
    res.status(400).json({error: 'Please enter a market question.'});
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({error: 'AI market assistant is temporarily unavailable. Check your API key in Settings > Secrets.'});
    return;
  }
  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: question,
      system_instruction:
        'You are BRAHMASTRA AI, a concise Indian equity and derivatives market intelligence assistant covering NSE, BSE, NIFTY 50, BankNifty, F&O, technical scanners, mutual funds, and risk management. Respond in crisp, practical bullet points (4 to 6 concise bullets max). Use ₹ for Indian rupee values. Do not use markdown headers or fluff. Always end with a single short line: "Educational note: Not SEBI-registered investment advice. Always maintain a stop loss."',
      generation_config: {thinking_level: 'low'},
      store: false,
    });
    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({error: 'No response returned from the assistant. Please try again.'});
      return;
    }
    res.json({answer: text});
  } catch (err: unknown) {
    console.error('AI error:', err);
    const msg = err instanceof Error ? err.message : 'Unable to reach market assistant.';
    if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
      res.status(502).json({error: 'Please verify your Gemini API key in Settings > Secrets.'});
      return;
    }
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({error: 'Assistant quota reached. Please try again shortly.'});
      return;
    }
    res.status(502).json({error: 'Could not generate a response right now. Please try again.'});
  }
});

// --- Live Market Intelligence (Google Search Grounded) ---

interface SourceCitation {
  url: string;
  title?: string;
}

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const fiiDiiCache: {entry: CacheEntry<unknown> | null} = {entry: null};
const quoteCache = new Map<string, CacheEntry<unknown>>();
const tvCallsCache = new Map<string, CacheEntry<unknown>>();

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function extractCitations(interaction: {steps?: Array<Record<string, unknown>>}): SourceCitation[] {
  const seen = new Set<string>();
  const out: SourceCitation[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations as Array<Record<string, unknown>>) {
            const url = typeof ann.url === 'string' ? ann.url : '';
            if (ann.type === 'url_citation' && url && isSafeHttpUrl(url) && !seen.has(url)) {
              seen.add(url);
              out.push({
                url,
                title: typeof ann.title === 'string' && ann.title.trim() ? ann.title.trim().slice(0, 90) : undefined,
              });
            }
          }
        }
      }
    }
  }
  return out.slice(0, 6);
}

function extractJsonBlock(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function handleGroundedError(res: Response, err: unknown, label: string): void {
  console.error(`${label} error:`, err);
  const msg = err instanceof Error ? err.message : '';
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    res.status(502).json({error: 'Please check your Gemini API key in Settings > Secrets.'});
    return;
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    res.status(429).json({error: 'Live lookup quota reached. Please try again in a moment.'});
    return;
  }
  res.status(502).json({error: `Could not fetch live ${label} right now. Please retry.`});
}

// 1. Live Daily FII / DII Cash & F&O Report
app.get('/api/market/fii-dii', async (req: Request, res: Response) => {
  if (!requireAuthorizedAppAccess(req, res)) return;
  const forceRefresh = req.query.refresh === '1';
  if (!forceRefresh && fiiDiiCache.entry && fiiDiiCache.entry.expiresAt > Date.now()) {
    res.json(fiiDiiCache.entry.data);
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({error: 'Live FII/DII lookup requires a configured Gemini API key.'});
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input:
        'Find the latest daily Indian stock market FII and DII trading activity report (NSE/BSE provisional cash market net buy/sell in ₹ Crore, plus FII index futures/options and month-to-date totals if reported). Respond ONLY with a valid JSON object with keys: sessionDate (string), fiiCashCr (string, e.g. "-1,248.4 Cr" or "+450.2 Cr"), diiCashCr (string), fiiBuyCr (string), fiiSellCr (string), diiBuyCr (string), diiSellCr (string), summary (string, 2-3 short crisp sentences mentioning key flow trend and F&O cue if available).',
      tools: [{type: 'google_search'}],
      generation_config: {thinking_level: 'low'},
      store: false,
    });

    const text = interaction.output_text?.trim() || '';
    const parsed = extractJsonBlock(text);
    const sources = extractCitations(interaction as unknown as {steps?: Array<Record<string, unknown>>});

    const payload = {
      sessionDate: typeof parsed?.sessionDate === 'string' && parsed.sessionDate ? parsed.sessionDate : 'Latest Available Session',
      fiiCashCr: typeof parsed?.fiiCashCr === 'string' ? parsed.fiiCashCr : '—',
      diiCashCr: typeof parsed?.diiCashCr === 'string' ? parsed.diiCashCr : '—',
      fiiBuyCr: typeof parsed?.fiiBuyCr === 'string' ? parsed.fiiBuyCr : '—',
      fiiSellCr: typeof parsed?.fiiSellCr === 'string' ? parsed.fiiSellCr : '—',
      diiBuyCr: typeof parsed?.diiBuyCr === 'string' ? parsed.diiBuyCr : '—',
      diiSellCr: typeof parsed?.diiSellCr === 'string' ? parsed.diiSellCr : '—',
      summary: typeof parsed?.summary === 'string' && parsed.summary ? parsed.summary : text.slice(0, 600),
      updatedAt: new Date().toISOString(),
      sources,
    };

    fiiDiiCache.entry = {data: payload, expiresAt: Date.now() + 15 * 60 * 1000};
    res.json(payload);
  } catch (err) {
    handleGroundedError(res, err, 'FII/DII report');
  }
});

// 2. Live NSE / BSE Share Price Checker
app.get('/api/market/quote', async (req: Request, res: Response) => {
  if (!requireAuthorizedAppAccess(req, res)) return;
  const rawQuery = String(req.query.symbol || '').trim().slice(0, 48);
  const cleaned = rawQuery.replace(/[^a-zA-Z0-9\s.&-]/g, '').trim();
  if (cleaned.length < 2) {
    res.status(400).json({error: 'Enter a valid NSE/BSE stock symbol or company name (e.g. RELIANCE, TCS, ZOMATO).'});
    return;
  }

  const cacheKey = cleaned.toUpperCase();
  const forceRefresh = req.query.refresh === '1';
  const cached = quoteCache.get(cacheKey);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    res.json(cached.data);
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({error: 'Live share price lookup requires a configured Gemini API key.'});
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input:
        `Look up the latest NSE/BSE share price for "${cleaned}" in India. Respond ONLY with a valid JSON object with keys: symbol (string, uppercase ticker), companyName (string), exchange (string, e.g. "NSE / BSE"), price (string, in ₹ e.g. "₹1,294.60"), change (string, e.g. "+18.40 (+1.44%)"), isPositive (boolean), dayRange (string), week52Range (string), marketCap (string), peRatio (string), asOf (string, date/time or session note), note (string, 1-2 short factual sentences on latest price action).`,
      tools: [{type: 'google_search'}],
      generation_config: {thinking_level: 'low'},
      store: false,
    });

    const text = interaction.output_text?.trim() || '';
    const parsed = extractJsonBlock(text);
    const sources = extractCitations(interaction as unknown as {steps?: Array<Record<string, unknown>>});

    const payload = {
      query: cleaned,
      symbol: typeof parsed?.symbol === 'string' && parsed.symbol ? parsed.symbol.toUpperCase() : cacheKey,
      companyName: typeof parsed?.companyName === 'string' && parsed.companyName ? parsed.companyName : cleaned,
      exchange: typeof parsed?.exchange === 'string' && parsed.exchange ? parsed.exchange : 'NSE / BSE',
      price: typeof parsed?.price === 'string' && parsed.price ? parsed.price : 'Check source link',
      change: typeof parsed?.change === 'string' ? parsed.change : '—',
      isPositive: typeof parsed?.isPositive === 'boolean' ? parsed.isPositive : !String(parsed?.change || '').trim().startsWith('-'),
      dayRange: typeof parsed?.dayRange === 'string' ? parsed.dayRange : '—',
      week52Range: typeof parsed?.week52Range === 'string' ? parsed.week52Range : '—',
      marketCap: typeof parsed?.marketCap === 'string' ? parsed.marketCap : '—',
      peRatio: typeof parsed?.peRatio === 'string' ? parsed.peRatio : '—',
      asOf: typeof parsed?.asOf === 'string' && parsed.asOf ? parsed.asOf : 'Latest market data',
      note: typeof parsed?.note === 'string' && parsed.note ? parsed.note : text.slice(0, 420),
      updatedAt: new Date().toISOString(),
      sources,
    };

    quoteCache.set(cacheKey, {data: payload, expiresAt: Date.now() + 2 * 60 * 1000});
    res.json(payload);
  } catch (err) {
    handleGroundedError(res, err, 'NSE/BSE price');
  }
});

// 3. Zee Business & CNBC Awaaz Latest Stock Recommendations
app.get('/api/market/tv-calls', async (req: Request, res: Response) => {
  if (!requireAuthorizedAppAccess(req, res)) return;
  const channelRaw = String(req.query.channel || 'all').toLowerCase();
  const channel = channelRaw === 'zee' || channelRaw === 'cnbc' ? channelRaw : 'all';
  const forceRefresh = req.query.refresh === '1';

  const cached = tvCallsCache.get(channel);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    res.json(cached.data);
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({error: 'Live TV recommendation lookup requires a configured Gemini API key.'});
    return;
  }

  const channelPrompt =
    channel === 'zee'
      ? 'Zee Business (including Anil Singhvi / market experts) latest publicly reported'
      : channel === 'cnbc'
        ? 'CNBC Awaaz (market experts / stocks to buy or sell) latest publicly reported'
        : 'Zee Business and CNBC Awaaz latest publicly reported';

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input:
        `Search for ${channelPrompt} Indian stock market BUY or SELL stock recommendations, target prices, and stop loss levels from recent news articles. Only include calls clearly reported in search results—never invent prices. Respond ONLY with a valid JSON object with keys: headline (string), items (array of up to 8 objects, each with keys: channel ("Zee Business" | "CNBC Awaaz" | "Market Desk"), symbol (string), action ("BUY" | "SELL" | "WATCH"), target (string), stopLoss (string), analyst (string), timeframe (string), note (string), published (string)).`,
      tools: [{type: 'google_search'}],
      generation_config: {thinking_level: 'low'},
      store: false,
    });

    const text = interaction.output_text?.trim() || '';
    const parsed = extractJsonBlock(text);
    const sources = extractCitations(interaction as unknown as {steps?: Array<Record<string, unknown>>});

    const rawItems = Array.isArray(parsed?.items) ? parsed.items : [];
    const items = rawItems.slice(0, 10).map((it: unknown) => {
      const obj = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>;
      const actRaw = String(obj.action || 'WATCH').toUpperCase();
      const action = actRaw.includes('SELL') ? 'SELL' : actRaw.includes('BUY') ? 'BUY' : 'WATCH';
      return {
        channel: typeof obj.channel === 'string' && obj.channel ? obj.channel : channel === 'zee' ? 'Zee Business' : channel === 'cnbc' ? 'CNBC Awaaz' : 'Market TV',
        symbol: typeof obj.symbol === 'string' && obj.symbol ? obj.symbol.toUpperCase() : 'Stock Pick',
        action,
        target: typeof obj.target === 'string' && obj.target ? obj.target : 'Refer source',
        stopLoss: typeof obj.stopLoss === 'string' && obj.stopLoss ? obj.stopLoss : 'Refer source',
        analyst: typeof obj.analyst === 'string' && obj.analyst ? obj.analyst : 'Reported Expert',
        timeframe: typeof obj.timeframe === 'string' && obj.timeframe ? obj.timeframe : 'Short Term',
        note: typeof obj.note === 'string' ? obj.note : '',
        published: typeof obj.published === 'string' && obj.published ? obj.published : 'Recent',
      };
    });

    const payload = {
      channel,
      headline: typeof parsed?.headline === 'string' && parsed.headline ? parsed.headline : 'Latest Reported TV Market Calls',
      items,
      rawSummary: items.length === 0 ? text.slice(0, 600) : '',
      updatedAt: new Date().toISOString(),
      sources,
    };

    tvCallsCache.set(channel, {data: payload, expiresAt: Date.now() + 10 * 60 * 1000});
    res.json(payload);
  } catch (err) {
    handleGroundedError(res, err, 'TV calls');
  }
});

// --- Employee Login & Admin Employee Management ---

app.post('/api/desk/employee-login', (req: Request, res: Response) => {
  const identifier = String(req.body?.identifier || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!identifier || !password) {
    res.status(400).json({error: 'Enter your Employee ID or email and password.'});
    return;
  }
  const emp = store.employees.find(
    (e) => e.id.toLowerCase() === identifier || e.email.toLowerCase() === identifier
  );
  if (!emp || !verifyPassword(password, emp.passwordHash)) {
    res.status(401).json({error: 'Invalid Employee credentials.'});
    return;
  }
  if (!emp.active) {
    res.status(403).json({error: 'This employee account is currently deactivated.'});
    return;
  }
  emp.lastSeenAt = new Date().toISOString();
  saveStore();
  const token = createSession('employee', {employeeId: emp.id});
  issueSessionCookie(res, req, token);
  res.json({
    authenticated: true,
    role: 'employee',
    employee: {id: emp.id, name: emp.name, email: emp.email, mobile: emp.mobile},
  });
});

app.get('/api/desk/employees', requireAdmin, (_req: Request, res: Response) => {
  const employees = store.employees.map((e) => ({
    id: e.id,
    name: e.name,
    mobile: e.mobile,
    email: e.email,
    active: e.active,
    createdAt: e.createdAt,
    lastSeenAt: e.lastSeenAt,
    online: (employeeSockets.get(e.id)?.size || 0) > 0,
    assignedCount: store.clients.filter((c) => c.assignedEmployeeId === e.id).length,
  }));
  res.json({employees});
});

app.post('/api/desk/employees', requireAdmin, (req: Request, res: Response) => {
  const name = String(req.body?.name || '').trim().slice(0, 80);
  const mobile = String(req.body?.mobile || '').replace(/\D/g, '').slice(-10);
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (name.length < 2) {
    res.status(400).json({error: 'Enter employee name (at least 2 characters).'});
    return;
  }
  if (!isValidIndianMobile(mobile)) {
    res.status(400).json({error: 'Enter a valid 10-digit mobile number.'});
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({error: 'Enter a valid email address.'});
    return;
  }
  if (password.length < 6) {
    res.status(400).json({error: 'Password must be at least 6 characters.'});
    return;
  }
  if (store.employees.some((e) => e.email === email || e.mobile === mobile)) {
    res.status(409).json({error: 'An employee with this mobile or email already exists.'});
    return;
  }

  const id = `EMP-${store.nextEmployeeNumber}`;
  store.nextEmployeeNumber += 1;
  const record: StoredEmployee = {
    id,
    name,
    mobile,
    email,
    passwordHash: hashPassword(password),
    active: true,
    createdAt: new Date().toISOString(),
    lastSeenAt: null,
  };
  store.employees.push(record);
  saveStore();
  res.status(201).json({
    employee: {
      id: record.id,
      name: record.name,
      mobile: record.mobile,
      email: record.email,
      active: record.active,
      createdAt: record.createdAt,
      lastSeenAt: record.lastSeenAt,
      online: false,
      assignedCount: 0,
    },
  });
});

app.patch('/api/desk/employees/:id', requireAdmin, (req: Request, res: Response) => {
  const emp = store.employees.find((e) => e.id === req.params.id);
  if (!emp) {
    res.status(404).json({error: 'Employee not found.'});
    return;
  }
  if (typeof req.body?.active === 'boolean') {
    emp.active = req.body.active;
    if (!emp.active) {
      store.sessions = store.sessions.filter((s) => s.employeeId !== emp.id);
      const set = employeeSockets.get(emp.id);
      if (set) {
        for (const r of set) {
          writeSse(r, 'session:revoked', {reason: 'Account paused'});
          try {
            r.end();
          } catch {
            // ignore
          }
        }
        employeeSockets.delete(emp.id);
      }
    }
  }
  if (typeof req.body?.password === 'string' && req.body.password.length >= 6) {
    emp.passwordHash = hashPassword(req.body.password);
  }
  if (typeof req.body?.name === 'string' && req.body.name.trim()) {
    emp.name = req.body.name.trim().slice(0, 80);
  }
  saveStore();
  res.json({
    employee: {
      id: emp.id,
      name: emp.name,
      mobile: emp.mobile,
      email: emp.email,
      active: emp.active,
      createdAt: emp.createdAt,
      lastSeenAt: emp.lastSeenAt,
      online: (employeeSockets.get(emp.id)?.size || 0) > 0,
      assignedCount: store.clients.filter((c) => c.assignedEmployeeId === emp.id).length,
    },
  });
});

app.delete('/api/desk/employees/:id', requireAdmin, (req: Request, res: Response) => {
  const idx = store.employees.findIndex((e) => e.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({error: 'Employee not found.'});
    return;
  }
  const [removed] = store.employees.splice(idx, 1);
  store.sessions = store.sessions.filter((s) => s.employeeId !== removed.id);
  for (const c of store.clients) {
    if (c.assignedEmployeeId === removed.id) c.assignedEmployeeId = null;
  }
  const set = employeeSockets.get(removed.id);
  if (set) {
    for (const r of set) {
      try {
        r.end();
      } catch {
        // ignore
      }
    }
    employeeSockets.delete(removed.id);
  }
  saveStore();
  res.json({ok: true});
});

// --- WhatsApp-Style Multi-Employee ↔ Multi-Client Chat ---

function canAccessThread(session: StoredSession, threadClientId: string): boolean {
  if (session.role === 'admin') return true;
  if (session.role === 'client') return session.clientId === threadClientId;
  if (session.role === 'employee') {
    const client = store.clients.find((c) => c.id === threadClientId);
    if (!client) return false;
    return !client.assignedEmployeeId || client.assignedEmployeeId === session.employeeId;
  }
  return false;
}

function detectImageExtension(buf: Buffer): {ext: string; mime: string} | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return {ext: '.png', mime: 'image/png'};
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return {ext: '.jpg', mime: 'image/jpeg'};
  }
  // WEBP: RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return {ext: '.webp', mime: 'image/webp'};
  }
  return null;
}

app.get('/api/chat/threads', (req: Request, res: Response) => {
  const session = resolveSession(req);
  if (!session) {
    res.status(401).json({error: 'Sign in required to access chat.'});
    return;
  }

  const visibleClients = store.clients.filter((c) => {
    if (session.role === 'admin') return true;
    if (session.role === 'client') return c.id === session.clientId;
    return !c.assignedEmployeeId || c.assignedEmployeeId === session.employeeId;
  });

  const threads = visibleClients
    .map((c) => {
      const msgs = store.chatMessages.filter((m) => m.threadClientId === c.id);
      const last = msgs[msgs.length - 1];
      const assignedEmp = c.assignedEmployeeId
        ? store.employees.find((e) => e.id === c.assignedEmployeeId)
        : undefined;
      return {
        clientId: c.id,
        clientName: c.name,
        clientOnline: (clientSockets.get(c.id)?.size || 0) > 0,
        advisorName: session.role === 'client'
          ? (assignedEmp ? assignedEmp.name : 'Brahmastra Desk')
          : (assignedEmp ? `${assignedEmp.name} (${assignedEmp.id})` : 'Unassigned'),
        lastMessageAt: last?.createdAt || c.createdAt,
        lastPreview: last
          ? last.type === 'image'
            ? 'Photo / Screenshot'
            : last.type === 'stock'
              ? `Stock: ${last.stockCard?.symbol || ''}`
              : last.text.slice(0, 70)
          : 'No messages yet',
        messageCount: msgs.length,
        ...(session.role !== 'client' ? {clientMobile: c.mobile, assignedEmployeeId: c.assignedEmployeeId || null} : {}),
      };
    })
    .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());

  res.json({threads});
});

app.get('/api/chat/threads/:clientId/messages', (req: Request, res: Response) => {
  const session = resolveSession(req);
  if (!session) {
    res.status(401).json({error: 'Sign in required.'});
    return;
  }
  const clientId = String(req.params.clientId || '');
  if (!canAccessThread(session, clientId)) {
    res.status(403).json({error: 'Access denied to this conversation.'});
    return;
  }
  const msgs = store.chatMessages
    .filter((m) => m.threadClientId === clientId)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  res.json({
    messages: session.role === 'client' ? msgs.map(sanitizeChatMessageForClient) : msgs,
  });
});

app.post('/api/chat/upload', (req: Request, res: Response) => {
  const session = resolveSession(req);
  if (!session) {
    res.status(401).json({error: 'Sign in required to upload images.'});
    return;
  }
  const threadClientId = String(req.body?.threadClientId || (session.role === 'client' ? session.clientId : '') || '');
  if (!threadClientId || !canAccessThread(session, threadClientId)) {
    res.status(403).json({error: 'Not permitted to upload to this chat.'});
    return;
  }
  const dataUrl = String(req.body?.dataUrl || '');
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    res.status(400).json({error: 'Only PNG, JPG, or WEBP images/screenshots are allowed.'});
    return;
  }
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length === 0 || buf.length > MAX_UPLOAD_BYTES) {
    res.status(400).json({error: 'Image must be smaller than 4 MB.'});
    return;
  }
  const detected = detectImageExtension(buf);
  if (!detected) {
    res.status(400).json({error: 'Uploaded file is not a valid image.'});
    return;
  }

  fs.mkdirSync(UPLOADS_DIR, {recursive: true});
  const safeName = `${threadClientId}_${crypto.randomBytes(10).toString('hex')}${detected.ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, safeName);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({error: 'Invalid upload path.'});
    return;
  }
  fs.writeFileSync(targetPath, buf);
  res.status(201).json({imageUrl: `/api/chat/media/${safeName}`});
});

app.get('/api/chat/media/:filename', (req: Request, res: Response) => {
  const session = resolveSession(req);
  if (!session) {
    res.status(401).json({error: 'Sign in required.'});
    return;
  }
  const filename = path.basename(String(req.params.filename || ''));
  if (!/^[A-Z0-9-]+_[a-f0-9]{20}\.(png|jpg|webp)$/i.test(filename)) {
    res.status(400).json({error: 'Invalid media identifier.'});
    return;
  }
  const threadClientId = filename.split('_')[0];
  if (!canAccessThread(session, threadClientId)) {
    res.status(403).json({error: 'Access denied.'});
    return;
  }
  const filePath = path.resolve(UPLOADS_DIR, filename);
  if (!filePath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(filePath)) {
    res.status(404).json({error: 'Image not found.'});
    return;
  }
  const ext = path.extname(filename).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  res.setHeader('Content-Type', mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=86400');
  fs.createReadStream(filePath).pipe(res);
});

app.post('/api/chat/threads/:clientId/messages', (req: Request, res: Response) => {
  const session = resolveSession(req);
  if (!session) {
    res.status(401).json({error: 'Sign in required.'});
    return;
  }
  const clientId = String(req.params.clientId || '');
  if (!canAccessThread(session, clientId)) {
    res.status(403).json({error: 'Access denied to this conversation.'});
    return;
  }
  const typeRaw = String(req.body?.type || 'text');
  const type = typeRaw === 'image' || typeRaw === 'stock' ? typeRaw : 'text';
  const text = String(req.body?.text || '').trim().slice(0, 1500);

  let senderId = 'DESK';
  let senderName = 'Brahmastra Desk';
  if (session.role === 'client') {
    const c = store.clients.find((x) => x.id === session.clientId);
    if (!c) {
      res.status(403).json({error: 'Client account not found.'});
      return;
    }
    senderId = c.id;
    senderName = c.name;
  } else if (session.role === 'employee') {
    const emp = store.employees.find((x) => x.id === session.employeeId);
    if (!emp) {
      res.status(403).json({error: 'Employee account not found.'});
      return;
    }
    senderId = emp.id;
    senderName = emp.name;
  }

  let imageUrl: string | undefined;
  let stockCard: StoredStockCard | undefined;

  if (type === 'image') {
    const rawUrl = String(req.body?.imageUrl || '');
    if (!/^\/api\/chat\/media\/[A-Z0-9-]+_[a-f0-9]{20}\.(png|jpg|webp)$/i.test(rawUrl)) {
      res.status(400).json({error: 'Invalid uploaded image reference.'});
      return;
    }
    imageUrl = rawUrl;
  } else if (type === 'stock') {
    const sc = req.body?.stockCard || {};
    const symbol = String(sc.symbol || '').trim().toUpperCase().slice(0, 32);
    const price = String(sc.price || '').trim().slice(0, 28);
    if (!symbol || !price) {
      res.status(400).json({error: 'Stock symbol and price are required.'});
      return;
    }
    const actRaw = String(sc.action || '').toUpperCase();
    stockCard = {
      symbol,
      exchange: String(sc.exchange || 'NSE').slice(0, 12),
      price,
      changePct: sc.changePct ? String(sc.changePct).slice(0, 24) : undefined,
      action: actRaw === 'BUY' || actRaw === 'SELL' || actRaw === 'WATCH' ? actRaw : undefined,
      target: sc.target ? String(sc.target).slice(0, 24) : undefined,
      stopLoss: sc.stopLoss ? String(sc.stopLoss).slice(0, 24) : undefined,
      note: sc.note ? String(sc.note).slice(0, 240) : undefined,
    };
  } else if (!text) {
    res.status(400).json({error: 'Message cannot be empty.'});
    return;
  }

  const msg: StoredChatMessage = {
    id: `chat_${crypto.randomBytes(6).toString('hex')}`,
    threadClientId: clientId,
    senderRole: session.role,
    senderId,
    senderName,
    type,
    text,
    imageUrl,
    stockCard,
    createdAt: new Date().toISOString(),
  };

  store.chatMessages.push(msg);
  saveStore();
  emitChatEvent('chat:message', clientId, msg);

  res.status(201).json({
    message: session.role === 'client' ? sanitizeChatMessageForClient(msg) : msg,
  });
});

app.delete('/api/chat/messages/:id', (req: Request, res: Response) => {
  const session = resolveSession(req);
  if (!session || (session.role !== 'admin' && session.role !== 'employee')) {
    res.status(403).json({error: 'Only staff can delete messages.'});
    return;
  }
  const idx = store.chatMessages.findIndex((m) => m.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({error: 'Message not found.'});
    return;
  }
  const msg = store.chatMessages[idx];
  if (session.role === 'employee' && msg.senderId !== session.employeeId) {
    res.status(403).json({error: 'Employees can only delete their own messages.'});
    return;
  }
  store.chatMessages.splice(idx, 1);
  saveStore();
  emitChatEvent('chat:delete', msg.threadClientId, {id: msg.id, threadClientId: msg.threadClientId});
  res.json({ok: true});
});

// --------------- Demo / Paid Plans & Payment QR Routes ---------------

app.get('/api/payment/info', (_req: Request, res: Response) => {
  const cfg = store.paymentConfig || createDefaultPaymentConfig();
  res.json({
    upiId: cfg.upiId,
    payeeName: cfg.payeeName,
    monthlyAmount: cfg.monthlyAmount,
    planLabel: cfg.planLabel,
    qrImageUrl: cfg.qrImageUrl,
    note: cfg.note,
    updatedAt: cfg.updatedAt,
  });
});

app.get('/api/payment/qr/:filename', (req: Request, res: Response) => {
  const filename = String(req.params.filename || '');
  if (!/^qr_[a-f0-9]{20}\.(png|jpg|webp)$/i.test(filename)) {
    res.status(400).json({error: 'Invalid QR filename.'});
    return;
  }
  const uploadsRoot = path.resolve(UPLOADS_DIR);
  const fullPath = path.resolve(uploadsRoot, filename);
  if (!fullPath.startsWith(uploadsRoot + path.sep) || !fs.existsSync(fullPath)) {
    res.status(404).json({error: 'QR code not found.'});
    return;
  }
  const ext = path.extname(fullPath).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  res.setHeader('Content-Type', mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(fullPath);
});

app.post('/api/payment/submit', (req: Request, res: Response) => {
  const session = resolveSession(req);
  if (!session || session.role !== 'client' || !session.clientId) {
    res.status(401).json({error: 'Client sign-in required.'});
    return;
  }
  const client = store.clients.find((c) => c.id === session.clientId);
  if (!client || !client.active) {
    res.status(403).json({error: 'Account inactive.'});
    return;
  }
  const utr = String(req.body?.utr || '').trim().slice(0, 64);
  client.paymentStatus = 'pending';
  client.paymentRef = utr || 'Paid via QR (UTR pending)';
  client.paymentSubmittedAt = new Date().toISOString();
  saveStore();
  emitPaymentPendingToDesk(client);
  res.json({
    ok: true,
    client: serializeClientProfile(client),
  });
});

app.put('/api/desk/payment-config', requireAdmin, (req: Request, res: Response) => {
  const cfg = store.paymentConfig || createDefaultPaymentConfig();
  if (typeof req.body?.upiId === 'string') {
    cfg.upiId = req.body.upiId.trim().slice(0, 120);
  }
  if (typeof req.body?.payeeName === 'string') {
    cfg.payeeName = req.body.payeeName.trim().slice(0, 80) || 'BRAHMASTRA Desk';
  }
  if (req.body?.monthlyAmount !== undefined) {
    const amt = Number(req.body.monthlyAmount);
    if (!Number.isFinite(amt) || amt < 1 || amt > 1000000) {
      res.status(400).json({error: 'Enter a valid monthly amount between ₹1 and ₹10,00,000.'});
      return;
    }
    cfg.monthlyAmount = Math.round(amt);
  }
  if (typeof req.body?.planLabel === 'string') {
    cfg.planLabel = req.body.planLabel.trim().slice(0, 80) || 'Monthly Paid Plan (30 Days)';
  }
  if (typeof req.body?.note === 'string') {
    cfg.note = req.body.note.trim().slice(0, 320);
  }
  if (req.body?.clearQr === true) {
    cfg.qrImageUrl = '';
  }
  cfg.updatedAt = new Date().toISOString();
  store.paymentConfig = cfg;
  saveStore();
  res.json({paymentConfig: cfg});
});

app.post('/api/desk/payment-qr', requireAdmin, (req: Request, res: Response) => {
  const dataUrl = String(req.body?.dataUrl || '');
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    res.status(400).json({error: 'Only PNG, JPG, or WEBP QR code images are supported.'});
    return;
  }
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length === 0 || buf.length > MAX_UPLOAD_BYTES) {
    res.status(400).json({error: 'QR image must be under 4 MB.'});
    return;
  }
  const detected = detectImageExtension(buf);
  if (!detected) {
    res.status(400).json({error: 'Invalid image file contents.'});
    return;
  }
  const safeName = `qr_${crypto.randomBytes(10).toString('hex')}.${detected.ext}`;
  const uploadsRoot = path.resolve(UPLOADS_DIR);
  fs.mkdirSync(uploadsRoot, {recursive: true});
  const target = path.resolve(uploadsRoot, safeName);
  if (!target.startsWith(uploadsRoot + path.sep)) {
    res.status(400).json({error: 'Invalid upload destination.'});
    return;
  }
  fs.writeFileSync(target, buf);
  const cfg = store.paymentConfig || createDefaultPaymentConfig();
  cfg.qrImageUrl = `/api/payment/qr/${safeName}`;
  cfg.updatedAt = new Date().toISOString();
  store.paymentConfig = cfg;
  saveStore();
  res.status(201).json({paymentConfig: cfg});
});

// --------------- Vite Dev / Static Prod ---------------

async function start(): Promise<void> {
  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({error: 'API route not found.'});
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BRAHMASTRA server running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
