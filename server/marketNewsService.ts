import {
  type MarketNewsItem,
  type MarketNewsResult,
  type MarketNewsSource,
  type NewsBias,
  type NewsItemImpact,
  type NewsRiskLevel,
  type NewsTimingStatus,
  type NiftyNewsWeight,
} from '../src/lib/marketNews.ts';

interface RawArticle {
  title: string;
  description: string;
  url: string;
  sourceName: string;
  publishedAtMs: number;
  provider: 'Economic Times' | 'Livemint' | 'Google News IN';
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractXmlTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? decodeXmlEntities(m[1]) : '';
}

function formatIstTiming(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return 'Today';
  const diffMin = Math.round((Date.now() - ms) / 60_000);
  if (diffMin >= 0 && diffMin < 5) return 'Just now';
  if (diffMin >= 5 && diffMin < 60) return `${diffMin}m ago`;
  if (diffMin >= 60 && diffMin < 24 * 60) {
    const hrs = Math.floor(diffMin / 60);
    return `${hrs}h ago`;
  }
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(ms));
}

function formatMinOfDayIst(minOfDay: number): string {
  const norm = ((minOfDay % 1440) + 1440) % 1440;
  const h24 = Math.floor(norm / 60);
  const m = norm % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${suffix} IST`;
}

function extractScheduledIstTime(text: string): { label?: string; minOfDay?: number } {
  // 1) Explicit time like "10:00 AM", "2:30 PM IST", "14:30 IST", "10 am"
  const m12 = text.match(/\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)\b(?:\s*ist)?/i);
  if (m12) {
    let h = Number(m12[1]);
    const m = Number(m12[2] || '0');
    const isPm = /^p/i.test(m12[3]);
    if (isPm && h < 12) h += 12;
    if (!isPm && h === 12) h = 0;
    const minOfDay = h * 60 + m;
    return { label: formatMinOfDayIst(minOfDay), minOfDay };
  }
  const m24 = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\s*ist\b/i);
  if (m24) {
    const minOfDay = Number(m24[1]) * 60 + Number(m24[2]);
    return { label: formatMinOfDayIst(minOfDay), minOfDay };
  }

  // 2) Known canonical recurring Indian / Global macro event release windows (IST)
  if (/\brbi\b.*\b(mpc|policy|repo rate|rate decision|governor)\b/i.test(text)) {
    return { label: '10:00 AM IST (RBI)', minOfDay: 10 * 60 };
  }
  if (/\b(india|indian)\s+(cpi|inflation|iip)\b/i.test(text)) {
    return { label: '05:30 PM IST (India Macro)', minOfDay: 17 * 60 + 30 };
  }
  if (/\b(india|indian)\s+gdp\b/i.test(text)) {
    return { label: '04:00 PM IST (India GDP)', minOfDay: 16 * 60 };
  }
  if (/\b(union\s+)?budget\b/i.test(text)) {
    return { label: '11:00 AM IST (Budget)', minOfDay: 11 * 60 };
  }
  if (/\b(nifty|weekly|monthly)\s+expiry\b/i.test(text)) {
    return { label: '03:00 PM IST (Expiry)', minOfDay: 15 * 60 };
  }
  if (/\b(us\s+)?(cpi|inflation|nfp|payroll|jobless)\b/i.test(text)) {
    return { label: '06:00 PM IST (US Macro)', minOfDay: 18 * 60 };
  }
  if (/\b(fed|fomc)\b.*\b(rate|decision|policy|minutes)\b/i.test(text)) {
    return { label: '11:30 PM IST (US Fed)', minOfDay: 23 * 60 + 30 };
  }
  if (/\b(pre-open|opening bell|market opens|gift nifty)\b/i.test(text)) {
    return { label: '09:15 AM IST (Open)', minOfDay: 9 * 60 + 15 };
  }
  return {};
}

function classifyTimingStatus(
  scheduledMinOfDay: number | undefined,
  nowMinutesOfDay: number,
  impact: NewsItemImpact
): { status: NewsTimingStatus; outcomeLabel?: string } {
  if (scheduledMinOfDay === undefined) {
    return { status: 'CONTINUOUS' };
  }
  const diff = scheduledMinOfDay - nowMinutesOfDay; // positive = upcoming, negative = already released
  if (diff > 0 && diff <= 30) {
    return {
      status: 'UPCOMING_SOON',
      outcomeLabel: `Aane wali (${diff}m baad) — Special Alert`,
    };
  }
  if (diff <= 0 && diff >= -35) {
    const res =
      impact === 'POSITIVE'
        ? 'Positive / Bullish Result'
        : impact === 'NEGATIVE'
          ? 'Negative / Bearish Result'
          : impact === 'HIGH_VOLATILITY'
            ? 'Volatile Two-Way Reaction'
            : 'Neutral / Mixed Reaction';
    return {
      status: 'INTRADAY_LIVE',
      outcomeLabel: `Just Released (${Math.abs(diff)}m ago) · ${res}`,
    };
  }
  if (diff < -35) {
    const res =
      impact === 'POSITIVE'
        ? 'Result: Bullish'
        : impact === 'NEGATIVE'
          ? 'Result: Bearish'
          : impact === 'HIGH_VOLATILITY'
            ? 'Result: Volatile'
            : 'Result: Neutral';
    return { status: 'RELEASED_RESULT', outcomeLabel: res };
  }
  return {
    status: 'SCHEDULED_LATER',
    outcomeLabel: `Scheduled @ ${formatMinOfDayIst(scheduledMinOfDay)}`,
  };
}

function parseRssFeed(
  xml: string,
  defaultSource: string,
  provider: RawArticle['provider']
): RawArticle[] {
  const items = xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || [];
  const results: RawArticle[] = [];

  for (const item of items.slice(0, 30)) {
    const rawTitle = extractXmlTag(item, 'title');
    if (!rawTitle) continue;
    const rawLink = extractXmlTag(item, 'link');
    const rawDesc = extractXmlTag(item, 'description');
    const rawPubDate = extractXmlTag(item, 'pubDate');
    const rawSource = extractXmlTag(item, 'source') || defaultSource;

    let cleanTitle = rawTitle;
    if (provider === 'Google News IN' && rawTitle.includes(' - ')) {
      const idx = rawTitle.lastIndexOf(' - ');
      if (idx > 25) cleanTitle = rawTitle.slice(0, idx).trim();
    }

    const parsedDate = rawPubDate ? Date.parse(rawPubDate) : NaN;
    results.push({
      title: cleanTitle,
      description: rawDesc.slice(0, 260),
      url: /^https?:\/\//i.test(rawLink) ? rawLink : '',
      sourceName: rawSource || defaultSource,
      publishedAtMs: Number.isFinite(parsedDate) ? parsedDate : Date.now(),
      provider,
    });
  }
  return results;
}

async function fetchWithTimeout(url: string, timeoutMs = 8000): Promise<Response> {
  return fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (compatible; NiftyOptionDesk/1.0; +https://localhost)',
      Accept: 'application/json, application/rss+xml, application/xml, text/xml;q=0.9',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
}

async function fetchKeylessIndiaBusinessRss(): Promise<{
  articles: RawArticle[];
  activeSources: string[];
}> {
  const feeds: Array<{
    name: string;
    url: string;
    defaultSource: string;
    provider: RawArticle['provider'];
  }> = [
    {
      name: 'Google News IN (NIFTY & RBI)',
      url: 'https://news.google.com/rss/search?q=(NIFTY+OR+Sensex+OR+RBI+OR+FII+OR+%22Bank+Nifty%22+OR+%22stock+market+India%22)&hl=en-IN&gl=IN&ceid=IN:en',
      defaultSource: 'Google News India',
      provider: 'Google News IN',
    },
    {
      name: 'Economic Times Markets',
      url: 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms',
      defaultSource: 'Economic Times',
      provider: 'Economic Times',
    },
    {
      name: 'Livemint Markets',
      url: 'https://www.livemint.com/rss/markets',
      defaultSource: 'Livemint',
      provider: 'Livemint',
    },
    {
      name: 'Google News IN (Business)',
      url: 'https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-IN&gl=IN&ceid=IN:en',
      defaultSource: 'Google News Business',
      provider: 'Google News IN',
    },
  ];

  const settled = await Promise.allSettled(
    feeds.map(async (f) => {
      const resp = await fetchWithTimeout(f.url, 8000);
      if (!resp.ok) throw new Error(`${f.name} HTTP ${resp.status}`);
      const xml = await resp.text();
      return { name: f.name, articles: parseRssFeed(xml, f.defaultSource, f.provider) };
    })
  );

  const articles: RawArticle[] = [];
  const activeSources: string[] = [];
  for (const res of settled) {
    if (res.status === 'fulfilled' && res.value.articles.length > 0) {
      activeSources.push(res.value.name);
      articles.push(...res.value.articles);
    }
  }
  return { articles, activeSources };
}

// Weighted NIFTY 50 relevance terms — highest weight items directly move NIFTY 50 index
const NIFTY_WEIGHTED_TERMS: Array<{ term: string; weight: number }> = [
  { term: 'nifty 50', weight: 5 },
  { term: 'nifty', weight: 4 },
  { term: 'gift nifty', weight: 5 },
  { term: 'rbi', weight: 5 },
  { term: 'mpc', weight: 5 },
  { term: 'repo rate', weight: 5 },
  { term: 'fomc', weight: 4 },
  { term: 'fed rate', weight: 4 },
  { term: 'powell', weight: 4 },
  { term: 'sensex', weight: 3 },
  { term: 'bank nifty', weight: 4 },
  { term: 'fii', weight: 4 },
  { term: 'dii', weight: 3 },
  { term: 'budget', weight: 5 },
  { term: 'india cpi', weight: 5 },
  { term: 'india gdp', weight: 5 },
  { term: 'us cpi', weight: 4 },
  { term: 'inflation', weight: 3 },
  { term: 'gdp', weight: 3 },
  { term: 'tariff', weight: 4 },
  { term: 'crude', weight: 3 },
  { term: 'brent', weight: 3 },
  { term: 'rupee', weight: 3 },
  { term: 'usd/inr', weight: 3 },
  { term: 'hdfc bank', weight: 4 },
  { term: 'reliance', weight: 4 },
  { term: 'icici bank', weight: 3 },
  { term: 'infosys', weight: 3 },
  { term: 'tcs', weight: 3 },
  { term: 'sbi', weight: 3 },
  { term: 'l&t', weight: 2 },
  { term: 'itc', weight: 2 },
  { term: 'bharti airtel', weight: 2 },
  { term: 'wall street', weight: 3 },
  { term: 'nasdaq', weight: 2 },
  { term: 'dow jones', weight: 2 },
  { term: 'sebi', weight: 3 },
  { term: 'expiry', weight: 3 },
  { term: 'bond yield', weight: 2 },
  { term: 'rate cut', weight: 4 },
  { term: 'rate hike', weight: 4 },
  { term: 'stock market', weight: 2 },
  { term: 'equity', weight: 1 },
  { term: 'earnings', weight: 2 },
  { term: 'results', weight: 1 },
  { term: 'ipo', weight: 1 },
];

const EXTREME_TERMS = [
  'circuit breaker',
  'trading halt',
  'market crash',
  'bloodbath',
  'emergency rate',
  'war breaks out',
  'nuclear',
  'banking crisis',
  'black swan',
  'missile strike',
  'airstrike',
  'default crisis',
  'flash crash',
];

const BULLISH_TERMS = [
  'rally',
  'rallies',
  'surge',
  'surges',
  'jump',
  'jumps',
  'soar',
  'soars',
  'gain',
  'gains',
  'climb',
  'climbs',
  'rebound',
  'rebounds',
  'recover',
  'recovers',
  'bullish',
  'record high',
  'all-time high',
  'inflow',
  'inflows',
  'fii buy',
  'dii buy',
  'rate cut',
  'dovish',
  'beats estimate',
  'beats expectations',
  'profit jumps',
  'profit rises',
  'upgrade',
  'upgrades',
  'strong growth',
  'gdp beats',
  'boost',
  'boosts',
  'easing',
  'cools',
  'cooling inflation',
  'crude falls',
  'oil drops',
  'rupee rises',
  'rupee strengthens',
  'positive',
  'outperform',
  'breakout',
  'ends higher',
  'opens higher',
  'rises ',
  'up ',
  'green',
];

const BEARISH_TERMS = [
  'fall',
  'falls',
  'slump',
  'slumps',
  'plunge',
  'plunges',
  'tumble',
  'tumbles',
  'drop',
  'drops',
  'selloff',
  'sell-off',
  'selling pressure',
  'outflow',
  'outflows',
  'fii sell',
  'bearish',
  'slide',
  'slides',
  'decline',
  'declines',
  'tank',
  'tanks',
  'correction',
  'hawkish',
  'rate hike',
  'inflation rises',
  'cpi rises',
  'crude jumps',
  'oil spikes',
  'oil surges',
  'rupee falls',
  'rupee weakens',
  'record low',
  'all-time low',
  'deficit widens',
  'downgrade',
  'downgrades',
  'warning',
  'miss estimate',
  'profit falls',
  'loss widens',
  'weak ',
  'ends lower',
  'opens lower',
  'down ',
  'drag',
  'pressure',
  'red ',
  'tariff',
  'sanction',
];

const EVENT_TERMS = [
  'rbi',
  'mpc',
  'fed',
  'fomc',
  'powell',
  'cpi',
  'gdp',
  'budget',
  'election',
  'exit poll',
  'expiry',
  'earnings',
  'q1',
  'q2',
  'q3',
  'q4',
  'results',
  'tariff',
  'policy',
  'interest rate',
  'payroll',
  'inflation',
  'repo rate',
];

function detectCategory(text: string): string {
  if (/rbi|mpc|repo rate|inflation|cpi|gdp|wpi|budget|policy/.test(text)) return 'Macro / RBI';
  if (/fed|fomc|wall street|dow|nasdaq|gift nifty|us |global|tariff|china|japan/.test(text)) return 'Global Cues';
  if (/fii|dii|inflow|outflow|expiry|options|futures|derivatives/.test(text)) return 'Flows / F&O';
  if (/crude|brent|oil|rupee|usd\/inr|inr|gold|commodity/.test(text)) return 'FX / Crude';
  if (/q1|q2|q3|q4|earnings|results|profit|revenue|reliance|hdfc|icici|tcs|infosys|sbi|tata|adani/.test(text)) return 'Corporate';
  if (/ipo|sebi|nse|bse/.test(text)) return 'SEBI / IPO';
  return 'Market';
}

function classifyNiftyWeight(score: number, isExtreme: boolean): NiftyNewsWeight {
  if (isExtreme || score >= 8) return 'CRITICAL';
  if (score >= 4) return 'HIGH';
  if (score >= 2) return 'MEDIUM';
  return 'LOW';
}

function scoreArticle(article: RawArticle): {
  niftyScore: number;
  niftyWeight: NiftyNewsWeight;
  bullScore: number;
  bearScore: number;
  isExtreme: boolean;
  isEvent: boolean;
  category: string;
  impact: NewsItemImpact;
  estimatedNiftyMove: string;
  summaryHindi: string;
  tradeAdvice: string;
  scheduledTimeIst?: string;
  scheduledMinOfDay?: number;
} {
  const combined = `${article.title} ${article.description}`.toLowerCase();
  const niftyScore = NIFTY_WEIGHTED_TERMS.reduce(
    (sum, t) => sum + (combined.includes(t.term) ? t.weight : 0),
    0
  );
  const bullScore = BULLISH_TERMS.reduce((sum, t) => sum + (combined.includes(t) ? 1 : 0), 0);
  const bearScore = BEARISH_TERMS.reduce((sum, t) => sum + (combined.includes(t) ? 1 : 0), 0);
  const isExtreme = EXTREME_TERMS.some((t) => combined.includes(t));
  const isEvent = EVENT_TERMS.some((t) => combined.includes(t));
  const category = detectCategory(combined);
  const niftyWeight = classifyNiftyWeight(niftyScore, isExtreme);
  const sched = extractScheduledIstTime(`${article.title} ${article.description}`);

  let impact: NewsItemImpact = 'NEUTRAL';
  let estimatedNiftyMove = '±15–35 pts (Range)';
  let tradeAdvice = 'Neutral khabar — COA 1.0 + 2.0 alignment ke hisaab se normal trade rakhein.';

  if (isExtreme) {
    impact = 'HIGH_VOLATILITY';
    estimatedNiftyMove = '±150–300+ pts (High Swing)';
    tradeAdvice = 'Major shock news! Trade blocked nahi hai — COA ke saath align karein aur SL tight rakhein.';
  } else if (bullScore >= bearScore + 1 && bullScore > 0) {
    impact = 'POSITIVE';
    const mag = niftyWeight === 'CRITICAL' || bullScore >= 3 ? '+60 to +130 pts' : '+25 to +60 pts';
    estimatedNiftyMove = `${mag} (Bullish Bias)`;
    tradeAdvice =
      'Support (Bullish) trade ke liye supportive; Resistance trade par tight SL follow karein.';
  } else if (bearScore >= bullScore + 1 && bearScore > 0) {
    impact = 'NEGATIVE';
    const mag = niftyWeight === 'CRITICAL' || bearScore >= 3 ? '-60 to -130 pts' : '-25 to -60 pts';
    estimatedNiftyMove = `${mag} (Bearish Bias)`;
    tradeAdvice =
      'Resistance (Bearish) trade ke liye supportive; Support trade par extra caution/SL rakhein.';
  } else if (isEvent && (niftyWeight === 'CRITICAL' || niftyWeight === 'HIGH')) {
    impact = 'HIGH_VOLATILITY';
    estimatedNiftyMove = '±50–110 pts (Event Swing)';
    tradeAdvice =
      'Major NIFTY trigger — release time par volatility high rahegi; trade blocked nahi hai, direction align rakhein & SL tight lagayein.';
  }

  const shortDesc = article.description
    ? article.description.slice(0, 175)
    : `${article.sourceName} ki taaza market update (${category}).`;
  const summaryHindi = `${shortDesc}${article.description.length > 175 ? '...' : ''}`;

  return {
    niftyScore,
    niftyWeight,
    bullScore,
    bearScore,
    isExtreme,
    isEvent,
    category,
    impact,
    estimatedNiftyMove,
    summaryHindi,
    tradeAdvice,
    scheduledTimeIst: sched.label,
    scheduledMinOfDay: sched.minOfDay,
  };
}

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 58);
}

/**
 * Cheap O(N) clock alignment run on EVERY 3-second poll without hitting external HTTP APIs.
 * Updates UPCOMING_SOON / INTRADAY_LIVE / RELEASED_RESULT statuses, intraday alert, and risk escalation in real time.
 */
export function alignMarketNewsWithClock(
  base: MarketNewsResult,
  clock: { dateKey: string; timeLabel: string; minutesOfDay: number }
): MarketNewsResult {
  if (!base || base.error || base.items.length === 0) {
    return { ...base, serverTickIst: clock.timeLabel };
  }

  const updatedItems: MarketNewsItem[] = base.items.map((item) => {
    const { status, outcomeLabel } = classifyTimingStatus(
      item.scheduledMinOfDay,
      clock.minutesOfDay,
      item.impact
    );
    return {
      ...item,
      timingStatus: status,
      outcomeLabel,
    };
  });

  // Sort high-impact & imminent/live intraday events to the top
  const statusRank = (s?: NewsTimingStatus) =>
    s === 'INTRADAY_LIVE'
      ? 4
      : s === 'UPCOMING_SOON'
        ? 3
        : s === 'RELEASED_RESULT'
          ? 2
          : s === 'SCHEDULED_LATER'
            ? 1
            : 0;
  const weightRank = (w?: NiftyNewsWeight) =>
    w === 'CRITICAL' ? 4 : w === 'HIGH' ? 3 : w === 'MEDIUM' ? 2 : 1;

  updatedItems.sort((a, b) => {
    const sr = statusRank(b.timingStatus) - statusRank(a.timingStatus);
    if (sr !== 0 && (statusRank(a.timingStatus) >= 3 || statusRank(b.timingStatus) >= 3)) {
      return sr;
    }
    const wr = weightRank(b.niftyWeight) - weightRank(a.niftyWeight);
    if (wr !== 0) return wr;
    return (b.niftyScore ?? 0) - (a.niftyScore ?? 0);
  });

  const liveEvent = updatedItems.find(
    (it) =>
      it.timingStatus === 'INTRADAY_LIVE' &&
      (it.niftyWeight === 'CRITICAL' || it.niftyWeight === 'HIGH')
  );
  const soonEvent = updatedItems.find(
    (it) =>
      it.timingStatus === 'UPCOMING_SOON' &&
      (it.niftyWeight === 'CRITICAL' || it.niftyWeight === 'HIGH')
  );

  let intradayEventAlert: string | undefined;
  let riskLevel: NewsRiskLevel = base.riskLevel;
  let overallBias: NewsBias = base.overallBias;

  if (liveEvent) {
    intradayEventAlert = `LIVE RESULT (${liveEvent.scheduledTimeIst || 'Now'}): ${liveEvent.title} — ${liveEvent.outcomeLabel}`;
    if (liveEvent.impact === 'HIGH_VOLATILITY') {
      riskLevel = riskLevel === 'EXTREME' ? 'EXTREME' : 'HIGH';
      overallBias = 'VOLATILE_RISK';
    } else if (liveEvent.impact === 'POSITIVE') {
      overallBias = 'BULLISH';
    } else if (liveEvent.impact === 'NEGATIVE') {
      overallBias = 'BEARISH';
    }
  } else if (soonEvent) {
    intradayEventAlert = `UPCOMING HIGH-IMPACT (${soonEvent.scheduledTimeIst || 'Soon'}): ${soonEvent.title} — ${soonEvent.outcomeLabel}`;
    if (riskLevel === 'LOW' || riskLevel === 'MEDIUM') {
      riskLevel = 'HIGH';
    }
  }

  return {
    ...base,
    items: updatedItems,
    overallBias,
    riskLevel,
    intradayEventAlert,
    serverTickIst: clock.timeLabel,
  };
}

export async function fetchIndiaBusinessMarketNews(clock: {
  dateKey: string;
  timeLabel: string;
  minutesOfDay: number;
}): Promise<MarketNewsResult> {
  const usedProviders: string[] = [];
  const fetchNotes: string[] = [];
  const allArticles: RawArticle[] = [];

  try {
    const rss = await fetchKeylessIndiaBusinessRss();
    if (rss.articles.length > 0) {
      allArticles.push(...rss.articles);
      usedProviders.push('India Business Live RSS (No API Key)');
    }
  } catch (err) {
    fetchNotes.push(`RSS: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (allArticles.length === 0) {
    return {
      dateKey: clock.dateKey,
      updatedAtIst: clock.timeLabel,
      updatedAtMs: Date.now(),
      serverTickIst: clock.timeLabel,
      overallBias: 'NEUTRAL',
      riskLevel: 'LOW',
      estimatedNiftyPoints: '—',
      headline: 'Live India Business News fetch failed',
      niftyImpactSummary:
        fetchNotes.join(' · ') || 'No headlines returned from India Business feeds.',
      upcomingEvents: [],
      items: [],
      sources: [],
      error:
        fetchNotes.join(' | ') ||
        'Unable to reach live India Business news feeds right now. Retry in a minute.',
    };
  }

  const seenKeys = new Set<string>();
  const deduped: Array<{ raw: RawArticle; scored: ReturnType<typeof scoreArticle> }> = [];
  for (const raw of allArticles) {
    const key = normalizeTitleKey(raw.title);
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);
    deduped.push({ raw, scored: scoreArticle(raw) });
  }

  // Prioritize high-NIFTY-weight news + scheduled events + recency
  deduped.sort((a, b) => {
    if (a.scored.isExtreme !== b.scored.isExtreme) return a.scored.isExtreme ? -1 : 1;
    const scoreDiff = b.scored.niftyScore - a.scored.niftyScore;
    if (Math.abs(scoreDiff) >= 2) return scoreDiff;
    return b.raw.publishedAtMs - a.raw.publishedAtMs;
  });

  const top = deduped.slice(0, 12);

  let totalBull = 0;
  let totalBear = 0;
  let extremeCount = 0;
  let eventCount = 0;
  let posItems = 0;
  let negItems = 0;
  let volItems = 0;
  let criticalCount = 0;

  for (const entry of top) {
    const weight =
      entry.scored.niftyWeight === 'CRITICAL'
        ? 2.2
        : entry.scored.niftyWeight === 'HIGH'
          ? 1.5
          : 1;
    totalBull += entry.scored.bullScore * weight;
    totalBear += entry.scored.bearScore * weight;
    if (entry.scored.isExtreme) extremeCount += 1;
    if (entry.scored.isEvent) eventCount += 1;
    if (entry.scored.niftyWeight === 'CRITICAL') criticalCount += 1;
    if (entry.scored.impact === 'POSITIVE') posItems += 1;
    if (entry.scored.impact === 'NEGATIVE') negItems += 1;
    if (entry.scored.impact === 'HIGH_VOLATILITY') volItems += 1;
  }

  const net = totalBull - totalBear;
  let overallBias: NewsBias = 'NEUTRAL';
  if (extremeCount >= 1 || (volItems >= 3 && Math.abs(net) < 5)) {
    overallBias = 'VOLATILE_RISK';
  } else if (net >= 3 && posItems >= negItems) {
    overallBias = 'BULLISH';
  } else if (net <= -3 && negItems >= posItems) {
    overallBias = 'BEARISH';
  }

  let riskLevel: NewsRiskLevel = 'LOW';
  if (extremeCount >= 2) {
    riskLevel = 'EXTREME';
  } else if (extremeCount === 1 || Math.abs(net) >= 12 || volItems >= 4) {
    riskLevel = 'HIGH';
  } else if (Math.abs(net) >= 5 || eventCount >= 4 || criticalCount >= 2) {
    riskLevel = 'MEDIUM';
  }

  let estimatedNiftyPoints = '±25–55 pts (Range-bound)';
  if (riskLevel === 'EXTREME') {
    estimatedNiftyPoints = '±150–300+ pts (Extreme Swing)';
  } else if (overallBias === 'VOLATILE_RISK') {
    estimatedNiftyPoints = '±75–140 pts (Two-way Volatile)';
  } else if (overallBias === 'BULLISH') {
    estimatedNiftyPoints =
      riskLevel === 'HIGH' ? '+80 to +160 pts (Strong Bullish)' : '+35 to +90 pts (Mild Bullish)';
  } else if (overallBias === 'BEARISH') {
    estimatedNiftyPoints =
      riskLevel === 'HIGH' ? '-80 to -160 pts (Strong Bearish)' : '-35 to -90 pts (Mild Bearish)';
  }

  const upcomingEvents = top
    .filter((t) => t.scored.isEvent || Boolean(t.scored.scheduledTimeIst))
    .slice(0, 6)
    .map((t) => {
      const timeTag = t.scored.scheduledTimeIst ? `@ ${t.scored.scheduledTimeIst} · ` : '';
      return `${timeTag}[${t.scored.niftyWeight}] ${t.raw.title.slice(0, 68)}`;
    });

  const items: MarketNewsItem[] = top.map((t) => ({
    title: t.raw.title,
    category: t.scored.category,
    timing: formatIstTiming(t.raw.publishedAtMs),
    impact: t.scored.impact,
    estimatedNiftyMove: t.scored.estimatedNiftyMove,
    summaryHindi: t.scored.summaryHindi,
    tradeAdvice: t.scored.tradeAdvice,
    sourceName: t.raw.sourceName,
    sourceUrl: t.raw.url || undefined,
    niftyWeight: t.scored.niftyWeight,
    niftyScore: t.scored.niftyScore,
    scheduledTimeIst: t.scored.scheduledTimeIst,
    scheduledMinOfDay: t.scored.scheduledMinOfDay,
  }));

  const sourcesMap = new Map<string, MarketNewsSource>();
  for (const t of top) {
    if (t.raw.url && !sourcesMap.has(t.raw.url)) {
      sourcesMap.set(t.raw.url, {
        title: `${t.raw.sourceName}: ${t.raw.title.slice(0, 52)}`,
        url: t.raw.url,
      });
    }
  }

  const leadHeadline = top[0]?.raw.title || 'Today India Business News';
  const niftyImpactSummary = `Live ${usedProviders.join(' + ')} se ${top.length} NIFTY-weighted headlines (${criticalCount} Critical, ${posItems} Positive, ${negItems} Negative, ${volItems} Volatile). Overall bias ${overallBias} (${riskLevel} Risk). ${
    riskLevel === 'EXTREME'
      ? 'Extreme news risk — trade blocked nahi hai; sirf direction alignment guidance aur tight SL protection active.'
      : overallBias === 'BULLISH'
        ? 'News mood NIFTY ke liye positive tilt me hai — Support trade ko support milega.'
        : overallBias === 'BEARISH'
          ? 'News mood NIFTY ke liye cautious/bearish tilt me hai — Resistance trade favorable aur Support par tight SL rakhein.'
          : 'Koi ek-tarfa strong news shock nahi dikha — COA 1.0 + 2.0 ke normal rules follow karein.'
  }`;

  const rawResult: MarketNewsResult = {
    dateKey: clock.dateKey,
    updatedAtIst: clock.timeLabel,
    updatedAtMs: Date.now(),
    overallBias,
    riskLevel,
    estimatedNiftyPoints,
    headline: leadHeadline,
    niftyImpactSummary,
    upcomingEvents,
    items,
    sources: Array.from(sourcesMap.values()).slice(0, 10),
    providerLabel: usedProviders.join(' + '),
  };

  return alignMarketNewsWithClock(rawResult, clock);
}
