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
  isMajorAlignOnly: boolean;
  majorAlignBias: 'BULLISH' | 'BEARISH' | null;
  note: string;
}

/**
 * Evaluates live market news as an ADVISORY & ALIGNMENT signal ONLY.
 * Per user rule: News can NEVER block or stop a trade.
 * - Normal/HIGH/UPCOMING/LIVE news: allowed = true (only caution/tight-SL guidance).
 * - EXTREME major shock news: allowed = true, isMajorAlignOnly = true (aligns bias & tightens SL, never vetoes entry).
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
      isMajorAlignOnly: false,
      majorAlignBias: null,
      note: news?.error ? 'News feed unavailable (neutral fallback).' : 'No active high-impact news alert.',
    };
  }

  const { overallBias, riskLevel } = news;
  const directionalMajorBias: 'BULLISH' | 'BEARISH' | null =
    riskLevel === 'EXTREME' && (overallBias === 'BULLISH' || overallBias === 'BEARISH')
      ? overallBias
      : null;

  // Extreme macro shock: align/caution ONLY — NEVER blocks trade execution
  if (riskLevel === 'EXTREME') {
    const sideHint =
      directionalMajorBias === 'BULLISH'
        ? 'Bullish tilt (align with Support)'
        : directionalMajorBias === 'BEARISH'
          ? 'Bearish tilt (align with Resistance)'
          : 'High volatility (align with COA, tight SL)';
    return {
      allowed: true,
      riskLevel,
      bias: overallBias,
      shouldTighten: true,
      isPositiveForTrade:
        (zoneSide === 'SUPPORT' && overallBias === 'BULLISH') ||
        (zoneSide === 'RESISTANCE' && overallBias === 'BEARISH'),
      isMajorAlignOnly: true,
      majorAlignBias: directionalMajorBias,
      note: `MAJOR News (${overallBias}) — No block, ${sideHint}: ${news.headline}`,
    };
  }

  // Special intraday alert: CRITICAL/HIGH event coming within 30m or just released (advisory only, never blocks)
  const activeIntradayEvent = news.items.find(
    (it) =>
      (it.timingStatus === 'UPCOMING_SOON' || it.timingStatus === 'INTRADAY_LIVE') &&
      (it.niftyWeight === 'CRITICAL' || it.niftyWeight === 'HIGH')
  );
  if (activeIntradayEvent?.timingStatus === 'UPCOMING_SOON') {
    return {
      allowed: true,
      riskLevel: 'HIGH',
      bias: overallBias,
      shouldTighten: true,
      isPositiveForTrade: false,
      isMajorAlignOnly: false,
      majorAlignBias: null,
      note: `Upcoming High-Impact News (${activeIntradayEvent.scheduledTimeIst || 'Soon'}) — Trade allowed (tight SL): ${activeIntradayEvent.title}`,
    };
  }
  if (
    activeIntradayEvent?.timingStatus === 'INTRADAY_LIVE' &&
    activeIntradayEvent.impact === 'HIGH_VOLATILITY'
  ) {
    return {
      allowed: true,
      riskLevel: 'HIGH',
      bias: 'VOLATILE_RISK',
      shouldTighten: true,
      isPositiveForTrade: false,
      isMajorAlignOnly: false,
      majorAlignBias: null,
      note: `Live High-Volatility Event (${activeIntradayEvent.scheduledTimeIst || 'Now'}) — Trade allowed (tight SL): ${activeIntradayEvent.title}`,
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
      isMajorAlignOnly: false,
      majorAlignBias: null,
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
        isMajorAlignOnly: false,
        majorAlignBias: null,
        note: `News POSITIVE (Bullish) for Support trade (${news.estimatedNiftyPoints || 'Supportive'}).`,
      };
    }
    if (overallBias === 'BEARISH' && riskLevel === 'HIGH') {
      return {
        allowed: true,
        riskLevel,
        bias: overallBias,
        shouldTighten: true,
        isPositiveForTrade: false,
        isMajorAlignOnly: false,
        majorAlignBias: null,
        note: `High Bearish news caution on Support trade (not blocked, tight SL): ${news.headline}`,
      };
    }
    if (overallBias === 'BEARISH' && riskLevel === 'MEDIUM') {
      return {
        allowed: true,
        riskLevel,
        bias: overallBias,
        shouldTighten: true,
        isPositiveForTrade: false,
        isMajorAlignOnly: false,
        majorAlignBias: null,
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
        isMajorAlignOnly: false,
        majorAlignBias: null,
        note: `News POSITIVE (Bearish) for Resistance trade (${news.estimatedNiftyPoints || 'Supportive'}).`,
      };
    }
    if (overallBias === 'BULLISH' && riskLevel === 'HIGH') {
      return {
        allowed: true,
        riskLevel,
        bias: overallBias,
        shouldTighten: true,
        isPositiveForTrade: false,
        isMajorAlignOnly: false,
        majorAlignBias: null,
        note: `High Bullish news caution on Resistance trade (not blocked, tight SL): ${news.headline}`,
      };
    }
    if (overallBias === 'BULLISH' && riskLevel === 'MEDIUM') {
      return {
        allowed: true,
        riskLevel,
        bias: overallBias,
        shouldTighten: true,
        isPositiveForTrade: false,
        isMajorAlignOnly: false,
        majorAlignBias: null,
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
    isMajorAlignOnly: false,
    majorAlignBias: null,
    note: `${overallBias} (${riskLevel}) — ${news.estimatedNiftyPoints || 'Normal volatility'}`,
  };
}

export function formatNewsShortTag(news: MarketNewsResult | null | undefined): string {
  if (!news || news.error) return 'NEWS: —';
  if (news.riskLevel === 'EXTREME') {
    if (news.overallBias === 'BULLISH') return 'NEWS: ALIGN ↑ (NO BLK)';
    if (news.overallBias === 'BEARISH') return 'NEWS: ALIGN ↓ (NO BLK)';
    return 'NEWS: ALIGN (NO BLK)';
  }
  if (news.overallBias === 'BULLISH') return `NEWS: +BULL (${news.riskLevel})`;
  if (news.overallBias === 'BEARISH') return `NEWS: -BEAR (${news.riskLevel})`;
  if (news.overallBias === 'VOLATILE_RISK') return `NEWS: VOL (${news.riskLevel})`;
  return `NEWS: NEUT (${news.riskLevel})`;
}
