import React from 'react';
import {
  AlertTriangle,
  CalendarClock,
  ExternalLink,
  Newspaper,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  type MarketNewsItem,
  type MarketNewsResult,
  type NewsBias,
  type NewsRiskLevel,
} from '../lib/marketNews';

interface NewsResultViewProps {
  news: MarketNewsResult | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

function biasBadgeClass(bias: NewsBias): string {
  if (bias === 'BULLISH') return 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300';
  if (bias === 'BEARISH') return 'bg-rose-500/15 border-rose-500/45 text-rose-300';
  if (bias === 'VOLATILE_RISK') return 'bg-amber-500/15 border-amber-500/45 text-amber-300';
  return 'bg-slate-700/40 border-slate-600/60 text-slate-200';
}

function riskBadgeClass(risk: NewsRiskLevel): string {
  if (risk === 'EXTREME') return 'bg-rose-600/25 border-rose-500 text-rose-200';
  if (risk === 'HIGH') return 'bg-amber-500/20 border-amber-500/60 text-amber-200';
  if (risk === 'MEDIUM') return 'bg-sky-500/15 border-sky-500/40 text-sky-200';
  return 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300';
}

function impactBadge(impact: MarketNewsItem['impact']): { label: string; cls: string; icon: React.ReactNode } {
  if (impact === 'POSITIVE') {
    return {
      label: 'POSITIVE (Bullish)',
      cls: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10',
      icon: <TrendingUp className="w-3.5 h-3.5" />,
    };
  }
  if (impact === 'NEGATIVE') {
    return {
      label: 'NEGATIVE (Bearish)',
      cls: 'text-rose-300 border-rose-500/40 bg-rose-500/10',
      icon: <TrendingDown className="w-3.5 h-3.5" />,
    };
  }
  if (impact === 'HIGH_VOLATILITY') {
    return {
      label: 'HIGH VOLATILITY',
      cls: 'text-amber-300 border-amber-500/40 bg-amber-500/10',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    };
  }
  return {
    label: 'NEUTRAL',
    cls: 'text-slate-300 border-slate-600 bg-slate-700/30',
    icon: <Newspaper className="w-3.5 h-3.5" />,
  };
}

export const NewsResultView: React.FC<NewsResultViewProps> = ({
  news,
  loading,
  error,
  onRefresh,
}) => {
  const effectiveError = error || news?.error || null;
  const isMajorNewsSupport =
    news && (news.riskLevel === 'EXTREME' || (news.overallBias === 'BEARISH' && news.riskLevel === 'HIGH'));
  const isMajorNewsRes =
    news && (news.riskLevel === 'EXTREME' || (news.overallBias === 'BULLISH' && news.riskLevel === 'HIGH'));

  return (
    <div className="space-y-5 min-w-0 max-w-full overflow-x-hidden">
      {/* Header & Live Refresh */}
      <section className="bg-[#111722] border border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
          <div className="flex items-start gap-3 min-w-0">
            <Newspaper className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
            <h2 className="text-base sm:text-lg font-bold text-white leading-snug">
              News Result — Live Market Impact &amp; Alignment
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
            <span className="px-2.5 py-1.5 text-[11px] font-mono font-semibold bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 rounded-md whitespace-nowrap">
              Auto 3s Sync{news?.serverTickIst ? ` · ${news.serverTickIst}` : ''}
            </span>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="px-3.5 py-2 text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Updating News...' : 'Refresh Live News'}
            </button>
          </div>
        </div>

        {news?.intradayEventAlert && (
          <div className="bg-amber-950/40 border border-amber-500/60 rounded-lg px-3.5 py-2.5 text-xs text-amber-100 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span className="font-medium">{news.intradayEventAlert}</span>
          </div>
        )}

        {effectiveError && (
          <div className="bg-rose-950/35 border border-rose-800/70 rounded-lg px-3.5 py-2.5 text-xs text-rose-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{effectiveError}</span>
          </div>
        )}

        {news && !news.error && (
          <>
            {/* Summary Strip */}
            <div className="bg-[#0B0F17] border border-slate-800 rounded-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-800/80">
              <div className="p-3.5">
                <div className="text-[11px] text-slate-400">Overall Market Bias</div>
                <div className="mt-1.5">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 text-xs font-mono font-bold rounded border ${biasBadgeClass(
                      news.overallBias
                    )}`}
                  >
                    {news.overallBias}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-1 font-mono">
                  Date: {news.dateKey}
                </div>
              </div>

              <div className="p-3.5">
                <div className="text-[11px] text-slate-400">News Risk Level</div>
                <div className="mt-1.5">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 text-xs font-mono font-bold rounded border ${riskBadgeClass(
                      news.riskLevel
                    )}`}
                  >
                    {news.riskLevel} RISK
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-1 font-mono">
                  Updated: {news.updatedAtIst}
                </div>
              </div>

              <div className="p-3.5">
                <div className="text-[11px] text-slate-400">Estimated NIFTY Impact</div>
                <div className="mt-1 text-sm font-bold text-white font-mono">
                  {news.estimatedNiftyPoints || 'Range-bound / Minimal'}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                  {news.headline}
                </div>
              </div>

              <div className="p-3.5 space-y-1.5">
                <div className="text-[11px] text-slate-400">News Alignment (No Block)</div>
                <div className="flex items-center gap-1.5 text-xs font-mono">
                  {isMajorNewsSupport ? (
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  )}
                  <span className={isMajorNewsSupport ? 'text-amber-300' : 'text-emerald-300'}>
                    Support (PE-Sell):{' '}
                    {news.riskLevel === 'EXTREME'
                      ? 'OK · Align Only'
                      : isMajorNewsSupport
                        ? 'OK · Tight SL'
                        : 'OK'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-mono">
                  {isMajorNewsRes ? (
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  )}
                  <span className={isMajorNewsRes ? 'text-amber-300' : 'text-emerald-300'}>
                    Resistance (CE-Sell):{' '}
                    {news.riskLevel === 'EXTREME'
                      ? 'OK · Align Only'
                      : isMajorNewsRes
                        ? 'OK · Tight SL'
                        : 'OK'}
                  </span>
                </div>
                <div className="text-[10px] text-slate-500">
                  News trade nahi rokti — badi news sirf alignment &amp; SL guidance deti hai.
                </div>
              </div>
            </div>

            <div className="bg-[#0B0F17]/70 border border-slate-800/80 rounded-lg px-4 py-3 text-xs text-slate-200 leading-relaxed">
              <strong className="text-white mr-1.5">Market Impact Analysis:</strong>
              {news.niftyImpactSummary}
            </div>

            {news.upcomingEvents.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-300 inline-flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4 text-amber-400" />
                  Aaj Aane Wali Important Events / Triggers
                </div>
                <div className="flex flex-wrap gap-2">
                  {news.upcomingEvents.map((ev, idx) => (
                    <span
                      key={idx}
                      className="text-[11px] bg-amber-950/25 border border-amber-500/35 text-amber-200 px-2.5 py-1 rounded-md"
                    >
                      {ev}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {loading && !news && (
          <div className="bg-[#0B0F17] border border-slate-800 rounded-lg p-8 text-center text-xs text-slate-400">
            Internet se aaj ki NIFTY 50, RBI, global markets aur earnings news load ho rahi hain...
          </div>
        )}
      </section>

      {/* News Items List */}
      {news && news.items.length > 0 && (
        <section className="space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-400 px-1">
            Live Market News &amp; Trade Impact ({news.items.length})
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {news.items.map((item, idx) => {
              const badge = impactBadge(item.impact);
              return (
                <article
                  key={`${item.title}-${idx}`}
                  className="bg-[#111722] border border-slate-800 rounded-lg p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono font-semibold rounded border ${badge.cls}`}
                      >
                        {badge.icon}
                        {badge.label}
                      </span>
                      {(item.niftyWeight === 'CRITICAL' || item.niftyWeight === 'HIGH') && (
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-bold rounded border ${
                            item.niftyWeight === 'CRITICAL'
                              ? 'bg-rose-500/20 border-rose-500/60 text-rose-200'
                              : 'bg-amber-500/15 border-amber-500/45 text-amber-200'
                          }`}
                        >
                          {item.niftyWeight} NIFTY
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-slate-400">
                      {item.category} · {item.timing}
                    </span>
                  </div>

                  {(item.scheduledTimeIst || item.outcomeLabel) && (
                    <div
                      className={`text-[10px] font-mono px-2 py-1 rounded border flex flex-wrap items-center justify-between gap-1.5 ${
                        item.timingStatus === 'UPCOMING_SOON'
                          ? 'bg-amber-950/40 border-amber-500/50 text-amber-200'
                          : item.timingStatus === 'INTRADAY_LIVE'
                            ? 'bg-rose-950/35 border-rose-500/50 text-rose-200'
                            : 'bg-[#0B0F17] border-slate-800 text-sky-300'
                      }`}
                    >
                      <span>{item.scheduledTimeIst ? `⏰ ${item.scheduledTimeIst}` : 'Event Watch'}</span>
                      {item.outcomeLabel && <span className="font-semibold">{item.outcomeLabel}</span>}
                    </div>
                  )}

                  <h3 className="text-sm font-semibold text-white leading-snug">{item.title}</h3>

                  <p className="text-xs text-slate-300 leading-relaxed">{item.summaryHindi}</p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70 text-[11px]">
                    <span className="font-mono text-sky-300">
                      Est. Impact: {item.estimatedNiftyMove}
                    </span>
                    {item.sourceUrl ? (
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-slate-400 hover:text-white transition-colors"
                      >
                        {item.sourceName || 'Source'}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      item.sourceName && (
                        <span className="text-slate-500">{item.sourceName}</span>
                      )
                    )}
                  </div>

                  {item.tradeAdvice && (
                    <div className="text-[11px] text-amber-200/90 bg-amber-950/20 border border-amber-500/25 rounded px-2.5 py-1.5">
                      <strong className="text-amber-300 mr-1">News Alignment:</strong>
                      {item.tradeAdvice}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

    </div>
  );
};
