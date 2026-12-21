import {
  analyzeOptionChain,
  computeCalibratedStrikeDiversion,
  INDEX_CONFIG,
  type AnalysisBasis,
  type Anchor924Data,
  type HistorySnapshotCandidate,
  type LtpAnalysisResult,
  type OptionChainPayload,
  type StrikeRow,
} from './ltpEngine';

export type Coa2Slope = 'UP' | 'FLAT' | 'DOWN';

export type Coa2StateCode =
  | 'CE_UP_PE_UP'
  | 'CE_UP_PE_FLAT'
  | 'CE_UP_PE_DOWN'
  | 'CE_FLAT_PE_UP'
  | 'CE_FLAT_PE_FLAT'
  | 'CE_FLAT_PE_DOWN'
  | 'CE_DOWN_PE_UP'
  | 'CE_DOWN_PE_FLAT'
  | 'CE_DOWN_PE_DOWN';

export type Coa2Bias = 'BULLISH' | 'BEARISH' | 'RANGE' | 'UNWIND_EXIT';

export type OfficialShiftState = 'Strong' | 'WTT' | 'WTB';

export type PctVelocity = 'RISING' | 'FALLING' | 'FLAT' | 'NA';

export type AlignmentStatus = 'FULL_ALIGN' | 'PARTIAL_ALIGN' | 'CONFLICT' | 'UNDEFINED_WAIT';

export type Layer2MatchVerdict = 'MATCH' | 'SOFT' | 'MISMATCH' | 'NA';

export type Layer3MatchVerdict = 'STRICT' | 'SOFT' | 'CONFLICT' | 'DISABLED';

export type TouchGateOverride = 'AUTO' | 'FIRST_HIT' | 'RETEST_2PLUS' | 'DIVERSION_EOD';

export const COA2_STATE_META: Record<
  Coa2StateCode,
  { code: Coa2StateCode; label: string; shortLabel: string; meaning: string; bias: Coa2Bias }
> = {
  CE_UP_PE_UP: {
    code: 'CE_UP_PE_UP',
    label: 'CE ↑ + PE ↑',
    shortLabel: 'CE↑ PE↑',
    meaning: 'Dono taraf writers active — Range-Bound / Sideways',
    bias: 'RANGE',
  },
  CE_FLAT_PE_FLAT: {
    code: 'CE_FLAT_PE_FLAT',
    label: 'CE → + PE →',
    shortLabel: 'CE→ PE→',
    meaning: 'OI Change Stable — Dead / Range-Bound',
    bias: 'RANGE',
  },
  CE_DOWN_PE_UP: {
    code: 'CE_DOWN_PE_UP',
    label: 'CE ↓ + PE ↑',
    shortLabel: 'CE↓ PE↑',
    meaning: 'Strong Bullish — Call unwinding + Put writing',
    bias: 'BULLISH',
  },
  CE_FLAT_PE_UP: {
    code: 'CE_FLAT_PE_UP',
    label: 'CE → + PE ↑',
    shortLabel: 'CE→ PE↑',
    meaning: 'Soft Bullish — Put writing support badh raha',
    bias: 'BULLISH',
  },
  CE_DOWN_PE_FLAT: {
    code: 'CE_DOWN_PE_FLAT',
    label: 'CE ↓ + PE →',
    shortLabel: 'CE↓ PE→',
    meaning: 'Soft Bullish — Call writers exit kar rahe',
    bias: 'BULLISH',
  },
  CE_UP_PE_DOWN: {
    code: 'CE_UP_PE_DOWN',
    label: 'CE ↑ + PE ↓',
    shortLabel: 'CE↑ PE↓',
    meaning: 'Strong Bearish — Call writing + Put unwinding',
    bias: 'BEARISH',
  },
  CE_UP_PE_FLAT: {
    code: 'CE_UP_PE_FLAT',
    label: 'CE ↑ + PE →',
    shortLabel: 'CE↑ PE→',
    meaning: 'Soft Bearish — Call writing resistance badh raha',
    bias: 'BEARISH',
  },
  CE_FLAT_PE_DOWN: {
    code: 'CE_FLAT_PE_DOWN',
    label: 'CE → + PE ↓',
    shortLabel: 'CE→ PE↓',
    meaning: 'Soft Bearish — Put writers exit kar rahe',
    bias: 'BEARISH',
  },
  CE_DOWN_PE_DOWN: {
    code: 'CE_DOWN_PE_DOWN',
    label: 'CE ↓ + PE ↓',
    shortLabel: 'CE↓ PE↓',
    meaning: 'Confusion / Short Covering & Unwinding — Dono side exit',
    bias: 'UNWIND_EXIT',
  },
};

export interface OfficialCoaMatrixRow {
  number: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  code: string;
  supportState: OfficialShiftState;
  resistanceState: OfficialShiftState;
  structureBias: string;
  directionalBias: 'BULLISH' | 'BEARISH' | 'RANGE' | 'CONFUSION';
  strictMatch: Coa2StateCode[];
  softMatch: Coa2StateCode[];
  directConflict: Coa2StateCode[];
  disabled?: boolean;
  tradeHint: string;
}

/**
 * Exact Official LTP Calculator 9×9 Alignment Matrix as specified:
 * - Official WTT = Weak Towards Top (shifting toward HIGHER strike price -> Bullish)
 * - Official WTB = Weak Towards Bottom (shifting toward LOWER strike price -> Bearish)
 */
export const OFFICIAL_COA_MATRIX: OfficialCoaMatrixRow[] = [
  {
    number: 1,
    code: 'COA 1.1',
    supportState: 'Strong',
    resistanceState: 'Strong',
    structureBias: 'Range-Bound',
    directionalBias: 'RANGE',
    strictMatch: ['CE_UP_PE_UP', 'CE_FLAT_PE_FLAT'],
    softMatch: ['CE_FLAT_PE_UP', 'CE_UP_PE_FLAT'],
    directConflict: ['CE_DOWN_PE_UP', 'CE_UP_PE_DOWN', 'CE_DOWN_PE_DOWN'],
    tradeHint: 'Reversal trade only: EOS par CE / EOR par PE (2nd+ hit).',
  },
  {
    number: 2,
    code: 'COA 1.2',
    supportState: 'Strong',
    resistanceState: 'WTT',
    structureBias: 'Bullish',
    directionalBias: 'BULLISH',
    strictMatch: ['CE_DOWN_PE_UP'],
    softMatch: ['CE_FLAT_PE_UP', 'CE_DOWN_PE_FLAT'],
    directConflict: ['CE_UP_PE_DOWN', 'CE_UP_PE_FLAT', 'CE_DOWN_PE_DOWN'],
    tradeHint: 'Bottom/EOS/EOD se sirf CALL (CE) dekho — Put avoid.',
  },
  {
    number: 3,
    code: 'COA 1.3',
    supportState: 'Strong',
    resistanceState: 'WTB',
    structureBias: 'Bearish',
    directionalBias: 'BEARISH',
    strictMatch: ['CE_UP_PE_DOWN'],
    softMatch: ['CE_UP_PE_FLAT', 'CE_FLAT_PE_DOWN'],
    directConflict: ['CE_DOWN_PE_UP', 'CE_FLAT_PE_UP', 'CE_DOWN_PE_DOWN'],
    tradeHint: 'Top/EOR/EOD se sirf PUT (PE) dekho — Call avoid.',
  },
  {
    number: 4,
    code: 'COA 1.4',
    supportState: 'WTB',
    resistanceState: 'Strong',
    structureBias: 'Bearish',
    directionalBias: 'BEARISH',
    strictMatch: ['CE_UP_PE_DOWN'],
    softMatch: ['CE_UP_PE_FLAT', 'CE_FLAT_PE_DOWN'],
    directConflict: ['CE_DOWN_PE_UP', 'CE_FLAT_PE_UP', 'CE_DOWN_PE_DOWN'],
    tradeHint: 'Top/EOR/EOD se sirf PUT (PE) dekho — Support toot sakta hai.',
  },
  {
    number: 5,
    code: 'COA 1.5',
    supportState: 'WTT',
    resistanceState: 'Strong',
    structureBias: 'Bullish',
    directionalBias: 'BULLISH',
    strictMatch: ['CE_DOWN_PE_UP'],
    softMatch: ['CE_FLAT_PE_UP', 'CE_DOWN_PE_FLAT'],
    directConflict: ['CE_UP_PE_DOWN', 'CE_UP_PE_FLAT', 'CE_DOWN_PE_DOWN'],
    tradeHint: 'Bottom/EOS/EOD se sirf CALL (CE) dekho — Resistance break bias.',
  },
  {
    number: 6,
    code: 'COA 1.6',
    supportState: 'WTB',
    resistanceState: 'WTB',
    structureBias: 'Strong Bearish (Bloodbath)',
    directionalBias: 'BEARISH',
    strictMatch: ['CE_UP_PE_DOWN'],
    softMatch: ['CE_UP_PE_FLAT'],
    directConflict: ['CE_DOWN_PE_UP', 'CE_FLAT_PE_UP', 'CE_DOWN_PE_FLAT', 'CE_DOWN_PE_DOWN'],
    tradeHint: 'Sirf Top/EOR se PUT (PE) — bottom catching strictly avoid.',
  },
  {
    number: 7,
    code: 'COA 1.7',
    supportState: 'WTT',
    resistanceState: 'WTT',
    structureBias: 'Strong Bullish (Bull Run)',
    directionalBias: 'BULLISH',
    strictMatch: ['CE_DOWN_PE_UP'],
    softMatch: ['CE_FLAT_PE_UP'],
    directConflict: ['CE_UP_PE_DOWN', 'CE_UP_PE_FLAT', 'CE_FLAT_PE_DOWN', 'CE_DOWN_PE_DOWN'],
    tradeHint: 'Sirf Bottom/EOS se CALL (CE) — top shorting strictly avoid.',
  },
  {
    number: 8,
    code: 'COA 1.8',
    supportState: 'WTB',
    resistanceState: 'WTT',
    structureBias: 'Confusion (Expanding)',
    directionalBias: 'CONFUSION',
    strictMatch: [],
    softMatch: [],
    directConflict: [],
    disabled: true,
    tradeHint: 'Alignment OFF — Shift settle hokar COA 1.2–1.7 banne ka wait karo.',
  },
  {
    number: 9,
    code: 'COA 1.9',
    supportState: 'WTT',
    resistanceState: 'WTB',
    structureBias: 'Confusion (Squeezing)',
    directionalBias: 'CONFUSION',
    strictMatch: [],
    softMatch: [],
    directConflict: [],
    disabled: true,
    tradeHint: 'Alignment OFF — Shift settle hokar COA 1.2–1.7 banne ka wait karo.',
  },
];

export interface StrikeCoa2Reading {
  role: 'ATM_ANCHOR' | 'ATM_MINUS_1' | 'ATM_PLUS_1' | 'SUPPORT_EOS' | 'RESISTANCE_EOR';
  roleLabel: string;
  strike: number;
  ceDelta: number;
  peDelta: number;
  ceSlope: Coa2Slope;
  peSlope: Coa2Slope;
  state: Coa2StateCode;
  stateLabel: string;
  shortLabel: string;
  meaning: string;
  bias: Coa2Bias;
  deltaSource: 'ROLLING' | 'INTRADAY_FALLBACK';
}

export interface Layer1Result {
  passed: boolean;
  capped: boolean;
  contradiction: boolean;
  anchor: StrikeCoa2Reading;
  atmMinus1: StrikeCoa2Reading | null;
  atmPlus1: StrikeCoa2Reading | null;
  supportBoundary: StrikeCoa2Reading | null;
  resistanceBoundary: StrikeCoa2Reading | null;
  notes: string[];
}

export interface Layer2Item {
  side: 'Support' | 'Resistance';
  strike: number;
  targetStrike: number | null;
  officialState: OfficialShiftState;
  livePct: number;
  prevPct: number | null;
  pctDelta: number | null;
  velocity: PctVelocity;
  trueForce: string;
  expectedCoa2: string;
  mismatchCoa2: string;
  actualCoa2: string;
  verdict: Layer2MatchVerdict;
  reason: string;
}

export interface Layer2Result {
  overallVerdict: Layer2MatchVerdict;
  items: Layer2Item[];
  summary: string;
}

export interface Layer3Result {
  matrixRow: OfficialCoaMatrixRow;
  anchorState: Coa2StateCode;
  verdict: Layer3MatchVerdict;
  reason: string;
}

export interface GateCheck {
  id: 'time' | 'touch' | 'noise' | 'persistence';
  label: string;
  passed: boolean;
  disabled?: boolean;
  valueText: string;
  detail: string;
}

export interface Layer4Result {
  allPassed: boolean;
  timeGate: GateCheck;
  touchGate: GateCheck;
  noiseGate: GateCheck;
  persistenceGate: GateCheck;
  istTimeLabel: string;
  rollingWindowLabel: string;
  deadbandContracts: number;
  holdCount: number;
  requiredHold: number;
  eosTouchCount: number;
  eorTouchCount: number;
}

export interface ShiftMemorySide {
  side: 'Support' | 'Resistance';
  livePrimaryStrike: number;
  liveSecondaryStrike: number | null;
  liveSecondaryPct: number;
  originStrike: number | null;
  originTimestamp: string | null;
  prevSecondaryPct: number | null;
  isPostShiftResidue: boolean;
  trueOfficialState: OfficialShiftState;
  noteHindi: string;
}

export interface ScenarioWindowCheck {
  windowLabel: string;
  windowMinutes: number;
  timestamp: string;
  scenarioNumber: number;
  scenarioCode: string;
  directionalBias: 'BULLISH' | 'BEARISH' | 'RANGE' | 'CONFUSION';
  matchesLive: boolean;
}

export interface ScenarioVerification {
  previousSnapshotFound: boolean;
  previousTimestamp: string | null;
  previousScenarioNumber: number | null;
  liveScenarioNumber: number;
  verified: boolean;
  checkedWindows?: ScenarioWindowCheck[];
  windowsSummary?: string;
  verdictHindi: string;
}

export interface CoaAlignmentResult {
  status: AlignmentStatus;
  shouldTradeTag: 'WAIT' | 'NO_TRADE' | 'CAUTION' | 'READY';
  headline: string;
  tradeActionHindi: string;
  whenToEnterHindi: string;
  coa1SummaryHindi: string;
  coa2SummaryHindi: string;
  suggestedLevelNote: string;
  reasons: string[];
  officialSupportState: OfficialShiftState;
  officialResistanceState: OfficialShiftState;
  officialScenario: OfficialCoaMatrixRow;
  scenarioVerification?: ScenarioVerification;
  shiftMemory?: {
    support: ShiftMemorySide;
    resistance: ShiftMemorySide;
  };
  layer1: Layer1Result;
  layer2: Layer2Result;
  layer3: Layer3Result;
  layer4: Layer4Result;
  computedAtIst: string;
  baselineSourceLabel: string | null;
  baselineTimestamp: string | null;
}

const DEADBAND_ROLLING_CONTRACTS = 1500;
const DEADBAND_INTRADAY_FALLBACK = 5000;
const REQUIRED_HOLD_SNAPSHOTS = 2;

// Temporarily paused per user request — do not interfere with trade execution until re-enabled
export const ENABLE_TOUCH_GATE = false;
export const ENABLE_DATA_PERSISTENCE_GATE = false;

function toOfficialShiftState(
  primaryStrike: number,
  secondaryStrike: number | null,
  rawState: 'Strong' | 'WTT' | 'WTB'
): OfficialShiftState {
  if (rawState === 'Strong' || secondaryStrike === null || secondaryStrike === primaryStrike) {
    return 'Strong';
  }
  // Official LTP Calculator convention: higher strike = WTT (Bullish), lower strike = WTB (Bearish)
  return secondaryStrike > primaryStrike ? 'WTT' : 'WTB';
}

function getOfficialScenario(
  supportState: OfficialShiftState,
  resistanceState: OfficialShiftState
): OfficialCoaMatrixRow {
  return (
    OFFICIAL_COA_MATRIX.find(
      (r) => r.supportState === supportState && r.resistanceState === resistanceState
    ) ?? OFFICIAL_COA_MATRIX[0]
  );
}

function classifySlope(delta: number, deadband: number): Coa2Slope {
  if (delta >= deadband) return 'UP';
  if (delta <= -deadband) return 'DOWN';
  return 'FLAT';
}

function toCoa2StateCode(ceSlope: Coa2Slope, peSlope: Coa2Slope): Coa2StateCode {
  return `CE_${ceSlope}_PE_${peSlope}` as Coa2StateCode;
}

function getIstMinutesAndLabel(date: Date): {
  minutes: number;
  isWeekday: boolean;
  dateKey: string;
  timeLabel: string;
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
  }).format(date);

  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  const y = get('year');
  const m = get('month');
  const d = get('day');
  const hh = Number(get('hour')) % 24;
  const mm = Number(get('minute'));
  const ss = get('second');
  return {
    minutes: hh * 60 + mm,
    isWeekday: weekday !== 'Sat' && weekday !== 'Sun',
    dateKey: `${y}-${m}-${d}`,
    timeLabel: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${ss} IST`,
  };
}

function formatIstDateKey(ms: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(ms));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function pickRollingBaseline(
  candidates: HistorySnapshotCandidate[],
  nowMs: number
): HistorySnapshotCandidate | null {
  const earlier = candidates
    .filter((c) => c.strikes.length > 0 && nowMs - c.capturedAtMs >= 60_000)
    .sort((a, b) => a.capturedAtMs - b.capturedAtMs);
  if (earlier.length === 0) return null;

  // Prefer snapshot closest to ~5-10 min ago so OI delta isn't noisy 3-sec tick or overly stale 3-hr data
  const targetMs = nowMs - 8 * 60_000;
  let best = earlier[earlier.length - 1];
  let bestDiff = Math.abs(best.capturedAtMs - targetMs);
  for (const c of earlier) {
    if (nowMs - c.capturedAtMs > 45 * 60_000) continue;
    const diff = Math.abs(c.capturedAtMs - targetMs);
    if (diff < bestDiff) {
      best = c;
      bestDiff = diff;
    }
  }
  return best;
}

function getSideMetricValue(row: StrikeRow, side: 'PE' | 'CE', basis: AnalysisBasis): number {
  const oi = side === 'PE' ? Math.max(0, row.peOi) : Math.max(0, row.ceOi);
  const vol = side === 'PE' ? Math.max(0, row.peVol) : Math.max(0, row.ceVol);
  if (basis === 'oi') return oi;
  if (basis === 'volume') return vol;
  return oi + vol;
}

function getTopStrikeForSide(
  strikes: StrikeRow[],
  side: 'PE' | 'CE',
  basis: AnalysisBasis
): { primaryStrike: number; maxValue: number; pctMap: Map<number, number> } | null {
  if (strikes.length === 0) return null;
  let primaryStrike = strikes[0].strike;
  let maxValue = -1;
  for (const row of strikes) {
    const val = getSideMetricValue(row, side, basis);
    if (val > maxValue) {
      maxValue = val;
      primaryStrike = row.strike;
    }
  }
  if (maxValue <= 0) return null;
  const pctMap = new Map<number, number>();
  for (const row of strikes) {
    pctMap.set(row.strike, (getSideMetricValue(row, side, basis) / maxValue) * 100);
  }
  return { primaryStrike, maxValue, pctMap };
}

/**
 * Historical Shift Memory (Post-Shift Residue Detector):
 * Scans past 10–45m (up to 60m) snapshots to detect if a live yellow secondary strike (>=75%)
 * was previously the 100% primary strike and is now fading (e.g., 100% -> 98% -> 95%).
 * If so, it is post-shift residue — NOT a reverse WTT/WTB! True direction is originStrike -> livePrimaryStrike.
 * Applies symmetrically to both PE (Support) and CE (Resistance) across OI, Volume, or combined basis.
 */
function detectHistoricalShiftMemorySide(params: {
  side: 'Support' | 'Resistance';
  optionSide: 'PE' | 'CE';
  livePrimaryStrike: number;
  liveSecondaryStrike: number | null;
  liveSecondaryPct: number;
  naiveOfficialState: OfficialShiftState;
  sortedHistory: HistorySnapshotCandidate[];
  nowMs: number;
  basis: AnalysisBasis;
}): ShiftMemorySide {
  const {
    side,
    optionSide,
    livePrimaryStrike,
    liveSecondaryStrike,
    liveSecondaryPct,
    naiveOfficialState,
    sortedHistory,
    nowMs,
    basis,
  } = params;

  const baseResult: ShiftMemorySide = {
    side,
    livePrimaryStrike,
    liveSecondaryStrike,
    liveSecondaryPct,
    originStrike: null,
    originTimestamp: null,
    prevSecondaryPct: null,
    isPostShiftResidue: false,
    trueOfficialState: naiveOfficialState,
    noteHindi:
      naiveOfficialState === 'Strong'
        ? `${side} Strong (${livePrimaryStrike}).`
        : `${side} ${naiveOfficialState} → ${liveSecondaryStrike ?? ''} (${liveSecondaryPct.toFixed(1)}%).`,
  };

  if (naiveOfficialState === 'Strong' || liveSecondaryStrike === null || liveSecondaryPct < 75) {
    return baseResult;
  }

  // Prefer snapshots inside last 60 min (covering 10–45m shifts); if fewer, inspect any earlier snapshot
  const windowSnaps = sortedHistory.filter(
    (s) => s.strikes.length > 0 && nowMs - s.capturedAtMs >= 60_000 && nowMs - s.capturedAtMs <= 60 * 60_000
  );
  const candidates =
    windowSnaps.length > 0
      ? windowSnaps
      : sortedHistory.filter((s) => s.strikes.length > 0 && nowMs - s.capturedAtMs >= 15_000);

  if (candidates.length === 0) return baseResult;

  // OI is primary — prioritize OI history so Volume-only spikes do not override true OI shift direction
  const checkBases: AnalysisBasis[] = basis === 'volume' ? ['oi', 'volume'] : ['oi'];

  let originSnap: HistorySnapshotCandidate | null = null;
  let prevSecondaryPct: number | null = null;
  let matchedBasis: AnalysisBasis | null = null;

  for (const b of checkBases) {
    let foundOrigin: HistorySnapshotCandidate | null = null;
    let lastPctForSecondary: number | null = null;
    for (const snap of candidates) {
      const top = getTopStrikeForSide(snap.strikes, optionSide, b);
      if (!top) continue;
      if (top.primaryStrike === liveSecondaryStrike) {
        foundOrigin = snap;
      }
      const p = top.pctMap.get(liveSecondaryStrike);
      if (p !== undefined) {
        lastPctForSecondary = Math.round(p * 10) / 10;
      }
    }
    if (foundOrigin) {
      originSnap = foundOrigin;
      prevSecondaryPct = lastPctForSecondary;
      matchedBasis = b;
      break;
    }
  }

  if (!originSnap) {
    // History exists and liveSecondary was never 100% — genuine fresh shift
    return {
      ...baseResult,
      noteHindi: `${side} genuine ${naiveOfficialState} (${livePrimaryStrike} → ${liveSecondaryStrike}, ${liveSecondaryPct.toFixed(1)}%) — history verified.`,
    };
  }

  // Verify the former 100% strike is actually lower/fading (not rebounding back up from a trough)
  const isFading =
    liveSecondaryPct < 99.8 &&
    (prevSecondaryPct === null || prevSecondaryPct >= liveSecondaryPct - 0.6);

  if (!isFading) {
    return baseResult;
  }

  const trueOfficialState: OfficialShiftState =
    livePrimaryStrike > liveSecondaryStrike ? 'WTT' : 'WTB';
  const basisLabel = matchedBasis === 'oi' ? 'OI' : matchedBasis === 'volume' ? 'Vol' : 'OI/Vol';

  return {
    side,
    livePrimaryStrike,
    liveSecondaryStrike,
    liveSecondaryPct,
    originStrike: liveSecondaryStrike,
    originTimestamp: originSnap.timestamp,
    prevSecondaryPct,
    isPostShiftResidue: true,
    trueOfficialState,
    noteHindi: `Post-Shift Residue (${basisLabel}): 100% pehle ${liveSecondaryStrike} par tha (${originSnap.timestamp}), ab ${livePrimaryStrike} par shift ho chuka hai aur ${liveSecondaryStrike} (${liveSecondaryPct.toFixed(1)}%) ghat raha hai. Asli direction = ${liveSecondaryStrike} → ${livePrimaryStrike} (Official ${trueOfficialState}).`,
  };
}

function buildStrikeReading(
  role: StrikeCoa2Reading['role'],
  roleLabel: string,
  strike: number,
  liveMap: Map<number, StrikeRow>,
  baselineMap: Map<number, StrikeRow> | null,
  deadband: number
): StrikeCoa2Reading | null {
  const live = liveMap.get(strike);
  if (!live) return null;

  const base = baselineMap?.get(strike);
  const useRolling = Boolean(base);
  const ceDelta = useRolling ? Math.round(live.ceOi - base!.ceOi) : Math.round(live.ceChgOi);
  const peDelta = useRolling ? Math.round(live.peOi - base!.peOi) : Math.round(live.peChgOi);
  const effectiveDeadband = useRolling ? deadband : DEADBAND_INTRADAY_FALLBACK;

  const ceSlope = classifySlope(ceDelta, effectiveDeadband);
  const peSlope = classifySlope(peDelta, effectiveDeadband);
  const state = toCoa2StateCode(ceSlope, peSlope);
  const meta = COA2_STATE_META[state];

  return {
    role,
    roleLabel,
    strike,
    ceDelta,
    peDelta,
    ceSlope,
    peSlope,
    state,
    stateLabel: meta.label,
    shortLabel: meta.shortLabel,
    meaning: meta.meaning,
    bias: meta.bias,
    deltaSource: useRolling ? 'ROLLING' : 'INTRADAY_FALLBACK',
  };
}

function evaluateLayer2Item(
  side: 'Support' | 'Resistance',
  strike: number,
  targetStrike: number | null,
  officialState: OfficialShiftState,
  livePct: number,
  prevPct: number | null,
  anchorState: Coa2StateCode
): Layer2Item {
  const pctDelta = prevPct !== null ? Math.round((livePct - prevPct) * 10) / 10 : null;
  let velocity: PctVelocity = 'NA';
  if (officialState === 'Strong') {
    velocity = 'NA';
  } else if (pctDelta === null) {
    velocity = 'NA';
  } else if (pctDelta >= 0.3) {
    velocity = 'RISING';
  } else if (pctDelta <= -0.3) {
    velocity = 'FALLING';
  } else {
    velocity = 'FLAT';
  }

  const actualCoa2 = COA2_STATE_META[anchorState].shortLabel;

  if (officialState === 'Strong') {
    return {
      side,
      strike,
      targetStrike: null,
      officialState,
      livePct,
      prevPct,
      pctDelta,
      velocity: 'NA',
      trueForce: `${side} Strong (${strike})`,
      expectedCoa2: 'CE↑ PE↑ / CE→ PE→',
      mismatchCoa2: 'CE↓ PE↓',
      actualCoa2,
      verdict: 'NA',
      reason: `${side} Strong hai — yellow box WTB/WTT active nahi hai.`,
    };
  }

  if (velocity === 'NA' || velocity === 'FLAT') {
    return {
      side,
      strike,
      targetStrike,
      officialState,
      livePct,
      prevPct,
      pctDelta,
      velocity,
      trueForce:
        velocity === 'FLAT'
          ? `${side} ${officialState} % Flat (${livePct.toFixed(1)}%)`
          : `${side} ${officialState} (${livePct.toFixed(1)}%) — baseline collecting`,
      expectedCoa2: officialState === 'WTB' ? 'Rising→ CE↑ PE↓ · Falling→ CE↓ PE↑' : 'Rising→ CE↓ PE↑ · Falling→ CE↑ PE↓',
      mismatchCoa2: 'Opposite slope',
      actualCoa2,
      verdict: 'SOFT',
      reason:
        velocity === 'FLAT'
          ? `${side} ${officialState} % ruk gaya hai (${livePct.toFixed(1)}%) — direction hold confirm nahi.`
          : `Pichla % snapshot collect ho raha hai (${livePct.toFixed(1)}%).`,
    };
  }

  // Exact 8-row table from user prompt:
  // Support/Resistance WTB: Rising => Bearish (CE↑ PE↓ / CE↑ PE→), Falling => Bullish (CE↓ PE↑ / CE→ PE↑)
  // Support/Resistance WTT: Rising => Bullish (CE↓ PE↑ / CE→ PE↑), Falling => Bearish (CE↑ PE↓ / CE↑ PE→)
  const expectsBearish =
    (officialState === 'WTB' && velocity === 'RISING') ||
    (officialState === 'WTT' && velocity === 'FALLING');

  const bestStates: Coa2StateCode[] = expectsBearish
    ? ['CE_UP_PE_DOWN', 'CE_UP_PE_FLAT']
    : ['CE_DOWN_PE_UP', 'CE_FLAT_PE_UP'];
  const mismatchStates: Coa2StateCode[] = expectsBearish
    ? ['CE_DOWN_PE_UP', 'CE_FLAT_PE_UP', 'CE_DOWN_PE_DOWN']
    : ['CE_UP_PE_DOWN', 'CE_UP_PE_FLAT', 'CE_DOWN_PE_DOWN'];

  const expectedLabel = expectsBearish ? 'CE↑ PE↓ (best) / CE↑ PE→' : 'CE↓ PE↑ (best) / CE→ PE↑';
  const mismatchLabel = expectsBearish ? 'PE↑ / CE↓ PE↑' : 'CE↑ / CE↑ PE↓';

  const forceText =
    officialState === 'WTB'
      ? velocity === 'RISING'
        ? 'Bearish pressure badh raha'
        : side === 'Support'
          ? 'Support wapas Strong (Bullish)'
          : 'Resistance Strong / Bullish tilt'
      : velocity === 'RISING'
        ? 'Bullish pressure badh raha'
        : side === 'Support'
          ? 'Support wapas Strong (Bearish tilt)'
          : 'Resistance wapas Strong (Bearish)';

  let verdict: Layer2MatchVerdict = 'SOFT';
  let reason = `${side} ${officialState} % ${velocity === 'RISING' ? 'badh' : 'ghat'} raha (${prevPct?.toFixed(1)}% → ${livePct.toFixed(1)}%), COA 2.0 soft state hai (${actualCoa2}).`;

  if (bestStates.includes(anchorState)) {
    verdict = 'MATCH';
    reason = `Exact match: ${side} ${officialState} % ${velocity === 'RISING' ? 'badh' : 'ghat'} raha aur COA 2.0 (${actualCoa2}) wahi force confirm kar raha.`;
  } else if (mismatchStates.includes(anchorState)) {
    verdict = 'MISMATCH';
    reason = `Conflict: ${side} ${officialState} % ${velocity === 'RISING' ? 'badh' : 'ghat'} raha (${forceText}), par COA 2.0 ulta (${actualCoa2}) dikha raha.`;
  }

  return {
    side,
    strike,
    targetStrike,
    officialState,
    livePct,
    prevPct,
    pctDelta,
    velocity,
    trueForce: forceText,
    expectedCoa2: expectedLabel,
    mismatchCoa2: mismatchLabel,
    actualCoa2,
    verdict,
    reason,
  };
}

function countZoneTouchesToday(
  todayCandidates: HistorySnapshotCandidate[],
  currentSpot: number,
  targetSpot: number,
  tolerance: number
): number {
  let touches = 0;
  let insideZone = false;
  for (const snap of todayCandidates) {
    const isNear = Math.abs(snap.spotPrice - targetSpot) <= tolerance;
    if (isNear && !insideZone) {
      touches += 1;
      insideZone = true;
    } else if (!isNear && Math.abs(snap.spotPrice - targetSpot) > tolerance * 1.4) {
      insideZone = false;
    }
  }
  const liveNear = Math.abs(currentSpot - targetSpot) <= tolerance;
  if (liveNear && !insideZone) {
    touches += 1;
  }
  return touches;
}

function evalSnapshotRawAlignment(
  snap: HistorySnapshotCandidate,
  prevSnap: HistorySnapshotCandidate | null,
  basis: AnalysisBasis,
  anchor924: Anchor924Data | null,
  manualEsrValue: number | null
): 'STRICT' | 'SOFT' | 'CONFLICT' | 'DISABLED' {
  const payload: OptionChainPayload = {
    symbol: snap.symbol,
    spotPrice: snap.spotPrice,
    expiryDate: snap.expiryDate,
    expiryDates: [snap.expiryDate],
    timestamp: snap.timestamp,
    source: 'nse_live',
    feedNote: snap.sourceLabel,
    strikes: snap.strikes,
  };
  const a = analyzeOptionChain(payload, basis, undefined, anchor924, true, manualEsrValue);
  const offSup = toOfficialShiftState(
    a.support.primaryStrike,
    a.support.secondaryStrike,
    a.support.state
  );
  const offRes = toOfficialShiftState(
    a.resistance.primaryStrike,
    a.resistance.secondaryStrike,
    a.resistance.state
  );
  const row = getOfficialScenario(offSup, offRes);
  if (row.disabled) return 'DISABLED';

  const liveMap = new Map(snap.strikes.map((r) => [r.strike, r]));
  const baseMap = prevSnap ? new Map(prevSnap.strikes.map((r) => [r.strike, r])) : null;
  const reading = buildStrikeReading('ATM_ANCHOR', 'ATM', a.atmStrike, liveMap, baseMap, DEADBAND_ROLLING_CONTRACTS);
  if (!reading || reading.state === 'CE_DOWN_PE_DOWN') return 'DISABLED';
  if (row.strictMatch.includes(reading.state)) return 'STRICT';
  if (row.directConflict.includes(reading.state)) return 'CONFLICT';
  if (row.softMatch.includes(reading.state)) return 'SOFT';
  return 'SOFT';
}

export function evaluateCoaAlignment(params: {
  chain: OptionChainPayload;
  analysis: LtpAnalysisResult;
  historyCandidates: HistorySnapshotCandidate[];
  basis: AnalysisBasis;
  anchor924?: Anchor924Data | null;
  manualEsrValue?: number | null;
  touchOverride?: TouchGateOverride;
  nowDate?: Date;
}): CoaAlignmentResult {
  const {
    chain,
    analysis,
    historyCandidates,
    basis,
    anchor924 = null,
    manualEsrValue = null,
    touchOverride = 'AUTO',
    nowDate = new Date(),
  } = params;

  const step = INDEX_CONFIG[chain.symbol].strikeStep;
  const nowMs = nowDate.getTime();
  const ist = getIstMinutesAndLabel(nowDate);

  const sortedHistory = [...historyCandidates]
    .filter((c) => c.symbol === chain.symbol && c.strikes.length > 0 && c.capturedAtMs <= nowMs)
    .sort((a, b) => a.capturedAtMs - b.capturedAtMs);

  const naiveSupportState = toOfficialShiftState(
    analysis.support.primaryStrike,
    analysis.support.secondaryStrike,
    analysis.support.state
  );
  const naiveResistanceState = toOfficialShiftState(
    analysis.resistance.primaryStrike,
    analysis.resistance.secondaryStrike,
    analysis.resistance.state
  );

  // Historical Shift Memory: distinguish genuine WTT/WTB from fading post-shift residue
  const supportShiftMemory = detectHistoricalShiftMemorySide({
    side: 'Support',
    optionSide: 'PE',
    livePrimaryStrike: analysis.support.primaryStrike,
    liveSecondaryStrike: analysis.support.secondaryStrike,
    liveSecondaryPct: analysis.support.secondaryPct,
    naiveOfficialState: naiveSupportState,
    sortedHistory,
    nowMs,
    basis,
  });
  const resistanceShiftMemory = detectHistoricalShiftMemorySide({
    side: 'Resistance',
    optionSide: 'CE',
    livePrimaryStrike: analysis.resistance.primaryStrike,
    liveSecondaryStrike: analysis.resistance.secondaryStrike,
    liveSecondaryPct: analysis.resistance.secondaryPct,
    naiveOfficialState: naiveResistanceState,
    sortedHistory,
    nowMs,
    basis,
  });

  const officialSupportState = supportShiftMemory.trueOfficialState;
  const officialResistanceState = resistanceShiftMemory.trueOfficialState;
  const officialScenario = getOfficialScenario(officialSupportState, officialResistanceState);

  const rollingBase = pickRollingBaseline(sortedHistory, nowMs);
  const liveMap = new Map<number, StrikeRow>(analysis.enrichedStrikes.map((r) => [r.strike, r]));
  // Ensure any strike from raw chain is also reachable
  for (const r of chain.strikes) {
    if (!liveMap.has(r.strike)) liveMap.set(r.strike, r);
  }
  const baseMap = rollingBase ? new Map(rollingBase.strikes.map((r) => [r.strike, r])) : null;

  // --- LAYER 1: 3-Strike Exact Mapping ---
  const anchorReading =
    buildStrikeReading('ATM_ANCHOR', 'Anchor (ATM)', analysis.atmStrike, liveMap, baseMap, DEADBAND_ROLLING_CONTRACTS) ?? {
      role: 'ATM_ANCHOR',
      roleLabel: 'Anchor (ATM)',
      strike: analysis.atmStrike,
      ceDelta: 0,
      peDelta: 0,
      ceSlope: 'FLAT',
      peSlope: 'FLAT',
      state: 'CE_FLAT_PE_FLAT',
      stateLabel: 'CE → + PE →',
      shortLabel: 'CE→ PE→',
      meaning: 'No strike data',
      bias: 'RANGE',
      deltaSource: 'INTRADAY_FALLBACK',
    };

  const atmMinus1 = buildStrikeReading(
    'ATM_MINUS_1',
    'Neighbor (ATM - 1)',
    analysis.atmStrike - step,
    liveMap,
    baseMap,
    DEADBAND_ROLLING_CONTRACTS
  );
  const atmPlus1 = buildStrikeReading(
    'ATM_PLUS_1',
    'Neighbor (ATM + 1)',
    analysis.atmStrike + step,
    liveMap,
    baseMap,
    DEADBAND_ROLLING_CONTRACTS
  );
  const supportBoundary = buildStrikeReading(
    'SUPPORT_EOS',
    'Boundary (Support/EOS)',
    analysis.support.primaryStrike,
    liveMap,
    baseMap,
    DEADBAND_ROLLING_CONTRACTS
  );
  const resistanceBoundary = buildStrikeReading(
    'RESISTANCE_EOR',
    'Boundary (Resistance/EOR)',
    analysis.resistance.primaryStrike,
    liveMap,
    baseMap,
    DEADBAND_ROLLING_CONTRACTS
  );

  const l1Notes: string[] = [];
  let contradiction = false;
  let capped = false;

  const anchorIsBullish = anchorReading.bias === 'BULLISH' || officialScenario.directionalBias === 'BULLISH';
  const anchorIsBearish = anchorReading.bias === 'BEARISH' || officialScenario.directionalBias === 'BEARISH';

  if (supportBoundary && anchorReading.bias !== 'RANGE' && anchorReading.bias !== 'UNWIND_EXIT') {
    if (
      supportBoundary.bias !== 'RANGE' &&
      supportBoundary.bias !== 'UNWIND_EXIT' &&
      supportBoundary.bias !== anchorReading.bias
    ) {
      contradiction = true;
      l1Notes.push(
        `Contradiction: ATM ${anchorReading.strike} (${anchorReading.shortLabel}) aur Support ${supportBoundary.strike} (${supportBoundary.shortLabel}) ulte direction me hain.`
      );
    }
  }
  if (resistanceBoundary && anchorReading.bias !== 'RANGE' && anchorReading.bias !== 'UNWIND_EXIT') {
    if (
      resistanceBoundary.bias !== 'RANGE' &&
      resistanceBoundary.bias !== 'UNWIND_EXIT' &&
      resistanceBoundary.bias !== anchorReading.bias
    ) {
      contradiction = true;
      l1Notes.push(
        `Contradiction: ATM ${anchorReading.strike} (${anchorReading.shortLabel}) aur Resistance ${resistanceBoundary.strike} (${resistanceBoundary.shortLabel}) ulte direction me hain.`
      );
    }
  }

  // COA 2.0 Extended Boundary Range Rule: Trades are ALLOWED within [Support - 1 EOS, Resistance + 1 EOR]
  const supBoundStrike = analysis.support.primaryStrike - step;
  const resBoundStrike = analysis.resistance.primaryStrike + step;
  const withinExtendedRange =
    chain.spotPrice >= supBoundStrike - step * 0.5 &&
    chain.spotPrice <= resBoundStrike + step * 0.5;
  l1Notes.push(
    `Boundary Rule: Trade zone [S-1 EOS (${supBoundStrike}) ↔ R+1 EOR (${resBoundStrike})] — Spot ${chain.spotPrice.toFixed(1)} ${withinExtendedRange ? 'zone ke andar hai (Allowed).' : 'extended zone ke bahar hai.'}`
  );

  // Only treat neighbor cap as hard cap if ATM+1/ATM-1 sits strictly outside [S-1, R+1] or strong contradiction
  if (
    anchorIsBullish &&
    !anchorIsBearish &&
    atmPlus1 &&
    atmPlus1.strike > resBoundStrike &&
    (atmPlus1.state === 'CE_UP_PE_UP' || atmPlus1.state === 'CE_UP_PE_DOWN')
  ) {
    capped = true;
    l1Notes.push(
      `CAPPED: R+1 ke upar (${atmPlus1.strike}) par ${atmPlus1.shortLabel} khada hai — ceiling block hai.`
    );
  }
  if (
    anchorIsBearish &&
    !anchorIsBullish &&
    atmMinus1 &&
    atmMinus1.strike < supBoundStrike &&
    (atmMinus1.state === 'CE_UP_PE_UP' || atmMinus1.state === 'CE_DOWN_PE_UP')
  ) {
    capped = true;
    l1Notes.push(
      `CAPPED: S-1 ke neeche (${atmMinus1.strike}) par ${atmMinus1.shortLabel} khada hai — floor block hai.`
    );
  }

  if (!contradiction && !capped) {
    l1Notes.push('ATM, Boundary aur [S-1 EOS ↔ R+1 EOR] zone me koi hard contradiction nahi hai.');
  }

  const layer1: Layer1Result = {
    passed: !contradiction && !capped,
    capped,
    contradiction,
    anchor: anchorReading,
    atmMinus1,
    atmPlus1,
    supportBoundary,
    resistanceBoundary,
    notes: l1Notes,
  };

  // --- LAYER 2: Game of Percentage × COA 2.0 ---
  const prevAnalysis = rollingBase
    ? analyzeOptionChain(
        {
          symbol: rollingBase.symbol,
          spotPrice: rollingBase.spotPrice,
          expiryDate: rollingBase.expiryDate,
          expiryDates: [rollingBase.expiryDate],
          timestamp: rollingBase.timestamp,
          source: 'nse_live',
          feedNote: rollingBase.sourceLabel,
          strikes: rollingBase.strikes,
        },
        basis,
        undefined,
        anchor924,
        true,
        manualEsrValue
      )
    : null;

  const supItem: Layer2Item = supportShiftMemory.isPostShiftResidue
    ? {
        side: 'Support',
        strike: analysis.support.primaryStrike,
        targetStrike: supportShiftMemory.originStrike,
        officialState: officialSupportState,
        livePct: analysis.support.secondaryPct,
        prevPct: supportShiftMemory.prevSecondaryPct,
        pctDelta:
          supportShiftMemory.prevSecondaryPct !== null
            ? Math.round((analysis.support.secondaryPct - supportShiftMemory.prevSecondaryPct) * 10) / 10
            : null,
        velocity: 'FALLING',
        trueForce: `Completed Shift ${supportShiftMemory.originStrike} → ${analysis.support.primaryStrike} (Residue fading)`,
        expectedCoa2: officialSupportState === 'WTT' ? 'CE↓ PE↑ (best) / CE→ PE↑' : 'CE↑ PE↓ (best) / CE↑ PE→',
        mismatchCoa2: officialSupportState === 'WTT' ? 'CE↑ / CE↑ PE↓' : 'PE↑ / CE↓ PE↑',
        actualCoa2: anchorReading.shortLabel,
        verdict:
          (officialSupportState === 'WTT' && anchorReading.bias === 'BULLISH') ||
          (officialSupportState === 'WTB' && anchorReading.bias === 'BEARISH')
            ? 'MATCH'
            : (officialSupportState === 'WTT' && anchorReading.bias === 'BEARISH') ||
                (officialSupportState === 'WTB' && anchorReading.bias === 'BULLISH')
              ? 'MISMATCH'
              : 'SOFT',
        reason: supportShiftMemory.noteHindi,
      }
    : evaluateLayer2Item(
        'Support',
        analysis.support.primaryStrike,
        analysis.support.secondaryStrike,
        officialSupportState,
        analysis.support.secondaryPct,
        prevAnalysis ? prevAnalysis.support.secondaryPct : null,
        anchorReading.state
      );

  const resItem: Layer2Item = resistanceShiftMemory.isPostShiftResidue
    ? {
        side: 'Resistance',
        strike: analysis.resistance.primaryStrike,
        targetStrike: resistanceShiftMemory.originStrike,
        officialState: officialResistanceState,
        livePct: analysis.resistance.secondaryPct,
        prevPct: resistanceShiftMemory.prevSecondaryPct,
        pctDelta:
          resistanceShiftMemory.prevSecondaryPct !== null
            ? Math.round((analysis.resistance.secondaryPct - resistanceShiftMemory.prevSecondaryPct) * 10) / 10
            : null,
        velocity: 'FALLING',
        trueForce: `Completed Shift ${resistanceShiftMemory.originStrike} → ${analysis.resistance.primaryStrike} (Residue fading)`,
        expectedCoa2: officialResistanceState === 'WTT' ? 'CE↓ PE↑ (best) / CE→ PE↑' : 'CE↑ PE↓ (best) / CE↑ PE→',
        mismatchCoa2: officialResistanceState === 'WTT' ? 'CE↑ / CE↑ PE↓' : 'PE↑ / CE↓ PE↑',
        actualCoa2: anchorReading.shortLabel,
        verdict:
          (officialResistanceState === 'WTT' && anchorReading.bias === 'BULLISH') ||
          (officialResistanceState === 'WTB' && anchorReading.bias === 'BEARISH')
            ? 'MATCH'
            : (officialResistanceState === 'WTT' && anchorReading.bias === 'BEARISH') ||
                (officialResistanceState === 'WTB' && anchorReading.bias === 'BULLISH')
              ? 'MISMATCH'
              : 'SOFT',
        reason: resistanceShiftMemory.noteHindi,
      }
    : evaluateLayer2Item(
        'Resistance',
        analysis.resistance.primaryStrike,
        analysis.resistance.secondaryStrike,
        officialResistanceState,
        analysis.resistance.secondaryPct,
        prevAnalysis ? prevAnalysis.resistance.secondaryPct : null,
        anchorReading.state
      );

  const l2Items = [supItem, resItem];
  let l2Verdict: Layer2MatchVerdict = 'NA';
  const activeVerdicts = l2Items.filter((i) => i.officialState !== 'Strong').map((i) => i.verdict);
  if (activeVerdicts.length === 0) {
    l2Verdict = 'NA';
  } else if (activeVerdicts.includes('MISMATCH')) {
    l2Verdict = 'MISMATCH';
  } else if (activeVerdicts.every((v) => v === 'MATCH')) {
    l2Verdict = 'MATCH';
  } else {
    l2Verdict = 'SOFT';
  }

  const layer2: Layer2Result = {
    overallVerdict: l2Verdict,
    items: l2Items,
    summary:
      l2Verdict === 'NA'
        ? 'Support aur Resistance dono Strong hain — WTB/WTT % velocity check required nahi.'
        : l2Verdict === 'MATCH'
          ? 'WTB/WTT % ki speed aur COA 2.0 OI slope dono ek hi taraf confirm kar rahe hain.'
          : l2Verdict === 'MISMATCH'
            ? 'Yellow box % velocity aur COA 2.0 OI slope ek-doosre ke khilaf (conflict) ja rahe hain.'
            : 'WTB/WTT % velocity ya COA 2.0 slope abhi soft/flat hai — clear acceleration ka wait karo.',
  };

  // --- Live Desk Support/Resistance EOS/EOR strictly via EOR/EOS Calculator ESR ---
  const liveEsrOffset = analysis.offsetPts927 ?? analysis.anchor924?.offsetPts927 ?? null;
  const calcCe = (strikeK: number) =>
    liveEsrOffset !== null
      ? computeCalibratedStrikeDiversion(strikeK, step, liveEsrOffset).ceDiversion
      : analysis.liveEorPrice;
  const calcPe = (strikeK: number) =>
    liveEsrOffset !== null
      ? computeCalibratedStrikeDiversion(strikeK, step, liveEsrOffset).peDiversion
      : analysis.liveEosPrice;
  const liveSupStrike = analysis.support.primaryStrike;
  const liveResStrike = analysis.resistance.primaryStrike;
  const liveCalcEos = calcPe(liveSupStrike);
  const liveCalcEor = calcCe(liveResStrike);
  const liveCalcEosMinus1 = calcPe(liveSupStrike - step);
  const liveCalcEorPlus1 = calcCe(liveResStrike + step);
  const liveRangeNote = `S-1 ${liveCalcEosMinus1.toFixed(1)} ↔ R+1 ${liveCalcEorPlus1.toFixed(1)}`;

  // --- LAYER 3: Exact 9×9 Alignment Matrix ---
  const nearTol = chain.spotPrice * 0.0014;
  const nearEos = Math.abs(chain.spotPrice - liveCalcEos) <= nearTol;
  const nearEor = Math.abs(chain.spotPrice - liveCalcEor) <= nearTol;

  let l3Verdict: Layer3MatchVerdict = 'SOFT';
  let l3Reason = '';

  if (officialScenario.disabled) {
    l3Verdict = 'DISABLED';
    l3Reason = `${officialScenario.code} (${officialScenario.structureBias}) me Alignment OFF rehta hai.`;
  } else if (anchorReading.state === 'CE_DOWN_PE_DOWN') {
    l3Verdict = 'CONFLICT';
    l3Reason = 'COA 2.0 CE ↓ + PE ↓ (Unwinding/Confusion) — dono taraf se exit ho raha hai.';
  } else if (officialScenario.strictMatch.includes(anchorReading.state)) {
    l3Verdict = 'STRICT';
    l3Reason = `${officialScenario.code} (${officialScenario.structureBias}) aur COA 2.0 (${anchorReading.shortLabel}) STRICT MATCH hain.`;
  } else if (officialScenario.directConflict.includes(anchorReading.state)) {
    l3Verdict = 'CONFLICT';
    l3Reason = `Direct Conflict: ${officialScenario.code} (${officialScenario.structureBias}) ke khilaf COA 2.0 (${anchorReading.shortLabel}) aa raha hai.`;
  } else if (
    officialScenario.number === 1 &&
    ((nearEos && anchorReading.peSlope === 'UP') || (nearEor && anchorReading.ceSlope === 'UP'))
  ) {
    l3Verdict = 'SOFT';
    l3Reason = `COA 1.1 range edge par side match (${nearEos ? 'EOS par PE↑' : 'EOR par CE↑'}) — half weight.`;
  } else if (officialScenario.softMatch.includes(anchorReading.state)) {
    l3Verdict = 'SOFT';
    l3Reason = `${officialScenario.code} ke saath COA 2.0 (${anchorReading.shortLabel}) soft align (half weight) hai.`;
  } else {
    l3Verdict = 'SOFT';
    l3Reason = `${officialScenario.code} aur COA 2.0 (${anchorReading.shortLabel}) partial state me hain.`;
  }

  const layer3: Layer3Result = {
    matrixRow: officialScenario,
    anchorState: anchorReading.state,
    verdict: l3Verdict,
    reason: l3Reason,
  };

  // --- LAYER 4: 4 Gatekeeper Rules ---
  // 1) Time Gate: 09:25 AM – 03:00 PM IST (565..900 mins, Mon–Fri; 03:10 PM auto square-off)
  const timePassed = ist.isWeekday && ist.minutes >= 9 * 60 + 25 && ist.minutes <= 15 * 60;
  const timeGate: GateCheck = {
    id: 'time',
    label: 'Time Gate (09:25 – 15:00 IST)',
    passed: timePassed,
    valueText: ist.timeLabel,
    detail: timePassed
      ? 'Active market execution window (09:25 AM – 03:00 PM IST; 03:10 PM auto square-off).'
      : '09:25 AM se pehle ya 03:00 PM ke baad (ya weekend par) trade allowed nahi hai — 03:10 PM par open trades auto square-off.',
  };

  // 2) Touch Gate: EOS/EOR 1st hit skipped; 2nd+ retest, Diversion/EOD, or COA 1.1 Range-Bound valid
  const todayCandidates = sortedHistory.filter((c) => formatIstDateKey(c.capturedAtMs) === ist.dateKey);
  const eosTouchCount = countZoneTouchesToday(todayCandidates, chain.spotPrice, liveCalcEos, nearTol);
  const eorTouchCount = countZoneTouchesToday(todayCandidates, chain.spotPrice, liveCalcEor, nearTol);
  const activeTouches = Math.max(nearEos ? eosTouchCount : 0, nearEor ? eorTouchCount : 0, eosTouchCount, eorTouchCount);

  let touchPassed = true;
  let touchValue = `EOS:${eosTouchCount} · EOR:${eorTouchCount}`;
  let touchDetail = '';

  if (touchOverride === 'FIRST_HIT') {
    touchPassed = false;
    touchValue = '1st Hit (Manual)';
    touchDetail = 'EOS/EOR 1st hit par COA 2.0 check skip hota hai — 2nd retest ka wait karo.';
  } else if (touchOverride === 'RETEST_2PLUS') {
    touchPassed = true;
    touchValue = '2nd+ Retest (Manual)';
    touchDetail = 'Retest / 2nd+ hit confirmed — COA 2.0 alignment valid hai.';
  } else if (touchOverride === 'DIVERSION_EOD') {
    touchPassed = true;
    touchValue = 'Diversion/EOD (Manual)';
    touchDetail = 'Diversion / End of Diversion zone confirmed — COA 2.0 alignment valid hai.';
  } else {
    if (officialScenario.number === 1) {
      touchPassed = true;
      touchValue = `Range (1.1) · E${eosTouchCount}/R${eorTouchCount}`;
      touchDetail = 'COA 1.1 Range-Bound zone me COA 2.0 check valid hai.';
    } else if (nearEos && eosTouchCount <= 1) {
      touchPassed = false;
      touchValue = 'EOS 1st Hit';
      touchDetail = 'EOS ka 1st hit chal raha hai — COA 2.0 skip, 2nd+ retest ya EOD ka wait karo.';
    } else if (nearEor && eorTouchCount <= 1) {
      touchPassed = false;
      touchValue = 'EOR 1st Hit';
      touchDetail = 'EOR ka 1st hit chal raha hai — COA 2.0 skip, 2nd+ retest ya EOD ka wait karo.';
    } else if (!nearEos && !nearEor) {
      touchPassed = true;
      touchValue = `Mid-Zone · E${eosTouchCount}/R${eorTouchCount}`;
      touchDetail = 'Spot EOS/EOR edge par nahi hai — level touch/retest par confirmation final karein.';
    } else {
      touchPassed = true;
      touchValue = `Retest (${activeTouches}x)`;
      touchDetail = `Zone 2nd+ hit (${activeTouches}x) — retest confirmed.`;
    }
  }

  const touchGate: GateCheck = ENABLE_TOUCH_GATE
    ? {
        id: 'touch',
        label: 'Touch Gate (EOS / EOR)',
        passed: touchPassed,
        valueText: touchValue,
        detail: touchDetail,
      }
    : {
        id: 'touch',
        label: 'Touch Gate (EOS / EOR)',
        passed: true,
        disabled: true,
        valueText: 'OFF (Bypassed)',
        detail: 'Temporarily OFF — trade execution me interfere nahi karega.',
      };
  if (!ENABLE_TOUCH_GATE) {
    touchPassed = true;
  }

  // 3) OI Delta Noise Gate (rolling window + deadband)
  const elapsedMin = rollingBase ? Math.max(1, Math.round((nowMs - rollingBase.capturedAtMs) / 60_000)) : 0;
  const noisePassed = Boolean(rollingBase);
  const rollingWindowLabel = rollingBase ? `${elapsedMin}m rolling` : 'Intraday fallback';
  const noiseGate: GateCheck = {
    id: 'noise',
    label: 'OI Delta Noise Gate',
    passed: noisePassed,
    valueText: rollingBase ? `±${DEADBAND_ROLLING_CONTRACTS.toLocaleString('en-IN')} (${elapsedMin}m)` : 'No rolling base',
    detail: rollingBase
      ? `Last ${elapsedMin}m net change vs ${rollingBase.timestamp} (${rollingBase.sourceLabel}). ±${DEADBAND_ROLLING_CONTRACTS.toLocaleString('en-IN')} se kam change STABLE (→).`
      : 'Abhi ≥1 min purana snapshot nahi mila — pehla rolling baseline bante hi gate PASS hoga.',
  };

  // 4) Data Persistence Check (consecutive snapshots hold)
  const recentTail = sortedHistory.slice(-3);
  let holdCount = 0;
  const liveRawType = l3Verdict;
  if (liveRawType === 'STRICT' || liveRawType === 'SOFT') {
    holdCount = 1; // Current live frame counts as 1
    for (let i = recentTail.length - 1; i >= 0; i--) {
      const snap = recentTail[i];
      const prev = i > 0 ? recentTail[i - 1] : sortedHistory[sortedHistory.length - 4] ?? null;
      if (!prev || snap.capturedAtMs === prev.capturedAtMs) continue;
      const snapVerdict = evalSnapshotRawAlignment(snap, prev, basis, anchor924, manualEsrValue);
      if (snapVerdict === liveRawType || (liveRawType === 'STRICT' && snapVerdict === 'SOFT')) {
        holdCount += 1;
      } else {
        break;
      }
    }
  }
  const persistencePassed = ENABLE_DATA_PERSISTENCE_GATE
    ? holdCount >= REQUIRED_HOLD_SNAPSHOTS
    : true;
  const persistenceGate: GateCheck = ENABLE_DATA_PERSISTENCE_GATE
    ? {
        id: 'persistence',
        label: 'Data Persistence (No 1-Tick Flip)',
        passed: persistencePassed,
        valueText: `${Math.min(holdCount, 3)}/3 snapshots`,
        detail: persistencePassed
          ? `Signal lagatar ${Math.min(holdCount, 3)} snapshots se hold kar raha hai.`
          : 'Signal ko kam se kam 2–3 lagatar snapshots tak hold karna zaroori hai.',
      }
    : {
        id: 'persistence',
        label: 'Data Persistence (No 1-Tick Flip)',
        passed: true,
        disabled: true,
        valueText: 'OFF (Bypassed)',
        detail: 'Temporarily OFF — trade execution me interfere nahi karega.',
      };

  const layer4: Layer4Result = {
    allPassed: timePassed && touchPassed && noisePassed && persistencePassed,
    timeGate,
    touchGate,
    noiseGate,
    persistenceGate,
    istTimeLabel: ist.timeLabel,
    rollingWindowLabel,
    deadbandContracts: rollingBase ? DEADBAND_ROLLING_CONTRACTS : DEADBAND_INTRADAY_FALLBACK,
    holdCount: Math.min(holdCount, 3),
    requiredHold: REQUIRED_HOLD_SNAPSHOTS,
    eosTouchCount,
    eorTouchCount,
  };

  // --- FINAL 4-STATE ALIGNMENT OUTPUT ---
  let status: AlignmentStatus;
  let shouldTradeTag: CoaAlignmentResult['shouldTradeTag'];
  let headline: string;
  let tradeActionHindi: string;
  let whenToEnterHindi: string;
  let suggestedLevelNote: string;
  const reasons: string[] = [];

  const isUndefinedReason =
    !timePassed ||
    !touchPassed ||
    officialScenario.disabled ||
    anchorReading.state === 'CE_DOWN_PE_DOWN';

  const isConflict = l3Verdict === 'CONFLICT' || l2Verdict === 'MISMATCH' || contradiction;

  const supS = analysis.support.primaryStrike;
  const resR = analysis.resistance.primaryStrike;
  const gapSteps = Math.round((resR - supS) / step);
  const midStrike = Math.round((supS + resR) / 2 / step) * step;

  const s1GapRuleNote =
    gapSteps >= 2
      ? `Cond 1 (Gap ${gapSteps}): S Safe @ ${supS} EOS / Risky @ ${supS + step} EOS (SL ${supS - step} EOS) · R Safe @ ${resR} EOR / Risky @ ${resR - step} EOR (SL ${resR + step} EOR).`
      : gapSteps === 0
        ? `Cond 2 (Same strike ${supS}): S Safe @ ${supS - step} EOS / Risky @ ${supS} EOS (SL ${supS - 2 * step} EOS) · R Safe @ ${resR + step} EOR / Risky @ ${resR} EOR (SL ${resR + 2 * step} EOR).`
        : `Cond 3 (Adjacent — No Risky middle): Safe ONLY @ ${supS} EOS (SL ${supS - step}) & ${resR} EOR (SL ${resR + step}).`;

  // Multi-window historical verification across 10m, 20m, 30m, 1h, 2h, 3h snapshots
  const prevOfficialSup = prevAnalysis
    ? toOfficialShiftState(
        prevAnalysis.support.primaryStrike,
        prevAnalysis.support.secondaryStrike,
        prevAnalysis.support.state
      )
    : null;
  const prevOfficialRes = prevAnalysis
    ? toOfficialShiftState(
        prevAnalysis.resistance.primaryStrike,
        prevAnalysis.resistance.secondaryStrike,
        prevAnalysis.resistance.state
      )
    : null;
  const prevOfficialScenario =
    prevOfficialSup && prevOfficialRes ? getOfficialScenario(prevOfficialSup, prevOfficialRes) : null;
  const hasResidue = supportShiftMemory.isPostShiftResidue || resistanceShiftMemory.isPostShiftResidue;
  const residueNotes: string[] = [];
  if (supportShiftMemory.isPostShiftResidue) residueNotes.push(supportShiftMemory.noteHindi);
  if (resistanceShiftMemory.isPostShiftResidue) residueNotes.push(resistanceShiftMemory.noteHindi);

  const checkWindows = [
    { label: '10m', mins: 10 },
    { label: '20m', mins: 20 },
    { label: '30m', mins: 30 },
    { label: '1h', mins: 60 },
    { label: '2h', mins: 120 },
    { label: '3h', mins: 180 },
  ];
  const checkedWindows: ScenarioWindowCheck[] = [];
  const usedTimestamps = new Set<number>();
  for (const w of checkWindows) {
    const targetMs = nowMs - w.mins * 60_000;
    const maxToleranceMs = w.mins <= 30 ? 8 * 60_000 : 35 * 60_000;
    let best: HistorySnapshotCandidate | null = null;
    let bestDiff = Infinity;
    for (const c of sortedHistory) {
      if (nowMs - c.capturedAtMs < 60_000 || c.strikes.length === 0) continue;
      if (usedTimestamps.has(c.capturedAtMs)) continue;
      const diff = Math.abs(c.capturedAtMs - targetMs);
      if (diff <= maxToleranceMs && diff < bestDiff) {
        bestDiff = diff;
        best = c;
      }
    }
    if (!best) continue;
    usedTimestamps.add(best.capturedAtMs);
    const wAnalysis = analyzeOptionChain(
      {
        symbol: best.symbol,
        spotPrice: best.spotPrice,
        expiryDate: best.expiryDate,
        expiryDates: [best.expiryDate],
        timestamp: best.timestamp,
        source: chain.source,
        feedNote: 'Multi-window check',
        strikes: best.strikes,
      },
      basis,
      undefined,
      anchor924,
      Boolean(anchor924),
      manualEsrValue
    );
    const wSup = toOfficialShiftState(
      wAnalysis.support.primaryStrike,
      wAnalysis.support.secondaryStrike,
      wAnalysis.support.state
    );
    const wRes = toOfficialShiftState(
      wAnalysis.resistance.primaryStrike,
      wAnalysis.resistance.secondaryStrike,
      wAnalysis.resistance.state
    );
    const wScen = getOfficialScenario(wSup, wRes);
    checkedWindows.push({
      windowLabel: w.label,
      windowMinutes: w.mins,
      timestamp: best.timestamp,
      scenarioNumber: wScen.number,
      scenarioCode: wScen.code,
      directionalBias: wScen.directionalBias,
      matchesLive:
        wScen.number === officialScenario.number ||
        (wScen.directionalBias === officialScenario.directionalBias &&
          wScen.directionalBias !== 'CONFUSION'),
    });
  }

  const matchedWindowsCount = checkedWindows.filter((w) => w.matchesLive).length;
  const windowsSummary =
    checkedWindows.length > 0
      ? checkedWindows
          .map((w) => `${w.windowLabel}: S${w.scenarioNumber}${w.matchesLive ? '✓' : '≠'}`)
          .join(' · ')
      : 'No 10m–3h snapshots yet';

  const recentMatch = checkedWindows.some((w) => w.windowMinutes <= 30 && w.matchesLive);
  const multiVerified =
    hasResidue ||
    recentMatch ||
    (prevOfficialScenario !== null && prevOfficialScenario.number === officialScenario.number) ||
    matchedWindowsCount >= 2;

  const scenarioVerification: ScenarioVerification =
    checkedWindows.length === 0 && (!prevOfficialScenario || !rollingBase)
      ? {
          previousSnapshotFound: false,
          previousTimestamp: null,
          previousScenarioNumber: null,
          liveScenarioNumber: officialScenario.number,
          verified: false,
          checkedWindows,
          windowsSummary,
          verdictHindi:
            'Previous 10m/20m/30m/1h–3h snapshot data abhi nahi mila — scenario confirm hone tak wait karein.',
        }
      : multiVerified
        ? {
            previousSnapshotFound: true,
            previousTimestamp: rollingBase?.timestamp ?? checkedWindows[0]?.timestamp ?? null,
            previousScenarioNumber: prevOfficialScenario?.number ?? checkedWindows[0]?.scenarioNumber ?? null,
            liveScenarioNumber: officialScenario.number,
            verified: true,
            checkedWindows,
            windowsSummary,
            verdictHindi: `Multi-window verified (${windowsSummary}) — ${officialScenario.code} genuinely ban raha hai.`,
          }
        : {
            previousSnapshotFound: true,
            previousTimestamp: rollingBase?.timestamp ?? checkedWindows[0]?.timestamp ?? null,
            previousScenarioNumber: prevOfficialScenario?.number ?? checkedWindows[0]?.scenarioNumber ?? null,
            liveScenarioNumber: officialScenario.number,
            verified: false,
            checkedWindows,
            windowsSummary,
            verdictHindi: `Scenario shift detect (${windowsSummary}) → live ${officialScenario.code} — agle snapshot hold ka wait karo.`,
          };

  if (isUndefinedReason) {
    status = 'UNDEFINED_WAIT';
    shouldTradeTag = 'WAIT';
    headline = 'UNDEFINED_WAIT — Abhi trade lena mana hai';
    tradeActionHindi = 'Abhi market me fresh trade MAT lo (WAIT mode).';
    if (!timePassed) {
      reasons.push(`Time Gate FAIL (${ist.timeLabel}): Signal sirf 09:25 AM – 03:00 PM IST me valid hai.`);
    }
    if (!touchPassed) {
      reasons.push(`Touch Gate FAIL (${touchValue}): EOS/EOR ke 1st hit par COA 2.0 skip hota hai.`);
    }
    if (officialScenario.disabled) {
      reasons.push(
        officialScenario.number === 9
          ? `${officialScenario.code} (Converging Pressure around ${midStrike}): Dono side opposite pressure — NO TRADE.`
          : `${officialScenario.code} (${officialScenario.structureBias}): Alignment OFF.`
      );
    }
    if (anchorReading.state === 'CE_DOWN_PE_DOWN') {
      reasons.push('COA 2.0 = CE ↓ + PE ↓ (Unwinding/Confusion) — dono taraf se exit ho raha hai.');
    }
    reasons.push(...residueNotes);
    reasons.push(scenarioVerification.verdictHindi);
    whenToEnterHindi = !timePassed
      ? '09:25 AM – 03:00 PM IST ke beech aane par aur dono COA match hone par hi entry dekhein.'
      : officialScenario.number === 9
        ? `Dono side ${midStrike} par takra rahi hain — normal entry avoid karein; ${midStrike} EOS se neeche ya ${midStrike} EOR se upar decisive break (history confirmed) ka wait karein.`
        : officialScenario.disabled
          ? 'Confusion khatam hokar COA 1.2–1.7 banne aur COA 2.0 saaf align hone ka wait karein.'
          : !touchPassed
            ? 'EOS/EOR ke 2nd+ hit (retest) ya Diversion/EOD par dubara check karein.'
            : 'Jab CE↓+PE↓ khatam hokar clean writer buildup dikhe tabhi entry sochein.';
    suggestedLevelNote =
      officialScenario.number === 9
        ? `Breakout Watch: < ${midStrike} EOS (${calcPe(midStrike).toFixed(1)}) / > ${midStrike} EOR (${calcCe(midStrike).toFixed(1)}) · ${liveRangeNote}`
        : `EOS ${liveCalcEos.toFixed(1)} · EOR ${liveCalcEor.toFixed(1)} (${liveRangeNote})`;
  } else if (isConflict) {
    status = 'CONFLICT';
    shouldTradeTag = 'NO_TRADE';
    headline = 'CONFLICT — Dono COA ek-doosre ko cancel kar rahe hain';
    tradeActionHindi = 'NO TRADE — Dono COA ulta signal de rahe hain, trade bilkul mat lo.';
    if (l3Verdict === 'CONFLICT') reasons.push(l3Reason);
    if (l2Verdict === 'MISMATCH') reasons.push(layer2.summary);
    if (contradiction) reasons.push(...l1Notes.filter((n) => n.startsWith('Contradiction')));
    reasons.push(...residueNotes);
    reasons.push(scenarioVerification.verdictHindi);
    whenToEnterHindi =
      'Tab tak rukein jab tak COA 1.0 aur COA 2.0 (ATM + Boundary) ek hi direction me align hokar 2–3 snapshots tak hold na karein.';
    suggestedLevelNote = `EOS ${liveCalcEos.toFixed(1)} · EOR ${liveCalcEor.toFixed(1)} (${liveRangeNote})`;
  } else if (
    layer1.passed &&
    (l2Verdict === 'MATCH' || l2Verdict === 'NA') &&
    l3Verdict === 'STRICT' &&
    layer4.allPassed &&
    scenarioVerification.verified
  ) {
    status = 'FULL_ALIGN';
    shouldTradeTag = 'READY';
    headline = 'FULL_ALIGN — Chaaron layers zero-contradiction match!';
    if (officialScenario.directionalBias === 'BULLISH') {
      const guardTxt =
        supS + step >= resR
          ? `Risky ${supS + step} EOS avoid karo (Resistance ${resR} top-chase guard).`
          : `Risky ${supS + step} EOS sirf tab jab Spot pehle Resistance ${resR} touch na kare.`;
      tradeActionHindi = 'READY (BULLISH) — Dono COA CALL (CE) side confirm kar rahe hain (COA 1.0 aligned — Auto-trade gate OPEN).';
      whenToEnterHindi = `Safe CE @ ${supS} EOS (${liveCalcEos.toFixed(1)}) · SL ${supS - step} EOS (${liveCalcEosMinus1.toFixed(1)}). ${guardTxt} Top (${resR} EOR ${liveCalcEor.toFixed(1)}) par CE chase mat karo.`;
      suggestedLevelNote = `Bullish: EOS ${liveCalcEos.toFixed(1)} · EOR ${liveCalcEor.toFixed(1)} (${liveRangeNote})`;
    } else if (officialScenario.directionalBias === 'BEARISH') {
      const guardTxt =
        resR - step <= supS
          ? `Risky ${resR - step} EOR avoid karo (Support ${supS} bottom-catch guard).`
          : `Risky ${resR - step} EOR sirf tab jab Spot pehle Support ${supS} touch na kare.`;
      tradeActionHindi = 'READY (BEARISH) — Dono COA PUT (PE) side confirm kar rahe hain (COA 1.0 aligned — Auto-trade gate OPEN).';
      whenToEnterHindi = `Safe PE @ ${resR} EOR (${liveCalcEor.toFixed(1)}) · SL ${resR + step} EOR (${liveCalcEorPlus1.toFixed(1)}). ${guardTxt} Bottom (${supS} EOS ${liveCalcEos.toFixed(1)}) par PE catch mat karo.`;
      suggestedLevelNote = `Bearish: EOS ${liveCalcEos.toFixed(1)} · EOR ${liveCalcEor.toFixed(1)} (${liveRangeNote})`;
    } else {
      tradeActionHindi = 'READY (RANGE-BOUND) — Dono edges par reversal setup clean hai (COA 1.0 aligned — Auto-trade gate OPEN).';
      whenToEnterHindi = `${s1GapRuleNote} Beech me blind entry avoid karo.`;
      suggestedLevelNote =
        gapSteps === 1
          ? `EOS ${liveCalcEos.toFixed(1)} · EOR ${liveCalcEor.toFixed(1)} (${liveRangeNote})`
          : gapSteps === 0
            ? `S=R (${supS}): ${liveRangeNote}`
            : `EOS ${liveCalcEos.toFixed(1)} · EOR ${liveCalcEor.toFixed(1)} (${liveRangeNote})`;
    }
    reasons.push('Layer 1 PASS: ATM, Boundary aur ATM±1 strikes aligned.');
    reasons.push(layer2.summary);
    reasons.push(l3Reason);
    reasons.push(
      ENABLE_TOUCH_GATE && ENABLE_DATA_PERSISTENCE_GATE
        ? `Layer 4 PASS: Time, Touch, Noise Gate aur ${layer4.holdCount}/3 persistence hold complete.`
        : 'Layer 4 PASS: Time & Noise Gate complete (Touch Gate & Data Persistence OFF).'
    );
    if (officialScenario.number === 6 || officialScenario.number === 7) {
      reasons.push(
        hasResidue
          ? 'Shift Memory Alert: ek side post-shift residue dikha — direction adjusted.'
          : `History Verified: ${officialScenario.code} me dono sides genuine ek direction me shift hui hain.`
      );
    }
    reasons.push(...residueNotes);
    reasons.push(scenarioVerification.verdictHindi);
  } else {
    status = 'PARTIAL_ALIGN';
    shouldTradeTag = 'CAUTION';
    headline = 'PARTIAL_ALIGN (Soft Align) — Viprit nahi hai, cautious trade ALLOWED';
    tradeActionHindi =
      'SOFT ALIGN — COA 1.0 ke viprit nahi hai, Auto-Trade gate OPEN hai (tight SL & S-1 EOS ↔ R+1 EOR range follow karein).';
    if (capped) reasons.push(...l1Notes.filter((n) => n.startsWith('CAPPED')));
    if (l2Verdict === 'SOFT') reasons.push(layer2.summary);
    if (l3Verdict === 'SOFT') reasons.push(l3Reason);
    if (!noisePassed) reasons.push('Noise Gate pending: rolling 5–10m snapshot baseline banne ka wait.');
    if (!persistencePassed) {
      reasons.push(`Persistence pending: sirf ${layer4.holdCount}/3 snapshots match hue hain.`);
    }
    if (!scenarioVerification.verified) {
      reasons.push(scenarioVerification.verdictHindi);
    }
    reasons.push(...residueNotes);
    whenToEnterHindi = !scenarioVerification.verified
      ? scenarioVerification.previousSnapshotFound
        ? 'Scenario abhi change hua hai — previous data ke saath 10m hold confirmation ka wait karein.'
        : 'Previous 10m snapshot data abhi collect ho raha hai — confirmation ke baad hi entry dekhein.'
      : capped
        ? 'ATM+1 / ATM-1 par khada opposite OI cap hatne ka wait karein, warna reversal risk rahega.'
        : !noisePassed || !persistencePassed
          ? 'Agle 2–3 lagatar refresh snapshots me yahi signal hold hone ka wait karein.'
          : officialScenario.number === 1
            ? `${s1GapRuleNote} Strict COA 2.0 confirm hone par hi entry lein.`
            : 'Jab COA 2.0 soft state se strict state (CE↓+PE↑ ya CE↑+PE↓) me shift ho aur WTB/WTT % badhe tab entry dekhein.';
    suggestedLevelNote =
      officialScenario.number === 1
        ? `EOS ${liveCalcEos.toFixed(1)} · EOR ${liveCalcEor.toFixed(1)} (${liveRangeNote})`
        : officialScenario.directionalBias === 'BEARISH'
          ? `Bearish: EOR ${liveCalcEor.toFixed(1)} · SL R+1 ${liveCalcEorPlus1.toFixed(1)} (EOS ${liveCalcEos.toFixed(1)})`
          : officialScenario.directionalBias === 'BULLISH'
            ? `Bullish: EOS ${liveCalcEos.toFixed(1)} · SL S-1 ${liveCalcEosMinus1.toFixed(1)} (EOR ${liveCalcEor.toFixed(1)})`
            : `EOS ${liveCalcEos.toFixed(1)} · EOR ${liveCalcEor.toFixed(1)} (${liveRangeNote})`;
  }

  const supDirNote = supportShiftMemory.isPostShiftResidue
    ? `S shifted ${supportShiftMemory.originStrike}→${supS} (${officialSupportState} · residue)`
    : officialSupportState === 'Strong'
      ? `S Strong (${supS})`
      : `S ${officialSupportState}→${analysis.support.secondaryStrike ?? ''} (${analysis.support.secondaryPct.toFixed(1)}%)`;
  const resDirNote = resistanceShiftMemory.isPostShiftResidue
    ? `R shifted ${resistanceShiftMemory.originStrike}→${resR} (${officialResistanceState} · residue)`
    : officialResistanceState === 'Strong'
      ? `R Strong (${resR})`
      : `R ${officialResistanceState}→${analysis.resistance.secondaryStrike ?? ''} (${analysis.resistance.secondaryPct.toFixed(1)}%)`;

  const coa1SummaryHindi = `${officialScenario.code} · ${officialScenario.structureBias} — ${supDirNote} | ${resDirNote}.`;
  const coa2SummaryHindi = `ATM ${anchorReading.strike}: ${anchorReading.stateLabel} (${anchorReading.meaning}) · CE Δ ${anchorReading.ceDelta >= 0 ? '+' : ''}${anchorReading.ceDelta.toLocaleString('en-IN')}, PE Δ ${anchorReading.peDelta >= 0 ? '+' : ''}${anchorReading.peDelta.toLocaleString('en-IN')}.`;

  return {
    status,
    shouldTradeTag,
    headline,
    tradeActionHindi,
    whenToEnterHindi,
    coa1SummaryHindi,
    coa2SummaryHindi,
    suggestedLevelNote,
    reasons,
    officialSupportState,
    officialResistanceState,
    officialScenario,
    scenarioVerification,
    shiftMemory: {
      support: supportShiftMemory,
      resistance: resistanceShiftMemory,
    },
    layer1,
    layer2,
    layer3,
    layer4,
    computedAtIst: ist.timeLabel,
    baselineSourceLabel: rollingBase?.sourceLabel ?? null,
    baselineTimestamp: rollingBase?.timestamp ?? null,
  };
}
