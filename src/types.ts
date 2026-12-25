export type TabId = 'market' | 'scans' | 'calls' | 'ai' | 'watch' | 'mf' | 'menu';

export type CallSegment = 'Intraday' | 'F&O' | 'Cash' | 'Positional';
export type CallAction = 'BUY' | 'SELL';
export type CallStatus = 'Active' | 'Target Hit' | 'SL Hit' | 'Closed';

export interface CallBlock {
  id: string;
  name: string;
  description: string;
  order: number;
}

export type ClientPlan = 'demo' | 'paid';
export type PaymentStatus = 'none' | 'pending' | 'verified';

export interface PaymentConfig {
  upiId: string;
  payeeName: string;
  monthlyAmount: number;
  planLabel: string;
  qrImageUrl: string;
  note: string;
  updatedAt: string;
}

export interface ClientProfile {
  id: string;
  name: string;
  mobile: string;
  email: string;
  plan?: ClientPlan;
  planExpiresAt?: string | null;
  isExpired?: boolean;
  daysLeft?: number;
  paymentStatus?: PaymentStatus;
  paymentRef?: string;
}

export interface AdminClientRecord extends ClientProfile {
  active: boolean;
  assignedEmployeeId?: string | null;
  paymentSubmittedAt?: string | null;
  createdAt: string;
  lastSeenAt: string | null;
  online: boolean;
}

export interface EmployeeProfile {
  id: string;
  name: string;
  mobile: string;
  email: string;
}

export interface AdminEmployeeRecord extends EmployeeProfile {
  active: boolean;
  createdAt: string;
  lastSeenAt: string | null;
  online: boolean;
  assignedCount: number;
}

export interface FeedItemBase {
  id: string;
  kind: 'call' | 'message';
  blockId: string;
  broadcastAll: boolean;
  sender: string;
  tag?: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface TradeCallItem extends FeedItemBase {
  kind: 'call';
  symbol: string;
  segment: CallSegment;
  action: CallAction;
  advisorName: string;
  entryPrice: number;
  targetPrice: number;
  stopLoss: number;
  status: CallStatus;
  returnPct: number | null;
}

export interface BroadcastMessageItem extends FeedItemBase {
  kind: 'message';
  title: string;
}

export type FeedItem = TradeCallItem | BroadcastMessageItem;

export type AdminFeedItem = FeedItem & {
  deliveredClientIds: string[];
  targetClientCount: number;
};

export interface FeedSummary {
  totalCalls: number;
  activeCalls: number;
  targetHitCount: number;
  slHitCount: number;
  closedCount: number;
  accuracyPct: number;
}

export interface SessionState {
  authenticated: boolean;
  role: 'guest' | 'client' | 'employee' | 'admin';
  client?: ClientProfile;
  employee?: EmployeeProfile;
  deactivated?: boolean;
  message?: string;
}

export interface StockItem {
  symbol: string;
  name: string;
  exchange: 'NSE' | 'BSE';
  sector: string;
  price: number;
  change: number;
  changePct: number;
  volume: string;
  deliveryPct: number;
  marketCapCr: number;
  pe: number;
  roe: number;
  rsi: number;
  high52w: number;
  low52w: number;
  spark: number[];
  summary: string;
}

export interface IndexItem {
  symbol: string;
  name: string;
  value: number;
  change: number;
  changePct: number;
  range: string;
  spark: number[];
}

export interface MutualFundItem {
  id: string;
  name: string;
  category: 'Large Cap' | 'Flexi Cap' | 'Mid Cap' | 'Small Cap' | 'Index' | 'Hybrid';
  amc: string;
  nav: number;
  return1Y: number;
  return3Y: number;
  return5Y: number;
  expenseRatio: number;
  aumCr: number;
  risk: 'Moderate' | 'Moderately High' | 'High' | 'Very High';
  minSip: number;
}

export interface SourceCitation {
  url: string;
  title?: string;
}

export interface LiveFiiDiiResult {
  sessionDate: string;
  fiiCashCr: string;
  diiCashCr: string;
  fiiBuyCr: string;
  fiiSellCr: string;
  diiBuyCr: string;
  diiSellCr: string;
  summary: string;
  updatedAt: string;
  sources: SourceCitation[];
}

export interface LiveQuoteResult {
  query: string;
  symbol: string;
  companyName: string;
  exchange: string;
  price: string;
  change: string;
  isPositive: boolean;
  dayRange: string;
  week52Range: string;
  marketCap: string;
  peRatio: string;
  asOf: string;
  note: string;
  updatedAt: string;
  sources: SourceCitation[];
}

export interface LiveTvCallEntry {
  channel: string;
  symbol: string;
  action: 'BUY' | 'SELL' | 'WATCH';
  target: string;
  stopLoss: string;
  analyst: string;
  timeframe: string;
  note: string;
  published: string;
}

export interface LiveTvCallsResult {
  channel: 'all' | 'zee' | 'cnbc';
  headline: string;
  items: LiveTvCallEntry[];
  rawSummary?: string;
  updatedAt: string;
  sources: SourceCitation[];
}

export interface ChatStockCard {
  symbol: string;
  exchange?: string;
  price: string;
  changePct?: string;
  action?: 'BUY' | 'SELL' | 'WATCH';
  target?: string;
  stopLoss?: string;
  note?: string;
}

export interface ChatThread {
  clientId: string;
  clientName: string;
  clientOnline: boolean;
  advisorName: string;
  lastMessageAt: string;
  lastPreview: string;
  messageCount: number;
  clientMobile?: string;
  assignedEmployeeId?: string | null;
}

export interface ChatMessage {
  id: string;
  threadClientId: string;
  senderRole: 'client' | 'employee' | 'admin' | 'desk';
  senderId?: string;
  senderName: string;
  type: 'text' | 'image' | 'stock';
  text: string;
  imageUrl?: string;
  stockCard?: ChatStockCard;
  createdAt: string;
}


