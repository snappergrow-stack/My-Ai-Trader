export type IndexSymbol = 'NIFTY';

export type ShiftState = 'Strong' | 'WTT' | 'WTB';

export type DataSourceType = 'nse_live' | 'yahoo_derived' | 'imported_nse';

export type AnalysisBasis = 'combined' | 'oi' | 'volume';

export interface IndexMeta {
  symbol: IndexSymbol;
  label: string;
  strikeStep: number;
  lotSize: number;
  yahooTicker: string;
}

export const INDEX_CONFIG: Record<IndexSymbol, IndexMeta> = {
  NIFTY: {
    symbol: 'NIFTY',
    label: 'NIFTY 50',
    strikeStep: 50,
    lotSize: 65,
    yahooTicker: '^NSEI',
  },
};

export interface StrikeRow {
  strike: number;
  ceOi: number;
  ceChgOi: number;
  ceVol: number;
  ceLtp: number;
  ceChgLtp?: number;
  ceIv: number;
  peOi: number;
  peChgOi: number;
  peVol: number;
  peLtp: number;
  peChgLtp?: number;
  peIv: number;
}

export type BuildupType =
  | 'Short Buildup'
  | 'Long Buildup'
  | 'Short Covering'
  | 'Long Unwinding'
  | 'Neutral';

export type MarketDirection = 'Bullish' | 'Bearish' | 'Range-Bound' | 'Conflicted';

export type LookbackMinutes = 5 | 10 | 15 | 20 | 30 | 45 | 60 | 120 | 180 | 240;

export function formatLookbackShort(mins: LookbackMinutes): string {
  if (mins >= 60) {
    const hrs = mins / 60;
    return `${hrs}h`;
  }
  return `${mins}m`;
}

export function formatLookbackLong(mins: LookbackMinutes): string {
  if (mins === 60) return '1 Hour';
  if (mins === 120) return '2 Hours';
  if (mins === 180) return '3 Hours';
  if (mins === 240) return '4 Hours';
  return `${mins} Min`;
}

export interface OptionChainPayload {
  symbol: IndexSymbol;
  spotPrice: number;
  spotChange?: number;
  spotChangePct?: number;
  expiryDate: string;
  expiryDates: string[];
  lotSize?: number;
  timestamp: string;
  source: DataSourceType;
  feedNote: string;
  strikes: StrikeRow[];
}

export interface CoaScenarioRule {
  number: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  supportState: ShiftState;
  resistanceState: ShiftState;
  eosAllowed: boolean;
  eosLabel: string;
  eorAllowed: boolean;
  eorLabel: string;
  recommendedSide: 'CE' | 'PE' | 'BOTH' | 'NONE';
  bias: string;
  summary: string;
}

/**
 * Exact 9-Scenario Chart of Accuracy 1.0 Matrix from the user's attached photo.
 * Convention on NSE Option Chain (ascending strikes top -> bottom):
 * - WTT (Yellow Up Arrow ↑) = Weak Towards Top (smaller/lower strike price -> bearish pull)
 * - WTB (Yellow Down Arrow ↓) = Weak Towards Bottom (larger/higher strike price -> bullish push)
 */
export const COA_SCENARIOS: Record<number, CoaScenarioRule> = {
  1: {
    number: 1,
    supportState: 'Strong',
    resistanceState: 'Strong',
    eosAllowed: true,
    eosLabel: 'CE',
    eorAllowed: true,
    eorLabel: 'PE',
    recommendedSide: 'BOTH',
    bias: 'Range-Bound Reversal',
    summary: 'Both Support and Resistance are Strong. Buy CE at EOS and Buy PE at EOR.',
  },
  2: {
    number: 2,
    supportState: 'Strong',
    resistanceState: 'WTT',
    eosAllowed: false,
    eosLabel: 'Avoid',
    eorAllowed: true,
    eorLabel: 'Buy PE from Every EOR or EOD',
    recommendedSide: 'PE',
    bias: 'Bearish Pressure',
    summary: 'Support is Strong while Resistance is Weak Towards Top (lower strike). Buy PE from every EOR or EOD.',
  },
  3: {
    number: 3,
    supportState: 'Strong',
    resistanceState: 'WTB',
    eosAllowed: true,
    eosLabel: 'Buy CE from Every EOS or EOD',
    eorAllowed: false,
    eorLabel: 'Avoid',
    recommendedSide: 'CE',
    bias: 'Bullish Pressure',
    summary: 'Support is Strong while Resistance is Weak Towards Bottom (higher strike). Buy CE from every EOS or EOD.',
  },
  4: {
    number: 4,
    supportState: 'WTT',
    resistanceState: 'Strong',
    eosAllowed: false,
    eosLabel: 'Avoid',
    eorAllowed: true,
    eorLabel: 'Buy PE from Every EOR or EOD',
    recommendedSide: 'PE',
    bias: 'Bearish Breakdown Risk',
    summary: 'Support is Weak Towards Top (lower strike) and Resistance is Strong. Buy PE from every EOR or EOD.',
  },
  5: {
    number: 5,
    supportState: 'WTB',
    resistanceState: 'Strong',
    eosAllowed: true,
    eosLabel: 'Buy CE from Every EOS or EOD',
    eorAllowed: false,
    eorLabel: 'Avoid',
    recommendedSide: 'CE',
    bias: 'Bullish Breakout Bias',
    summary: 'Support is Weak Towards Bottom (higher strike) and Resistance is Strong. Buy CE from every EOS or EOD.',
  },
  6: {
    number: 6,
    supportState: 'WTT',
    resistanceState: 'WTT',
    eosAllowed: false,
    eosLabel: 'Avoid',
    eorAllowed: true,
    eorLabel: 'PE',
    recommendedSide: 'PE',
    bias: 'Strong Bearish Trend',
    summary: 'Both Support and Resistance are Weak Towards Top (lower strikes). Buy PE at EOR only.',
  },
  7: {
    number: 7,
    supportState: 'WTB',
    resistanceState: 'WTB',
    eosAllowed: true,
    eosLabel: 'CE',
    eorAllowed: false,
    eorLabel: 'Avoid',
    recommendedSide: 'CE',
    bias: 'Strong Bullish Trend',
    summary: 'Both Support and Resistance are Weak Towards Bottom (higher strikes). Buy CE at EOS only.',
  },
  8: {
    number: 8,
    supportState: 'WTT',
    resistanceState: 'WTB',
    eosAllowed: false,
    eosLabel: 'Avoid',
    eorAllowed: false,
    eorLabel: 'Avoid',
    recommendedSide: 'NONE',
    bias: 'Diverging / Expanding Range',
    summary: 'Support is Weak Towards Top and Resistance is Weak Towards Bottom. Red at both ends — stay out.',
  },
  9: {
    number: 9,
    supportState: 'WTB',
    resistanceState: 'WTT',
    eosAllowed: false,
    eosLabel: 'Avoid',
    eorAllowed: false,
    eorLabel: 'Avoid',
    recommendedSide: 'NONE',
    bias: 'Converging / Conflicting',
    summary: 'Support is Weak Towards Bottom and Resistance is Weak Towards Top. Red at both ends — no trade.',
  },
};

export interface StrikeEnriched extends StrikeRow {
  ceChgLtp: number;
  peChgLtp: number;
  ceOiPct: number;
  ceVolPct: number;
  peOiPct: number;
  peVolPct: number;
  ceDiversion: number;
  peDiversion: number;
  ceBuildup: BuildupType;
  peBuildup: BuildupType;
  isAtm: boolean;
  isSupport: boolean;
  isSupportSecondary: boolean;
  isResistance: boolean;
  isResistanceSecondary: boolean;
  is924Support: boolean;
  is924Resistance: boolean;
}

export interface TradeRecommendation {
  side: 'CE' | 'PE';
  actionType: 'BUY_CALL' | 'BUY_PUT';
  counterSellNote: string;
  entryZoneLabel: string;
  entrySpot: number;
  eodSpot: number | null;
  recommendedStrike: number;
  optionLtp: number;
  optionChgLtp: number;
  targetSpot: number;
  stopLossSpot: number;
  distancePts: number;
  proximity: 'AT_ZONE' | 'APPROACHING' | 'WAIT';
  oiConfirmation: string;
  rationale: string;
}

export interface SellTradeRecommendation {
  side: 'CE' | 'PE';
  strategyLabel: string;
  entryZoneLabel: string;
  entrySpot: number;
  eodSpot: number | null;
  sellStrike: number;
  sellPremiumLtp: number;
  estimatedTargetLtp: number;
  estimatedCapturePts: number;
  estimatedProfitPerLot: number;
  targetSpot: number;
  stopLossSpot: number;
  distancePts: number;
  proximity: 'AT_ZONE' | 'APPROACHING' | 'WAIT';
  oiConfirmation: string;
  rationale: string;
}

export interface Anchor924Data {
  capturedAtLabel: string;
  capturedType: 'exact_924' | 'exact_927' | 'manual_lock' | 'sheets_saved';
  payload: OptionChainPayload;
}

export interface Anchor924Summary {
  capturedAtLabel: string;
  capturedType: 'exact_924' | 'exact_927' | 'manual_lock' | 'sheets_saved';
  spotPrice: number;
  atmStrike927: number;
  atmEos927: number;
  atmEor927: number;
  offsetPts927: number;
  supportStrike: number;
  resistanceStrike: number;
  eosPrice: number;
  eorPrice: number;
  eosMinus1: number;
  eorPlus1: number;
}

export interface SideStrengthResult {
  primaryStrike: number;
  secondaryStrike: number | null;
  state: ShiftState;
  secondaryPct: number;
  metricUsed: 'OI' | 'Volume';
  buildup: BuildupType;
}

export interface LtpAnalysisResult {
  symbol: IndexSymbol;
  spotPrice: number;
  lotSize: number;
  atmStrike: number;
  imaginaryLineUpper: number;
  imaginaryLineLower: number;
  support: SideStrengthResult;
  resistance: SideStrengthResult;
  scenario: CoaScenarioRule;
  marketDirection: MarketDirection;
  directionDetail: string;
  eosPrice: number;
  eorPrice: number;
  eosMinus1: number;
  eorPlus1: number;
  liveEosPrice: number;
  liveEorPrice: number;
  offsetPts927: number | null;
  autoEsrValue: number | null;
  isManualEsrOverride: boolean;
  using924Anchor: boolean;
  anchor924: Anchor924Summary | null;
  eodLevels: { strike: number; ceDiversion: number; peDiversion: number }[];
  pcr: number;
  totalCeOi: number;
  totalPeOi: number;
  netCeChgOi: number;
  netPeChgOi: number;
  netOiDelta: number;
  avgCeLtpChg: number;
  avgPeLtpChg: number;
  enrichedStrikes: StrikeEnriched[];
  recommendations: TradeRecommendation[];
  sellRecommendations: SellTradeRecommendation[];
}

export function matchScenario(supportState: ShiftState, resistanceState: ShiftState): CoaScenarioRule {
  for (let i = 1; i <= 9; i++) {
    const rule = COA_SCENARIOS[i];
    if (rule.supportState === supportState && rule.resistanceState === resistanceState) {
      return rule;
    }
  }
  return COA_SCENARIOS[1];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function classifyBuildup(chgOi: number, chgLtp: number): BuildupType {
  if (Math.abs(chgOi) < 10 && Math.abs(chgLtp) < 0.05) return 'Neutral';
  if (chgOi > 0 && chgLtp <= 0) return 'Short Buildup';
  if (chgOi > 0 && chgLtp > 0) return 'Long Buildup';
  if (chgOi < 0 && chgLtp >= 0) return 'Short Covering';
  return 'Long Unwinding';
}

export function computeDiversion(row: StrikeRow, strikeStep: number): { ceDiversion: number; peDiversion: number } {
  const totalLtp = row.ceLtp + row.peLtp;
  if (totalLtp <= 0.01) {
    return {
      ceDiversion: round2(row.strike + strikeStep * 0.35),
      peDiversion: round2(row.strike - strikeStep * 0.35),
    };
  }
  const ceRatio = Math.min(0.85, Math.max(0.12, row.ceLtp / totalLtp));
  const peRatio = Math.min(0.85, Math.max(0.12, row.peLtp / totalLtp));
  return {
    ceDiversion: round2(row.strike + ceRatio * strikeStep),
    peDiversion: round2(row.strike - peRatio * strikeStep),
  };
}

export interface CalibratedOffset927 {
  atmStrike927: number;
  atmEos927: number;
  atmEor927: number;
  offsetPts927: number;
}

export function computeCalibratedStrikeDiversion(
  strike: number,
  strikeStep: number,
  offsetPts927: number
): { ceDiversion: number; peDiversion: number } {
  return {
    ceDiversion: round2(strike + offsetPts927),
    peDiversion: round2(strike - strikeStep + offsetPts927),
  };
}

export function getCalibratedOffsetFromPayload(
  payload: OptionChainPayload | null | undefined,
  strikeStep: number
): CalibratedOffset927 | null {
  if (!payload || !Array.isArray(payload.strikes) || payload.strikes.length === 0) {
    return null;
  }
  const sorted = [...payload.strikes].sort((a, b) => a.strike - b.strike);
  const spot = payload.spotPrice;
  let atmRow = sorted[0];
  let minDiff = Math.abs(atmRow.strike - spot);
  for (const r of sorted) {
    const d = Math.abs(r.strike - spot);
    if (d < minDiff) {
      minDiff = d;
      atmRow = r;
    }
  }
  const div = computeDiversion(atmRow, strikeStep);
  const ceOff = div.ceDiversion - atmRow.strike;
  const peOff = div.peDiversion - (atmRow.strike - strikeStep);
  const offsetPts927 = round2((ceOff + peOff) * 0.5);
  return {
    atmStrike927: atmRow.strike,
    atmEor927: round2(atmRow.strike + offsetPts927),
    atmEos927: round2(atmRow.strike - strikeStep + offsetPts927),
    offsetPts927,
  };
}

export function getCalibratedOffset927(
  anchorData: Anchor924Data | null | undefined,
  strikeStep: number
): CalibratedOffset927 | null {
  return getCalibratedOffsetFromPayload(anchorData?.payload, strikeStep);
}

function detectSideStrength(
  rows: StrikeRow[],
  side: 'PE' | 'CE',
  basis: AnalysisBasis,
  thresholdPct = 75
): SideStrengthResult {
  const getOi = (r: StrikeRow) => (side === 'PE' ? r.peOi : r.ceOi);
  const getVol = (r: StrikeRow) => (side === 'PE' ? r.peVol : r.ceVol);

  const sortedByOi = [...rows].sort((a, b) => getOi(b) - getOi(a));
  const sortedByVol = [...rows].sort((a, b) => getVol(b) - getVol(a));

  const maxOiRow = sortedByOi[0];
  const secondOiRow = sortedByOi[1] ?? null;
  const maxOiVal = maxOiRow ? getOi(maxOiRow) : 0;
  const secondOiPct = maxOiVal > 0 && secondOiRow ? (getOi(secondOiRow) / maxOiVal) * 100 : 0;
  const getOiPctAtStrike = (strike: number | null): number => {
    if (strike === null || maxOiVal <= 0) return 0;
    const row = rows.find((r) => r.strike === strike);
    return row ? (getOi(row) / maxOiVal) * 100 : 0;
  };

  const maxVolRow = sortedByVol[0];
  const secondVolRow = sortedByVol[1] ?? null;
  const maxVolVal = maxVolRow ? getVol(maxVolRow) : 0;
  const secondVolPct = maxVolVal > 0 && secondVolRow ? (getVol(secondVolRow) / maxVolVal) * 100 : 0;

  // OI is always primary; Volume alone must NEVER trigger WTT/WTB without OI >= thresholdPct confirmation.
  let primaryRow = maxOiRow;
  let primaryStrike = maxOiRow?.strike ?? 0;
  let secondaryStrike: number | null = secondOiRow?.strike ?? null;
  let secondaryPct = secondOiPct;
  let metricUsed: 'OI' | 'Volume' = 'OI';

  if (basis === 'volume' && maxVolVal > 0) {
    primaryRow = maxVolRow;
    primaryStrike = maxVolRow.strike;
    secondaryStrike = secondVolRow?.strike ?? null;
    secondaryPct = secondVolPct;
    metricUsed = 'Volume';
  } else if (basis === 'combined' && maxOiVal > 0) {
    // Default Combined mode: check OI first. Only confirm a secondary Volume strike when OI at that strike is also >= thresholdPct.
    if (secondOiRow && secondOiPct >= thresholdPct) {
      primaryRow = maxOiRow;
      primaryStrike = maxOiRow.strike;
      secondaryStrike = secondOiRow.strike;
      secondaryPct = secondOiPct;
      metricUsed = 'OI';
    } else if (maxVolVal > 0 && maxVolRow.strike !== maxOiRow.strike) {
      const oiPctAtMaxVol = getOiPctAtStrike(maxVolRow.strike);
      if (oiPctAtMaxVol >= thresholdPct) {
        primaryRow = maxOiRow;
        primaryStrike = maxOiRow.strike;
        secondaryStrike = maxVolRow.strike;
        secondaryPct = oiPctAtMaxVol;
        metricUsed = 'OI';
      }
    } else if (
      maxVolVal > 0 &&
      secondVolRow &&
      secondVolRow.strike !== maxOiRow.strike &&
      secondVolPct >= thresholdPct
    ) {
      const oiPctAtSecondVol = getOiPctAtStrike(secondVolRow.strike);
      if (oiPctAtSecondVol >= thresholdPct) {
        primaryRow = maxOiRow;
        primaryStrike = maxOiRow.strike;
        secondaryStrike = secondVolRow.strike;
        secondaryPct = oiPctAtSecondVol;
        metricUsed = 'OI';
      }
    }
  } else if (basis === 'combined' && maxOiVal <= 0 && maxVolVal > 0) {
    // Fallback only if OI data is completely absent
    primaryRow = maxVolRow;
    primaryStrike = maxVolRow.strike;
    secondaryStrike = secondVolRow?.strike ?? null;
    secondaryPct = secondVolPct;
    metricUsed = 'Volume';
  }

  // Gate WTT/WTB on OI confirmation: secondary strike's OI must be >= thresholdPct whenever OI data exists
  const hasOiConfirmation =
    maxOiVal <= 0 || getOiPctAtStrike(secondaryStrike) >= thresholdPct;

  let state: ShiftState = 'Strong';
  if (
    secondaryStrike !== null &&
    secondaryStrike !== primaryStrike &&
    secondaryPct >= thresholdPct &&
    hasOiConfirmation
  ) {
    state = secondaryStrike < primaryStrike ? 'WTT' : 'WTB';
  }

  const chgOi = primaryRow ? (side === 'PE' ? primaryRow.peChgOi : primaryRow.ceChgOi) : 0;
  const chgLtp = primaryRow ? (side === 'PE' ? primaryRow.peChgLtp ?? 0 : primaryRow.ceChgLtp ?? 0) : 0;

  return {
    primaryStrike,
    secondaryStrike: state === 'Strong' ? null : secondaryStrike,
    state,
    secondaryPct: round2(Math.min(100, Math.max(0, secondaryPct))),
    metricUsed,
    buildup: classifyBuildup(chgOi, chgLtp),
  };
}

export function analyzeOptionChain(
  payload: OptionChainPayload,
  basis: AnalysisBasis = 'combined',
  previousStrikesMap?: Map<number, { ceLtp: number; peLtp: number }>,
  anchor924Data?: Anchor924Data | null,
  use924ForLevels = true,
  manualEsrValue: number | null = null
): LtpAnalysisResult {
  const meta = INDEX_CONFIG[payload.symbol];
  const step = meta.strikeStep;
  const lotSize = payload.lotSize ?? meta.lotSize;
  const sorted = [...payload.strikes].sort((a, b) => a.strike - b.strike);

  let atmStrike = sorted[0]?.strike ?? Math.round(payload.spotPrice / step) * step;
  let minDiff = Infinity;
  for (const r of sorted) {
    const d = Math.abs(r.strike - payload.spotPrice);
    if (d < minDiff) {
      minDiff = d;
      atmStrike = r.strike;
    }
  }

  const imaginaryLineLower = Math.floor(payload.spotPrice / step) * step;
  const imaginaryLineUpper = imaginaryLineLower + step;

  const atmIdx = Math.max(0, sorted.findIndex((r) => r.strike === atmStrike));
  const startIdx = Math.max(0, atmIdx - 8);
  const endIdx = Math.min(sorted.length, atmIdx + 9);
  const activeRows = sorted.slice(startIdx, endIdx).map((r) => {
    const prev = previousStrikesMap?.get(r.strike);
    const derivedCeChg =
      typeof r.ceChgLtp === 'number'
        ? r.ceChgLtp
        : prev
          ? round2(r.ceLtp - prev.ceLtp)
          : round2((payload.spotChange ?? 0) * 0.35);
    const derivedPeChg =
      typeof r.peChgLtp === 'number'
        ? r.peChgLtp
        : prev
          ? round2(r.peLtp - prev.peLtp)
          : round2(-(payload.spotChange ?? 0) * 0.35);
    return {
      ...r,
      ceChgLtp: round2(derivedCeChg),
      peChgLtp: round2(derivedPeChg),
    };
  });

  const support = detectSideStrength(activeRows, 'PE', basis, 75);
  const resistance = detectSideStrength(activeRows, 'CE', basis, 75);
  const scenario = matchScenario(support.state, resistance.state);

  const maxCeOi = Math.max(1, ...activeRows.map((r) => r.ceOi));
  const maxCeVol = Math.max(1, ...activeRows.map((r) => r.ceVol));
  const maxPeOi = Math.max(1, ...activeRows.map((r) => r.peOi));
  const maxPeVol = Math.max(1, ...activeRows.map((r) => r.peVol));

  let totalCeOi = 0;
  let totalPeOi = 0;
  let netCeChgOi = 0;
  let netPeChgOi = 0;
  let sumCeLtpChg = 0;
  let sumPeLtpChg = 0;
  let nearCount = 0;

  const enrichedStrikes: StrikeEnriched[] = activeRows.map((r) => {
    totalCeOi += r.ceOi;
    totalPeOi += r.peOi;
    netCeChgOi += r.ceChgOi;
    netPeChgOi += r.peChgOi;
    if (Math.abs(r.strike - atmStrike) <= step * 2) {
      sumCeLtpChg += r.ceChgLtp;
      sumPeLtpChg += r.peChgLtp;
      nearCount += 1;
    }
    const { ceDiversion, peDiversion } = computeDiversion(r, step);
    return {
      ...r,
      ceOiPct: round2((r.ceOi / maxCeOi) * 100),
      ceVolPct: round2((r.ceVol / maxCeVol) * 100),
      peOiPct: round2((r.peOi / maxPeOi) * 100),
      peVolPct: round2((r.peVol / maxPeVol) * 100),
      ceDiversion,
      peDiversion,
      ceBuildup: classifyBuildup(r.ceChgOi, r.ceChgLtp),
      peBuildup: classifyBuildup(r.peChgOi, r.peChgLtp),
      isAtm: r.strike === atmStrike,
      isSupport: r.strike === support.primaryStrike,
      isSupportSecondary: support.secondaryStrike !== null && r.strike === support.secondaryStrike,
      isResistance: r.strike === resistance.primaryStrike,
      isResistanceSecondary: resistance.secondaryStrike !== null && r.strike === resistance.secondaryStrike,
      is924Support: false,
      is924Resistance: false,
    };
  });

  const pcr = totalCeOi > 0 ? round2(Math.min(100, totalPeOi / totalCeOi)) : 1;
  const netOiDelta = netPeChgOi - netCeChgOi;
  const avgCeLtpChg = nearCount > 0 ? round2(sumCeLtpChg / nearCount) : 0;
  const avgPeLtpChg = nearCount > 0 ? round2(sumPeLtpChg / nearCount) : 0;

  let marketDirection: MarketDirection = 'Range-Bound';
  let directionDetail = 'Balanced Call/Put OI changes; trade reversals between EOS and EOR.';
  if (scenario.recommendedSide === 'CE') {
    marketDirection = 'Bullish';
    directionDetail =
      netOiDelta >= 0
        ? `COA Scenario ${scenario.number} bullish shift confirmed by Put writing (+${Math.round(netOiDelta).toLocaleString('en-IN')} net PE OI) and CE LTP (${avgCeLtpChg >= 0 ? '+' : ''}${avgCeLtpChg}).`
        : `COA Scenario ${scenario.number} favors CE at EOS/EOD; watch Call writers near ${resistance.primaryStrike}.`;
  } else if (scenario.recommendedSide === 'PE') {
    marketDirection = 'Bearish';
    directionDetail =
      netOiDelta <= 0
        ? `COA Scenario ${scenario.number} bearish shift confirmed by Call writing (${Math.round(netOiDelta).toLocaleString('en-IN')} net OI) and PE LTP (${avgPeLtpChg >= 0 ? '+' : ''}${avgPeLtpChg}).`
        : `COA Scenario ${scenario.number} favors PE at EOR/EOD; watch Put writers defending ${support.primaryStrike}.`;
  } else if (scenario.recommendedSide === 'NONE') {
    marketDirection = 'Conflicted';
    directionDetail = `COA Scenario ${scenario.number} shows opposing Support/Resistance pressure — avoid fresh entries until one side stabilizes.`;
  } else {
    marketDirection = 'Range-Bound';
    directionDetail = `Scenario 1 Strong Support (${support.primaryStrike}) & Strong Resistance (${resistance.primaryStrike}) — play both reversals.`;
  }

  // Compute 9:27 AM IST Anchor spot-strike offset calibration (else live spot-nearest ATM strike offset)
  const cal927 = getCalibratedOffset927(anchor924Data, step);
  const liveAtmCal = getCalibratedOffsetFromPayload(payload, step);
  const using924Anchor = Boolean(anchor924Data && anchor924Data.payload.strikes.length > 0 && use924ForLevels && cal927);
  const activeCal = using924Anchor && cal927 ? cal927 : liveAtmCal;
  const autoEsrValue = activeCal ? activeCal.offsetPts927 : null;
  const isManualEsrOverride = manualEsrValue !== null && Number.isFinite(manualEsrValue);
  const effectiveOffset = isManualEsrOverride ? round2(manualEsrValue as number) : autoEsrValue;

  // Apply ONLY that single ESR VALUE daily offset across EVERY strike in the option chain
  if (effectiveOffset !== null) {
    for (const row of enrichedStrikes) {
      const calibrated = computeCalibratedStrikeDiversion(row.strike, step, effectiveOffset);
      row.ceDiversion = calibrated.ceDiversion;
      row.peDiversion = calibrated.peDiversion;
    }
  }

  const supportRow = enrichedStrikes.find((r) => r.strike === support.primaryStrike) ?? enrichedStrikes[0];
  const resistanceRow =
    enrichedStrikes.find((r) => r.strike === resistance.primaryStrike) ??
    enrichedStrikes[enrichedStrikes.length - 1];

  const liveOffsetForSupRes = isManualEsrOverride
    ? (effectiveOffset as number)
    : (liveAtmCal?.offsetPts927 ?? 0);
  const hasLiveOrManualOffset = isManualEsrOverride || Boolean(liveAtmCal);
  const liveEosPrice = supportRow
    ? hasLiveOrManualOffset
      ? computeCalibratedStrikeDiversion(supportRow.strike, step, liveOffsetForSupRes).peDiversion
      : supportRow.peDiversion
    : round2(payload.spotPrice - step);
  const liveEorPrice = resistanceRow
    ? hasLiveOrManualOffset
      ? computeCalibratedStrikeDiversion(resistanceRow.strike, step, liveOffsetForSupRes).ceDiversion
      : resistanceRow.ceDiversion
    : round2(payload.spotPrice + step);

  const liveEosMinus1 = hasLiveOrManualOffset
    ? computeCalibratedStrikeDiversion(support.primaryStrike - step, step, liveOffsetForSupRes).peDiversion
    : round2(liveEosPrice - step);
  const liveEorPlus1 = hasLiveOrManualOffset
    ? computeCalibratedStrikeDiversion(resistance.primaryStrike + step, step, liveOffsetForSupRes).ceDiversion
    : round2(liveEorPrice + step);

  let anchor924: Anchor924Summary | null = null;
  if (anchor924Data && anchor924Data.payload.strikes.length > 0 && cal927) {
    const aAnalysis = analyzeOptionChain(anchor924Data.payload, basis, undefined, null, false);
    const anchorOffsetUsed = isManualEsrOverride ? (effectiveOffset as number) : cal927.offsetPts927;
    const calibratedSup = computeCalibratedStrikeDiversion(aAnalysis.support.primaryStrike, step, anchorOffsetUsed);
    const calibratedRes = computeCalibratedStrikeDiversion(aAnalysis.resistance.primaryStrike, step, anchorOffsetUsed);
    const calibratedSupMinus1 = computeCalibratedStrikeDiversion(
      aAnalysis.support.primaryStrike - step,
      step,
      anchorOffsetUsed
    );
    const calibratedResPlus1 = computeCalibratedStrikeDiversion(
      aAnalysis.resistance.primaryStrike + step,
      step,
      anchorOffsetUsed
    );
    anchor924 = {
      capturedAtLabel: anchor924Data.capturedAtLabel,
      capturedType: anchor924Data.capturedType,
      spotPrice: aAnalysis.spotPrice,
      atmStrike927: cal927.atmStrike927,
      atmEos927: round2(cal927.atmStrike927 - step + anchorOffsetUsed),
      atmEor927: round2(cal927.atmStrike927 + anchorOffsetUsed),
      offsetPts927: anchorOffsetUsed,
      supportStrike: aAnalysis.support.primaryStrike,
      resistanceStrike: aAnalysis.resistance.primaryStrike,
      eosPrice: calibratedSup.peDiversion,
      eorPrice: calibratedRes.ceDiversion,
      eosMinus1: calibratedSupMinus1.peDiversion,
      eorPlus1: calibratedResPlus1.ceDiversion,
    };
    for (const row of enrichedStrikes) {
      if (row.strike === anchor924.supportStrike) row.is924Support = true;
      if (row.strike === anchor924.resistanceStrike) row.is924Resistance = true;
    }
  }

  const eosPrice = using924Anchor && anchor924 ? anchor924.eosPrice : liveEosPrice;
  const eorPrice = using924Anchor && anchor924 ? anchor924.eorPrice : liveEorPrice;
  const eosMinus1 = using924Anchor && anchor924 ? anchor924.eosMinus1 : liveEosMinus1;
  const eorPlus1 = using924Anchor && anchor924 ? anchor924.eorPlus1 : liveEorPlus1;
  const offsetPts927 = effectiveOffset;
  const activeSupportStrike = using924Anchor && anchor924 ? anchor924.supportStrike : support.primaryStrike;
  const activeResistanceStrike = using924Anchor && anchor924 ? anchor924.resistanceStrike : resistance.primaryStrike;

  const lowBound = Math.min(activeSupportStrike, activeResistanceStrike);
  const highBound = Math.max(activeSupportStrike, activeResistanceStrike);
  const eodLevels = enrichedStrikes
    .filter((r) => r.strike >= lowBound && r.strike <= highBound)
    .map((r) => ({
      strike: r.strike,
      ceDiversion: r.ceDiversion,
      peDiversion: r.peDiversion,
    }));

  const recommendations: TradeRecommendation[] = [];
  const sellRecommendations: SellTradeRecommendation[] = [];
  const spot = payload.spotPrice;
  const nearThreshold = spot * 0.0014;
  const approachingThreshold = spot * 0.0038;

  const getProximity = (targetEntry: number): 'AT_ZONE' | 'APPROACHING' | 'WAIT' => {
    const d = Math.abs(spot - targetEntry);
    if (d <= nearThreshold) return 'AT_ZONE';
    if (d <= approachingThreshold) return 'APPROACHING';
    return 'WAIT';
  };

  // Estimate remaining option premium when Spot moves to targetSpot using real live option chain curve
  const estimateTargetSellLtp = (
    sellStrike: number,
    entryLtp: number,
    entrySpotVal: number,
    targetSpotVal: number,
    side: 'CE' | 'PE'
  ): number => {
    const spotMove = Math.abs(targetSpotVal - entrySpotVal);
    // Equivalent strike shifted further OTM by spotMove on the live chain approximates target LTP
    const shiftedStrike =
      side === 'CE'
        ? Math.round((sellStrike + spotMove) / step) * step
        : Math.round((sellStrike - spotMove) / step) * step;
    const refRow = sorted.find((r) => r.strike === shiftedStrike);
    const refLtp = refRow ? (side === 'CE' ? refRow.ceLtp : refRow.peLtp) : 0;
    if (refLtp > 0 && refLtp < entryLtp) {
      // Apply modest 15% intraday theta decay benefit on top of directional move
      return round2(Math.max(2, refLtp * 0.85));
    }
    return round2(Math.max(2, entryLtp * 0.42));
  };

  const levelSourceTag = using924Anchor ? '9:25 EOS' : 'EOS';
  const levelSourceResTag = using924Anchor ? '9:25 EOR' : 'EOR';

  if (scenario.eosAllowed) {
    const usesEod = scenario.number === 3 || scenario.number === 5;
    const nearestEod =
      usesEod
        ? eodLevels
            .filter((lvl) => lvl.peDiversion <= spot + step * 0.25 && lvl.peDiversion > eosPrice)
            .sort((a, b) => Math.abs(spot - a.peDiversion) - Math.abs(spot - b.peDiversion))[0]?.peDiversion ?? null
        : null;

    const targetStrikeNum = nearestEod ? Math.round(nearestEod / step) * step : activeSupportStrike;
    const ceOptionRow =
      enrichedStrikes.find((r) => r.strike === targetStrikeNum) ??
      enrichedStrikes.find((r) => r.strike === atmStrike) ??
      supportRow;

    const primaryEntry = nearestEod ?? eosPrice;
    const targetSpot =
      scenario.number === 3 || scenario.number === 5 || scenario.number === 7
        ? round2(Math.max(eorPrice, primaryEntry + step * 1.4))
        : round2(Math.max(eorPrice, primaryEntry + step));

    // 1. BUY CE Setup
    recommendations.push({
      side: 'CE',
      actionType: 'BUY_CALL',
      counterSellNote: `Max-Points Sell: Sell ${Math.max(atmStrike, activeSupportStrike)} PE @ ${levelSourceTag}`,
      entryZoneLabel: usesEod ? `${levelSourceTag} / EOD` : levelSourceTag,
      entrySpot: eosPrice,
      eodSpot: nearestEod,
      recommendedStrike: ceOptionRow?.strike ?? atmStrike,
      optionLtp: ceOptionRow?.ceLtp ?? 0,
      optionChgLtp: ceOptionRow?.ceChgLtp ?? 0,
      targetSpot,
      stopLossSpot: eosMinus1,
      distancePts: round2(Math.abs(spot - primaryEntry)),
      proximity: getProximity(primaryEntry),
      oiConfirmation: `PE @ ${activeSupportStrike}: ${support.buildup} · CE LTP Δ ${ceOptionRow && ceOptionRow.ceChgLtp >= 0 ? '+' : ''}${ceOptionRow?.ceChgLtp ?? 0}`,
      rationale: `Scenario ${scenario.number} (${scenario.bias}): ${scenario.eosLabel} — Spot near ${primaryEntry.toFixed(1)} triggers CE buy with SL below EOS-1 (${eosMinus1.toFixed(1)}).`,
    });

    // 2. SELL PE Setup (Max Points Capture: Sell ATM / Resistance-side Put at EOS/EOD for maximum directional + theta decay)
    // Pick the richer premium Put strike (ATM or 1-step ITM toward EOR for strong bullish scenarios 3/5/7, or ATM/Support for Scenario 1)
    const desiredSellPeStrike =
      scenario.number === 3 || scenario.number === 5 || scenario.number === 7
        ? Math.min(activeResistanceStrike, atmStrike + step)
        : Math.max(activeSupportStrike, atmStrike);
    const sellPeRow =
      enrichedStrikes.find((r) => r.strike === desiredSellPeStrike) ??
      enrichedStrikes.find((r) => r.strike === atmStrike) ??
      supportRow;

    const sellPeStrike = sellPeRow?.strike ?? atmStrike;
    const sellPeLtp = sellPeRow?.peLtp ?? 0;
    const targetPeLtp = estimateTargetSellLtp(sellPeStrike, sellPeLtp, primaryEntry, targetSpot, 'PE');
    const capturePts = round2(Math.max(0, sellPeLtp - targetPeLtp));

    sellRecommendations.push({
      side: 'PE',
      strategyLabel:
        scenario.number === 1
          ? 'Range Put Sell (Theta + Bounce)'
          : 'Max-Points Put Sell (Bullish Decay)',
      entryZoneLabel: usesEod ? `SELL @ ${levelSourceTag}/EOD` : `SELL @ ${levelSourceTag}`,
      entrySpot: eosPrice,
      eodSpot: nearestEod,
      sellStrike: sellPeStrike,
      sellPremiumLtp: sellPeLtp,
      estimatedTargetLtp: targetPeLtp,
      estimatedCapturePts: capturePts,
      estimatedProfitPerLot: Math.round(capturePts * lotSize),
      targetSpot,
      stopLossSpot: eosMinus1,
      distancePts: round2(Math.abs(spot - primaryEntry)),
      proximity: getProximity(primaryEntry),
      oiConfirmation: `Collect ₹${sellPeLtp.toFixed(1)} → Target ₹${targetPeLtp.toFixed(1)} (${capturePts.toFixed(1)} pts / ₹${Math.round(capturePts * lotSize).toLocaleString('en-IN')} per lot)`,
      rationale: `Sell ${sellPeStrike} PE when Spot tests ${levelSourceTag} (${primaryEntry.toFixed(1)}). As Spot rallies toward ${targetSpot.toFixed(1)}, Put premium decays rapidly with SL below ${eosMinus1.toFixed(1)}.`,
    });
  }

  if (scenario.eorAllowed) {
    const usesEod = scenario.number === 2 || scenario.number === 4;
    const nearestEod =
      usesEod
        ? eodLevels
            .filter((lvl) => lvl.ceDiversion >= spot - step * 0.25 && lvl.ceDiversion < eorPrice)
            .sort((a, b) => Math.abs(spot - a.ceDiversion) - Math.abs(spot - b.ceDiversion))[0]?.ceDiversion ?? null
        : null;

    const targetStrikeNum = nearestEod ? Math.round(nearestEod / step) * step : activeResistanceStrike;
    const peOptionRow =
      enrichedStrikes.find((r) => r.strike === targetStrikeNum) ??
      enrichedStrikes.find((r) => r.strike === atmStrike) ??
      resistanceRow;

    const primaryEntry = nearestEod ?? eorPrice;
    const targetSpot =
      scenario.number === 2 || scenario.number === 4 || scenario.number === 6
        ? round2(Math.min(eosPrice, primaryEntry - step * 1.4))
        : round2(Math.min(eosPrice, primaryEntry - step));

    // 1. BUY PE Setup
    recommendations.push({
      side: 'PE',
      actionType: 'BUY_PUT',
      counterSellNote: `Max-Points Sell: Sell ${Math.min(atmStrike, activeResistanceStrike)} CE @ ${levelSourceResTag}`,
      entryZoneLabel: usesEod ? `${levelSourceResTag} / EOD` : levelSourceResTag,
      entrySpot: eorPrice,
      eodSpot: nearestEod,
      recommendedStrike: peOptionRow?.strike ?? atmStrike,
      optionLtp: peOptionRow?.peLtp ?? 0,
      optionChgLtp: peOptionRow?.peChgLtp ?? 0,
      targetSpot,
      stopLossSpot: eorPlus1,
      distancePts: round2(Math.abs(spot - primaryEntry)),
      proximity: getProximity(primaryEntry),
      oiConfirmation: `CE @ ${activeResistanceStrike}: ${resistance.buildup} · PE LTP Δ ${peOptionRow && peOptionRow.peChgLtp >= 0 ? '+' : ''}${peOptionRow?.peChgLtp ?? 0}`,
      rationale: `Scenario ${scenario.number} (${scenario.bias}): ${scenario.eorLabel} — Spot near ${primaryEntry.toFixed(1)} triggers PE buy with SL above EOR+1 (${eorPlus1.toFixed(1)}).`,
    });

    // 2. SELL CE Setup (Max Points Capture: Sell ATM / 1-step ITM Call at EOR/EOD for maximum directional + theta decay)
    const desiredSellCeStrike =
      scenario.number === 2 || scenario.number === 4 || scenario.number === 6
        ? Math.max(activeSupportStrike, atmStrike - step)
        : Math.min(activeResistanceStrike, atmStrike);
    const sellCeRow =
      enrichedStrikes.find((r) => r.strike === desiredSellCeStrike) ??
      enrichedStrikes.find((r) => r.strike === atmStrike) ??
      resistanceRow;

    const sellCeStrike = sellCeRow?.strike ?? atmStrike;
    const sellCeLtp = sellCeRow?.ceLtp ?? 0;
    const targetCeLtp = estimateTargetSellLtp(sellCeStrike, sellCeLtp, primaryEntry, targetSpot, 'CE');
    const capturePts = round2(Math.max(0, sellCeLtp - targetCeLtp));

    sellRecommendations.push({
      side: 'CE',
      strategyLabel:
        scenario.number === 1
          ? 'Range Call Sell (Theta + Rejection)'
          : 'Max-Points Call Sell (Bearish Decay)',
      entryZoneLabel: usesEod ? `SELL @ ${levelSourceResTag}/EOD` : `SELL @ ${levelSourceResTag}`,
      entrySpot: eorPrice,
      eodSpot: nearestEod,
      sellStrike: sellCeStrike,
      sellPremiumLtp: sellCeLtp,
      estimatedTargetLtp: targetCeLtp,
      estimatedCapturePts: capturePts,
      estimatedProfitPerLot: Math.round(capturePts * lotSize),
      targetSpot,
      stopLossSpot: eorPlus1,
      distancePts: round2(Math.abs(spot - primaryEntry)),
      proximity: getProximity(primaryEntry),
      oiConfirmation: `Collect ₹${sellCeLtp.toFixed(1)} → Target ₹${targetCeLtp.toFixed(1)} (${capturePts.toFixed(1)} pts / ₹${Math.round(capturePts * lotSize).toLocaleString('en-IN')} per lot)`,
      rationale: `Sell ${sellCeStrike} CE when Spot tests ${levelSourceResTag} (${primaryEntry.toFixed(1)}). As Spot falls toward ${targetSpot.toFixed(1)}, Call premium melts rapidly with SL above ${eorPlus1.toFixed(1)}.`,
    });
  }

  return {
    symbol: payload.symbol,
    spotPrice: payload.spotPrice,
    lotSize,
    atmStrike,
    imaginaryLineUpper,
    imaginaryLineLower,
    support,
    resistance,
    scenario,
    marketDirection,
    directionDetail,
    eosPrice,
    eorPrice,
    eosMinus1,
    eorPlus1,
    liveEosPrice,
    liveEorPrice,
    offsetPts927,
    autoEsrValue,
    isManualEsrOverride,
    using924Anchor,
    anchor924,
    eodLevels,
    pcr,
    totalCeOi,
    totalPeOi,
    netCeChgOi,
    netPeChgOi,
    netOiDelta,
    avgCeLtpChg,
    avgPeLtpChg,
    enrichedStrikes,
    recommendations,
    sellRecommendations,
  };
}

/**
 * Helper to sanitize strikes before saving to Firestore (strictly enforces blueprint bounds <= 25 items and exact 11 fields)
 */
export function sanitizeStrikesForFirestore(strikes: StrikeRow[], atmStrike: number): StrikeRow[] {
  const sorted = [...strikes].sort((a, b) => a.strike - b.strike);
  const atmIdx = Math.max(0, sorted.findIndex((r) => r.strike === atmStrike));
  const sliced = sorted.slice(Math.max(0, atmIdx - 10), Math.min(sorted.length, atmIdx + 11)).slice(0, 21);

  return sliced.map((r) => ({
    strike: Math.max(1, Number(r.strike) || 1),
    ceOi: Math.max(0, Math.round(Number(r.ceOi) || 0)),
    ceChgOi: Math.round(Number(r.ceChgOi) || 0),
    ceVol: Math.max(0, Math.round(Number(r.ceVol) || 0)),
    ceLtp: Math.max(0, round2(Number(r.ceLtp) || 0)),
    ceIv: Math.max(0, round2(Number(r.ceIv) || 0)),
    peOi: Math.max(0, Math.round(Number(r.peOi) || 0)),
    peChgOi: Math.round(Number(r.peChgOi) || 0),
    peVol: Math.max(0, Math.round(Number(r.peVol) || 0)),
    peLtp: Math.max(0, round2(Number(r.peLtp) || 0)),
    peIv: Math.max(0, round2(Number(r.peIv) || 0)),
  }));
}

export interface HistorySnapshotCandidate {
  capturedAtMs: number;
  timestamp: string;
  symbol: IndexSymbol;
  expiryDate: string;
  spotPrice: number;
  sourceLabel: 'Live Buffer' | 'Google Sheets';
  strikes: StrikeRow[];
}

export type MarketRukhVerdict =
  | 'Strong Bullish'
  | 'Bullish Bias'
  | 'Strong Bearish'
  | 'Bearish Bias'
  | 'Sideways / Range-Bound'
  | 'Conflict / Wait';

export interface MarketRukhComparison {
  windowMinutes: LookbackMinutes;
  hasBaseline: boolean;
  isExactWindow: boolean;
  actualElapsedSec: number;
  pastTimestamp: string;
  pastSourceLabel: 'Live Buffer' | 'Google Sheets' | null;
  liveTimestamp: string;
  pastSpot: number;
  liveSpot: number;
  spotDelta: number;
  spotDeltaPct: number;
  pastScenarioNum: number;
  liveScenarioNum: number;
  pastSupportStrike: number;
  liveSupportStrike: number;
  pastSupportState: ShiftState;
  liveSupportState: ShiftState;
  pastSupportPct: number;
  liveSupportPct: number;
  pastSupportTargetStrike: number | null;
  liveSupportTargetStrike: number | null;
  pastResistanceStrike: number;
  liveResistanceStrike: number;
  pastResistanceState: ShiftState;
  liveResistanceState: ShiftState;
  pastResistancePct: number;
  liveResistancePct: number;
  pastResistanceTargetStrike: number | null;
  liveResistanceTargetStrike: number | null;
  deltaCeOi: number;
  deltaPeOi: number;
  netWriterBias: number; // deltaPeOi - deltaCeOi (> 0 bullish put writing, < 0 bearish call writing)
  atmCeLtpDelta: number;
  atmPeLtpDelta: number;
  rukh: MarketRukhVerdict;
  alignment: 'CONFIRMED' | 'CAUTION' | 'NO_TRADE';
  headline: string;
  ltpActionNote: string;
  reasons: string[];
}

/**
 * Selects the real historical snapshot closest to `nowMs - windowMinutes * 60_000`.
 * Never fabricates past data; if full window hasn't elapsed yet, returns earliest real snapshot with isExactWindow = false.
 */
export function pickSnapshotForWindow(
  candidates: HistorySnapshotCandidate[],
  nowMs: number,
  windowMinutes: LookbackMinutes
): { snapshot: HistorySnapshotCandidate | null; isExactWindow: boolean } {
  if (candidates.length === 0) return { snapshot: null, isExactWindow: false };

  const targetMs = nowMs - windowMinutes * 60_000;
  // Exclude snapshots newer than 10 seconds ago so we actually compare against an earlier frame
  const earlier = candidates
    .filter((c) => c.capturedAtMs <= nowMs - 10_000 && c.strikes.length > 0)
    .sort((a, b) => a.capturedAtMs - b.capturedAtMs);

  if (earlier.length === 0) {
    return { snapshot: null, isExactWindow: false };
  }

  let best = earlier[0];
  let bestDiff = Math.abs(best.capturedAtMs - targetMs);
  for (const item of earlier) {
    const diff = Math.abs(item.capturedAtMs - targetMs);
    if (diff < bestDiff) {
      best = item;
      bestDiff = diff;
    }
  }

  // Consider exact if we have at least 70% of the requested lookback window covered
  const elapsedMs = nowMs - best.capturedAtMs;
  const isExactWindow = elapsedMs >= windowMinutes * 60_000 * 0.7;
  return { snapshot: best, isExactWindow };
}

/**
 * Compares past snapshot (5m / 15m / 30m ago) against current live NSE data,
 * then cross-checks with the live Chart of Accuracy 1.0 LTP rule to determine Market ka Rukh.
 */
export function compareMarketRukh(
  past: HistorySnapshotCandidate | null,
  livePayload: OptionChainPayload,
  liveAnalysis: LtpAnalysisResult,
  windowMinutes: LookbackMinutes,
  isExactWindow: boolean,
  basis: AnalysisBasis = 'combined'
): MarketRukhComparison {
  const nowMs = Date.now();

  const windowLabel = formatLookbackShort(windowMinutes);

  if (!past) {
    return {
      windowMinutes,
      hasBaseline: false,
      isExactWindow: false,
      actualElapsedSec: 0,
      pastTimestamp: '--:--:--',
      pastSourceLabel: null,
      liveTimestamp: livePayload.timestamp,
      pastSpot: livePayload.spotPrice,
      liveSpot: livePayload.spotPrice,
      spotDelta: 0,
      spotDeltaPct: 0,
      pastScenarioNum: liveAnalysis.scenario.number,
      liveScenarioNum: liveAnalysis.scenario.number,
      pastSupportStrike: liveAnalysis.support.primaryStrike,
      liveSupportStrike: liveAnalysis.support.primaryStrike,
      pastSupportState: liveAnalysis.support.state,
      liveSupportState: liveAnalysis.support.state,
      pastSupportPct: liveAnalysis.support.secondaryPct,
      liveSupportPct: liveAnalysis.support.secondaryPct,
      pastSupportTargetStrike: liveAnalysis.support.secondaryStrike,
      liveSupportTargetStrike: liveAnalysis.support.secondaryStrike,
      pastResistanceStrike: liveAnalysis.resistance.primaryStrike,
      liveResistanceStrike: liveAnalysis.resistance.primaryStrike,
      pastResistanceState: liveAnalysis.resistance.state,
      liveResistanceState: liveAnalysis.resistance.state,
      pastResistancePct: liveAnalysis.resistance.secondaryPct,
      liveResistancePct: liveAnalysis.resistance.secondaryPct,
      pastResistanceTargetStrike: liveAnalysis.resistance.secondaryStrike,
      liveResistanceTargetStrike: liveAnalysis.resistance.secondaryStrike,
      deltaCeOi: 0,
      deltaPeOi: 0,
      netWriterBias: 0,
      atmCeLtpDelta: 0,
      atmPeLtpDelta: 0,
      rukh:
        liveAnalysis.marketDirection === 'Bullish'
          ? 'Bullish Bias'
          : liveAnalysis.marketDirection === 'Bearish'
            ? 'Bearish Bias'
            : liveAnalysis.marketDirection === 'Conflicted'
              ? 'Conflict / Wait'
              : 'Sideways / Range-Bound',
      alignment: liveAnalysis.scenario.recommendedSide === 'NONE' ? 'NO_TRADE' : 'CAUTION',
      headline: `Collecting real ${windowLabel} baseline — live data captured, comparing automatically after first 15s tick.`,
      ltpActionNote: liveAnalysis.scenario.summary,
      reasons: ['Waiting for second live snapshot to compute real past-vs-live OI and LTP deltas.'],
    };
  }

  const pastPayload: OptionChainPayload = {
    symbol: past.symbol,
    spotPrice: past.spotPrice,
    expiryDate: past.expiryDate,
    expiryDates: [past.expiryDate],
    timestamp: past.timestamp,
    source: 'nse_live',
    feedNote: past.sourceLabel,
    strikes: past.strikes,
  };
  const pastAnalysis = analyzeOptionChain(pastPayload, basis);

  const actualElapsedSec = Math.max(1, Math.round((nowMs - past.capturedAtMs) / 1000));
  const spotDelta = round2(liveAnalysis.spotPrice - pastAnalysis.spotPrice);
  const spotDeltaPct =
    pastAnalysis.spotPrice > 0 ? round2((spotDelta / pastAnalysis.spotPrice) * 100) : 0;

  // Compute exact OI & LTP deltas across common strikes in active window
  const pastStrikeMap = new Map<number, StrikeRow>();
  for (const row of past.strikes) {
    pastStrikeMap.set(row.strike, row);
  }

  let deltaCeOi = 0;
  let deltaPeOi = 0;
  for (const liveRow of liveAnalysis.enrichedStrikes) {
    const prevRow = pastStrikeMap.get(liveRow.strike);
    if (prevRow) {
      deltaCeOi += liveRow.ceOi - prevRow.ceOi;
      deltaPeOi += liveRow.peOi - prevRow.peOi;
    }
  }
  const netWriterBias = deltaPeOi - deltaCeOi;

  const liveAtmRow = liveAnalysis.enrichedStrikes.find((r) => r.strike === liveAnalysis.atmStrike);
  const pastAtmRow = pastStrikeMap.get(liveAnalysis.atmStrike);
  const atmCeLtpDelta =
    liveAtmRow && pastAtmRow ? round2(liveAtmRow.ceLtp - pastAtmRow.ceLtp) : 0;
  const atmPeLtpDelta =
    liveAtmRow && pastAtmRow ? round2(liveAtmRow.peLtp - pastAtmRow.peLtp) : 0;

  // Score directional pressure from Past -> Live comparison
  let score = 0;
  const reasons: string[] = [];

  if (spotDelta > 5) {
    score += 1;
    reasons.push(`Spot moved up +${spotDelta.toFixed(1)} pts (${spotDeltaPct >= 0 ? '+' : ''}${spotDeltaPct.toFixed(2)}%).`);
  } else if (spotDelta < -5) {
    score -= 1;
    reasons.push(`Spot moved down ${spotDelta.toFixed(1)} pts (${spotDeltaPct.toFixed(2)}%).`);
  } else {
    reasons.push(`Spot stayed flat (${spotDelta >= 0 ? '+' : ''}${spotDelta.toFixed(1)} pts) over this window.`);
  }

  // Support shift comparison
  if (liveAnalysis.support.primaryStrike > pastAnalysis.support.primaryStrike) {
    score += 2;
    reasons.push(
      `Support shifted UP from ${pastAnalysis.support.primaryStrike} to ${liveAnalysis.support.primaryStrike} (Bullish floor rising).`
    );
  } else if (liveAnalysis.support.primaryStrike < pastAnalysis.support.primaryStrike) {
    score -= 2;
    reasons.push(
      `Support shifted DOWN from ${pastAnalysis.support.primaryStrike} to ${liveAnalysis.support.primaryStrike} (Bearish breakdown).`
    );
  } else if (liveAnalysis.support.state === 'WTB') {
    score += 1;
    const targetTxt = liveAnalysis.support.secondaryStrike
      ? ` to ${liveAnalysis.support.secondaryStrike}`
      : '';
    reasons.push(
      `Support ${liveAnalysis.support.primaryStrike} is WTB ↓${targetTxt} (${liveAnalysis.support.secondaryPct.toFixed(1)}%, was ${pastAnalysis.support.secondaryPct.toFixed(1)}%).`
    );
  } else if (liveAnalysis.support.state === 'WTT') {
    score -= 1;
    const targetTxt = liveAnalysis.support.secondaryStrike
      ? ` to ${liveAnalysis.support.secondaryStrike}`
      : '';
    reasons.push(
      `Support ${liveAnalysis.support.primaryStrike} is WTT ↑${targetTxt} (${liveAnalysis.support.secondaryPct.toFixed(1)}%, was ${pastAnalysis.support.secondaryPct.toFixed(1)}%).`
    );
  }

  // Resistance shift comparison
  if (liveAnalysis.resistance.primaryStrike > pastAnalysis.resistance.primaryStrike) {
    score += 2;
    reasons.push(
      `Resistance shifted UP from ${pastAnalysis.resistance.primaryStrike} to ${liveAnalysis.resistance.primaryStrike} (Bullish ceiling opening).`
    );
  } else if (liveAnalysis.resistance.primaryStrike < pastAnalysis.resistance.primaryStrike) {
    score -= 2;
    reasons.push(
      `Resistance shifted DOWN from ${pastAnalysis.resistance.primaryStrike} to ${liveAnalysis.resistance.primaryStrike} (Bearish pressure).`
    );
  } else if (liveAnalysis.resistance.state === 'WTB') {
    score += 1;
    const targetTxt = liveAnalysis.resistance.secondaryStrike
      ? ` to ${liveAnalysis.resistance.secondaryStrike}`
      : '';
    reasons.push(
      `Resistance ${liveAnalysis.resistance.primaryStrike} is WTB ↓${targetTxt} (${liveAnalysis.resistance.secondaryPct.toFixed(1)}%, was ${pastAnalysis.resistance.secondaryPct.toFixed(1)}%).`
    );
  } else if (liveAnalysis.resistance.state === 'WTT') {
    score -= 1;
    const targetTxt = liveAnalysis.resistance.secondaryStrike
      ? ` to ${liveAnalysis.resistance.secondaryStrike}`
      : '';
    reasons.push(
      `Resistance ${liveAnalysis.resistance.primaryStrike} is WTT ↑${targetTxt} (${liveAnalysis.resistance.secondaryPct.toFixed(1)}%, was ${pastAnalysis.resistance.secondaryPct.toFixed(1)}%).`
    );
  }

  // Net OI writing shift over the lookback window
  if (netWriterBias > 1500) {
    score += 1.5;
    reasons.push(
      `Put writers added +${Math.round(netWriterBias).toLocaleString('en-IN')} more OI than Call writers (Bullish).`
    );
  } else if (netWriterBias < -1500) {
    score -= 1.5;
    reasons.push(
      `Call writers added +${Math.round(Math.abs(netWriterBias)).toLocaleString('en-IN')} more OI than Put writers (Bearish).`
    );
  } else {
    reasons.push(
      `OI change balanced (ΔPE ${deltaPeOi >= 0 ? '+' : ''}${deltaPeOi.toLocaleString('en-IN')} vs ΔCE ${deltaCeOi >= 0 ? '+' : ''}${deltaCeOi.toLocaleString('en-IN')}).`
    );
  }

  // ATM LTP shift confirmation
  if (atmCeLtpDelta > 1.5 && atmPeLtpDelta < -1.5) {
    score += 1;
  } else if (atmPeLtpDelta > 1.5 && atmCeLtpDelta < -1.5) {
    score -= 1;
  }

  // Combine Historical Rukh Score with Live Chart of Accuracy 1.0 Rule
  const coaSide = liveAnalysis.scenario.recommendedSide;
  let rukh: MarketRukhVerdict = 'Sideways / Range-Bound';
  let alignment: 'CONFIRMED' | 'CAUTION' | 'NO_TRADE' = 'CAUTION';
  let headline = '';
  let ltpActionNote = '';

  if (coaSide === 'NONE') {
    rukh = 'Conflict / Wait';
    alignment = 'NO_TRADE';
    headline = `Scenario ${liveAnalysis.scenario.number} Red on Both Ends — Avoid Fresh Entry`;
    ltpActionNote = `Even with ${windowLabel} movement, COA 1.0 prohibits both CE and PE trades right now.`;
  } else if (score >= 2.5) {
    rukh = 'Strong Bullish';
    if (coaSide === 'CE' || coaSide === 'BOTH') {
      alignment = 'CONFIRMED';
      headline = `Strong Bullish Rukh (${windowLabel}) — Confirmed with Scenario ${liveAnalysis.scenario.number}`;
      ltpActionNote = `Apply LTP Rule: ${liveAnalysis.scenario.eosLabel} near EOS ${liveAnalysis.eosPrice.toFixed(1)}.`;
    } else {
      alignment = 'CAUTION';
      headline = `Bullish Bounce vs Bearish Scenario ${liveAnalysis.scenario.number} — Trap Caution`;
      ltpActionNote = `Wait for EOR (${liveAnalysis.eorPrice.toFixed(1)}) rejection before PE entry, or wait for Resistance to flip.`;
    }
  } else if (score >= 0.75) {
    rukh = 'Bullish Bias';
    if (coaSide === 'CE' || coaSide === 'BOTH') {
      alignment = 'CONFIRMED';
      headline = `Bullish Bias (${windowLabel}) — Aligned with Scenario ${liveAnalysis.scenario.number}`;
      ltpActionNote = `Apply LTP Rule: ${liveAnalysis.scenario.eosLabel} near EOS ${liveAnalysis.eosPrice.toFixed(1)}.`;
    } else {
      alignment = 'CAUTION';
      headline = `Mild Upward Drift vs Scenario ${liveAnalysis.scenario.number} (PE Bias) — Wait for EOR`;
      ltpActionNote = `Do not chase CE against Red EOS; wait for Spot to reach EOR ${liveAnalysis.eorPrice.toFixed(1)}.`;
    }
  } else if (score <= -2.5) {
    rukh = 'Strong Bearish';
    if (coaSide === 'PE' || coaSide === 'BOTH') {
      alignment = 'CONFIRMED';
      headline = `Strong Bearish Rukh (${windowLabel}) — Confirmed with Scenario ${liveAnalysis.scenario.number}`;
      ltpActionNote = `Apply LTP Rule: ${liveAnalysis.scenario.eorLabel} near EOR ${liveAnalysis.eorPrice.toFixed(1)}.`;
    } else {
      alignment = 'CAUTION';
      headline = `Bearish Drop vs Bullish Scenario ${liveAnalysis.scenario.number} — Trap Caution`;
      ltpActionNote = `Wait for EOS (${liveAnalysis.eosPrice.toFixed(1)}) confirmation before CE entry, or wait for Support to shift.`;
    }
  } else if (score <= -0.75) {
    rukh = 'Bearish Bias';
    if (coaSide === 'PE' || coaSide === 'BOTH') {
      alignment = 'CONFIRMED';
      headline = `Bearish Bias (${windowLabel}) — Aligned with Scenario ${liveAnalysis.scenario.number}`;
      ltpActionNote = `Apply LTP Rule: ${liveAnalysis.scenario.eorLabel} near EOR ${liveAnalysis.eorPrice.toFixed(1)}.`;
    } else {
      alignment = 'CAUTION';
      headline = `Mild Downward Drift vs Scenario ${liveAnalysis.scenario.number} (CE Bias) — Wait for EOS`;
      ltpActionNote = `Do not chase PE against Red EOR; wait for pullback to EOS ${liveAnalysis.eosPrice.toFixed(1)}.`;
    }
  } else {
    rukh = 'Sideways / Range-Bound';
    alignment = coaSide === 'BOTH' ? 'CONFIRMED' : 'CAUTION';
    headline = `Sideways / Range-Bound (${windowLabel}) — Scenario ${liveAnalysis.scenario.number}`;
    ltpActionNote =
      coaSide === 'BOTH'
        ? `Range confirmed: Buy CE at EOS (${liveAnalysis.eosPrice.toFixed(1)}) and Buy PE at EOR (${liveAnalysis.eorPrice.toFixed(1)}).`
        : liveAnalysis.scenario.summary;
  }

  return {
    windowMinutes,
    hasBaseline: true,
    isExactWindow,
    actualElapsedSec,
    pastTimestamp: past.timestamp,
    pastSourceLabel: past.sourceLabel,
    liveTimestamp: livePayload.timestamp,
    pastSpot: pastAnalysis.spotPrice,
    liveSpot: liveAnalysis.spotPrice,
    spotDelta,
    spotDeltaPct,
    pastScenarioNum: pastAnalysis.scenario.number,
    liveScenarioNum: liveAnalysis.scenario.number,
    pastSupportStrike: pastAnalysis.support.primaryStrike,
    liveSupportStrike: liveAnalysis.support.primaryStrike,
    pastSupportState: pastAnalysis.support.state,
    liveSupportState: liveAnalysis.support.state,
    pastSupportPct: pastAnalysis.support.secondaryPct,
    liveSupportPct: liveAnalysis.support.secondaryPct,
    pastSupportTargetStrike: pastAnalysis.support.secondaryStrike,
    liveSupportTargetStrike: liveAnalysis.support.secondaryStrike,
    pastResistanceStrike: pastAnalysis.resistance.primaryStrike,
    liveResistanceStrike: liveAnalysis.resistance.primaryStrike,
    pastResistanceState: pastAnalysis.resistance.state,
    liveResistanceState: liveAnalysis.resistance.state,
    pastResistancePct: pastAnalysis.resistance.secondaryPct,
    liveResistancePct: liveAnalysis.resistance.secondaryPct,
    pastResistanceTargetStrike: pastAnalysis.resistance.secondaryStrike,
    liveResistanceTargetStrike: liveAnalysis.resistance.secondaryStrike,
    deltaCeOi,
    deltaPeOi,
    netWriterBias,
    atmCeLtpDelta,
    atmPeLtpDelta,
    rukh,
    alignment,
    headline,
    ltpActionNote,
    reasons,
  };
}

export type FinalTradeTierName = 'Risky' | 'Safe / Risky' | 'Safe' | 'Ultra Safe';

export interface FinalTradeTierLevel {
  tier: FinalTradeTierName;
  offsetLabel: string;
  strike: number;
  triggerSpotPrice: number; // Exact 9:24 AM IST EOS or EOR price
  liveFallbackSpotPrice: number;
  stopLossSpot?: number;
  stopLossLabel?: string;
  distancePts: number;
  status: 'AT_ZONE' | 'APPROACHING' | 'WAITING';
  buyOptionSide: 'CE' | 'PE';
  buyOptionStrike: number;
  buyOptionLtp: number;
  sellOptionSide: 'CE' | 'PE';
  sellOptionStrike: number;
  sellOptionLtp: number;
  ruleText: string;
}

export interface FinalTradeSidePlan {
  zoneName: 'Support (EOS)' | 'Resistance (EOR)';
  tradeDirection: string;
  allowed: boolean;
  noTradeReason?: string;
  baseStrike: number;
  baseStrikeSourceNote: string;
  state: ShiftState;
  secondaryPct: number;
  secondaryStrike?: number | null;
  tiers: FinalTradeTierLevel[];
}

export interface FinalTradeDeskSetup {
  symbol: IndexSymbol;
  strikeStep: number;
  spotPrice: number;
  scenarioNumber: number;
  scenarioBias: string;
  gapConditionLabel?: string;
  using924Data: boolean;
  anchorCapturedLabel: string | null;
  anchorSpot: number | null;
  anchorSupportStrike: number;
  anchorSupportEos: number;
  anchorResistanceStrike: number;
  anchorResistanceEor: number;
  shiftRuleAppliedNote: string;
  supportPlan: FinalTradeSidePlan;
  resistancePlan: FinalTradeSidePlan;
}

/**
 * Exact 15-Minute Scenario Rules anchored to the EOR & EOS prices from the 09:24/09:27 AM IST option chain fetch:
 * - Scenario 1 Condition 1 (Gap >= 2 strikes): S Safe @ S EOS, Risky @ S+1 EOS (both SL S-1 EOS); R Safe @ R EOR, Risky @ R-1 EOR (both SL R+1 EOR).
 * - Scenario 1 Condition 2 (Same strike S=R): S Safe @ S-1 EOS, Risky @ S EOS (both SL S-2 EOS); R Safe @ R+1 EOR, Risky @ R EOR (both SL R+2 EOR).
 * - Scenario 1 Condition 3 (Adjacent strikes, gap = 1): Safe ONLY @ S EOS (SL S-1 EOS) & R EOR (SL R+1 EOR) — NO Risky middle trade.
 * - Scenarios 2, 4, 6 (Bearish): Support NO TRADE; Resistance Safe @ R EOR, Risky @ R-1 EOR (guarded against bottom-catching <= S), Ultra Safe @ R+1 EOR (unified SL R+1 EOR).
 * - Scenarios 3, 5, 7 (Bullish): Resistance NO TRADE; Support Safe @ S EOS, Risky @ S+1 EOS (guarded against top-chasing >= R), Ultra Safe @ S-1 EOS (unified SL S-1 EOS).
 * - Scenarios 8 & 9 (Confusion): NO TRADE on both ends; wait for decisive break beyond middle strike / clear shift resolution.
 */
export interface OfficialCoaDeskOverride {
  scenarioNumber: number;
  scenarioCode?: string;
  scenarioBias: string;
  supportState: ShiftState;
  resistanceState: ShiftState;
  supportSecondaryStrike?: number | null;
  supportSecondaryPct?: number;
  supportIsPostShiftResidue?: boolean;
  resistanceSecondaryStrike?: number | null;
  resistanceSecondaryPct?: number;
  resistanceIsPostShiftResidue?: boolean;
}

export function buildFinalTradeDeskSetup(
  livePayload: OptionChainPayload,
  liveAnalysis: LtpAnalysisResult,
  anchor924Data: Anchor924Data | null,
  officialOverride?: OfficialCoaDeskOverride | null
): FinalTradeDeskSetup {
  const step = INDEX_CONFIG[livePayload.symbol].strikeStep;
  const spot = livePayload.spotPrice;
  const nearThreshold = spot * 0.0014;
  const approachingThreshold = spot * 0.0038;

  const anchorPayload = anchor924Data?.payload ?? livePayload;
  const cal927 = getCalibratedOffset927(anchor924Data, step);
  const liveAtmCal = getCalibratedOffsetFromPayload(livePayload, step);
  const using924Data = Boolean(anchor924Data && anchor924Data.payload.strikes.length > 0 && cal927);
  const anchorStrikes = [...anchorPayload.strikes].sort((a, b) => a.strike - b.strike);
  const liveStrikes = [...livePayload.strikes].sort((a, b) => a.strike - b.strike);

  const anchorBaseSummary = liveAnalysis.anchor924;
  const anchorSupportStrike = anchorBaseSummary?.supportStrike ?? liveAnalysis.support.primaryStrike;
  const anchorResistanceStrike = anchorBaseSummary?.resistanceStrike ?? liveAnalysis.resistance.primaryStrike;

  // Helper: computes exact ATM-calibrated EOS (strike - step + offset) & EOR (strike + offset) for any strike K
  const manualOffset =
    liveAnalysis.isManualEsrOverride && liveAnalysis.offsetPts927 !== null
      ? liveAnalysis.offsetPts927
      : null;

  const get924EosForStrike = (strikeK: number): { anchorPrice: number; livePrice: number } => {
    const liveOffset = manualOffset ?? liveAtmCal?.offsetPts927 ?? null;
    const livePrice =
      liveOffset !== null
        ? computeCalibratedStrikeDiversion(strikeK, step, liveOffset).peDiversion
        : round2(strikeK - step * 0.45);
    const anchorOffset = manualOffset ?? cal927?.offsetPts927 ?? null;
    const anchorPrice =
      anchorOffset !== null
        ? computeCalibratedStrikeDiversion(strikeK, step, anchorOffset).peDiversion
        : livePrice;
    return { anchorPrice, livePrice };
  };

  const get924EorForStrike = (strikeK: number): { anchorPrice: number; livePrice: number } => {
    const liveOffset = manualOffset ?? liveAtmCal?.offsetPts927 ?? null;
    const livePrice =
      liveOffset !== null
        ? computeCalibratedStrikeDiversion(strikeK, step, liveOffset).ceDiversion
        : round2(strikeK + step * 0.45);
    const anchorOffset = manualOffset ?? cal927?.offsetPts927 ?? null;
    const anchorPrice =
      anchorOffset !== null
        ? computeCalibratedStrikeDiversion(strikeK, step, anchorOffset).ceDiversion
        : livePrice;
    return { anchorPrice, livePrice };
  };

  const getLiveLtp = (strikeK: number, side: 'CE' | 'PE'): number => {
    const row =
      liveStrikes.find((r) => r.strike === strikeK) ??
      liveStrikes.find((r) => r.strike === liveAnalysis.atmStrike);
    if (!row) return 0;
    return side === 'CE' ? row.ceLtp : row.peLtp;
  };

  const makeStatus = (triggerSpot: number): 'AT_ZONE' | 'APPROACHING' | 'WAITING' => {
    const d = Math.abs(spot - triggerSpot);
    if (d <= nearThreshold) return 'AT_ZONE';
    if (d <= approachingThreshold) return 'APPROACHING';
    return 'WAITING';
  };

  const scen = officialOverride?.scenarioNumber ?? liveAnalysis.scenario.number;
  const supState = officialOverride?.supportState ?? liveAnalysis.support.state;
  const resState = officialOverride?.resistanceState ?? liveAnalysis.resistance.state;
  const supSecStrike =
    officialOverride?.supportSecondaryStrike !== undefined
      ? officialOverride.supportSecondaryStrike
      : liveAnalysis.support.secondaryStrike;
  const supSecPct =
    officialOverride?.supportSecondaryPct !== undefined
      ? officialOverride.supportSecondaryPct
      : liveAnalysis.support.secondaryPct;
  const resSecStrike =
    officialOverride?.resistanceSecondaryStrike !== undefined
      ? officialOverride.resistanceSecondaryStrike
      : liveAnalysis.resistance.secondaryStrike;
  const resSecPct =
    officialOverride?.resistanceSecondaryPct !== undefined
      ? officialOverride.resistanceSecondaryPct
      : liveAnalysis.resistance.secondaryPct;
  const scenBiasLabel = officialOverride
    ? `${officialOverride.scenarioBias}${officialOverride.scenarioCode ? ` · ${officialOverride.scenarioCode}` : ''}`
    : liveAnalysis.scenario.bias;

  // Recognize shifted strikes using Official COA Result state while applying unified 9:25 AM calibrated offset
  let supBaseStrike = anchorSupportStrike;
  let supNote = using924Data ? `9:25 Support (${anchorSupportStrike})` : `Live Support (${anchorSupportStrike})`;
  if (
    (scen === 5 || scen === 7) &&
    !officialOverride?.supportIsPostShiftResidue &&
    supSecStrike !== null &&
    supSecPct >= 75
  ) {
    supBaseStrike = supSecStrike;
    supNote = `Shifted Support (${liveAnalysis.support.primaryStrike} ${supState} → ${supBaseStrike} · ${supSecPct.toFixed(1)}%)`;
  } else if (officialOverride?.supportIsPostShiftResidue && supSecStrike !== null) {
    supBaseStrike = liveAnalysis.support.primaryStrike;
    supNote = `Shifted Support (${supSecStrike} → ${supBaseStrike} ${supState} · ${supSecPct.toFixed(1)}% fade)`;
  }

  let resBaseStrike = anchorResistanceStrike;
  let resNote = using924Data
    ? `9:25 Resistance (${anchorResistanceStrike})`
    : `Live Resistance (${anchorResistanceStrike})`;
  if (
    (scen === 2 || scen === 6) &&
    !officialOverride?.resistanceIsPostShiftResidue &&
    resSecStrike !== null &&
    resSecPct >= 75
  ) {
    resBaseStrike = resSecStrike;
    resNote = `Shifted Resistance (${liveAnalysis.resistance.primaryStrike} ${resState} → ${resBaseStrike} · ${resSecPct.toFixed(1)}%)`;
  } else if (officialOverride?.resistanceIsPostShiftResidue && resSecStrike !== null) {
    resBaseStrike = liveAnalysis.resistance.primaryStrike;
    resNote = `Shifted Resistance (${resSecStrike} → ${resBaseStrike} ${resState} · ${resSecPct.toFixed(1)}% fade)`;
  }
  void anchorStrikes;

  const buildSupportTier = (
    tier: FinalTradeTierName,
    offset: number,
    ruleText: string,
    slOffsetSteps?: number
  ): FinalTradeTierLevel => {
    const strikeK = supBaseStrike + offset;
    const { anchorPrice, livePrice } = get924EosForStrike(strikeK);
    const offsetLabel = offset === 0 ? 'Base EOS' : offset > 0 ? `+${offset}` : `${offset}`;
    const sellStrike = Math.max(strikeK, liveAnalysis.atmStrike);
    const slStrike = slOffsetSteps !== undefined ? supBaseStrike + slOffsetSteps * step : undefined;
    const slSpot = slStrike !== undefined ? get924EosForStrike(slStrike).anchorPrice : undefined;
    const slLabel =
      slStrike !== undefined ? `${slStrike} EOS (S${slOffsetSteps! < 0 ? slOffsetSteps : `+${slOffsetSteps}`})` : undefined;
    return {
      tier,
      offsetLabel,
      strike: strikeK,
      triggerSpotPrice: anchorPrice,
      liveFallbackSpotPrice: livePrice,
      stopLossSpot: slSpot,
      stopLossLabel: slLabel,
      distancePts: round2(Math.abs(spot - anchorPrice)),
      status: makeStatus(anchorPrice),
      buyOptionSide: 'CE',
      buyOptionStrike: strikeK,
      buyOptionLtp: getLiveLtp(strikeK, 'CE'),
      sellOptionSide: 'PE',
      sellOptionStrike: sellStrike,
      sellOptionLtp: getLiveLtp(sellStrike, 'PE'),
      ruleText,
    };
  };

  const buildResistanceTier = (
    tier: FinalTradeTierName,
    offset: number,
    ruleText: string,
    slOffsetSteps?: number
  ): FinalTradeTierLevel => {
    const strikeK = resBaseStrike + offset;
    const { anchorPrice, livePrice } = get924EorForStrike(strikeK);
    const offsetLabel = offset === 0 ? 'Base EOR' : offset > 0 ? `+${offset}` : `${offset}`;
    const sellStrike = Math.min(strikeK, liveAnalysis.atmStrike);
    const slStrike = slOffsetSteps !== undefined ? resBaseStrike + slOffsetSteps * step : undefined;
    const slSpot = slStrike !== undefined ? get924EorForStrike(slStrike).anchorPrice : undefined;
    const slLabel =
      slStrike !== undefined ? `${slStrike} EOR (R${slOffsetSteps! < 0 ? slOffsetSteps : `+${slOffsetSteps}`})` : undefined;
    return {
      tier,
      offsetLabel,
      strike: strikeK,
      triggerSpotPrice: anchorPrice,
      liveFallbackSpotPrice: livePrice,
      stopLossSpot: slSpot,
      stopLossLabel: slLabel,
      distancePts: round2(Math.abs(spot - anchorPrice)),
      status: makeStatus(anchorPrice),
      buyOptionSide: 'PE',
      buyOptionStrike: strikeK,
      buyOptionLtp: getLiveLtp(strikeK, 'PE'),
      sellOptionSide: 'CE',
      sellOptionStrike: sellStrike,
      sellOptionLtp: getLiveLtp(sellStrike, 'CE'),
      ruleText,
    };
  };

  let supportPlan: FinalTradeSidePlan;
  let resistancePlan: FinalTradeSidePlan;
  let gapConditionLabel: string | undefined;

  if (scen === 1) {
    const gapSteps = Math.round((resBaseStrike - supBaseStrike) / step);
    if (gapSteps >= 2) {
      // Condition 1: Gap >= 2 strikes (e.g., S=23400, R=23500, middle open)
      gapConditionLabel = `S1 Condition 1 · Gap ${gapSteps} strikes`;
      supportPlan = {
        zoneName: 'Support (EOS)',
        tradeDirection: 'Buy CE / Sell PE from Support',
        allowed: true,
        baseStrike: supBaseStrike,
        baseStrikeSourceNote: supNote,
        state: supState,
        secondaryPct: liveAnalysis.support.secondaryPct,
        secondaryStrike: liveAnalysis.support.secondaryStrike,
        tiers: [
          buildSupportTier(
            'Safe',
            0,
            `S1 Cond 1: Safe CE @ ${supBaseStrike} EOS · Unified SL ${supBaseStrike - step} EOS (S-1).`,
            -1
          ),
          buildSupportTier(
            'Risky',
            step,
            `S1 Cond 1: Risky CE @ ${supBaseStrike + step} EOS (S+1) · Unified SL ${supBaseStrike - step} EOS (S-1).`,
            -1
          ),
        ],
      };
      resistancePlan = {
        zoneName: 'Resistance (EOR)',
        tradeDirection: 'Buy PE / Sell CE from Resistance',
        allowed: true,
        baseStrike: resBaseStrike,
        baseStrikeSourceNote: resNote,
        state: resState,
        secondaryPct: liveAnalysis.resistance.secondaryPct,
        secondaryStrike: liveAnalysis.resistance.secondaryStrike,
        tiers: [
          buildResistanceTier(
            'Safe',
            0,
            `S1 Cond 1: Safe PE @ ${resBaseStrike} EOR · Unified SL ${resBaseStrike + step} EOR (R+1).`,
            1
          ),
          buildResistanceTier(
            'Risky',
            -step,
            `S1 Cond 1: Risky PE @ ${resBaseStrike - step} EOR (R-1) · Unified SL ${resBaseStrike + step} EOR (R+1).`,
            1
          ),
        ],
      };
    } else if (gapSteps === 0) {
      // Condition 2: Same strike (S = R)
      gapConditionLabel = `S1 Condition 2 · Same strike (S=R ${supBaseStrike})`;
      supportPlan = {
        zoneName: 'Support (EOS)',
        tradeDirection: 'Buy CE / Sell PE from Support',
        allowed: true,
        baseStrike: supBaseStrike,
        baseStrikeSourceNote: supNote,
        state: supState,
        secondaryPct: liveAnalysis.support.secondaryPct,
        secondaryStrike: liveAnalysis.support.secondaryStrike,
        tiers: [
          buildSupportTier(
            'Safe',
            -step,
            `S1 Cond 2 (S=R): Safe CE @ ${supBaseStrike - step} EOS (S-1) · Unified SL ${supBaseStrike - 2 * step} EOS (S-2).`,
            -2
          ),
          buildSupportTier(
            'Risky',
            0,
            `S1 Cond 2 (S=R): Risky CE @ ${supBaseStrike} EOS (check OI/Vol not shifting WTT/WTB) · Unified SL ${supBaseStrike - 2 * step} EOS (S-2).`,
            -2
          ),
        ],
      };
      resistancePlan = {
        zoneName: 'Resistance (EOR)',
        tradeDirection: 'Buy PE / Sell CE from Resistance',
        allowed: true,
        baseStrike: resBaseStrike,
        baseStrikeSourceNote: resNote,
        state: resState,
        secondaryPct: liveAnalysis.resistance.secondaryPct,
        secondaryStrike: liveAnalysis.resistance.secondaryStrike,
        tiers: [
          buildResistanceTier(
            'Safe',
            step,
            `S1 Cond 2 (S=R): Safe PE @ ${resBaseStrike + step} EOR (R+1) · Unified SL ${resBaseStrike + 2 * step} EOR (R+2).`,
            2
          ),
          buildResistanceTier(
            'Risky',
            0,
            `S1 Cond 2 (S=R): Risky PE @ ${resBaseStrike} EOR (check OI/Vol not shifting WTT/WTB) · Unified SL ${resBaseStrike + 2 * step} EOR (R+2).`,
            2
          ),
        ],
      };
    } else {
      // Condition 3: Adjacent strikes (gap = 1 step) — NO Risky middle trade!
      gapConditionLabel = 'S1 Condition 3 · Adjacent (Safe Only, No Risky)';
      supportPlan = {
        zoneName: 'Support (EOS)',
        tradeDirection: 'Buy CE / Sell PE (Safe Only)',
        allowed: true,
        baseStrike: supBaseStrike,
        baseStrikeSourceNote: supNote,
        state: supState,
        secondaryPct: liveAnalysis.support.secondaryPct,
        secondaryStrike: liveAnalysis.support.secondaryStrike,
        tiers: [
          buildSupportTier(
            'Safe',
            0,
            `S1 Cond 3 (Adjacent): Safe ONLY CE @ ${supBaseStrike} EOS — no Risky middle trade · SL ${supBaseStrike - step} EOS (S-1).`,
            -1
          ),
        ],
      };
      resistancePlan = {
        zoneName: 'Resistance (EOR)',
        tradeDirection: 'Buy PE / Sell CE (Safe Only)',
        allowed: true,
        baseStrike: resBaseStrike,
        baseStrikeSourceNote: resNote,
        state: resState,
        secondaryPct: liveAnalysis.resistance.secondaryPct,
        secondaryStrike: liveAnalysis.resistance.secondaryStrike,
        tiers: [
          buildResistanceTier(
            'Safe',
            0,
            `S1 Cond 3 (Adjacent): Safe ONLY PE @ ${resBaseStrike} EOR — no Risky middle trade · SL ${resBaseStrike + step} EOR (R+1).`,
            1
          ),
        ],
      };
    }
  } else if (scen === 2 || scen === 4 || scen === 6) {
    // Scenarios 2, 4, 6 (Bearish): Support = STRICTLY NO TRADE; Resistance = Safe @ R, Ultra Safe @ R+1, Risky @ R-1 only if > Support (no bottom-catching)
    const reason =
      scen === 2
        ? 'Scenario 2 rule: Support is Strong while Resistance is shifting down — No Trade at Support.'
        : scen === 4
          ? 'Scenario 4 rule: Support is shifting down (falling risk) — No Trade at Support.'
          : 'Scenario 6 rule: Both Support & Resistance shifting down — No Trade at Support (no bottom catching).';

    const riskyResStrike = resBaseStrike - step;
    const allowRiskyRes = riskyResStrike > supBaseStrike;
    const resTiers: FinalTradeTierLevel[] = [];
    if (allowRiskyRes) {
      resTiers.push(
        buildResistanceTier(
          'Risky',
          -step,
          `Scenario ${scen}: Risky PE @ ${riskyResStrike} EOR (only if Spot did NOT touch Support ${supBaseStrike} first) · SL ${resBaseStrike + step} EOR (R+1).`,
          1
        )
      );
    }
    resTiers.push(
      buildResistanceTier(
        'Safe',
        0,
        `Scenario ${scen}: Safe PE @ ${resBaseStrike} EOR · SL ${resBaseStrike + step} EOR (R+1). Avoid PE at/below Support ${supBaseStrike}.`,
        1
      ),
      buildResistanceTier(
        'Ultra Safe',
        step,
        `Scenario ${scen}: Ultra Safe PE @ ${resBaseStrike + step} EOR (R+1) · High-conviction bearish entry.`,
        1
      )
    );

    supportPlan = {
      zoneName: 'Support (EOS)',
      tradeDirection: 'Avoid Call Entry',
      allowed: false,
      noTradeReason: reason,
      baseStrike: supBaseStrike,
      baseStrikeSourceNote: supNote,
      state: supState,
      secondaryPct: liveAnalysis.support.secondaryPct,
      secondaryStrike: liveAnalysis.support.secondaryStrike,
      tiers: [],
    };
    resistancePlan = {
      zoneName: 'Resistance (EOR)',
      tradeDirection: 'Buy PE / Sell CE from Resistance',
      allowed: true,
      baseStrike: resBaseStrike,
      baseStrikeSourceNote: allowRiskyRes
        ? resNote
        : `${resNote} · R-1 blocked (bottom-catch guard vs Support ${supBaseStrike})`,
      state: resState,
      secondaryPct: liveAnalysis.resistance.secondaryPct,
      secondaryStrike: liveAnalysis.resistance.secondaryStrike,
      tiers: resTiers,
    };
  } else if (scen === 3 || scen === 5 || scen === 7) {
    // Scenarios 3, 5, 7 (Bullish): Resistance = STRICTLY NO TRADE; Support = Safe @ S, Ultra Safe @ S-1, Risky @ S+1 only if < Resistance (no top-chasing)
    const reason =
      scen === 3
        ? 'Scenario 3 rule: Resistance is shifting up (bullish push) — No Trade at Resistance.'
        : scen === 5
          ? 'Scenario 5 rule: Support is shifting up and Resistance Strong — No Trade at Resistance.'
          : 'Scenario 7 rule: Both Support & Resistance shifting up — No Trade at Resistance (no top chasing).';

    const riskySupStrike = supBaseStrike + step;
    const allowRiskySup = riskySupStrike < resBaseStrike;
    const supTiers: FinalTradeTierLevel[] = [];
    if (allowRiskySup) {
      supTiers.push(
        buildSupportTier(
          'Risky',
          step,
          `Scenario ${scen}: Risky CE @ ${riskySupStrike} EOS (only if Spot did NOT touch Resistance ${resBaseStrike} first) · SL ${supBaseStrike - step} EOS (S-1).`,
          -1
        )
      );
    }
    supTiers.push(
      buildSupportTier(
        'Safe',
        0,
        `Scenario ${scen}: Safe CE @ ${supBaseStrike} EOS · SL ${supBaseStrike - step} EOS (S-1). Avoid CE at/above Resistance ${resBaseStrike}.`,
        -1
      ),
      buildSupportTier(
        'Ultra Safe',
        -step,
        `Scenario ${scen}: Ultra Safe CE @ ${supBaseStrike - step} EOS (S-1) · High-conviction bullish entry.`,
        -1
      )
    );

    supportPlan = {
      zoneName: 'Support (EOS)',
      tradeDirection: 'Buy CE / Sell PE from Support',
      allowed: true,
      baseStrike: supBaseStrike,
      baseStrikeSourceNote: allowRiskySup
        ? supNote
        : `${supNote} · S+1 blocked (top-chase guard vs Resistance ${resBaseStrike})`,
      state: supState,
      secondaryPct: liveAnalysis.support.secondaryPct,
      secondaryStrike: liveAnalysis.support.secondaryStrike,
      tiers: supTiers,
    };
    resistancePlan = {
      zoneName: 'Resistance (EOR)',
      tradeDirection: 'Avoid Put Entry',
      allowed: false,
      noTradeReason: reason,
      baseStrike: resBaseStrike,
      baseStrikeSourceNote: resNote,
      state: resState,
      secondaryPct: liveAnalysis.resistance.secondaryPct,
      secondaryStrike: liveAnalysis.resistance.secondaryStrike,
      tiers: [],
    };
  } else {
    // Scenarios 8 & 9: Opposing shifts / Confusion — No Trade on both ends
    const midStrike =
      Math.round((supBaseStrike + resBaseStrike) / 2 / step) * step;
    const waitHint =
      scen === 9
        ? `Scenario 9 (Converging Pressure): NO TRADE — wait for decisive break below ${midStrike} EOS or above ${midStrike} EOR (confirmed by history).`
        : `Scenario ${scen} rule: Opposing shifts on Support & Resistance — NO TRADE until shift resolves cleanly.`;

    supportPlan = {
      zoneName: 'Support (EOS)',
      tradeDirection: 'No Trade',
      allowed: false,
      noTradeReason: waitHint,
      baseStrike: supBaseStrike,
      baseStrikeSourceNote: supNote,
      state: supState,
      secondaryPct: liveAnalysis.support.secondaryPct,
      secondaryStrike: liveAnalysis.support.secondaryStrike,
      tiers: [],
    };
    resistancePlan = {
      zoneName: 'Resistance (EOR)',
      tradeDirection: 'No Trade',
      allowed: false,
      noTradeReason: waitHint,
      baseStrike: resBaseStrike,
      baseStrikeSourceNote: resNote,
      state: resState,
      secondaryPct: liveAnalysis.resistance.secondaryPct,
      secondaryStrike: liveAnalysis.resistance.secondaryStrike,
      tiers: [],
    };
  }

  const shiftParts: string[] = [];
  if (gapConditionLabel) {
    shiftParts.push(gapConditionLabel);
  }
  if (supBaseStrike !== anchorSupportStrike) {
    shiftParts.push(`Support shifted to ${supBaseStrike} (using 9:25 EOS of ${supBaseStrike})`);
  }
  if (resBaseStrike !== anchorResistanceStrike) {
    shiftParts.push(`Resistance shifted to ${resBaseStrike} (using 9:25 EOR of ${resBaseStrike})`);
  }

  return {
    symbol: livePayload.symbol,
    strikeStep: step,
    spotPrice: spot,
    scenarioNumber: scen,
    scenarioBias: scenBiasLabel,
    gapConditionLabel,
    using924Data,
    anchorCapturedLabel: anchor924Data?.capturedAtLabel ?? null,
    anchorSpot: anchorBaseSummary?.spotPrice ?? null,
    anchorSupportStrike,
    anchorSupportEos: get924EosForStrike(anchorSupportStrike).anchorPrice,
    anchorResistanceStrike,
    anchorResistanceEor: get924EorForStrike(anchorResistanceStrike).anchorPrice,
    shiftRuleAppliedNote:
      shiftParts.length > 0
        ? shiftParts.join(' · ')
        : cal927
          ? `Anchored on 9:25 AM IST (${cal927.atmStrike927} ATM · +${cal927.offsetPts927.toFixed(1)} offset)`
          : 'Anchored directly on 9:25 AM IST Support & Resistance strikes',
    supportPlan,
    resistancePlan,
  };
}


/**
 * Resolves the target strike for WTT (lower strike) or WTB (higher strike) on saved snapshots,
 * using stored supportTargetStrike/resistanceTargetStrike when available and falling back to strikes analysis
 * for previously saved Firestore documents.
 */
export function resolveSnapshotShiftTargets(
  snap: {
    symbol: IndexSymbol;
    spotPrice: number;
    supportStrike: number;
    supportState: ShiftState;
    supportTargetStrike?: number;
    resistanceStrike: number;
    resistanceState: ShiftState;
    resistanceTargetStrike?: number;
    strikes: StrikeRow[];
  },
  basis: AnalysisBasis = 'combined'
): { supportTargetStrike: number | null; resistanceTargetStrike: number | null } {
  const needsSup = snap.supportState !== 'Strong';
  const needsRes = snap.resistanceState !== 'Strong';

  let supTarget: number | null =
    needsSup && typeof snap.supportTargetStrike === 'number' && snap.supportTargetStrike > 0
      ? snap.supportTargetStrike
      : null;
  let resTarget: number | null =
    needsRes && typeof snap.resistanceTargetStrike === 'number' && snap.resistanceTargetStrike > 0
      ? snap.resistanceTargetStrike
      : null;

  if ((needsSup && supTarget === null) || (needsRes && resTarget === null)) {
    if (snap.strikes.length > 0) {
      const bases: AnalysisBasis[] =
        basis === 'combined' ? ['combined', 'oi', 'volume'] : [basis, 'combined', 'oi', 'volume'];

      for (const b of bases) {
        if ((!needsSup || supTarget !== null) && (!needsRes || resTarget !== null)) break;
        const supRes = detectSideStrength(snap.strikes, 'PE', b, 75);
        const resRes = detectSideStrength(snap.strikes, 'CE', b, 75);
        if (needsSup && supTarget === null && supRes.state === snap.supportState && supRes.secondaryStrike) {
          supTarget = supRes.secondaryStrike;
        }
        if (needsRes && resTarget === null && resRes.state === snap.resistanceState && resRes.secondaryStrike) {
          resTarget = resRes.secondaryStrike;
        }
      }

      if (needsSup && supTarget === null) {
        const dirCandidates = snap.strikes
          .filter((r) =>
            snap.supportState === 'WTT' ? r.strike < snap.supportStrike : r.strike > snap.supportStrike
          )
          .sort((a, b) => Math.max(b.peOi, b.peVol) - Math.max(a.peOi, a.peVol));
        if (dirCandidates[0]) supTarget = dirCandidates[0].strike;
      }

      if (needsRes && resTarget === null) {
        const dirCandidates = snap.strikes
          .filter((r) =>
            snap.resistanceState === 'WTT' ? r.strike < snap.resistanceStrike : r.strike > snap.resistanceStrike
          )
          .sort((a, b) => Math.max(b.ceOi, b.ceVol) - Math.max(a.ceOi, a.ceVol));
        if (dirCandidates[0]) resTarget = dirCandidates[0].strike;
      }
    }
  }

  return {
    supportTargetStrike: needsSup ? supTarget : null,
    resistanceTargetStrike: needsRes ? resTarget : null,
  };
}


