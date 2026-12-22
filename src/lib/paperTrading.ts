import {
  type AiBrainRequestPayload,
  type AiBrainResponse,
  roundToNseTick,
} from './aiTradeBrain';
import {
  computeCalibratedStrikeDiversion,
  getCalibratedOffset927,
  getCalibratedOffsetFromPayload,
  INDEX_CONFIG,
  type Anchor924Data,
  type FinalTradeDeskSetup,
  type IndexSymbol,
  type OptionChainPayload,
} from './ltpEngine';

export type PaperTierRule = 'RISKY_TREND' | 'SAFE' | 'ULTRA_SAFE';
export type PaperZoneSide = 'SUPPORT' | 'RESISTANCE';
export type PaperPositionStatus = 'OPEN' | 'TARGET_HIT' | 'SL_HIT' | 'CLOSED';
export type LimitOrderSide = 'SELL' | 'BUY_TO_CLOSE';
export type LimitOrderStatus =
  | 'PENDING_LIMIT'
  | 'FILLED'
  | 'DELETED_REPLACED'
  | 'CANCELLED_INVALID';

export interface PaperOrderLeg {
  id: string;
  label: string;
  lots: number;
  qty: number;
  sellLtp: number;
  limitPrice: number;
  orderType: 'LIMIT';
  spotAtFill: number;
  filledAt: string;
}

export interface PaperLimitOrder {
  id: string;
  ruleKey: string;
  positionId?: string;
  symbol: IndexSymbol;
  expiryDate: string;
  scenarioNumber: number;
  zoneSide: PaperZoneSide;
  optionSide: 'CE' | 'PE';
  otmStrike: number;
  transactionType: LimitOrderSide;
  orderType: 'LIMIT'; // Strictly LIMIT ONLY — Market orders are never allowed
  lots: number;
  lotSize: number;
  qty: number;
  limitPrice: number;
  liveOptionLtp: number;
  targetOptionLtp: number;
  stopLossOptionLtp: number;
  targetSpot: number;
  stopLossSpot: number;
  safeSpotForSl: number;
  ruleType: PaperTierRule;
  tierLabel: string;
  isAddOnToExistingRisky: boolean;
  exitKind?: 'TARGET_PROFIT' | 'STOP_LOSS' | 'AI_BRAIN_EXIT' | 'MANUAL_LIMIT';
  status: LimitOrderStatus;
  retryCount: number;
  replacedFromOrderId?: string;
  errorCode?: string;
  failureCause?: string;
  aiResolutionNote?: string;
  entryReason?: string;
  coa1Condition?: string;
  coa2Condition?: string;
  coaAlignmentStatus?: string;
  newsCondition?: string;
  historyContext?: string;
  createdAtMs: number;
  createdAtIst: string;
  updatedAtMs: number;
  updatedAtIst: string;
}

export interface AiBrainLogEntry {
  id: string;
  timeIst: string;
  timestampMs: number;
  source: 'AI_GEMINI' | 'AUTO_WATCHDOG';
  category: 'ORDER_RECOVERY' | 'OPEN_TRADE_MGMT' | 'LIMIT_ENTRY' | 'LIMIT_EXIT' | 'SUPERVISION';
  title: string;
  detail: string;
  errorSolved?: string;
}

export interface PaperPosition {
  id: string;
  symbol: IndexSymbol;
  expiryDate: string;
  scenarioNumber: number;
  zoneSide: PaperZoneSide;
  optionSide: 'CE' | 'PE'; // PE sold on Support (Bullish), CE sold on Resistance (Bearish)
  otmStrike: number;
  entryRule: PaperTierRule;
  entryOrderType: 'LIMIT';
  exitOrderType: 'LIMIT';
  totalLots: number;
  lotSize: number;
  totalQty: number;
  avgSellLtp: number;
  currentLtp: number;
  targetOptionLtp: number; // Option-specific Profit Target LTP (buy-back price)
  stopLossOptionLtp: number; // Option-specific Stop-Loss LTP cap
  spotAtEntry: number;
  safeReferenceSpot: number | null;
  stopLossSpot: number;
  trailingSlSpot: number | null;
  targetSpot: number;
  stopLossPoints: number;
  riskRewardLabel: '1:1';
  hasSafeAddOn: boolean;
  status: PaperPositionStatus;
  unrealizedPnl: number;
  realizedPnl: number;
  openedAt: string;
  openedTimestampMs: number;
  openedDateKey: string; // YYYY-MM-DD (IST)
  openedDayName: string; // Mon, Tue, Wed...
  openedMonthKey: string; // YYYY-MM
  openedMonthLabel: string; // Dec 2026
  closedAt?: string;
  closeReason?: string;
  spotAtExit?: number;
  exitLtp?: number;
  aiLastManagedNote?: string;
  entryReason?: string;
  coa1Condition?: string;
  coa2Condition?: string;
  coaAlignmentStatus?: string;
  newsCondition?: string;
  historyContext?: string;
  legs: PaperOrderLeg[];
}

export interface CustomSpotAutoTrigger {
  id: string;
  symbol: IndexSymbol;
  expiryDate: string;
  triggerSpot: number;
  condition: 'LTE' | 'GTE';
  zoneSide: PaperZoneSide;
  optionSide: 'CE' | 'PE';
  lots: 1 | 2;
  stopLossPoints: number;
  touchTolerancePts?: number;
  status: 'ARMED' | 'EXECUTED';
  createdAtIst: string;
  executedAtIst?: string;
  executedContract?: string;
  executedSpot?: number;
  executedLtp?: number;
}

export interface PaperBookState {
  autoExecute: boolean;
  stopLossPoints: number; // Default 50 points (Nifty 50 point SL rule)
  positions: PaperPosition[];
  pendingOrders: PaperLimitOrder[];
  orderHistory: PaperLimitOrder[];
  brainLogs: AiBrainLogEntry[];
  lastAiReview: AiBrainResponse | null;
  triggeredKeys: string[];
  customSpotTriggers: CustomSpotAutoTrigger[];
  lastUpdatedIst: string | null;
}

export interface PaperTradeSetupCandidate {
  id: string;
  ruleKey: string;
  zoneSide: PaperZoneSide;
  tierLabel: string;
  ruleType: PaperTierRule;
  eligible: boolean;
  blockedReason?: string;
  optionSide: 'CE' | 'PE';
  otmStrike: number;
  otmLtp: number;
  recommendedLimitPrice: number;
  targetOptionLtp: number;
  stopLossOptionLtp: number;
  lots: number;
  lotSize: number;
  triggerSpot: number;
  safeSpotForSl: number;
  stopLossSpot: number;
  targetSpot: number;
  distancePts: number;
  isAtZone: boolean;
  isAddOnToExistingRisky: boolean;
  ruleSummary: string;
}

export const PAPER_STORAGE_KEY = 'ltp_chain_paper_book_v1';

export const DEFAULT_PAPER_BOOK_STATE: PaperBookState = {
  autoExecute: true,
  stopLossPoints: 50,
  positions: [],
  pendingOrders: [],
  orderHistory: [],
  brainLogs: [],
  lastAiReview: null,
  triggeredKeys: [],
  customSpotTriggers: [],
  lastUpdatedIst: null,
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// Strict NSE Paper Trading market-hour window (IST, Mon–Fri)
export const TRADE_WINDOW_START_MIN = 9 * 60 + 25; // 09:25 AM IST
export const TRADE_WINDOW_END_MIN = 15 * 60; // 03:00 PM IST
export const AUTO_SQUARE_OFF_MIN = 15 * 60 + 10; // 03:10 PM IST

function getIstMeta(date = new Date()): {
  dateKey: string;
  dayName: string;
  isWeekday: boolean;
  minutesOfDay: number;
  monthKey: string;
  monthLabel: string;
  timeLabel: string;
  timestampMs: number;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';

  const dayName = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
  }).format(date);

  const monthLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    month: 'short',
    year: 'numeric',
  }).format(date);

  const hmParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const hh = Number(hmParts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
  const mm = Number(hmParts.find((p) => p.type === 'minute')?.value ?? '0');
  const ss = hmParts.find((p) => p.type === 'second')?.value ?? '00';
  const minutesOfDay = hh * 60 + mm;
  const timeLabel = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${ss} IST`;
  const isWeekday = dayName !== 'Sat' && dayName !== 'Sun';

  return {
    dateKey: `${y}-${m}-${d}`,
    dayName,
    isWeekday,
    minutesOfDay,
    monthKey: `${y}-${m}`,
    monthLabel,
    timeLabel,
    timestampMs: date.getTime(),
  };
}

export function getTradeWindowStatusIst(date = new Date()): {
  isWeekday: boolean;
  minutesOfDay: number;
  timeLabel: string;
  canExecuteNewTrade: boolean;
  shouldAutoSquareOff: boolean;
} {
  const meta = getIstMeta(date);
  return {
    isWeekday: meta.isWeekday,
    minutesOfDay: meta.minutesOfDay,
    timeLabel: meta.timeLabel,
    canExecuteNewTrade:
      meta.isWeekday &&
      meta.minutesOfDay >= TRADE_WINDOW_START_MIN &&
      meta.minutesOfDay <= TRADE_WINDOW_END_MIN,
    shouldAutoSquareOff: meta.isWeekday && meta.minutesOfDay >= AUTO_SQUARE_OFF_MIN,
  };
}

/**
 * Computes realistic Option Premium Target & Option Stop-Loss for an OTM Option Sell
 * aligned with 1:1 Spot Risk/Reward and Nifty 50-pt SL dynamics.
 */
export function computeOptionTargetAndSl(
  sellOptionLtp: number,
  riskSpotPts: number,
  _symbol: IndexSymbol
): { targetOptionLtp: number; stopLossOptionLtp: number } {
  const safeLtp = Math.max(2, sellOptionLtp);
  // Typical OTM delta ~0.28..0.35; 50 pts on Nifty -> ~16-22 option pts equivalent
  const estDelta = 0.33;
  const expectedMovePts = Math.max(8, riskSpotPts * estDelta);
  const rawTarget = Math.max(safeLtp * 0.42, safeLtp - expectedMovePts);
  const rawSl = safeLtp + expectedMovePts;
  return {
    targetOptionLtp: roundToNseTick(Math.min(safeLtp - 1, rawTarget)),
    stopLossOptionLtp: roundToNseTick(rawSl),
  };
}

export function getPositionDateMeta(pos: PaperPosition): {
  dateKey: string;
  dayName: string;
  monthKey: string;
  monthLabel: string;
} {
  if (pos.openedDateKey && pos.openedDayName && pos.openedMonthKey && pos.openedMonthLabel) {
    return {
      dateKey: pos.openedDateKey,
      dayName: pos.openedDayName,
      monthKey: pos.openedMonthKey,
      monthLabel: pos.openedMonthLabel,
    };
  }
  const match = pos.id.match(/paper_(\d+)/);
  const ms = pos.openedTimestampMs || (match ? Number(match[1]) : Date.now());
  const meta = getIstMeta(new Date(Number.isFinite(ms) ? ms : Date.now()));
  return {
    dateKey: meta.dateKey,
    dayName: meta.dayName,
    monthKey: meta.monthKey,
    monthLabel: meta.monthLabel,
  };
}

function normalizeLoadedPosition(raw: Partial<PaperPosition>): PaperPosition {
  const symbol = (raw.symbol as IndexSymbol) || 'NIFTY';
  const slPts =
    typeof raw.stopLossPoints === 'number' && raw.stopLossPoints >= 10 ? raw.stopLossPoints : 50;
  const spotAtEntry = Number(raw.spotAtEntry) || 0;
  const optionSide: 'CE' | 'PE' = raw.optionSide === 'CE' ? 'CE' : 'PE';
  const stopLossSpot =
    typeof raw.stopLossSpot === 'number'
      ? raw.stopLossSpot
      : round2(optionSide === 'PE' ? spotAtEntry - slPts : spotAtEntry + slPts);
  const riskPts = Math.max(slPts, Math.abs(spotAtEntry - stopLossSpot));
  const targetSpot =
    typeof raw.targetSpot === 'number' && Number.isFinite(raw.targetSpot)
      ? raw.targetSpot
      : round2(optionSide === 'PE' ? spotAtEntry + riskPts : spotAtEntry - riskPts);

  const avgSellLtp = Number(raw.avgSellLtp) || 0;
  const optDerived = computeOptionTargetAndSl(avgSellLtp, riskPts, symbol);
  const targetOptionLtp =
    typeof raw.targetOptionLtp === 'number' && raw.targetOptionLtp > 0
      ? raw.targetOptionLtp
      : optDerived.targetOptionLtp;
  const stopLossOptionLtp =
    typeof raw.stopLossOptionLtp === 'number' && raw.stopLossOptionLtp > 0
      ? raw.stopLossOptionLtp
      : optDerived.stopLossOptionLtp;

  const rawRule = String(raw.entryRule || 'SAFE');
  const entryRule: PaperTierRule =
    rawRule === 'RISKY_SCEN1' || rawRule === 'RISKY_TREND'
      ? 'RISKY_TREND'
      : rawRule === 'ULTRA_SAFE'
        ? 'ULTRA_SAFE'
        : 'SAFE';

  const idMatch = String(raw.id || '').match(/paper_(\d+)/);
  const ts =
    typeof raw.openedTimestampMs === 'number' && raw.openedTimestampMs > 0
      ? raw.openedTimestampMs
      : idMatch
        ? Number(idMatch[1])
        : Date.now();
  const meta = getIstMeta(new Date(Number.isFinite(ts) ? ts : Date.now()));

  return {
    id: String(raw.id || `paper_${ts}`),
    symbol,
    expiryDate: String(raw.expiryDate || ''),
    scenarioNumber: Number(raw.scenarioNumber) || 1,
    zoneSide: raw.zoneSide === 'RESISTANCE' ? 'RESISTANCE' : 'SUPPORT',
    optionSide,
    otmStrike: Number(raw.otmStrike) || 0,
    entryRule,
    entryOrderType: 'LIMIT',
    exitOrderType: 'LIMIT',
    totalLots: Number(raw.totalLots) || 1,
    lotSize: Number(raw.lotSize) || 65,
    totalQty: Number(raw.totalQty) || 65,
    avgSellLtp,
    currentLtp: Number(raw.currentLtp) || avgSellLtp,
    targetOptionLtp,
    stopLossOptionLtp,
    spotAtEntry,
    safeReferenceSpot: typeof raw.safeReferenceSpot === 'number' ? raw.safeReferenceSpot : null,
    stopLossSpot,
    trailingSlSpot: typeof raw.trailingSlSpot === 'number' ? raw.trailingSlSpot : null,
    targetSpot,
    stopLossPoints: slPts,
    riskRewardLabel: '1:1',
    hasSafeAddOn: Boolean(raw.hasSafeAddOn),
    status: (raw.status as PaperPositionStatus) || 'OPEN',
    unrealizedPnl: Number(raw.unrealizedPnl) || 0,
    realizedPnl: Number(raw.realizedPnl) || 0,
    openedAt: String(raw.openedAt || meta.timeLabel),
    openedTimestampMs: ts,
    openedDateKey: String(raw.openedDateKey || meta.dateKey),
    openedDayName: String(raw.openedDayName || meta.dayName),
    openedMonthKey: String(raw.openedMonthKey || meta.monthKey),
    openedMonthLabel: String(raw.openedMonthLabel || meta.monthLabel),
    closedAt: raw.closedAt,
    closeReason: raw.closeReason,
    spotAtExit: typeof raw.spotAtExit === 'number' ? raw.spotAtExit : undefined,
    exitLtp: typeof raw.exitLtp === 'number' ? raw.exitLtp : undefined,
    aiLastManagedNote: raw.aiLastManagedNote,
    legs: Array.isArray(raw.legs)
      ? raw.legs.map((l) => ({
          ...l,
          limitPrice: Number((l as Partial<PaperOrderLeg>).limitPrice) || Number(l.sellLtp) || 0,
          orderType: 'LIMIT' as const,
        }))
      : [],
  };
}

export function normalizePaperBookState(
  parsed: Partial<PaperBookState> | null | undefined
): PaperBookState {
  if (!parsed || typeof parsed !== 'object') return DEFAULT_PAPER_BOOK_STATE;
  return {
    autoExecute: true,
    stopLossPoints:
      typeof parsed.stopLossPoints === 'number' && parsed.stopLossPoints >= 10
        ? parsed.stopLossPoints
        : 50,
    positions: Array.isArray(parsed.positions)
      ? parsed.positions.map((p) => normalizeLoadedPosition(p))
      : [],
    pendingOrders: Array.isArray(parsed.pendingOrders) ? parsed.pendingOrders : [],
    orderHistory: Array.isArray(parsed.orderHistory) ? parsed.orderHistory.slice(0, 120) : [],
    brainLogs: Array.isArray(parsed.brainLogs) ? parsed.brainLogs.slice(0, 120) : [],
    lastAiReview: parsed.lastAiReview ?? null,
    triggeredKeys: Array.isArray(parsed.triggeredKeys) ? parsed.triggeredKeys : [],
    customSpotTriggers: Array.isArray(parsed.customSpotTriggers)
      ? parsed.customSpotTriggers.slice(0, 40)
      : [],
    lastUpdatedIst: typeof parsed.lastUpdatedIst === 'string' ? parsed.lastUpdatedIst : null,
  };
}

export function loadPaperBookState(): PaperBookState {
  if (typeof window === 'undefined') return DEFAULT_PAPER_BOOK_STATE;
  try {
    const raw = window.localStorage.getItem(PAPER_STORAGE_KEY);
    if (!raw) return DEFAULT_PAPER_BOOK_STATE;
    const parsed = JSON.parse(raw) as Partial<PaperBookState>;
    return normalizePaperBookState(parsed);
  } catch {
    return DEFAULT_PAPER_BOOK_STATE;
  }
}

export function addCustomSpotTrigger(
  book: PaperBookState,
  input: {
    symbol: IndexSymbol;
    expiryDate: string;
    triggerSpot: number;
    condition: 'LTE' | 'GTE';
    zoneSide: PaperZoneSide;
    lots: 1 | 2;
    stopLossPoints?: number;
    touchTolerancePts?: number;
  }
): { nextBook: PaperBookState; message: string } {
  const nowMeta = getIstMeta();
  const optionSide: 'CE' | 'PE' = input.zoneSide === 'SUPPORT' ? 'PE' : 'CE';
  const slPts = Math.max(10, Math.round(input.stopLossPoints ?? book.stopLossPoints ?? 50));
  const touchTolerancePts = Math.max(2, Math.min(30, Math.round(input.touchTolerancePts ?? 8)));
  const triggerSpot = round2(input.triggerSpot);

  const item: CustomSpotAutoTrigger = {
    id: `spot_trig_${nowMeta.timestampMs}_${Math.random().toString(36).slice(2, 6)}`,
    symbol: input.symbol,
    expiryDate: input.expiryDate,
    triggerSpot,
    condition: input.condition,
    zoneSide: input.zoneSide,
    optionSide,
    lots: input.lots,
    stopLossPoints: slPts,
    touchTolerancePts,
    status: 'ARMED',
    createdAtIst: nowMeta.timeLabel,
  };

  return {
    nextBook: {
      ...book,
      customSpotTriggers: [item, ...book.customSpotTriggers].slice(0, 40),
      brainLogs: pushBrainLog(book.brainLogs, {
        source: 'AUTO_WATCHDOG',
        category: 'LIMIT_ENTRY',
        title: `Armed Spot Auto-Trade: ${input.symbol} @ ${triggerSpot.toFixed(1)}`,
        detail: `Will auto-sell ${input.lots}L OTM ${optionSide} via LIMIT when Spot hits ${triggerSpot.toFixed(1)} (±${touchTolerancePts}p or cross · ${slPts}p SL).`,
      }),
      lastUpdatedIst: nowMeta.timeLabel,
    },
    message: `Auto-Trade armed: ${input.lots}L OTM ${optionSide} when ${input.symbol} Spot reaches ${triggerSpot.toFixed(1)}`,
  };
}

export function reArmRuleTrigger(
  book: PaperBookState,
  ruleKey: string
): PaperBookState {
  return {
    ...book,
    triggeredKeys: book.triggeredKeys.filter((k) => k !== ruleKey),
  };
}

export function removeCustomSpotTrigger(
  book: PaperBookState,
  triggerId: string
): PaperBookState {
  return {
    ...book,
    customSpotTriggers: book.customSpotTriggers.filter((t) => t.id !== triggerId),
  };
}

let lastSavedPaperJson = '';

export function savePaperBookState(state: PaperBookState): void {
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(state);
    if (serialized === lastSavedPaperJson) return;
    lastSavedPaperJson = serialized;
    window.localStorage.setItem(PAPER_STORAGE_KEY, serialized);
  } catch {
    // Ignore storage quota errors
  }
}

function resolveOtmStrikeAndLtp(
  livePayload: OptionChainPayload,
  targetStrike: number,
  side: 'CE' | 'PE'
): { strike: number; ltp: number } {
  const sorted = [...livePayload.strikes].sort((a, b) => a.strike - b.strike);
  if (sorted.length === 0) {
    return { strike: targetStrike, ltp: 0 };
  }
  const exact = sorted.find((r) => r.strike === targetStrike);
  if (exact) {
    return { strike: exact.strike, ltp: side === 'CE' ? exact.ceLtp : exact.peLtp };
  }
  let closest = sorted[0];
  let bestDiff = Math.abs(closest.strike - targetStrike);
  for (const row of sorted) {
    const d = Math.abs(row.strike - targetStrike);
    if (d < bestDiff) {
      closest = row;
      bestDiff = d;
    }
  }
  return { strike: closest.strike, ltp: side === 'CE' ? closest.ceLtp : closest.peLtp };
}

function get924LevelForStrike(
  strikeK: number,
  side: 'EOS' | 'EOR',
  step: number,
  livePayload: OptionChainPayload,
  anchor924Data: Anchor924Data | null,
  manualEsrValue: number | null = null
): number {
  if (manualEsrValue !== null && Number.isFinite(manualEsrValue)) {
    const calibrated = computeCalibratedStrikeDiversion(strikeK, step, round2(manualEsrValue));
    return side === 'EOS' ? calibrated.peDiversion : calibrated.ceDiversion;
  }
  const activeCal = getCalibratedOffset927(anchor924Data, step) ?? getCalibratedOffsetFromPayload(livePayload, step);
  if (activeCal) {
    const calibrated = computeCalibratedStrikeDiversion(strikeK, step, activeCal.offsetPts927);
    return side === 'EOS' ? calibrated.peDiversion : calibrated.ceDiversion;
  }
  return round2(side === 'EOS' ? strikeK - step * 0.45 : strikeK + step * 0.45);
}

function pushBrainLog(
  logs: AiBrainLogEntry[],
  entry: Omit<AiBrainLogEntry, 'id' | 'timeIst' | 'timestampMs'>
): AiBrainLogEntry[] {
  const meta = getIstMeta();
  const next: AiBrainLogEntry = {
    id: `brain_${meta.timestampMs}_${Math.random().toString(36).slice(2, 6)}`,
    timeIst: meta.timeLabel,
    timestampMs: meta.timestampMs,
    ...entry,
  };
  return [next, ...logs].slice(0, 100);
}

/**
 * Derives Trade Setups directly from Final Trade Desk rules with Option-level Target & SL + LIMIT pricing.
 */
export function buildPaperTradeCandidates(
  setup: FinalTradeDeskSetup,
  livePayload: OptionChainPayload,
  anchor924Data: Anchor924Data | null,
  book: PaperBookState,
  manualEsrValue: number | null = null
): PaperTradeSetupCandidate[] {
  const candidates: PaperTradeSetupCandidate[] = [];
  const step = setup.strikeStep;
  const lotSize = livePayload.lotSize ?? INDEX_CONFIG[setup.symbol].lotSize;
  const spot = livePayload.spotPrice;
  const scen = setup.scenarioNumber;
  const slPts = book.stopLossPoints;
  const todayStamp = getIstMeta().dateKey;

  const zoneTouchBand = Math.max(12, Math.min(18, spot * 0.0006));
  const riskyDisabledScenario = scen >= 2 && scen <= 5;

  const openRiskySupport = book.positions.find(
    (p) =>
      p.status === 'OPEN' &&
      p.symbol === setup.symbol &&
      p.expiryDate === livePayload.expiryDate &&
      p.zoneSide === 'SUPPORT' &&
      p.entryRule === 'RISKY_TREND' &&
      !p.hasSafeAddOn
  );
  const openRiskyResistance = book.positions.find(
    (p) =>
      p.status === 'OPEN' &&
      p.symbol === setup.symbol &&
      p.expiryDate === livePayload.expiryDate &&
      p.zoneSide === 'RESISTANCE' &&
      p.entryRule === 'RISKY_TREND' &&
      !p.hasSafeAddOn
  );

  const otmPutBelowSpot = Math.floor((spot - 1) / step) * step;
  const otmCallAboveSpot = Math.ceil((spot + 1) / step) * step;

  // ---- SUPPORT SIDE (Bullish Reversal -> SELL OTM PE via LIMIT) ----
  if (setup.supportPlan.allowed) {
    const supBase = setup.supportPlan.baseStrike;
    const existingOpenSup = book.positions.find(
      (p) => p.status === 'OPEN' && p.symbol === setup.symbol && p.zoneSide === 'SUPPORT'
    );
    const otmPeTarget = existingOpenSup
      ? existingOpenSup.otmStrike
      : Math.min(supBase - step, otmPutBelowSpot);
    const { strike: otmPeStrike, ltp: otmPeLtp } = resolveOtmStrikeAndLtp(livePayload, otmPeTarget, 'PE');
    const limitPe = roundToNseTick(otmPeLtp);

    const safeTier = setup.supportPlan.tiers.find(
      (t) => t.tier === 'Safe' || t.tier === 'Safe / Risky'
    );
    const ultraTier = setup.supportPlan.tiers.find((t) => t.tier === 'Ultra Safe');
    const riskyTier = setup.supportPlan.tiers.find((t) => t.tier === 'Risky');

    const safeSpot =
      safeTier?.triggerSpotPrice ??
      get924LevelForStrike(supBase, 'EOS', step, livePayload, anchor924Data, manualEsrValue);
    const ultraSpot =
      ultraTier?.triggerSpotPrice ??
      get924LevelForStrike(supBase - step, 'EOS', step, livePayload, anchor924Data, manualEsrValue);

    if (!riskyDisabledScenario && riskyTier) {
      const riskySpot = riskyTier.triggerSpotPrice;
      const safeSlSpot = round2(safeSpot - slPts);
      const riskyRiskPts = Math.max(slPts, round2(riskySpot - safeSlSpot));
      const riskyTargetSpot = round2(riskySpot + riskyRiskPts);
      const riskyOpt = computeOptionTargetAndSl(limitPe, riskyRiskPts, setup.symbol);
      const isAtRiskyZone =
        spot <= riskySpot + zoneTouchBand && spot > safeSpot + zoneTouchBand * 0.4;

      candidates.push({
        id: `SUP_S${scen}_RISKY_${otmPeStrike}`,
        ruleKey: `${todayStamp}|${setup.symbol}|${livePayload.expiryDate}|S${scen}|SUPPORT|RISKY`,
        zoneSide: 'SUPPORT',
        tierLabel: `Risky (Scenario ${scen})`,
        ruleType: 'RISKY_TREND',
        eligible: true,
        optionSide: 'PE',
        otmStrike: otmPeStrike,
        otmLtp: otmPeLtp,
        recommendedLimitPrice: limitPe,
        targetOptionLtp: riskyOpt.targetOptionLtp,
        stopLossOptionLtp: riskyOpt.stopLossOptionLtp,
        lots: 1,
        lotSize,
        triggerSpot: riskySpot,
        safeSpotForSl: safeSpot,
        stopLossSpot: safeSlSpot,
        targetSpot: riskyTargetSpot,
        distancePts: round2(Math.abs(spot - riskySpot)),
        isAtZone: isAtRiskyZone,
        isAddOnToExistingRisky: false,
        ruleSummary: `LIMIT Sell 1L OTM ${otmPeStrike} PE @ ₹${limitPe.toFixed(2)} · Opt Target ₹${riskyOpt.targetOptionLtp.toFixed(1)} · Spot 1:1 ${riskyTargetSpot.toFixed(1)} · SL ${safeSlSpot.toFixed(1)}.`,
      });

      const safeOpt = computeOptionTargetAndSl(limitPe, slPts, setup.symbol);
      const isAtSafeZone = spot <= safeSpot + zoneTouchBand && spot > safeSpot - slPts;
      candidates.push({
        id: `SUP_S${scen}_SAFE_${otmPeStrike}`,
        ruleKey: `${todayStamp}|${setup.symbol}|${livePayload.expiryDate}|S${scen}|SUPPORT|SAFE`,
        zoneSide: 'SUPPORT',
        tierLabel: openRiskySupport ? 'Safe Add-On (+1 Lot)' : 'Safe',
        ruleType: 'SAFE',
        eligible: true,
        optionSide: 'PE',
        otmStrike: otmPeStrike,
        otmLtp: otmPeLtp,
        recommendedLimitPrice: limitPe,
        targetOptionLtp: safeOpt.targetOptionLtp,
        stopLossOptionLtp: safeOpt.stopLossOptionLtp,
        lots: 1,
        lotSize,
        triggerSpot: safeSpot,
        safeSpotForSl: safeSpot,
        stopLossSpot: safeSlSpot,
        targetSpot: round2(safeSpot + slPts),
        distancePts: round2(Math.abs(spot - safeSpot)),
        isAtZone: isAtSafeZone,
        isAddOnToExistingRisky: Boolean(openRiskySupport),
        ruleSummary: openRiskySupport
          ? `Safe Add (+1L LIMIT @ ₹${limitPe.toFixed(2)}): Locks ${slPts}p Spot SL (${safeSlSpot.toFixed(1)}) & Opt Target ₹${safeOpt.targetOptionLtp.toFixed(1)}.`
          : `LIMIT Sell 1L OTM ${otmPeStrike} PE @ ₹${limitPe.toFixed(2)} · Opt Target ₹${safeOpt.targetOptionLtp.toFixed(1)} · SL ${safeSlSpot.toFixed(1)}.`,
      });
    } else {
      if (riskyTier) {
        const safeOpt = computeOptionTargetAndSl(limitPe, slPts, setup.symbol);
        candidates.push({
          id: `SUP_S${scen}_RISKY_BLOCKED`,
          ruleKey: `${todayStamp}|${setup.symbol}|${livePayload.expiryDate}|S${scen}|SUPPORT|RISKY_BLOCKED`,
          zoneSide: 'SUPPORT',
          tierLabel: 'Risky',
          ruleType: 'RISKY_TREND',
          eligible: false,
          blockedReason: `Blocked in Scenario ${scen} — Scenarios 2–5 allow Safe (1L) & Ultra Safe (2L) LIMIT orders only.`,
          optionSide: 'PE',
          otmStrike: otmPeStrike,
          otmLtp: otmPeLtp,
          recommendedLimitPrice: limitPe,
          targetOptionLtp: safeOpt.targetOptionLtp,
          stopLossOptionLtp: safeOpt.stopLossOptionLtp,
          lots: 0,
          lotSize,
          triggerSpot: riskyTier.triggerSpotPrice,
          safeSpotForSl: safeSpot,
          stopLossSpot: round2(safeSpot - slPts),
          targetSpot: round2(safeSpot + slPts),
          distancePts: riskyTier.distancePts,
          isAtZone: false,
          isAddOnToExistingRisky: false,
          ruleSummary: `Risky level (${riskyTier.triggerSpotPrice.toFixed(1)}) skipped in Scenarios 2–5.`,
        });
      }

      if (safeTier) {
        const safeOpt = computeOptionTargetAndSl(limitPe, slPts, setup.symbol);
        const isAtSafeZone = spot <= safeSpot + zoneTouchBand && spot > safeSpot - slPts;
        candidates.push({
          id: `SUP_S${scen}_SAFE_${otmPeStrike}`,
          ruleKey: `${todayStamp}|${setup.symbol}|${livePayload.expiryDate}|S${scen}|SUPPORT|SAFE`,
          zoneSide: 'SUPPORT',
          tierLabel: 'Safe',
          ruleType: 'SAFE',
          eligible: true,
          optionSide: 'PE',
          otmStrike: otmPeStrike,
          otmLtp: otmPeLtp,
          recommendedLimitPrice: limitPe,
          targetOptionLtp: safeOpt.targetOptionLtp,
          stopLossOptionLtp: safeOpt.stopLossOptionLtp,
          lots: 1,
          lotSize,
          triggerSpot: safeSpot,
          safeSpotForSl: safeSpot,
          stopLossSpot: round2(safeSpot - slPts),
          targetSpot: round2(safeSpot + slPts),
          distancePts: round2(Math.abs(spot - safeSpot)),
          isAtZone: isAtSafeZone,
          isAddOnToExistingRisky: false,
          ruleSummary: `LIMIT Sell 1L OTM ${otmPeStrike} PE @ ₹${limitPe.toFixed(2)} · Opt Target ₹${safeOpt.targetOptionLtp.toFixed(1)} · SL ${(safeSpot - slPts).toFixed(1)}.`,
        });
      }
    }

    if (ultraTier) {
      const ultraOpt = computeOptionTargetAndSl(limitPe, slPts, setup.symbol);
      const isAtUltra = spot <= ultraSpot + zoneTouchBand && spot > ultraSpot - slPts;
      candidates.push({
        id: `SUP_S${scen}_ULTRA_${otmPeStrike}`,
        ruleKey: `${todayStamp}|${setup.symbol}|${livePayload.expiryDate}|S${scen}|SUPPORT|ULTRA_SAFE`,
        zoneSide: 'SUPPORT',
        tierLabel: 'Ultra Safe',
        ruleType: 'ULTRA_SAFE',
        eligible: true,
        optionSide: 'PE',
        otmStrike: otmPeStrike,
        otmLtp: otmPeLtp,
        recommendedLimitPrice: limitPe,
        targetOptionLtp: ultraOpt.targetOptionLtp,
        stopLossOptionLtp: ultraOpt.stopLossOptionLtp,
        lots: 2,
        lotSize,
        triggerSpot: ultraSpot,
        safeSpotForSl: ultraSpot,
        stopLossSpot: round2(ultraSpot - slPts),
        targetSpot: round2(ultraSpot + slPts),
        distancePts: round2(Math.abs(spot - ultraSpot)),
        isAtZone: isAtUltra,
        isAddOnToExistingRisky: false,
        ruleSummary: `Ultra Safe LIMIT Sell 2L ${otmPeStrike} PE @ ₹${limitPe.toFixed(2)} · Opt Target ₹${ultraOpt.targetOptionLtp.toFixed(1)} · SL ${(ultraSpot - slPts).toFixed(1)}.`,
      });
    }
  }

  // ---- RESISTANCE SIDE (Bearish Reversal -> SELL OTM CE via LIMIT) ----
  if (setup.resistancePlan.allowed) {
    const resBase = setup.resistancePlan.baseStrike;
    const existingOpenRes = book.positions.find(
      (p) => p.status === 'OPEN' && p.symbol === setup.symbol && p.zoneSide === 'RESISTANCE'
    );
    const otmCeTarget = existingOpenRes
      ? existingOpenRes.otmStrike
      : Math.max(resBase + step, otmCallAboveSpot);
    const { strike: otmCeStrike, ltp: otmCeLtp } = resolveOtmStrikeAndLtp(livePayload, otmCeTarget, 'CE');
    const limitCe = roundToNseTick(otmCeLtp);

    const safeTier = setup.resistancePlan.tiers.find(
      (t) => t.tier === 'Safe' || t.tier === 'Safe / Risky'
    );
    const ultraTier = setup.resistancePlan.tiers.find((t) => t.tier === 'Ultra Safe');
    const riskyTier = setup.resistancePlan.tiers.find((t) => t.tier === 'Risky');

    const safeSpot =
      safeTier?.triggerSpotPrice ??
      get924LevelForStrike(resBase, 'EOR', step, livePayload, anchor924Data, manualEsrValue);
    const ultraSpot =
      ultraTier?.triggerSpotPrice ??
      get924LevelForStrike(resBase + step, 'EOR', step, livePayload, anchor924Data, manualEsrValue);

    if (!riskyDisabledScenario && riskyTier) {
      const riskySpot = riskyTier.triggerSpotPrice;
      const safeSlSpot = round2(safeSpot + slPts);
      const riskyRiskPts = Math.max(slPts, round2(safeSlSpot - riskySpot));
      const riskyTargetSpot = round2(riskySpot - riskyRiskPts);
      const riskyOpt = computeOptionTargetAndSl(limitCe, riskyRiskPts, setup.symbol);
      const isAtRiskyZone =
        spot >= riskySpot - zoneTouchBand && spot < safeSpot - zoneTouchBand * 0.4;

      candidates.push({
        id: `RES_S${scen}_RISKY_${otmCeStrike}`,
        ruleKey: `${todayStamp}|${setup.symbol}|${livePayload.expiryDate}|S${scen}|RESISTANCE|RISKY`,
        zoneSide: 'RESISTANCE',
        tierLabel: `Risky (Scenario ${scen})`,
        ruleType: 'RISKY_TREND',
        eligible: true,
        optionSide: 'CE',
        otmStrike: otmCeStrike,
        otmLtp: otmCeLtp,
        recommendedLimitPrice: limitCe,
        targetOptionLtp: riskyOpt.targetOptionLtp,
        stopLossOptionLtp: riskyOpt.stopLossOptionLtp,
        lots: 1,
        lotSize,
        triggerSpot: riskySpot,
        safeSpotForSl: safeSpot,
        stopLossSpot: safeSlSpot,
        targetSpot: riskyTargetSpot,
        distancePts: round2(Math.abs(spot - riskySpot)),
        isAtZone: isAtRiskyZone,
        isAddOnToExistingRisky: false,
        ruleSummary: `LIMIT Sell 1L OTM ${otmCeStrike} CE @ ₹${limitCe.toFixed(2)} · Opt Target ₹${riskyOpt.targetOptionLtp.toFixed(1)} · Spot 1:1 ${riskyTargetSpot.toFixed(1)} · SL ${safeSlSpot.toFixed(1)}.`,
      });

      const safeOpt = computeOptionTargetAndSl(limitCe, slPts, setup.symbol);
      const isAtSafeZone = spot >= safeSpot - zoneTouchBand && spot < safeSpot + slPts;
      candidates.push({
        id: `RES_S${scen}_SAFE_${otmCeStrike}`,
        ruleKey: `${todayStamp}|${setup.symbol}|${livePayload.expiryDate}|S${scen}|RESISTANCE|SAFE`,
        zoneSide: 'RESISTANCE',
        tierLabel: openRiskyResistance ? 'Safe Add-On (+1 Lot)' : 'Safe',
        ruleType: 'SAFE',
        eligible: true,
        optionSide: 'CE',
        otmStrike: otmCeStrike,
        otmLtp: otmCeLtp,
        recommendedLimitPrice: limitCe,
        targetOptionLtp: safeOpt.targetOptionLtp,
        stopLossOptionLtp: safeOpt.stopLossOptionLtp,
        lots: 1,
        lotSize,
        triggerSpot: safeSpot,
        safeSpotForSl: safeSpot,
        stopLossSpot: safeSlSpot,
        targetSpot: round2(safeSpot - slPts),
        distancePts: round2(Math.abs(spot - safeSpot)),
        isAtZone: isAtSafeZone,
        isAddOnToExistingRisky: Boolean(openRiskyResistance),
        ruleSummary: openRiskyResistance
          ? `Safe Add (+1L LIMIT @ ₹${limitCe.toFixed(2)}): Locks ${slPts}p Spot SL (${safeSlSpot.toFixed(1)}) & Opt Target ₹${safeOpt.targetOptionLtp.toFixed(1)}.`
          : `LIMIT Sell 1L OTM ${otmCeStrike} CE @ ₹${limitCe.toFixed(2)} · Opt Target ₹${safeOpt.targetOptionLtp.toFixed(1)} · SL ${safeSlSpot.toFixed(1)}.`,
      });
    } else {
      if (riskyTier) {
        const safeOpt = computeOptionTargetAndSl(limitCe, slPts, setup.symbol);
        candidates.push({
          id: `RES_S${scen}_RISKY_BLOCKED`,
          ruleKey: `${todayStamp}|${setup.symbol}|${livePayload.expiryDate}|S${scen}|RESISTANCE|RISKY_BLOCKED`,
          zoneSide: 'RESISTANCE',
          tierLabel: 'Risky',
          ruleType: 'RISKY_TREND',
          eligible: false,
          blockedReason: `Blocked in Scenario ${scen} — Scenarios 2–5 allow Safe (1L) & Ultra Safe (2L) LIMIT orders only.`,
          optionSide: 'CE',
          otmStrike: otmCeStrike,
          otmLtp: otmCeLtp,
          recommendedLimitPrice: limitCe,
          targetOptionLtp: safeOpt.targetOptionLtp,
          stopLossOptionLtp: safeOpt.stopLossOptionLtp,
          lots: 0,
          lotSize,
          triggerSpot: riskyTier.triggerSpotPrice,
          safeSpotForSl: safeSpot,
          stopLossSpot: round2(safeSpot + slPts),
          targetSpot: round2(safeSpot - slPts),
          distancePts: riskyTier.distancePts,
          isAtZone: false,
          isAddOnToExistingRisky: false,
          ruleSummary: `Risky level (${riskyTier.triggerSpotPrice.toFixed(1)}) skipped in Scenarios 2–5.`,
        });
      }

      if (safeTier) {
        const safeOpt = computeOptionTargetAndSl(limitCe, slPts, setup.symbol);
        const isAtSafeZone = spot >= safeSpot - zoneTouchBand && spot < safeSpot + slPts;
        candidates.push({
          id: `RES_S${scen}_SAFE_${otmCeStrike}`,
          ruleKey: `${todayStamp}|${setup.symbol}|${livePayload.expiryDate}|S${scen}|RESISTANCE|SAFE`,
          zoneSide: 'RESISTANCE',
          tierLabel: 'Safe',
          ruleType: 'SAFE',
          eligible: true,
          optionSide: 'CE',
          otmStrike: otmCeStrike,
          otmLtp: otmCeLtp,
          recommendedLimitPrice: limitCe,
          targetOptionLtp: safeOpt.targetOptionLtp,
          stopLossOptionLtp: safeOpt.stopLossOptionLtp,
          lots: 1,
          lotSize,
          triggerSpot: safeSpot,
          safeSpotForSl: safeSpot,
          stopLossSpot: round2(safeSpot + slPts),
          targetSpot: round2(safeSpot - slPts),
          distancePts: round2(Math.abs(spot - safeSpot)),
          isAtZone: isAtSafeZone,
          isAddOnToExistingRisky: false,
          ruleSummary: `LIMIT Sell 1L OTM ${otmCeStrike} CE @ ₹${limitCe.toFixed(2)} · Opt Target ₹${safeOpt.targetOptionLtp.toFixed(1)} · SL ${(safeSpot + slPts).toFixed(1)}.`,
        });
      }
    }

    if (ultraTier) {
      const ultraOpt = computeOptionTargetAndSl(limitCe, slPts, setup.symbol);
      const isAtUltra = spot >= ultraSpot - zoneTouchBand && spot < ultraSpot + slPts;
      candidates.push({
        id: `RES_S${scen}_ULTRA_${otmCeStrike}`,
        ruleKey: `${todayStamp}|${setup.symbol}|${livePayload.expiryDate}|S${scen}|RESISTANCE|ULTRA_SAFE`,
        zoneSide: 'RESISTANCE',
        tierLabel: 'Ultra Safe',
        ruleType: 'ULTRA_SAFE',
        eligible: true,
        optionSide: 'CE',
        otmStrike: otmCeStrike,
        otmLtp: otmCeLtp,
        recommendedLimitPrice: limitCe,
        targetOptionLtp: ultraOpt.targetOptionLtp,
        stopLossOptionLtp: ultraOpt.stopLossOptionLtp,
        lots: 2,
        lotSize,
        triggerSpot: ultraSpot,
        safeSpotForSl: ultraSpot,
        stopLossSpot: round2(ultraSpot + slPts),
        targetSpot: round2(ultraSpot - slPts),
        distancePts: round2(Math.abs(spot - ultraSpot)),
        isAtZone: isAtUltra,
        isAddOnToExistingRisky: false,
        ruleSummary: `Ultra Safe LIMIT Sell 2L ${otmCeStrike} CE @ ₹${limitCe.toFixed(2)} · Opt Target ₹${ultraOpt.targetOptionLtp.toFixed(1)} · SL ${(ultraSpot + slPts).toFixed(1)}.`,
      });
    }
  }

  return candidates;
}

/**
 * Fills a verified LIMIT SELL order into a PaperPosition (or merges Safe +1L Add-On).
 * Never executes without a LIMIT order!
 */
function fillLimitEntryOrderIntoBook(
  book: PaperBookState,
  order: PaperLimitOrder,
  fillPrice: number,
  spotPrice: number
): { nextBook: PaperBookState; actionMessage: string } {
  const nowMeta = getIstMeta();
  const tickedFill = roundToNseTick(fillPrice);
  const nextTriggered = book.triggeredKeys.includes(order.ruleKey)
    ? book.triggeredKeys
    : [...book.triggeredKeys, order.ruleKey];

  if (order.isAddOnToExistingRisky) {
    let added = false;
    const nextPositions = book.positions.map((pos) => {
      if (
        pos.status === 'OPEN' &&
        pos.symbol === order.symbol &&
        pos.zoneSide === order.zoneSide &&
        pos.entryRule === 'RISKY_TREND' &&
        !pos.hasSafeAddOn
      ) {
        added = true;
        const addQty = order.qty;
        const newTotalQty = pos.totalQty + addQty;
        const newTotalLots = pos.totalLots + order.lots;
        const weightedAvgLtp =
          newTotalQty > 0
            ? round2((pos.avgSellLtp * pos.totalQty + tickedFill * addQty) / newTotalQty)
            : tickedFill;
        const slPts = book.stopLossPoints;
        const newSlSpot =
          pos.optionSide === 'PE'
            ? round2(order.safeSpotForSl - slPts)
            : round2(order.safeSpotForSl + slPts);
        const avgEntrySpot = round2((pos.spotAtEntry + spotPrice) / 2);
        const riskPts = Math.max(slPts, round2(Math.abs(avgEntrySpot - newSlSpot)));
        const newTargetSpot =
          pos.optionSide === 'PE' ? round2(avgEntrySpot + riskPts) : round2(avgEntrySpot - riskPts);
        const optDerived = computeOptionTargetAndSl(weightedAvgLtp, riskPts, order.symbol);

        const newLeg: PaperOrderLeg = {
          id: `leg_${nowMeta.timestampMs}_safe`,
          label: `Safe Add LIMIT (+${order.lots}L · ${slPts}p SL)`,
          lots: order.lots,
          qty: addQty,
          sellLtp: tickedFill,
          limitPrice: order.limitPrice,
          orderType: 'LIMIT',
          spotAtFill: spotPrice,
          filledAt: nowMeta.timeLabel,
        };

        return {
          ...pos,
          totalLots: newTotalLots,
          totalQty: newTotalQty,
          avgSellLtp: weightedAvgLtp,
          currentLtp: tickedFill,
          targetOptionLtp: optDerived.targetOptionLtp,
          stopLossOptionLtp: optDerived.stopLossOptionLtp,
          safeReferenceSpot: order.safeSpotForSl,
          stopLossSpot: newSlSpot,
          targetSpot: newTargetSpot,
          stopLossPoints: slPts,
          riskRewardLabel: '1:1' as const,
          hasSafeAddOn: true,
          unrealizedPnl: round2((weightedAvgLtp - tickedFill) * newTotalQty),
          aiLastManagedNote: `Safe +1L LIMIT filled @ ₹${tickedFill.toFixed(2)}; SL locked @ ${newSlSpot.toFixed(1)}`,
          legs: [...pos.legs, newLeg],
        };
      }
      return pos;
    });

    if (added) {
      const filledOrder: PaperLimitOrder = {
        ...order,
        status: 'FILLED',
        liveOptionLtp: tickedFill,
        updatedAtMs: nowMeta.timestampMs,
        updatedAtIst: nowMeta.timeLabel,
      };
      return {
        nextBook: {
          ...book,
          positions: nextPositions,
          pendingOrders: book.pendingOrders.filter((o) => o.id !== order.id),
          orderHistory: [filledOrder, ...book.orderHistory].slice(0, 120),
          triggeredKeys: nextTriggered,
          brainLogs: pushBrainLog(book.brainLogs, {
            source: 'AUTO_WATCHDOG',
            category: 'LIMIT_ENTRY',
            title: `LIMIT Safe Add-On Filled (${order.symbol} ${order.otmStrike} ${order.optionSide})`,
            detail: `Filled +${order.lots}L @ LIMIT ₹${tickedFill.toFixed(2)}. Updated ${book.stopLossPoints}-pt Spot SL to ${order.stopLossSpot.toFixed(1)}.`,
          }),
          lastUpdatedIst: nowMeta.timeLabel,
        },
        actionMessage: `LIMIT Filled Safe Add (+1L): ${order.otmStrike} ${order.optionSide} @ ₹${tickedFill.toFixed(2)}`,
      };
    }
  }

  const newPos: PaperPosition = {
    id: `paper_${nowMeta.timestampMs}_${Math.random().toString(36).slice(2, 6)}`,
    symbol: order.symbol,
    expiryDate: order.expiryDate,
    scenarioNumber: order.scenarioNumber,
    zoneSide: order.zoneSide,
    optionSide: order.optionSide,
    otmStrike: order.otmStrike,
    entryRule: order.ruleType,
    entryOrderType: 'LIMIT',
    exitOrderType: 'LIMIT',
    totalLots: order.lots,
    lotSize: order.lotSize,
    totalQty: order.qty,
    avgSellLtp: tickedFill,
    currentLtp: tickedFill,
    targetOptionLtp: order.targetOptionLtp,
    stopLossOptionLtp: order.stopLossOptionLtp,
    spotAtEntry: spotPrice,
    safeReferenceSpot: order.safeSpotForSl,
    stopLossSpot: order.stopLossSpot,
    trailingSlSpot: null,
    targetSpot: order.targetSpot,
    stopLossPoints: book.stopLossPoints,
    riskRewardLabel: '1:1',
    hasSafeAddOn: order.ruleType !== 'RISKY_TREND',
    status: 'OPEN',
    unrealizedPnl: 0,
    realizedPnl: 0,
    openedAt: nowMeta.timeLabel,
    openedTimestampMs: nowMeta.timestampMs,
    openedDateKey: nowMeta.dateKey,
    openedDayName: nowMeta.dayName,
    openedMonthKey: nowMeta.monthKey,
    openedMonthLabel: nowMeta.monthLabel,
    entryReason: order.entryReason,
    coa1Condition: order.coa1Condition,
    coa2Condition: order.coa2Condition,
    coaAlignmentStatus: order.coaAlignmentStatus,
    newsCondition: order.newsCondition,
    historyContext: order.historyContext,
    aiLastManagedNote: `LIMIT entry filled @ ₹${tickedFill.toFixed(2)} · Opt Target ₹${order.targetOptionLtp.toFixed(2)} · Spot SL ${order.stopLossSpot.toFixed(1)}`,
    legs: [
      {
        id: `leg_${nowMeta.timestampMs}_init`,
        label: `${order.tierLabel} LIMIT (${order.lots}L OTM)`,
        lots: order.lots,
        qty: order.qty,
        sellLtp: tickedFill,
        limitPrice: order.limitPrice,
        orderType: 'LIMIT',
        spotAtFill: spotPrice,
        filledAt: nowMeta.timeLabel,
      },
    ],
  };

  const filledOrder: PaperLimitOrder = {
    ...order,
    positionId: newPos.id,
    status: 'FILLED',
    liveOptionLtp: tickedFill,
    updatedAtMs: nowMeta.timestampMs,
    updatedAtIst: nowMeta.timeLabel,
  };

  return {
    nextBook: {
      ...book,
      positions: [newPos, ...book.positions].slice(0, 500),
      pendingOrders: book.pendingOrders.filter((o) => o.id !== order.id),
      orderHistory: [filledOrder, ...book.orderHistory].slice(0, 120),
      triggeredKeys: nextTriggered,
      brainLogs: pushBrainLog(book.brainLogs, {
        source: 'AUTO_WATCHDOG',
        category: 'LIMIT_ENTRY',
        title: `LIMIT Sell Executed: ${order.lots}L ${order.symbol} ${order.otmStrike} ${order.optionSide}`,
        detail: `Filled @ LIMIT ₹${tickedFill.toFixed(2)} · Opt Target ₹${order.targetOptionLtp.toFixed(2)} · Spot 1:1 ${order.targetSpot.toFixed(1)} · SL ${order.stopLossSpot.toFixed(1)}`,
      }),
      lastUpdatedIst: nowMeta.timeLabel,
    },
    actionMessage: `LIMIT Filled Sell ${order.lots}L ${order.otmStrike} ${order.optionSide} @ ₹${tickedFill.toFixed(2)}`,
  };
}

function finalizePositionExitViaLimit(
  book: PaperBookState,
  pos: PaperPosition,
  exitFillLtp: number,
  spotPrice: number,
  status: 'TARGET_HIT' | 'SL_HIT' | 'CLOSED',
  closeReason: string,
  triggerOrder?: PaperLimitOrder
): PaperBookState {
  const nowMeta = getIstMeta();
  const tickedExit = roundToNseTick(exitFillLtp);
  const realized = round2((pos.avgSellLtp - tickedExit) * pos.totalQty);

  const nextPositions = book.positions.map((p) =>
    p.id === pos.id
      ? {
          ...p,
          currentLtp: tickedExit,
          unrealizedPnl: 0,
          realizedPnl: realized,
          status,
          closedAt: nowMeta.timeLabel,
          closeReason,
          spotAtExit: spotPrice,
          exitLtp: tickedExit,
          aiLastManagedNote: `${closeReason} via LIMIT @ ₹${tickedExit.toFixed(2)}`,
        }
      : p
  );

  const nextOrderHistory = triggerOrder
    ? [
        {
          ...triggerOrder,
          status: 'FILLED' as const,
          liveOptionLtp: tickedExit,
          updatedAtMs: nowMeta.timestampMs,
          updatedAtIst: nowMeta.timeLabel,
        },
        ...book.orderHistory,
      ].slice(0, 120)
    : book.orderHistory;

  return {
    ...book,
    positions: nextPositions,
    pendingOrders: triggerOrder
      ? book.pendingOrders.filter((o) => o.id !== triggerOrder.id)
      : book.pendingOrders,
    orderHistory: nextOrderHistory,
    brainLogs: pushBrainLog(book.brainLogs, {
      source: 'AUTO_WATCHDOG',
      category: 'LIMIT_EXIT',
      title: `${status === 'TARGET_HIT' ? 'Target Booked' : status === 'SL_HIT' ? 'SL Protected' : 'Closed'} (LIMIT): ${pos.symbol} ${pos.otmStrike} ${pos.optionSide}`,
      detail: `${closeReason} · Buy-back LIMIT @ ₹${tickedExit.toFixed(2)} (Spot ${spotPrice.toFixed(1)}) · Realized ${realized >= 0 ? '+' : ''}₹${realized.toFixed(0)}`,
    }),
    lastUpdatedIst: nowMeta.timeLabel,
  };
}

/**
 * Submits a strict LIMIT order into the pending queue (NEVER a Market order).
 * Sets an initial limit price slightly favorable/at live LTP (e.g. +0.05..+0.15 on SELL to test realistic fill/drift recovery).
 */
export function submitLimitOrderForCandidate(
  book: PaperBookState,
  candidate: PaperTradeSetupCandidate,
  scenarioNumber: number,
  options?: {
    limitPriceOverride?: number;
    entryReason?: string;
    coa1Condition?: string;
    coa2Condition?: string;
    coaAlignmentStatus?: string;
    newsCondition?: string;
    historyContext?: string;
  }
): { nextBook: PaperBookState; actionMessage: string } {
  if (!candidate.eligible || candidate.lots <= 0) {
    return { nextBook: book, actionMessage: 'Rule not eligible for LIMIT Trade.' };
  }

  const symbol = candidate.ruleKey.split('|')[1] as IndexSymbol;
  const expiryDate = candidate.ruleKey.split('|')[2] || '';

  // Avoid duplicate pending LIMIT order for the same ruleKey
  const alreadyPending = book.pendingOrders.some(
    (o) => o.status === 'PENDING_LIMIT' && o.ruleKey === candidate.ruleKey
  );
  if (alreadyPending) {
    return { nextBook: book, actionMessage: `LIMIT order already active for ${candidate.otmStrike} ${candidate.optionSide}.` };
  }

  const nowMeta = getIstMeta();
  const limitPrice = roundToNseTick(
    options?.limitPriceOverride ?? candidate.recommendedLimitPrice ?? candidate.otmLtp
  );
  const nextTriggered = book.triggeredKeys.includes(candidate.ruleKey)
    ? book.triggeredKeys
    : [...book.triggeredKeys, candidate.ruleKey];

  const order: PaperLimitOrder = {
    id: `lim_${nowMeta.timestampMs}_${Math.random().toString(36).slice(2, 6)}`,
    ruleKey: candidate.ruleKey,
    symbol,
    expiryDate,
    scenarioNumber,
    zoneSide: candidate.zoneSide,
    optionSide: candidate.optionSide,
    otmStrike: candidate.otmStrike,
    transactionType: 'SELL',
    orderType: 'LIMIT',
    lots: candidate.lots,
    lotSize: candidate.lotSize,
    qty: candidate.lots * candidate.lotSize,
    limitPrice,
    liveOptionLtp: candidate.otmLtp,
    targetOptionLtp: candidate.targetOptionLtp,
    stopLossOptionLtp: candidate.stopLossOptionLtp,
    targetSpot: candidate.targetSpot,
    stopLossSpot: candidate.stopLossSpot,
    safeSpotForSl: candidate.safeSpotForSl,
    ruleType: candidate.ruleType,
    tierLabel: candidate.tierLabel,
    isAddOnToExistingRisky: candidate.isAddOnToExistingRisky,
    status: 'PENDING_LIMIT',
    retryCount: 0,
    entryReason: options?.entryReason ?? candidate.ruleSummary,
    coa1Condition: options?.coa1Condition,
    coa2Condition: options?.coa2Condition,
    coaAlignmentStatus: options?.coaAlignmentStatus,
    newsCondition: options?.newsCondition,
    historyContext: options?.historyContext,
    createdAtMs: nowMeta.timestampMs,
    createdAtIst: nowMeta.timeLabel,
    updatedAtMs: nowMeta.timestampMs,
    updatedAtIst: nowMeta.timeLabel,
  };

  return {
    nextBook: {
      ...book,
      pendingOrders: [order, ...book.pendingOrders].slice(0, 40),
      triggeredKeys: nextTriggered,
      brainLogs: pushBrainLog(book.brainLogs, {
        source: 'AUTO_WATCHDOG',
        category: 'LIMIT_ENTRY',
        title: `Placed LIMIT Sell ${order.lots}L ${order.symbol} ${order.otmStrike} ${order.optionSide}`,
        detail: `Strictly LIMIT order @ ₹${order.limitPrice.toFixed(2)} (Live ₹${order.liveOptionLtp.toFixed(2)}) · Waiting fill confirmation.`,
      }),
      lastUpdatedIst: nowMeta.timeLabel,
    },
    actionMessage: `Placed LIMIT Sell ${order.lots}L ${order.otmStrike} ${order.optionSide} @ ₹${order.limitPrice.toFixed(2)}`,
  };
}

/**
 * Legacy helper alias routed strictly through LIMIT Order submission (no market execution).
 */
export function applyCandidateToBook(
  book: PaperBookState,
  candidate: PaperTradeSetupCandidate,
  _spotPrice: number,
  scenarioNumber: number
): { nextBook: PaperBookState; actionMessage: string } {
  return submitLimitOrderForCandidate(book, candidate, scenarioNumber);
}

/**
 * Queues a strict LIMIT Buy-To-Close exit order for an OPEN position (never Market order).
 */
export function queueLimitExitOrder(
  book: PaperBookState,
  positionId: string,
  exitKind: PaperLimitOrder['exitKind'] = 'MANUAL_LIMIT',
  limitOverride?: number
): { nextBook: PaperBookState; message: string } {
  const pos = book.positions.find((p) => p.id === positionId && p.status === 'OPEN');
  if (!pos) {
    return { nextBook: book, message: 'Open position not found.' };
  }

  const existingExit = book.pendingOrders.find(
    (o) => o.status === 'PENDING_LIMIT' && o.positionId === pos.id && o.transactionType === 'BUY_TO_CLOSE'
  );
  if (existingExit) {
    return {
      nextBook: book,
      message: `Exit LIMIT already queued @ ₹${existingExit.limitPrice.toFixed(2)} for ${pos.otmStrike} ${pos.optionSide}`,
    };
  }

  const nowMeta = getIstMeta();
  const limitPrice = roundToNseTick(limitOverride ?? pos.currentLtp);

  const exitOrder: PaperLimitOrder = {
    id: `lim_exit_${nowMeta.timestampMs}_${Math.random().toString(36).slice(2, 6)}`,
    ruleKey: `EXIT|${pos.id}`,
    positionId: pos.id,
    symbol: pos.symbol,
    expiryDate: pos.expiryDate,
    scenarioNumber: pos.scenarioNumber,
    zoneSide: pos.zoneSide,
    optionSide: pos.optionSide,
    otmStrike: pos.otmStrike,
    transactionType: 'BUY_TO_CLOSE',
    orderType: 'LIMIT',
    lots: pos.totalLots,
    lotSize: pos.lotSize,
    qty: pos.totalQty,
    limitPrice,
    liveOptionLtp: pos.currentLtp,
    targetOptionLtp: pos.targetOptionLtp,
    stopLossOptionLtp: pos.stopLossOptionLtp,
    targetSpot: pos.targetSpot,
    stopLossSpot: pos.stopLossSpot,
    safeSpotForSl: pos.safeReferenceSpot ?? pos.spotAtEntry,
    ruleType: pos.entryRule,
    tierLabel: `Exit ${exitKind.replace('_', ' ')}`,
    isAddOnToExistingRisky: false,
    exitKind,
    status: 'PENDING_LIMIT',
    retryCount: 0,
    createdAtMs: nowMeta.timestampMs,
    createdAtIst: nowMeta.timeLabel,
    updatedAtMs: nowMeta.timestampMs,
    updatedAtIst: nowMeta.timeLabel,
  };

  return {
    nextBook: {
      ...book,
      pendingOrders: [exitOrder, ...book.pendingOrders].slice(0, 40),
      brainLogs: pushBrainLog(book.brainLogs, {
        source: 'AUTO_WATCHDOG',
        category: 'LIMIT_EXIT',
        title: `Queued Exit LIMIT (${pos.symbol} ${pos.otmStrike} ${pos.optionSide})`,
        detail: `BUY_TO_CLOSE LIMIT @ ₹${limitPrice.toFixed(2)} (${exitKind.replace('_', ' ')}) — no Market order.`,
      }),
      lastUpdatedIst: nowMeta.timeLabel,
    },
    message: `Queued Exit LIMIT @ ₹${limitPrice.toFixed(2)} for ${pos.otmStrike} ${pos.optionSide}`,
  };
}

export function closePaperPositionManually(
  book: PaperBookState,
  positionId: string
): { nextBook: PaperBookState; message: string } {
  return queueLimitExitOrder(book, positionId, 'MANUAL_LIMIT');
}

/**
 * Deletes an errored/stalled LIMIT order and immediately ("hatho hath") places a corrected fresh LIMIT order
 * at the updated NSE 0.05-ticked live option LTP.
 */
export function deleteAndReplaceLimitOrder(
  book: PaperBookState,
  orderId: string,
  diagnosis: {
    errorCode: string;
    failureCause: string;
    newLimitPrice: number;
    source: 'AI_GEMINI' | 'AUTO_WATCHDOG';
    note?: string;
  }
): { nextBook: PaperBookState; message: string } {
  const target = book.pendingOrders.find((o) => o.id === orderId && o.status === 'PENDING_LIMIT');
  if (!target) {
    return { nextBook: book, message: 'Pending LIMIT order not found.' };
  }

  const nowMeta = getIstMeta();
  const nextLimit = roundToNseTick(diagnosis.newLimitPrice);

  const deletedRecord: PaperLimitOrder = {
    ...target,
    status: 'DELETED_REPLACED',
    errorCode: diagnosis.errorCode,
    failureCause: diagnosis.failureCause,
    aiResolutionNote: diagnosis.note || `Deleted & replaced immediately @ ₹${nextLimit.toFixed(2)}`,
    updatedAtMs: nowMeta.timestampMs,
    updatedAtIst: nowMeta.timeLabel,
  };

  const replacementOrder: PaperLimitOrder = {
    ...target,
    id: `lim_${nowMeta.timestampMs}_${Math.random().toString(36).slice(2, 6)}`,
    limitPrice: nextLimit,
    retryCount: target.retryCount + 1,
    replacedFromOrderId: target.id,
    errorCode: undefined,
    failureCause: undefined,
    aiResolutionNote: `Re-placed LIMIT after clearing ${diagnosis.errorCode} (Retry #${target.retryCount + 1})`,
    createdAtMs: nowMeta.timestampMs,
    createdAtIst: nowMeta.timeLabel,
    updatedAtMs: nowMeta.timestampMs,
    updatedAtIst: nowMeta.timeLabel,
  };

  return {
    nextBook: {
      ...book,
      pendingOrders: [
        replacementOrder,
        ...book.pendingOrders.filter((o) => o.id !== target.id),
      ].slice(0, 40),
      orderHistory: [deletedRecord, ...book.orderHistory].slice(0, 120),
      brainLogs: pushBrainLog(book.brainLogs, {
        source: diagnosis.source,
        category: 'ORDER_RECOVERY',
        title: `Order Failed → Deleted & Re-Placed LIMIT (${target.symbol} ${target.otmStrike} ${target.optionSide})`,
        errorSolved: `${diagnosis.errorCode}: ${diagnosis.failureCause}`,
        detail: `Deleted stale order ${target.id.slice(-6)} (₹${target.limitPrice.toFixed(2)}) and immediately placed fresh LIMIT @ ₹${nextLimit.toFixed(2)} (Live ₹${target.liveOptionLtp.toFixed(2)}).`,
      }),
      lastUpdatedIst: nowMeta.timeLabel,
    },
    message: `Auto-Fixed Order (${diagnosis.errorCode}): Deleted old LIMIT & placed fresh LIMIT @ ₹${nextLimit.toFixed(2)}`,
  };
}

export function cancelInvalidLimitOrder(
  book: PaperBookState,
  orderId: string,
  reason: string,
  source: 'AI_GEMINI' | 'AUTO_WATCHDOG' = 'AUTO_WATCHDOG'
): PaperBookState {
  const target = book.pendingOrders.find((o) => o.id === orderId && o.status === 'PENDING_LIMIT');
  if (!target) return book;
  const nowMeta = getIstMeta();

  const cancelledRecord: PaperLimitOrder = {
    ...target,
    status: 'CANCELLED_INVALID',
    errorCode: 'SCENARIO_OR_SL_INVALID',
    failureCause: reason,
    aiResolutionNote: 'Cancelled safely without re-placing.',
    updatedAtMs: nowMeta.timestampMs,
    updatedAtIst: nowMeta.timeLabel,
  };

  return {
    ...book,
    pendingOrders: book.pendingOrders.filter((o) => o.id !== orderId),
    orderHistory: [cancelledRecord, ...book.orderHistory].slice(0, 120),
    brainLogs: pushBrainLog(book.brainLogs, {
      source,
      category: 'ORDER_RECOVERY',
      title: `Cancelled Invalid LIMIT (${target.symbol} ${target.otmStrike} ${target.optionSide})`,
      errorSolved: reason,
      detail: `Removed LIMIT order @ ₹${target.limitPrice.toFixed(2)} because setup became invalid.`,
    }),
    lastUpdatedIst: nowMeta.timeLabel,
  };
}

export interface CoaAutoTradeGate {
  aligned: boolean;
  status?: 'FULL_ALIGN' | 'PARTIAL_ALIGN' | 'CONFLICT' | 'UNDEFINED_WAIT';
  directionalBias?: 'BULLISH' | 'BEARISH' | 'RANGE' | 'CONFUSION';
  scenarioNumber?: number;
  reason?: string;
  coa1Condition?: string;
  coa2Condition?: string;
  historyContext?: string;
  newsCondition?: string;
  newsBlockedSupport?: boolean;
  newsBlockedResistance?: boolean;
  newsShouldTighten?: boolean;
  newsMajorAlignBias?: 'BULLISH' | 'BEARISH' | null;
}

/**
 * Runs every 3-second live tick:
 * 1) Evaluates all PENDING_LIMIT orders (fills if live option LTP meets LIMIT; or diagnoses non-execution -> DELETES & immediately RE-PLACES corrected LIMIT order)
 * 2) Updates OPEN positions MTM, auto-trails Spot SL when in profit, and triggers strict LIMIT exits on Option Target / 1:1 Spot Target / 50-pt Spot SL
 * 3) Auto-submits strict LIMIT entries for Final Trade Desk setups on AT_ZONE arrival ONLY when COA Result is strictly aligned with COA 1.0
 */
export function evaluatePaperTradingTick(
  book: PaperBookState,
  setup: FinalTradeDeskSetup,
  livePayload: OptionChainPayload,
  anchor924Data: Anchor924Data | null,
  prevSpotPrice?: number,
  manualEsrValue: number | null = null,
  scenarioVerified = true,
  coaGate: CoaAutoTradeGate = {
    aligned: false,
    status: 'UNDEFINED_WAIT',
    reason: 'COA Result alignment pending',
  }
): {
  nextBook: PaperBookState;
  candidates: PaperTradeSetupCandidate[];
  events: string[];
  needsAiConsultation: boolean;
} {
  const nowMeta = getIstMeta();
  const canExecuteNewTrade =
    nowMeta.isWeekday &&
    nowMeta.minutesOfDay >= TRADE_WINDOW_START_MIN &&
    nowMeta.minutesOfDay <= TRADE_WINDOW_END_MIN;
  const shouldAutoSquareOff =
    nowMeta.isWeekday && nowMeta.minutesOfDay >= AUTO_SQUARE_OFF_MIN;
  const events: string[] = [];
  let workingBook: PaperBookState = book;
  let changed = false;
  let needsAiConsultation = false;
  const closedSidesThisTick = new Set<PaperZoneSide>();

  // Step 0: At 03:10 PM IST or later, cancel all pending entry LIMIT orders & square off ALL open positions immediately
  if (shouldAutoSquareOff) {
    const entryPendings = workingBook.pendingOrders.filter(
      (o) =>
        o.status === 'PENDING_LIMIT' &&
        o.transactionType === 'SELL' &&
        o.symbol === livePayload.symbol
    );
    for (const ord of entryPendings) {
      workingBook = cancelInvalidLimitOrder(
        workingBook,
        ord.id,
        '3:10 PM IST Auto Square-Off — Entry LIMIT cancelled',
        'AUTO_WATCHDOG'
      );
      events.push('3:10 PM IST Auto Square-Off: Cancelled pending entry LIMIT order');
      changed = true;
    }

    const openForSymbol = workingBook.positions.filter(
      (p) => p.status === 'OPEN' && p.symbol === livePayload.symbol
    );
    for (const pos of openForSymbol) {
      const row = livePayload.strikes.find((r) => r.strike === pos.otmStrike);
      const exitLtp = row ? (pos.optionSide === 'CE' ? row.ceLtp : row.peLtp) : pos.currentLtp;
      const queued = queueLimitExitOrder(workingBook, pos.id, 'MANUAL_LIMIT', exitLtp);
      workingBook = queued.nextBook;
      const exitOrd = workingBook.pendingOrders.find(
        (o) =>
          o.status === 'PENDING_LIMIT' &&
          o.positionId === pos.id &&
          o.transactionType === 'BUY_TO_CLOSE'
      );
      if (exitOrd) {
        closedSidesThisTick.add(pos.zoneSide);
        workingBook = finalizePositionExitViaLimit(
          workingBook,
          { ...pos, currentLtp: exitLtp },
          exitLtp,
          livePayload.spotPrice,
          'CLOSED',
          '3:10 PM IST Auto Square-Off',
          exitOrd
        );
        events.push(
          `3:10 PM IST Auto Square-Off: Closed ${pos.symbol} ${pos.otmStrike} ${pos.optionSide} @ ₹${roundToNseTick(exitLtp).toFixed(2)}`
        );
        changed = true;
      }
    }
  }

  // Step 1: Process PENDING_LIMIT orders (fills, failures, auto-delete & instant LIMIT replacement)
  const pendingForSymbol = workingBook.pendingOrders.filter(
    (o) => o.status === 'PENDING_LIMIT' && o.symbol === livePayload.symbol
  );

  for (const order of pendingForSymbol) {
    const row = livePayload.strikes.find((r) => r.strike === order.otmStrike);
    const liveLtp = row ? (order.optionSide === 'CE' ? row.ceLtp : row.peLtp) : order.liveOptionLtp;
    const ageMs = Math.max(0, nowMeta.timestampMs - order.createdAtMs);
    const tickedLive = roundToNseTick(liveLtp);

    // Update liveOptionLtp snapshot on pending order
    if (liveLtp !== order.liveOptionLtp) {
      workingBook = {
        ...workingBook,
        pendingOrders: workingBook.pendingOrders.map((o) =>
          o.id === order.id ? { ...o, liveOptionLtp: liveLtp } : o
        ),
      };
      changed = true;
    }

    // Invalidate entry LIMIT orders if COA turned No-Trade (8/9) or Spot already violated Stop Loss before fill
    if (order.transactionType === 'SELL') {
      const scenarioBlocked = setup.scenarioNumber >= 8;
      const slViolatedPreFill =
        order.optionSide === 'PE'
          ? livePayload.spotPrice <= order.stopLossSpot
          : livePayload.spotPrice >= order.stopLossSpot;
      if (scenarioBlocked || slViolatedPreFill) {
        const reason = scenarioBlocked
          ? `Scenario ${setup.scenarioNumber} turned Red/No-Trade before fill`
          : `Spot (${livePayload.spotPrice.toFixed(1)}) breached SL (${order.stopLossSpot.toFixed(1)}) before LIMIT fill`;
        workingBook = cancelInvalidLimitOrder(workingBook, order.id, reason, 'AUTO_WATCHDOG');
        events.push(`Cancelled Entry LIMIT: ${reason}`);
        needsAiConsultation = true;
        changed = true;
        continue;
      }
    }

    // Check realistic NSE LIMIT fill condition
    const isBuyExit = order.transactionType === 'BUY_TO_CLOSE';
    const isSellEntry = order.transactionType === 'SELL';
    const filled =
      liveLtp > 0 &&
      ((isSellEntry && liveLtp >= order.limitPrice - 0.15) ||
        (isBuyExit && liveLtp <= order.limitPrice + 0.15));

    if (filled) {
      if (isSellEntry) {
        const filledRes = fillLimitEntryOrderIntoBook(
          workingBook,
          order,
          liveLtp,
          livePayload.spotPrice
        );
        workingBook = filledRes.nextBook;
        events.push(filledRes.actionMessage);
        changed = true;
      } else if (isBuyExit && order.positionId) {
        const pos = workingBook.positions.find(
          (p) => p.id === order.positionId && p.status === 'OPEN'
        );
        if (pos) {
          closedSidesThisTick.add(pos.zoneSide);
          const status: 'TARGET_HIT' | 'SL_HIT' | 'CLOSED' =
            order.exitKind === 'TARGET_PROFIT'
              ? 'TARGET_HIT'
              : order.exitKind === 'STOP_LOSS'
                ? 'SL_HIT'
                : 'CLOSED';
          const reasonLabel =
            order.exitKind === 'TARGET_PROFIT'
              ? `Target Hit (${pos.optionSide} @ ₹${liveLtp.toFixed(1)})`
              : order.exitKind === 'STOP_LOSS'
                ? `${pos.stopLossPoints}p SL Hit (Spot ${livePayload.spotPrice.toFixed(1)})`
                : 'AI / Manual LIMIT Square-Off';
          workingBook = finalizePositionExitViaLimit(
            workingBook,
            pos,
            liveLtp,
            livePayload.spotPrice,
            status,
            reasonLabel,
            order
          );
          events.push(`${reasonLabel} — Exit LIMIT Filled @ ₹${liveLtp.toFixed(2)}`);
          changed = true;
        } else {
          workingBook = cancelInvalidLimitOrder(
            workingBook,
            order.id,
            'Position already closed',
            'AUTO_WATCHDOG'
          );
          changed = true;
        }
      }
      continue;
    }

    // Order NOT executed yet — diagnose why it failed/stalled, DELETE it & IMMEDIATELY place a new LIMIT order
    const priceGap = isSellEntry ? order.limitPrice - liveLtp : liveLtp - order.limitPrice;
    const pctDrift = order.limitPrice > 0 ? Math.abs(priceGap) / order.limitPrice : 0;

    let errorCode: string | null = null;
    let failureCause: string | null = null;

    if (liveLtp <= 0) {
      errorCode = 'ZERO_QUOTE_FEED';
      failureCause = 'Option LTP quote temporarily zero/missing in tick.';
    } else if (Math.round(order.limitPrice * 100) % 5 !== 0) {
      errorCode = 'INVALID_NSE_TICK';
      failureCause = `Limit ₹${order.limitPrice.toFixed(2)} not aligned to 0.05 NSE tick size.`;
    } else if (priceGap >= 0.35 || pctDrift >= 0.012) {
      errorCode = isSellEntry ? 'PRICE_DRIFTED_BELOW_LIMIT' : 'PRICE_SPIKED_ABOVE_EXIT_LIMIT';
      failureCause = isSellEntry
        ? `Sell LIMIT ₹${order.limitPrice.toFixed(2)} left unfilled because Option LTP slipped to ₹${liveLtp.toFixed(2)}.`
        : `Exit LIMIT ₹${order.limitPrice.toFixed(2)} left unfilled because Option LTP moved up to ₹${liveLtp.toFixed(2)}.`;
    } else if (ageMs >= 8500) {
      errorCode = 'STALE_PENDING_TIMEOUT';
      failureCause = `LIMIT order @ ₹${order.limitPrice.toFixed(2)} stayed pending > 8.5s without execution.`;
    }

    if (errorCode && failureCause && order.retryCount < 6 && liveLtp > 0) {
      // Auto-resolve immediately: Delete stalled order & place fresh LIMIT at live ticked LTP
      const recovered = deleteAndReplaceLimitOrder(workingBook, order.id, {
        errorCode,
        failureCause,
        newLimitPrice: tickedLive,
        source: 'AUTO_WATCHDOG',
      });
      workingBook = recovered.nextBook;
      events.push(recovered.message);
      needsAiConsultation = true;
      changed = true;
    }
  }

  // Step 2: Supervise all OPEN positions (Live MTM, Auto-Trail SL, Option Target & Spot/Option SL via LIMIT)
  const positionsSnapshot = [...workingBook.positions];
  for (const pos of positionsSnapshot) {
    if (pos.status !== 'OPEN' || pos.symbol !== livePayload.symbol) continue;

    const row = livePayload.strikes.find((r) => r.strike === pos.otmStrike);
    const liveLtp = row ? (pos.optionSide === 'CE' ? row.ceLtp : row.peLtp) : pos.currentLtp;
    const mtm = round2((pos.avgSellLtp - liveLtp) * pos.totalQty);

    // Dynamic Trailing Stop-Loss logic (protects open trades all day)
    let trailingSlSpot = pos.trailingSlSpot;
    const spotDistToTarget =
      pos.optionSide === 'PE'
        ? pos.targetSpot - pos.spotAtEntry
        : pos.spotAtEntry - pos.targetSpot;
    const spotProgress =
      pos.optionSide === 'PE'
        ? livePayload.spotPrice - pos.spotAtEntry
        : pos.spotAtEntry - livePayload.spotPrice;
    const progressRatio = spotDistToTarget > 0 ? spotProgress / spotDistToTarget : 0;

    if (progressRatio >= 0.75) {
      const lockSpot =
        pos.optionSide === 'PE'
          ? round2(pos.spotAtEntry + spotDistToTarget * 0.4)
          : round2(pos.spotAtEntry - spotDistToTarget * 0.4);
      if (
        trailingSlSpot === null ||
        (pos.optionSide === 'PE' ? lockSpot > trailingSlSpot : lockSpot < trailingSlSpot)
      ) {
        trailingSlSpot = lockSpot;
        workingBook = {
          ...workingBook,
          brainLogs: pushBrainLog(workingBook.brainLogs, {
            source: 'AUTO_WATCHDOG',
            category: 'OPEN_TRADE_MGMT',
            title: `Trailed SL to +40% Profit Lock (${pos.symbol} ${pos.otmStrike} ${pos.optionSide})`,
            detail: `Trade reached 75%+ toward 1:1 target. Locked protective SL @ Spot ${lockSpot.toFixed(1)}.`,
          }),
        };
      }
    } else if (progressRatio >= 0.5) {
      const beSpot = round2(pos.spotAtEntry);
      if (
        trailingSlSpot === null ||
        (pos.optionSide === 'PE' ? beSpot > trailingSlSpot : beSpot < trailingSlSpot)
      ) {
        trailingSlSpot = beSpot;
        workingBook = {
          ...workingBook,
          brainLogs: pushBrainLog(workingBook.brainLogs, {
            source: 'AUTO_WATCHDOG',
            category: 'OPEN_TRADE_MGMT',
            title: `Trailed SL to Breakeven (${pos.symbol} ${pos.otmStrike} ${pos.optionSide})`,
            detail: `Trade crossed 50% progress. Moved Spot SL to entry (${beSpot.toFixed(1)}) for risk-free hold.`,
          }),
        };
      }
    }

    // Active scenario / COA 2.0 post-entry trade management (news NEVER auto-exits or vetoes a trade)
    let mgmtNote: string | undefined = pos.aiLastManagedNote;
    let shouldDefendExit = false;
    let defendExitReason = '';
    const isPosBullish = pos.optionSide === 'PE'; // Selling PE at Support = Bullish
    const biasOpposite =
      (isPosBullish && coaGate.directionalBias === 'BEARISH') ||
      (!isPosBullish && coaGate.directionalBias === 'BULLISH');
    const coaOpposite = coaGate.status === 'CONFLICT' || biasOpposite;

    if (coaOpposite) {
      // Tighten SL immediately to breakeven if in profit, or cut tightly if losing past boundary
      if (spotProgress > 8) {
        const tightBe = round2(pos.spotAtEntry);
        if (
          trailingSlSpot === null ||
          (isPosBullish ? tightBe > trailingSlSpot : tightBe < trailingSlSpot)
        ) {
          trailingSlSpot = tightBe;
        }
        mgmtNote = `Alert (${nowMeta.timeLabel}): Scenario/COA flipped (${coaGate.status ?? 'CONFLICT'}) — SL tightened to entry ${tightBe.toFixed(1)} to lock capital.`;
      } else {
        const supBound = setup.supportPlan.baseStrike - INDEX_CONFIG[pos.symbol].strikeStep;
        const resBound = setup.resistancePlan.baseStrike + INDEX_CONFIG[pos.symbol].strikeStep;
        const brokenBoundary = isPosBullish
          ? livePayload.spotPrice < supBound
          : livePayload.spotPrice > resBound;
        const badLossMove = spotProgress <= -Math.max(25, pos.stopLossPoints * 0.55);
        if (brokenBoundary || badLossMove) {
          shouldDefendExit = true;
          defendExitReason = `Scenario/COA Reversal Exit (Entry S${pos.scenarioNumber} → Live S${setup.scenarioNumber} · ${coaGate.status ?? 'CONFLICT'})`;
          mgmtNote = defendExitReason;
        } else {
          mgmtNote = `Watch (${nowMeta.timeLabel}): COA ${coaGate.status ?? 'CONFLICT'} — defending within S-1 EOS (${supBound.toFixed(0)}) ↔ R+1 EOR (${resBound.toFixed(0)}).`;
        }
      }
    } else if (coaGate.newsShouldTighten && spotProgress > 12) {
      // News only tightens SL when already in profit — never forces exit
      const tightBe = round2(pos.spotAtEntry);
      if (
        trailingSlSpot === null ||
        (isPosBullish ? tightBe > trailingSlSpot : tightBe < trailingSlSpot)
      ) {
        trailingSlSpot = tightBe;
      }
      mgmtNote = `Holding (News Caution · S${setup.scenarioNumber}) — SL trailed to entry ${tightBe.toFixed(1)} (no news block/exit).`;
    } else if (coaGate.status === 'PARTIAL_ALIGN') {
      mgmtNote = `Holding (Soft Align · S${setup.scenarioNumber}) — live bias supportive, trailing SL active.`;
    } else if (coaGate.status === 'FULL_ALIGN') {
      mgmtNote = `Holding (Full Align · S${setup.scenarioNumber}) — scenario & COA 2.0 aligned with position.`;
    }

    const effectiveSlSpot =
      trailingSlSpot !== null
        ? pos.optionSide === 'PE'
          ? Math.max(pos.stopLossSpot, trailingSlSpot)
          : Math.min(pos.stopLossSpot, trailingSlSpot)
        : pos.stopLossSpot;

    if (
      liveLtp !== pos.currentLtp ||
      mtm !== pos.unrealizedPnl ||
      trailingSlSpot !== pos.trailingSlSpot ||
      mgmtNote !== pos.aiLastManagedNote
    ) {
      workingBook = {
        ...workingBook,
        positions: workingBook.positions.map((p) =>
          p.id === pos.id
            ? {
                ...p,
                currentLtp: liveLtp,
                unrealizedPnl: mtm,
                trailingSlSpot,
                aiLastManagedNote: mgmtNote,
              }
            : p
        ),
      };
      changed = true;
    }

    if (shouldDefendExit) {
      closedSidesThisTick.add(pos.zoneSide);
      const queued = queueLimitExitOrder(workingBook, pos.id, 'AI_BRAIN_EXIT', liveLtp);
      workingBook = queued.nextBook;
      const justQueued = workingBook.pendingOrders.find(
        (o) => o.status === 'PENDING_LIMIT' && o.positionId === pos.id && o.transactionType === 'BUY_TO_CLOSE'
      );
      if (justQueued) {
        workingBook = finalizePositionExitViaLimit(
          workingBook,
          { ...pos, currentLtp: liveLtp, trailingSlSpot, aiLastManagedNote: mgmtNote },
          liveLtp,
          livePayload.spotPrice,
          'CLOSED',
          defendExitReason,
          justQueued
        );
        events.push(`${defendExitReason} — Exited ${pos.otmStrike} ${pos.optionSide} @ ₹${roundToNseTick(liveLtp).toFixed(2)}`);
      }
      changed = true;
      continue;
    }

    // Trigger Target Exit via STRICT LIMIT order (Option Decay Target OR 1:1 Spot Target)
    const optionTargetHit = pos.targetOptionLtp > 0 && liveLtp > 0 && liveLtp <= pos.targetOptionLtp;
    const spotTargetHit =
      pos.optionSide === 'PE'
        ? livePayload.spotPrice >= pos.targetSpot
        : livePayload.spotPrice <= pos.targetSpot;

    if (optionTargetHit || spotTargetHit) {
      const queued = queueLimitExitOrder(workingBook, pos.id, 'TARGET_PROFIT', liveLtp);
      workingBook = queued.nextBook;
      // If liveLtp meets limit right on this tick, also allow immediate fill on next check or same tick
      const justQueued = workingBook.pendingOrders.find(
        (o) => o.positionId === pos.id && o.transactionType === 'BUY_TO_CLOSE'
      );
      if (justQueued) {
        closedSidesThisTick.add(pos.zoneSide);
        const label = optionTargetHit
          ? `Option Target Hit (₹${liveLtp.toFixed(1)} <= ₹${pos.targetOptionLtp.toFixed(1)})`
          : `1:1 Spot Target Hit (${livePayload.spotPrice.toFixed(1)})`;
        workingBook = finalizePositionExitViaLimit(
          workingBook,
          { ...pos, currentLtp: liveLtp },
          liveLtp,
          livePayload.spotPrice,
          'TARGET_HIT',
          label,
          justQueued
        );
        events.push(`${label} — Booked via LIMIT @ ₹${roundToNseTick(liveLtp).toFixed(2)}`);
      }
      changed = true;
      continue;
    }

    // Trigger SL Exit via STRICT LIMIT order (Spot / Trailing SL OR Option Spike SL)
    const spotSlBreached =
      pos.optionSide === 'PE'
        ? livePayload.spotPrice <= effectiveSlSpot
        : livePayload.spotPrice >= effectiveSlSpot;
    const optionSlBreached = pos.stopLossOptionLtp > 0 && liveLtp >= pos.stopLossOptionLtp;

    if (spotSlBreached || optionSlBreached) {
      const queued = queueLimitExitOrder(workingBook, pos.id, 'STOP_LOSS', liveLtp);
      workingBook = queued.nextBook;
      const justQueued = workingBook.pendingOrders.find(
        (o) => o.positionId === pos.id && o.transactionType === 'BUY_TO_CLOSE'
      );
      if (justQueued) {
        closedSidesThisTick.add(pos.zoneSide);
        const label = optionSlBreached
          ? `Option SL Hit (₹${liveLtp.toFixed(1)} >= ₹${pos.stopLossOptionLtp.toFixed(1)})`
          : trailingSlSpot !== null
            ? `Trailing SL Hit (${effectiveSlSpot.toFixed(1)})`
            : `${pos.stopLossPoints}-pt Spot SL Hit (${livePayload.spotPrice.toFixed(1)})`;
        workingBook = finalizePositionExitViaLimit(
          workingBook,
          { ...pos, currentLtp: liveLtp },
          liveLtp,
          livePayload.spotPrice,
          'SL_HIT',
          label,
          justQueued
        );
        events.push(`${label} — Exited via LIMIT @ ₹${roundToNseTick(liveLtp).toFixed(2)}`);
      }
      changed = true;
    }
  }

  // Step 3: Evaluate Final Trade Desk setups & auto-execute strictly LIMIT orders ONLY during 09:25 AM – 03:00 PM IST,
  // when previous data verifies the scenario, AND when COA Result is FULL_ALIGN OR PARTIAL_ALIGN (Soft Align — never CONFLICT/opposite).
  const candidates = buildPaperTradeCandidates(setup, livePayload, anchor924Data, workingBook, manualEsrValue);
  const coaScenarioMatches =
    typeof coaGate.scenarioNumber !== 'number' || coaGate.scenarioNumber === setup.scenarioNumber;
  const coaGatePassed =
    coaGate.aligned === true &&
    coaGate.status !== 'CONFLICT' &&
    coaGate.status !== 'UNDEFINED_WAIT' &&
    coaGate.directionalBias !== 'CONFUSION' &&
    coaScenarioMatches;

  if (workingBook.autoExecute && canExecuteNewTrade && scenarioVerified && coaGatePassed) {
    for (const c of candidates) {
      if (coaGate.directionalBias === 'BULLISH' && c.zoneSide !== 'SUPPORT') continue;
      if (coaGate.directionalBias === 'BEARISH' && c.zoneSide !== 'RESISTANCE') continue;
      // News NEVER blocks trade entry — only provides alignment note & tight SL caution.

      const crossedTrigger =
        typeof prevSpotPrice === 'number' &&
        (c.zoneSide === 'SUPPORT'
          ? prevSpotPrice > c.triggerSpot && livePayload.spotPrice <= c.triggerSpot
          : prevSpotPrice < c.triggerSpot && livePayload.spotPrice >= c.triggerSpot);

      if (!c.eligible || (!c.isAtZone && !crossedTrigger)) continue;
      if (closedSidesThisTick.has(c.zoneSide)) continue;
      if (workingBook.triggeredKeys.includes(c.ruleKey)) continue;

      const duplicateOpenOrPending =
        workingBook.positions.some(
          (p) =>
            p.status === 'OPEN' &&
            p.symbol === setup.symbol &&
            p.expiryDate === livePayload.expiryDate &&
            p.zoneSide === c.zoneSide &&
            p.entryRule === c.ruleType
        ) ||
        workingBook.pendingOrders.some(
          (o) => o.status === 'PENDING_LIMIT' && o.ruleKey === c.ruleKey
        );

      if (duplicateOpenOrPending && !c.isAddOnToExistingRisky) continue;

      const majorNewsTag =
        coaGate.newsMajorAlignBias === 'BULLISH'
          ? c.zoneSide === 'SUPPORT'
            ? ' · Major News Aligned ↑'
            : ' · Tight SL (vs Major ↑ News)'
          : coaGate.newsMajorAlignBias === 'BEARISH'
            ? c.zoneSide === 'RESISTANCE'
              ? ' · Major News Aligned ↓'
              : ' · Tight SL (vs Major ↓ News)'
            : '';

      const submitted = submitLimitOrderForCandidate(
        workingBook,
        c,
        setup.scenarioNumber,
        {
          entryReason: `${coaGate.status ?? 'ALIGNED'} · ${c.tierLabel} @ Spot ${livePayload.spotPrice.toFixed(1)} (${c.zoneSide === 'SUPPORT' ? 'S-1 EOS ↔ S' : 'R ↔ R+1 EOR'})${majorNewsTag}`,
          coa1Condition: coaGate.coa1Condition,
          coa2Condition: coaGate.coa2Condition,
          coaAlignmentStatus: coaGate.status,
          newsCondition: coaGate.newsCondition,
          historyContext: coaGate.historyContext,
        }
      );
      workingBook = submitted.nextBook;

      // Spot arrived at zone & live option LTP satisfies the LIMIT price -> execute immediately as a filled LIMIT trade
      const newlyPlaced = workingBook.pendingOrders.find(
        (o) => o.status === 'PENDING_LIMIT' && o.ruleKey === c.ruleKey
      );
      if (newlyPlaced && c.otmLtp > 0 && c.otmLtp >= newlyPlaced.limitPrice - 0.15) {
        const filledNow = fillLimitEntryOrderIntoBook(
          workingBook,
          newlyPlaced,
          c.otmLtp,
          livePayload.spotPrice
        );
        workingBook = filledNow.nextBook;
        events.push(`Spot ${livePayload.spotPrice.toFixed(1)} Hit ${c.tierLabel}: ${filledNow.actionMessage}`);
      } else {
        events.push(submitted.actionMessage);
      }
      changed = true;
    }

    // Step 3b: Evaluate user's Custom Spot Auto-Triggers (arrival band OR live cross)
    const step = INDEX_CONFIG[livePayload.symbol].strikeStep;
    const lotSize = livePayload.lotSize ?? INDEX_CONFIG[livePayload.symbol].lotSize;
    const armedCustom = workingBook.customSpotTriggers.filter(
      (t) =>
        t.status === 'ARMED' &&
        t.symbol === livePayload.symbol &&
        (!t.expiryDate || t.expiryDate === livePayload.expiryDate)
    );

    for (const trig of armedCustom) {
      const tolerance = Math.max(3, trig.touchTolerancePts ?? 8);
      const arrivedAtSpot = Math.abs(livePayload.spotPrice - trig.triggerSpot) <= tolerance;
      const crossedSpot =
        typeof prevSpotPrice === 'number' &&
        (trig.condition === 'LTE'
          ? prevSpotPrice > trig.triggerSpot && livePayload.spotPrice <= trig.triggerSpot
          : prevSpotPrice < trig.triggerSpot && livePayload.spotPrice >= trig.triggerSpot);

      if (!arrivedAtSpot && !crossedSpot) continue;

      const targetStrike =
        trig.optionSide === 'PE'
          ? Math.floor((livePayload.spotPrice - step * 0.35) / step) * step
          : Math.ceil((livePayload.spotPrice + step * 0.35) / step) * step;
      const { strike: otmStrike, ltp: otmLtp } = resolveOtmStrikeAndLtp(
        livePayload,
        targetStrike,
        trig.optionSide
      );
      const limitPrice = roundToNseTick(otmLtp);
      const slPts = trig.stopLossPoints || workingBook.stopLossPoints || 50;
      const stopLossSpot =
        trig.optionSide === 'PE'
          ? round2(livePayload.spotPrice - slPts)
          : round2(livePayload.spotPrice + slPts);
      const targetSpot =
        trig.optionSide === 'PE'
          ? round2(livePayload.spotPrice + slPts)
          : round2(livePayload.spotPrice - slPts);
      const optDerived = computeOptionTargetAndSl(limitPrice, slPts, trig.symbol);

      const customCandidate: PaperTradeSetupCandidate = {
        id: `CUSTOM_${trig.id}`,
        ruleKey: `CUSTOM_SPOT|${trig.id}`,
        zoneSide: trig.zoneSide,
        tierLabel: trig.lots === 2 ? 'Custom Spot (2L)' : 'Custom Spot (1L)',
        ruleType: trig.lots === 2 ? 'ULTRA_SAFE' : 'SAFE',
        eligible: true,
        optionSide: trig.optionSide,
        otmStrike,
        otmLtp,
        recommendedLimitPrice: limitPrice,
        targetOptionLtp: optDerived.targetOptionLtp,
        stopLossOptionLtp: optDerived.stopLossOptionLtp,
        lots: trig.lots,
        lotSize,
        triggerSpot: trig.triggerSpot,
        safeSpotForSl: trig.triggerSpot,
        stopLossSpot,
        targetSpot,
        distancePts: round2(Math.abs(livePayload.spotPrice - trig.triggerSpot)),
        isAtZone: true,
        isAddOnToExistingRisky: false,
        ruleSummary: `Custom Spot Trigger @ ${trig.triggerSpot.toFixed(1)}: LIMIT Sell ${trig.lots}L ${otmStrike} ${trig.optionSide} @ ₹${limitPrice.toFixed(2)}.`,
      };

      const submitted = submitLimitOrderForCandidate(
        workingBook,
        customCandidate,
        setup.scenarioNumber
      );
      workingBook = submitted.nextBook;

      const newlyPlaced = workingBook.pendingOrders.find(
        (o) => o.status === 'PENDING_LIMIT' && o.ruleKey === customCandidate.ruleKey
      );
      if (newlyPlaced && otmLtp > 0 && otmLtp >= newlyPlaced.limitPrice - 0.15) {
        const filledNow = fillLimitEntryOrderIntoBook(
          workingBook,
          newlyPlaced,
          otmLtp,
          livePayload.spotPrice
        );
        workingBook = filledNow.nextBook;
        events.push(
          `Spot ${livePayload.spotPrice.toFixed(1)} Hit Custom Trigger ${trig.triggerSpot.toFixed(1)} — Auto Sold ${trig.lots}L ${otmStrike} ${trig.optionSide} @ ₹${otmLtp.toFixed(2)}`
        );
      } else {
        events.push(submitted.actionMessage);
      }

      workingBook = {
        ...workingBook,
        customSpotTriggers: workingBook.customSpotTriggers.map((t) =>
          t.id === trig.id
            ? {
                ...t,
                status: 'EXECUTED',
                executedAtIst: nowMeta.timeLabel,
                executedContract: `${otmStrike} ${trig.optionSide}`,
                executedSpot: livePayload.spotPrice,
                executedLtp: otmLtp,
              }
            : t
        ),
      };
      changed = true;
    }
  }

  return {
    nextBook: {
      ...workingBook,
      lastUpdatedIst: changed ? nowMeta.timeLabel : workingBook.lastUpdatedIst,
    },
    candidates,
    events,
    needsAiConsultation,
  };
}

/**
 * Builds the live payload sent to the server Gemini AI Trade Brain (`/api/ai/trade-brain`).
 */
export function buildAiBrainPayload(
  book: PaperBookState,
  setup: FinalTradeDeskSetup,
  livePayload: OptionChainPayload,
  indiaVix: number | null,
  marketRukhDirection: string
): AiBrainRequestPayload {
  const nowMs = Date.now();
  const pendingOrders = book.pendingOrders
    .filter((o) => o.status === 'PENDING_LIMIT')
    .map((o) => ({
      orderId: o.id,
      symbol: o.symbol,
      optionContract: `${o.otmStrike} ${o.optionSide}`,
      transactionType: o.transactionType,
      orderType: 'LIMIT' as const,
      lots: o.lots,
      limitPrice: o.limitPrice,
      liveOptionLtp: o.liveOptionLtp,
      targetOptionLtp: o.targetOptionLtp,
      stopLossSpot: o.stopLossSpot,
      pendingAgeSec: Math.round((nowMs - o.createdAtMs) / 1000),
      retryCount: o.retryCount,
      status: o.status,
      detectedFailureReason: o.failureCause,
    }));

  const openPositions = book.positions
    .filter((p) => p.status === 'OPEN')
    .map((p) => ({
      positionId: p.id,
      symbol: p.symbol,
      optionContract: `${p.otmStrike} ${p.optionSide}`,
      ruleLabel: p.entryRule,
      lots: p.totalLots,
      avgSellLtp: p.avgSellLtp,
      liveOptionLtp: p.currentLtp,
      targetOptionLtp: p.targetOptionLtp,
      stopLossOptionLtp: p.stopLossOptionLtp,
      spotAtEntry: p.spotAtEntry,
      liveSpot: livePayload.spotPrice,
      targetSpot: p.targetSpot,
      stopLossSpot: p.stopLossSpot,
      trailingSlSpot: p.trailingSlSpot,
      unrealizedPnl: p.unrealizedPnl,
    }));

  return {
    symbol: setup.symbol,
    expiryDate: livePayload.expiryDate,
    istTime: getIstMeta().timeLabel,
    scenarioNumber: setup.scenarioNumber,
    scenarioBias: setup.scenarioBias,
    spotPrice: livePayload.spotPrice,
    anchorSupportStrike: setup.anchorSupportStrike,
    anchorSupportEos: setup.anchorSupportEos,
    anchorResistanceStrike: setup.anchorResistanceStrike,
    anchorResistanceEor: setup.anchorResistanceEor,
    supportState: setup.supportPlan.state,
    resistanceState: setup.resistancePlan.state,
    indiaVix,
    marketRukhDirection,
    pendingOrders,
    openPositions,
  };
}

/**
 * Applies structured Gemini AI Trade Brain decisions safely onto the live order book (LIMIT orders ONLY).
 */
export function applyAiBrainResponseToBook(
  book: PaperBookState,
  aiResp: AiBrainResponse,
  spotPrice: number
): { nextBook: PaperBookState; actionsTaken: string[] } {
  let workingBook: PaperBookState = {
    ...book,
    lastAiReview: aiResp,
  };
  const actionsTaken: string[] = [];

  for (const od of aiResp.orderDecisions) {
    const existing = workingBook.pendingOrders.find(
      (o) => o.id === od.orderId && o.status === 'PENDING_LIMIT'
    );
    if (!existing) continue;

    if (od.action === 'DELETE_AND_REPLACE_LIMIT') {
      const nextPrice = roundToNseTick(
        od.suggestedLimitPrice > 0 ? od.suggestedLimitPrice : existing.liveOptionLtp
      );
      const res = deleteAndReplaceLimitOrder(workingBook, existing.id, {
        errorCode: 'AI_BRAIN_REPLACE',
        failureCause: od.rootCause || od.explanation,
        newLimitPrice: nextPrice,
        source: 'AI_GEMINI',
        note: od.explanation,
      });
      workingBook = res.nextBook;
      actionsTaken.push(res.message);
    } else if (od.action === 'CANCEL_INVALID') {
      workingBook = cancelInvalidLimitOrder(
        workingBook,
        existing.id,
        od.explanation || od.rootCause,
        'AI_GEMINI'
      );
      actionsTaken.push(`AI Brain cancelled invalid LIMIT ${existing.otmStrike} ${existing.optionSide}`);
    }
  }

  for (const pd of aiResp.positionDecisions) {
    const pos = workingBook.positions.find((p) => p.id === pd.positionId && p.status === 'OPEN');
    if (!pos) continue;

    if (pd.action === 'BOOK_PROFIT_LIMIT') {
      const queued = queueLimitExitOrder(workingBook, pos.id, 'AI_BRAIN_EXIT', pos.currentLtp);
      workingBook = queued.nextBook;
      const justQueued = workingBook.pendingOrders.find(
        (o) => o.positionId === pos.id && o.transactionType === 'BUY_TO_CLOSE'
      );
      if (justQueued) {
        workingBook = finalizePositionExitViaLimit(
          workingBook,
          pos,
          pos.currentLtp,
          spotPrice,
          'TARGET_HIT',
          `AI Brain Booked Target LIMIT (${pd.explanation})`,
          justQueued
        );
        actionsTaken.push(`AI Brain booked profit via LIMIT on ${pos.otmStrike} ${pos.optionSide}`);
      }
    } else if (pd.action === 'EXIT_SL_LIMIT') {
      const queued = queueLimitExitOrder(workingBook, pos.id, 'AI_BRAIN_EXIT', pos.currentLtp);
      workingBook = queued.nextBook;
      const justQueued = workingBook.pendingOrders.find(
        (o) => o.positionId === pos.id && o.transactionType === 'BUY_TO_CLOSE'
      );
      if (justQueued) {
        workingBook = finalizePositionExitViaLimit(
          workingBook,
          pos,
          pos.currentLtp,
          spotPrice,
          'SL_HIT',
          `AI Brain SL Exit LIMIT (${pd.explanation})`,
          justQueued
        );
        actionsTaken.push(`AI Brain exited SL via LIMIT on ${pos.otmStrike} ${pos.optionSide}`);
      }
    } else if (pd.action === 'TRAIL_SL') {
      const candidateTrail = pd.newTrailingSlSpot;
      const candidateOptTarget =
        pd.newTargetOptionLtp > 0 && pd.newTargetOptionLtp < pos.avgSellLtp
          ? roundToNseTick(pd.newTargetOptionLtp)
          : pos.targetOptionLtp;

      // Only tighten SL defensively in favor of safety (never widen risk!)
      const validTighterSl =
        Number.isFinite(candidateTrail) &&
        candidateTrail > 0 &&
        (pos.optionSide === 'PE'
          ? candidateTrail > pos.stopLossSpot && candidateTrail < spotPrice
          : candidateTrail < pos.stopLossSpot && candidateTrail > spotPrice);

      workingBook = {
        ...workingBook,
        positions: workingBook.positions.map((p) =>
          p.id === pos.id
            ? {
                ...p,
                trailingSlSpot: validTighterSl ? round2(candidateTrail) : p.trailingSlSpot,
                targetOptionLtp: candidateOptTarget,
                aiLastManagedNote: pd.explanation,
              }
            : p
        ),
        brainLogs: pushBrainLog(workingBook.brainLogs, {
          source: 'AI_GEMINI',
          category: 'OPEN_TRADE_MGMT',
          title: `AI Brain Adjusted ${pos.symbol} ${pos.otmStrike} ${pos.optionSide}`,
          detail: pd.explanation,
        }),
      };
      actionsTaken.push(`AI Brain tightened protection on ${pos.otmStrike} ${pos.optionSide}`);
    } else {
      workingBook = {
        ...workingBook,
        positions: workingBook.positions.map((p) =>
          p.id === pos.id ? { ...p, aiLastManagedNote: pd.explanation } : p
        ),
      };
    }
  }

  workingBook = {
    ...workingBook,
    brainLogs: pushBrainLog(workingBook.brainLogs, {
      source: 'AI_GEMINI',
      category: 'SUPERVISION',
      title: aiResp.headline,
      detail: `${aiResp.intradayBias} — ${aiResp.nextWatchInstruction}`,
    }),
    lastUpdatedIst: getIstMeta().timeLabel,
  };

  return { nextBook: workingBook, actionsTaken };
}

export interface PaperPnlSummaryBucket {
  key: string;
  label: string;
  subLabel?: string;
  totalTrades: number;
  openCount: number;
  wins: number;
  losses: number;
  realizedPnl: number;
  unrealizedPnl: number;
  netPnl: number;
}

export function buildPaperPnlBreakdowns(positions: PaperPosition[]): {
  byDate: PaperPnlSummaryBucket[];
  byWeekday: PaperPnlSummaryBucket[];
  byMonth: PaperPnlSummaryBucket[];
  bySymbol: PaperPnlSummaryBucket[];
} {
  const accumulate = (
    map: Map<string, PaperPnlSummaryBucket>,
    key: string,
    label: string,
    subLabel: string | undefined,
    pos: PaperPosition
  ) => {
    const cur = map.get(key) ?? {
      key,
      label,
      subLabel,
      totalTrades: 0,
      openCount: 0,
      wins: 0,
      losses: 0,
      realizedPnl: 0,
      unrealizedPnl: 0,
      netPnl: 0,
    };
    cur.totalTrades += 1;
    if (pos.status === 'OPEN') {
      cur.openCount += 1;
      cur.unrealizedPnl = round2(cur.unrealizedPnl + pos.unrealizedPnl);
    } else {
      cur.realizedPnl = round2(cur.realizedPnl + pos.realizedPnl);
      if (pos.realizedPnl > 0) cur.wins += 1;
      else if (pos.realizedPnl < 0) cur.losses += 1;
    }
    cur.netPnl = round2(cur.realizedPnl + cur.unrealizedPnl);
    map.set(key, cur);
  };

  const dateMap = new Map<string, PaperPnlSummaryBucket>();
  const weekdayMap = new Map<string, PaperPnlSummaryBucket>();
  const monthMap = new Map<string, PaperPnlSummaryBucket>();
  const symbolMap = new Map<string, PaperPnlSummaryBucket>();

  for (const pos of positions) {
    const dm = getPositionDateMeta(pos);
    accumulate(dateMap, dm.dateKey, dm.dateKey, dm.dayName, pos);
    accumulate(weekdayMap, dm.dayName, dm.dayName, 'Weekday Total', pos);
    accumulate(monthMap, dm.monthKey, dm.monthLabel, dm.monthKey, pos);
    accumulate(symbolMap, pos.symbol, INDEX_CONFIG[pos.symbol]?.label || pos.symbol, pos.symbol, pos);
  }

  const weekdayOrder: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };

  return {
    byDate: Array.from(dateMap.values()).sort((a, b) => b.key.localeCompare(a.key)),
    byWeekday: Array.from(weekdayMap.values()).sort(
      (a, b) => (weekdayOrder[a.key] ?? 9) - (weekdayOrder[b.key] ?? 9)
    ),
    byMonth: Array.from(monthMap.values()).sort((a, b) => b.key.localeCompare(a.key)),
    bySymbol: Array.from(symbolMap.values()).sort((a, b) => b.netPnl - a.netPnl),
  };
}
