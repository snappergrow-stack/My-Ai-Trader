import { type CoaAlignmentResult } from './coaAlignmentEngine';
import { type LtpAnalysisResult, type OptionChainPayload } from './ltpEngine';
import { type MarketNewsResult } from './marketNews';

export type MarketOpenCall = 'GAP UP' | 'GAP DOWN' | 'FLAT / RANGE';

export interface MarketOpenPrediction {
  call: MarketOpenCall;
  baseSpot: number;
  expectedOpenLow: number;
  expectedOpenHigh: number;
  expectedPointsLabel: string;
  confidencePct: number;
  score: number;
  basisLine: string;
  factors: Array<{ label: string; signal: 'BULLISH' | 'BEARISH' | 'NEUTRAL' }>;
}

/**
 * Computes a deterministic Expected NIFTY 50 Market Open prediction from ALL live app data:
 * Option Chain PCR, Intraday OI Change (CE vs PE), Support/Resistance WTB/WTT shift,
 * COA 2.0 alignment bias, India VIX, and Live Market News bias.
 */
export function predictMarketOpen(params: {
  chain: OptionChainPayload;
  analysis: LtpAnalysisResult;
  coa?: CoaAlignmentResult | null;
  news?: MarketNewsResult | null;
  indiaVix?: { value: number; change: number; changePct: number } | null;
}): MarketOpenPrediction {
  const { chain, analysis, coa, news, indiaVix } = params;
  const baseSpot = analysis.spotPrice;
  const factors: MarketOpenPrediction['factors'] = [];
  let score = 0;

  // 1) PCR (Put-Call Ratio)
  const pcr = analysis.pcr || 1;
  if (pcr >= 1.18) {
    score += 2;
    factors.push({ label: `PCR ${pcr.toFixed(2)} (Put heavy)`, signal: 'BULLISH' });
  } else if (pcr >= 1.04) {
    score += 1;
    factors.push({ label: `PCR ${pcr.toFixed(2)}`, signal: 'BULLISH' });
  } else if (pcr <= 0.82) {
    score -= 2;
    factors.push({ label: `PCR ${pcr.toFixed(2)} (Call heavy)`, signal: 'BEARISH' });
  } else if (pcr <= 0.94) {
    score -= 1;
    factors.push({ label: `PCR ${pcr.toFixed(2)}`, signal: 'BEARISH' });
  } else {
    factors.push({ label: `PCR ${pcr.toFixed(2)}`, signal: 'NEUTRAL' });
  }

  // 2) Intraday OI Change Bias (PE chg vs CE chg around ATM ± 5 strikes)
  const step = 50;
  const nearStrikes = chain.strikes.filter((s) => Math.abs(s.strike - baseSpot) <= step * 5);
  let ceChg = 0;
  let peChg = 0;
  for (const s of nearStrikes) {
    ceChg += s.ceChgOi || 0;
    peChg += s.peChgOi || 0;
  }
  if (peChg > ceChg * 1.15 && peChg > 0) {
    score += 2;
    factors.push({ label: 'PE OI Build > CE', signal: 'BULLISH' });
  } else if (ceChg > peChg * 1.15 && ceChg > 0) {
    score -= 2;
    factors.push({ label: 'CE OI Build > PE', signal: 'BEARISH' });
  } else {
    factors.push({ label: 'OI Build Balanced', signal: 'NEUTRAL' });
  }

  // 3) Official COA Support/Resistance Shift & WTB/WTT pressure (includes Post-Shift Residue check)
  const supState = coa?.officialSupportState ?? analysis.support.state;
  const resState = coa?.officialResistanceState ?? analysis.resistance.state;
  if (resState === 'WTT' && supState === 'Strong') {
    score += 2;
    factors.push({ label: `R WTT (${analysis.resistance.secondaryPct.toFixed(0)}%)`, signal: 'BULLISH' });
  } else if (supState === 'WTB' && resState === 'Strong') {
    score -= 2;
    factors.push({ label: `S WTB (${analysis.support.secondaryPct.toFixed(0)}%)`, signal: 'BEARISH' });
  } else if (supState === 'WTT') {
    score += 1;
    factors.push({ label: 'S WTT tilt', signal: 'BULLISH' });
  } else if (resState === 'WTB') {
    score -= 1;
    factors.push({ label: 'R WTB tilt', signal: 'BEARISH' });
  } else {
    factors.push({ label: 'S/R Strong', signal: 'NEUTRAL' });
  }

  // 4) COA 2.0 directional bias
  const coaBias = coa?.officialScenario?.directionalBias;
  if (coaBias === 'BULLISH') {
    score += coa?.status === 'FULL_ALIGN' ? 2 : 1;
    factors.push({ label: `COA ${coa?.status === 'FULL_ALIGN' ? 'Full' : 'Soft'} Bull`, signal: 'BULLISH' });
  } else if (coaBias === 'BEARISH') {
    score -= coa?.status === 'FULL_ALIGN' ? 2 : 1;
    factors.push({ label: `COA ${coa?.status === 'FULL_ALIGN' ? 'Full' : 'Soft'} Bear`, signal: 'BEARISH' });
  } else {
    factors.push({ label: 'COA Mixed', signal: 'NEUTRAL' });
  }

  // 5) Live India Business News bias
  if (news && !news.error) {
    const mult = news.riskLevel === 'EXTREME' ? 3 : news.riskLevel === 'HIGH' ? 2 : news.riskLevel === 'MEDIUM' ? 1.5 : 1;
    if (news.overallBias === 'BULLISH') {
      score += mult;
      factors.push({ label: `News Bull (${news.riskLevel})`, signal: 'BULLISH' });
    } else if (news.overallBias === 'BEARISH') {
      score -= mult;
      factors.push({ label: `News Bear (${news.riskLevel})`, signal: 'BEARISH' });
    } else if (news.overallBias === 'VOLATILE_RISK') {
      factors.push({ label: 'News Volatile', signal: 'NEUTRAL' });
    } else {
      factors.push({ label: 'News Neutral', signal: 'NEUTRAL' });
    }
  }

  // Scale points using India VIX (higher VIX -> wider expected opening move)
  const vixFactor = indiaVix?.value ? Math.max(0.75, Math.min(1.6, indiaVix.value / 14)) : 1;
  const centerPts = Math.round(score * 16 * vixFactor);
  const spreadPts = Math.round((22 + Math.abs(score) * 3) * vixFactor);

  let call: MarketOpenCall = 'FLAT / RANGE';
  if (centerPts >= 28) call = 'GAP UP';
  else if (centerPts <= -28) call = 'GAP DOWN';

  const expectedOpenLow = Math.round((baseSpot + centerPts - spreadPts) / 5) * 5;
  const expectedOpenHigh = Math.round((baseSpot + centerPts + spreadPts) / 5) * 5;
  const lowDelta = expectedOpenLow - Math.round(baseSpot);
  const highDelta = expectedOpenHigh - Math.round(baseSpot);
  const fmt = (n: number) => `${n >= 0 ? '+' : ''}${n}`;

  const confidencePct = Math.round(Math.min(88, Math.max(46, 48 + Math.abs(score) * 4.5)));
  const basisLine = factors
    .slice(0, 5)
    .map((f) => f.label)
    .join(' · ');

  return {
    call,
    baseSpot,
    expectedOpenLow,
    expectedOpenHigh,
    expectedPointsLabel: `${fmt(lowDelta)} to ${fmt(highDelta)} pts`,
    confidencePct,
    score: Math.round(score * 10) / 10,
    basisLine,
    factors,
  };
}
