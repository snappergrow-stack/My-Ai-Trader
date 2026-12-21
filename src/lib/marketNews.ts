export type NewsBias = 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'VOLATILE_RISK';
export type NewsRiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'EXTREME';
export type NewsItemImpact = 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' | 'HIGH_VOLATILITY';
export type NiftyNewsWeight = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type NewsTimingStatus =
  | 'UPCOMING_SOON'
  | 'INTRADAY_LIVE'
  | 'RELEASED_RESULT'
  | 'SCHEDULED_LATER'
  | 'CONTINUOUS';

export interface MarketNewsSource {
  title: string;
  url: string;
}

export interface MarketNewsItem {
  title: string;
  category: string;
  timing: string;
  impact: NewsItemImpact;
  estimatedNiftyMove: string;
  summaryHindi: string;
  tradeAdvice: string;
  sourceName?: string;
  sourceUrl?: string;
  niftyWeight?: NiftyNewsWeight;
  niftyScore?: number;
  scheduledTimeIst?: string;
  scheduledMinOfDay?: number;
  timingStatus?: NewsTimingStatus;
  outcomeLabel?: string;
}

export interface MarketNewsResult {
  dateKey: string;
  updatedAtIst: string;
  updatedAtMs: number;
  overallBias: NewsBias;
  riskLevel: NewsRiskLevel;
  estimatedNiftyPoints: string;
  headline: string;
  niftyImpactSummary: string;
  upcomingEvents: string[];
  items: MarketNewsItem[];
  sources: MarketNewsSource[];
  providerLabel?: string;
  intradayEventAlert?: string;
  serverTickIst?: string;
  error?: string;
}

export interface NewsTradeGate {
  allowed: boolean;
  riskLevel: NewsRiskLevel;
  bias: NewsBias;
  shouldTighten: boolean;
  isPositiveForTrade: boolean;
  note: string;
}

/**
 * Evaluates whether live market news allows a trade or warns/tightens open positions.
 * - If news is positive/aligned for the trade direction: allowed = true (no restriction).
 * - If news is strongly opposite (HIGH/EXTREME risk) or EXTREME shock: blocks new entry & flags tighten on open positions.
 */
export function evaluateNewsTradeGate(
  news: MarketNewsResult | null | undefined,
  zoneSide?: 'SUPPORT' | 'RESISTANCE'
): NewsTradeGate {
  if (!news || news.error || (!news.items.length && !news.headline)) {
    return {
      allowed: true,
      riskLevel: 'LOW',
      bias: 'NEUTRAL',
      shouldTighten: false,
      isPositiveForTrade: false,
      note: news?.error ? 'News feed unavailable (neutral fallback).' : 'No active high-impact news alert.',
    };
  }

  const { overallBias, riskLevel } = news;

  // Extreme macro shock affects both directions
  if (riskLevel === 'EXTREME') {
    return {
      allowed: false,
      riskLevel,
      bias: overallBias,
      shouldTighten: true,
      isPositiveForTrade: false,
      note: `EXTREME News Risk (${overallBias}): ${news.headline}`,
    };
  }

  // Special intraday alert: CRITICAL/HIGH event coming within 30m or just released
  const activeIntradayEvent = news.items.find(
    (it) =>
      (it.timingStatus === 'UPCOMING_SOON' || it.timingStatus === 'INTRADAY_LIVE') &&
      (it.niftyWeight === 'CRITICAL' || it.niftyWeight === 'HIGH')
  );
  if (activeIntradayEvent?.timingStatus === 'UPCOMING_SOON') {
    return {
      allowed: false,
      riskLevel: 'HIGH',
      bias: overallBias,
      shouldTighten: true,
      isPositiveForTrade: false,
      note: `Upcoming High-Impact News (${activeIntradayEvent.scheduledTimeIst || 'Soon'}): ${activeIntradayEvent.title}`,
    };
  }
  if (
    activeIntradayEvent?.timingStatus === 'INTRADAY_LIVE' &&
    activeIntradayEvent.impact === 'HIGH_VOLATILITY'
  ) {
    return {
      allowed: false,
      riskLevel: 'HIGH',
      bias: 'VOLATILE_RISK',
      shouldTighten: true,
      isPositiveForTrade: false,
      note: `Live High-Volatility Event (${activeIntradayEvent.scheduledTimeIst || 'Now'}): ${activeIntradayEvent.title}`,
    };
  }

  // If checking overall gate (no specific side yet)
  if (!zoneSide) {
    return {
      allowed: true,
      riskLevel,
      bias: overallBias,
      shouldTighten:
        (riskLevel === 'HIGH' && overallBias === 'VOLATILE_RISK') ||
        Boolean(activeIntradayEvent),
      isPositiveForTrade: false,
      note: `${overallBias} · ${riskLevel} risk · ${news.estimatedNiftyPoints || 'Watch headlines'}`,
    };
  }

  // SUPPORT trade = Bullish (PE sell / CE bias)
  if (zoneSide === 'SUPPORT') {
    if (overallBias === 'BULLISH') {
      return {
        allowed: true,
        riskLevel,
        bias: overallBias,
        shouldTighten: false,
        isPositiveForTrade: true,
        note: `News POSITIVE (Bullish) for Support trade (${news.estimatedNiftyPoints || 'Supportive'}).`,
      };
    }
    if (overallBias === 'BEARISH' && riskLevel === 'HIGH') {
      return {
        allowed: false,
        riskLevel,
        bias: overallBias,
        shouldTighten: true,
        isPositiveForTrade: false,
        note: `HIGH BEARISH news risk against Support trade: ${news.headline}`,
      };
    }
    if (overallBias === 'BEARISH' && riskLevel === 'MEDIUM') {
      return {
        allowed: true,
        riskLevel,
        bias: overallBias,
        shouldTighten: true,
        isPositiveForTrade: false,
        note: `Medium Bearish news caution — keep SL tight on Support trade.`,
      };
    }
  }

  // RESISTANCE trade = Bearish (CE sell / PE bias)
  if (zoneSide === 'RESISTANCE') {
    if (overallBias === 'BEARISH') {
      return {
        allowed: true,
        riskLevel,
        bias: overallBias,
        shouldTighten: false,
        isPositiveForTrade: true,
        note: `News POSITIVE (Bearish) for Resistance trade (${news.estimatedNiftyPoints || 'Supportive'}).`,
      };
    }
    if (overallBias === 'BULLISH' && riskLevel === 'HIGH') {
      return {
        allowed: false,
        riskLevel,
        bias: overallBias,
        shouldTighten: true,
        isPositiveForTrade: false,
        note: `HIGH BULLISH news risk against Resistance trade: ${news.headline}`,
      };
    }
    if (overallBias === 'BULLISH' && riskLevel === 'MEDIUM') {
      return {
        allowed: true,
        riskLevel,
        bias: overallBias,
        shouldTighten: true,
        isPositiveForTrade: false,
        note: `Medium Bullish news caution — keep SL tight on Resistance trade.`,
      };
    }
  }

  return {
    allowed: true,
    riskLevel,
    bias: overallBias,
    shouldTighten: riskLevel === 'HIGH' && overallBias === 'VOLATILE_RISK',
    isPositiveForTrade: false,
    note: `${overallBias} (${riskLevel}) — ${news.estimatedNiftyPoints || 'Normal volatility'}`,
  };
}

export function formatNewsShortTag(news: MarketNewsResult | null | undefined): string {
  if (!news || news.error) return 'NEWS: —';
  if (news.riskLevel === 'EXTREME') return 'NEWS: SHOCK';
  if (news.overallBias === 'BULLISH') return `NEWS: +BULL (${news.riskLevel})`;
  if (news.overallBias === 'BEARISH') return `NEWS: -BEAR (${news.riskLevel})`;
  if (news.overallBias === 'VOLATILE_RISK') return `NEWS: VOL (${news.riskLevel})`;
  return `NEWS: NEUT (${news.riskLevel})`;
}
