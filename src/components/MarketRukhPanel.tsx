import React from 'react';
import { ArrowDown, ArrowRight, ArrowUp, Clock } from 'lucide-react';
import {
  formatLookbackLong,
  formatLookbackShort,
  type LookbackMinutes,
  type MarketRukhComparison,
  type ShiftState,
} from '../lib/ltpEngine';

interface MarketRukhPanelProps {
  lookback: LookbackMinutes;
  onSelectLookback: (mins: LookbackMinutes) => void;
  comparison: MarketRukhComparison;
  availablePointsCount: number;
}

const LOOKBACK_OPTIONS: LookbackMinutes[] = [5, 10, 15, 30, 45, 60, 120, 180];

function formatElapsed(sec: number): string {
  if (sec <= 0) return '0s';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return m === 0 ? `${h}h` : `${h}h ${m}m`;
  if (m === 0) return `${s}s`;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

function formatSignedOi(val: number): string {
  const sign = val > 0 ? '+' : '';
  if (Math.abs(val) >= 100000) return `${sign}${(val / 100000).toFixed(2)}L`;
  if (Math.abs(val) >= 1000) return `${sign}${(val / 1000).toFixed(1)}K`;
  return `${sign}${val.toLocaleString('en-IN')}`;
}

function StateShort({ state, targetStrike }: { state: ShiftState; targetStrike?: number | null }) {
  if (state === 'Strong') return <span className="text-slate-300">Strong</span>;
  return (
    <span className="inline-flex items-center text-amber-400">
      {state === 'WTT' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
      {state}
      {targetStrike ? ` to ${targetStrike}` : ''}
    </span>
  );
}

export const MarketRukhPanel: React.FC<MarketRukhPanelProps> = ({
  lookback,
  onSelectLookback,
  comparison,
  availablePointsCount,
}) => {
  const rukhColor =
    comparison.rukh === 'Strong Bullish' || comparison.rukh === 'Bullish Bias'
      ? 'text-emerald-400'
      : comparison.rukh === 'Strong Bearish' || comparison.rukh === 'Bearish Bias'
        ? 'text-rose-400'
        : comparison.rukh === 'Conflict / Wait'
          ? 'text-amber-400'
          : 'text-slate-200';

  const alignmentText =
    comparison.alignment === 'CONFIRMED'
      ? 'Aligned with COA 1.0 Rule'
      : comparison.alignment === 'NO_TRADE'
        ? 'Blocked by COA 1.0 Rule'
        : 'Caution — Verify Entry Level';

  const alignmentColor =
    comparison.alignment === 'CONFIRMED'
      ? 'text-emerald-400'
      : comparison.alignment === 'NO_TRADE'
        ? 'text-rose-400'
        : 'text-amber-300';

  return (
    <section className="bg-[#111722] border border-slate-800/90 rounded-lg overflow-hidden">
      {/* Header with 5m / 15m / 30m / 45m / 1h / 2h / 3h Segmented Switcher */}
      <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">
            Market ka Rukh — Past vs Live Comparison ({formatLookbackLong(lookback)})
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            {comparison.hasBaseline ? (
              <>
                <span className="font-mono tabular-nums text-slate-300">
                  {comparison.pastTimestamp}
                </span>
                <ArrowRight className="w-3 h-3 text-slate-500" />
                <span className="font-mono tabular-nums text-white">
                  {comparison.liveTimestamp}
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span>
                  {comparison.isExactWindow
                    ? `${formatElapsed(comparison.actualElapsedSec)} window (${comparison.pastSourceLabel})`
                    : `Earliest real capture ${formatElapsed(comparison.actualElapsedSec)} ago (building ${formatLookbackShort(lookback)} history)`}
                </span>
              </>
            ) : (
              <span>
                Recording real NSE snapshots ({availablePointsCount} captured) — comparison activates after first 15s tick
              </span>
            )}
          </p>
        </div>

        {/* Lookback Options: 5 Min, 15 Min, 30 Min, 45 Min, 1 Hour, 2 Hour, 3 Hour */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-md shrink-0">
          {LOOKBACK_OPTIONS.map((mins) => (
            <button
              key={mins}
              type="button"
              onClick={() => onSelectLookback(mins)}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                lookback === mins
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {formatLookbackLong(mins)}
            </button>
          ))}
        </div>
      </div>

      {/* 4-Column Flat Comparison Strip (No Nested Cards) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-800/80">
        {/* Column 1: Market ka Rukh + LTP Rule Verdict */}
        <div className="p-4 space-y-1.5">
          <div className="text-xs text-slate-400">Market Rukh ({formatLookbackShort(lookback)})</div>
          <div className={`text-lg font-bold ${rukhColor}`}>{comparison.rukh}</div>
          <div className={`text-xs font-medium ${alignmentColor}`}>{alignmentText}</div>
          <p className="text-xs text-slate-300 leading-relaxed pt-1">{comparison.ltpActionNote}</p>
        </div>

        {/* Column 2: Past vs Live Spot & COA Scenario Transition */}
        <div className="p-4 space-y-2 font-mono tabular-nums">
          <div className="text-xs font-sans text-slate-400">Spot &amp; Scenario Transition</div>
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="text-slate-400 font-sans">Spot</span>
            <span className="text-slate-200">
              {comparison.pastSpot.toFixed(1)} → <strong className="text-white">{comparison.liveSpot.toFixed(1)}</strong>
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="text-slate-400 font-sans">Spot Change</span>
            <span
              className={
                comparison.spotDelta > 0
                  ? 'text-emerald-400 font-semibold'
                  : comparison.spotDelta < 0
                    ? 'text-rose-400 font-semibold'
                    : 'text-slate-400'
              }
            >
              {comparison.spotDelta >= 0 ? '+' : ''}
              {comparison.spotDelta.toFixed(2)} pts ({comparison.spotDeltaPct >= 0 ? '+' : ''}
              {comparison.spotDeltaPct.toFixed(2)}%)
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2 text-xs pt-1 border-t border-slate-800/70">
            <span className="text-slate-400 font-sans">COA 1.0 Rule</span>
            <span className="text-emerald-300 font-semibold">
              {comparison.pastScenarioNum === comparison.liveScenarioNum
                ? `Holding Scenario ${comparison.liveScenarioNum}`
                : `Scenario ${comparison.pastScenarioNum} → Scenario ${comparison.liveScenarioNum}`}
            </span>
          </div>
        </div>

        {/* Column 3: Support & Resistance Shift (Past -> Live) */}
        <div className="p-4 space-y-2 text-xs">
          <div className="text-slate-400">Support &amp; Resistance Shift</div>
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-emerald-400 font-medium">Support</span>
              <span className="font-mono tabular-nums text-slate-200 inline-flex items-center gap-1 flex-wrap justify-end">
                {comparison.pastSupportStrike}{' '}
                <StateShort state={comparison.pastSupportState} targetStrike={comparison.pastSupportTargetStrike} />
                <span className="text-slate-500">→</span>
                <strong className="text-white">{comparison.liveSupportStrike}</strong>{' '}
                <StateShort state={comparison.liveSupportState} targetStrike={comparison.liveSupportTargetStrike} />
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 text-right tabular-nums">
              2nd Strike %: {comparison.pastSupportPct.toFixed(1)}% → {comparison.liveSupportPct.toFixed(1)}%
            </div>
          </div>
          <div className="space-y-1 pt-1 border-t border-slate-800/70">
            <div className="flex items-center justify-between gap-2">
              <span className="text-rose-400 font-medium">Resistance</span>
              <span className="font-mono tabular-nums text-slate-200 inline-flex items-center gap-1 flex-wrap justify-end">
                {comparison.pastResistanceStrike}{' '}
                <StateShort state={comparison.pastResistanceState} targetStrike={comparison.pastResistanceTargetStrike} />
                <span className="text-slate-500">→</span>
                <strong className="text-white">{comparison.liveResistanceStrike}</strong>{' '}
                <StateShort state={comparison.liveResistanceState} targetStrike={comparison.liveResistanceTargetStrike} />
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 text-right tabular-nums">
              2nd Strike %: {comparison.pastResistancePct.toFixed(1)}% → {comparison.liveResistancePct.toFixed(1)}%
            </div>
          </div>
        </div>

        {/* Column 4: Real OI & ATM LTP Deltas Over Selected Window */}
        <div className="p-4 space-y-2 font-mono tabular-nums text-xs">
          <div className="font-sans text-slate-400">
            OI &amp; LTP Change (Last {formatLookbackShort(lookback)})
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans text-slate-400">Δ Put OI (PE)</span>
            <span className={comparison.deltaPeOi >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              {formatSignedOi(comparison.deltaPeOi)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans text-slate-400">Δ Call OI (CE)</span>
            <span className={comparison.deltaCeOi >= 0 ? 'text-rose-400' : 'text-emerald-400'}>
              {formatSignedOi(comparison.deltaCeOi)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/70">
            <span className="font-sans text-slate-400">ATM CE / PE ΔLTP</span>
            <span>
              <span className={comparison.atmCeLtpDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                {comparison.atmCeLtpDelta >= 0 ? '+' : ''}
                {comparison.atmCeLtpDelta.toFixed(2)}
              </span>
              <span className="text-slate-600 mx-1">/</span>
              <span className={comparison.atmPeLtpDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                {comparison.atmPeLtpDelta >= 0 ? '+' : ''}
                {comparison.atmPeLtpDelta.toFixed(2)}
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Concise Data-Backed Comparison Notes */}
      {comparison.reasons.length > 0 && (
        <div className="px-4 py-2.5 bg-[#0D131D] border-t border-slate-800/80 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
          <span className="font-semibold text-white">{comparison.headline}</span>
          {comparison.reasons.map((reason, idx) => (
            <span key={idx} className="text-slate-400">
              <span className="text-slate-600 mr-1.5" aria-hidden="true">·</span>
              {reason}
            </span>
          ))}
        </div>
      )}
    </section>
  );
};
