import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BellRing,
  Clock,
  Crosshair,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import {
  INDEX_CONFIG,
  type FinalTradeDeskSetup,
  type FinalTradeSidePlan,
  type FinalTradeTierLevel,
  type ShiftState,
} from '../lib/ltpEngine';

export interface IndiaVixQuote {
  value: number;
  change: number;
  changePct: number;
}

export interface CompactCoa2DeskSummary {
  anchorStrike: number;
  stateLabel: string;
  bias: string;
  status: 'FULL_ALIGN' | 'PARTIAL_ALIGN' | 'CONFLICT' | 'UNDEFINED_WAIT';
  windowsSummary?: string;
  newsShortTag?: string;
  newsRiskHigh?: boolean;
  briefReason?: string;
}

interface FinalTradeDeskViewProps {
  setup: FinalTradeDeskSetup;
  expiryDate: string;
  vix: IndiaVixQuote | null;
  locking924: boolean;
  onLock924Once: () => void;
  onSetSpotLtpAlert: (tier: FinalTradeTierLevel, side: 'CE' | 'PE') => void;
  coaStatus?: 'FULL_ALIGN' | 'PARTIAL_ALIGN' | 'CONFLICT' | 'UNDEFINED_WAIT';
  coaSummary?: CompactCoa2DeskSummary | null;
}

function getVixRegime(vixVal: number): { label: string; note: string; toneClass: string } {
  if (vixVal < 13) {
    return {
      label: 'Low Volatility',
      note: 'Slow intraday moves — prefer Safe / Ultra Safe reversals & option selling.',
      toneClass: 'text-sky-300',
    };
  }
  if (vixVal <= 18) {
    return {
      label: 'Normal Regime',
      note: 'Healthy momentum — 9:25 EOS/EOR levels work reliably for both Safe & Ultra Safe.',
      toneClass: 'text-emerald-400',
    };
  }
  return {
    label: 'High Volatility',
    note: 'Sharp swings possible — avoid Risky levels; wait strictly for Safe or Ultra Safe.',
    toneClass: 'text-amber-300',
  };
}

function ShiftText({
  state,
  pct,
  targetStrike,
}: {
  state: ShiftState;
  pct: number;
  targetStrike?: number | null;
}) {
  if (state === 'Strong') return <span className="text-slate-200 font-medium">Strong</span>;
  return (
    <span className="inline-flex items-center gap-0.5 text-amber-300 font-medium font-mono tabular-nums">
      {state === 'WTT' ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />}
      {state}
      {targetStrike ? ` to ${targetStrike}` : ''} ({pct.toFixed(1)}%)
    </span>
  );
}

export const FinalTradeDeskView: React.FC<FinalTradeDeskViewProps> = ({
  setup,
  expiryDate,
  vix,
  locking924,
  onLock924Once,
  onSetSpotLtpAlert,
  coaStatus,
  coaSummary,
}) => {
  const renderSidePanel = (plan: FinalTradeSidePlan, isSupport: boolean) => {
    const accentHeader = isSupport ? 'text-emerald-300' : 'text-rose-300';
    return (
      <section className="bg-[#111722] border border-slate-800/90 rounded-lg overflow-hidden flex flex-col">
        <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className={`text-sm font-bold ${accentHeader}`}>{plan.zoneName}</h2>
              <span className="text-xs text-slate-400">·</span>
              <span className="text-xs">
                <ShiftText state={plan.state} pct={plan.secondaryPct} targetStrike={plan.secondaryStrike} />
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">{plan.baseStrikeSourceNote}</p>
          </div>

          <span
            className={`text-xs font-semibold ${
              plan.allowed ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {plan.allowed ? plan.tradeDirection : 'NO TRADE'}
          </span>
        </div>

        {!plan.allowed ? (
          <div className="p-8 flex-1 flex flex-col items-center justify-center text-center bg-rose-950/15">
            <ShieldAlert className="w-7 h-7 text-rose-400 mb-2" />
            <div className="text-sm font-semibold text-rose-300">No Trade on {plan.zoneName}</div>
            <p className="text-xs text-slate-400 mt-1 max-w-md">{plan.noTradeReason}</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {plan.tiers.map((tier) => {
              const tierColor =
                tier.tier === 'Ultra Safe'
                  ? 'text-emerald-300'
                  : tier.tier === 'Safe'
                    ? 'text-sky-300'
                    : tier.tier === 'Safe / Risky'
                      ? 'text-amber-200'
                      : 'text-amber-400';

              return (
                <div key={`${plan.zoneName}-${tier.tier}-${tier.strike}`} className="p-4 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-sm font-bold ${tierColor}`}>
                          {tier.tier} Trade Price
                        </span>
                        <span className="text-[11px] font-mono text-slate-400">
                          ({tier.offsetLabel} · Strike {tier.strike})
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">{tier.ruleText}</p>
                    </div>

                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-lg font-bold text-white">
                        {tier.triggerSpotPrice.toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </div>
                      <div
                        className={`text-[11px] font-medium ${
                          tier.status === 'AT_ZONE'
                            ? 'text-emerald-400'
                            : tier.status === 'APPROACHING'
                              ? 'text-amber-300'
                              : 'text-slate-400'
                        }`}
                      >
                        {tier.status === 'AT_ZONE'
                          ? 'Spot AT ZONE'
                          : `${tier.distancePts.toFixed(1)} pts away`}
                      </div>
                    </div>
                  </div>

                  {/* Option Prices & 9:25 vs Live Comparison */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-800/70 text-[11px] font-mono tabular-nums">
                    <div>
                      <div className="text-[10px] font-sans text-slate-500">
                        Buy {tier.buyOptionStrike} {tier.buyOptionSide}
                      </div>
                      <div className="text-slate-100 font-semibold">₹{tier.buyOptionLtp.toFixed(2)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-sans text-slate-500">
                        Sell {tier.sellOptionStrike} {tier.sellOptionSide}
                      </div>
                      <div className="text-amber-200 font-semibold">₹{tier.sellOptionLtp.toFixed(2)}</div>
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <div className="text-[10px] font-sans text-slate-500">
                        {setup.using924Data ? '9:25 Level / Live Ref' : 'Live Level'}
                      </div>
                      <div className="text-slate-300">
                        {tier.triggerSpotPrice.toFixed(1)}
                        {setup.using924Data && ` / ${tier.liveFallbackSpotPrice.toFixed(1)}`}
                      </div>
                    </div>
                  </div>

                  {/* Action Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onSetSpotLtpAlert(tier, tier.buyOptionSide)}
                      className="px-2.5 py-1 text-[11px] font-medium bg-[#0B0F17] hover:bg-slate-800 text-slate-200 border border-slate-800 rounded inline-flex items-center gap-1 cursor-pointer"
                    >
                      <BellRing className="w-3 h-3 text-emerald-400" />
                      Set LTP Alert
                    </button>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
                      {tier.stopLossSpot !== undefined && (
                        <span className="text-rose-300">
                          SL {tier.stopLossSpot.toFixed(1)}
                          {tier.stopLossLabel ? ` (${tier.stopLossLabel})` : ''}
                        </span>
                      )}
                      <span className="text-sky-300">
                        {tier.tier === 'Risky' && setup.scenarioNumber >= 2 && setup.scenarioNumber <= 5
                          ? 'Auto Paper: Skipped (S2–5)'
                          : `Auto Paper Armed @ ${tier.triggerSpotPrice.toFixed(1)}`}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  const vixRegime = vix ? getVixRegime(vix.value) : null;

  return (
    <div className="space-y-5">
      {/* Top 9:24 AM IST Anchor Status + India VIX + Scenario Strip */}
      <section className="bg-[#111722] border border-slate-800/90 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-bold text-white">
              Final Trade Desk — {INDEX_CONFIG[setup.symbol].label} ({expiryDate || 'Current'})
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              {setup.shiftRuleAppliedNote}
            </p>
          </div>

          {setup.using924Data && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500/10 border border-amber-500/35 text-xs font-medium text-amber-200 font-mono tabular-nums">
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                9:25 Locked ({setup.anchorCapturedLabel})
              </span>
            </div>
          )}
        </div>

        {/* 4-Column Metric Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-800/80 border-t border-slate-800/80 pt-3">
          <div className="pr-4 py-1">
            <div className="text-[11px] text-slate-400">Active Scenario (COA Result)</div>
            <div
              className={`mt-0.5 text-base font-bold ${
                setup.scenarioNumber === 2 || setup.scenarioNumber === 4 || setup.scenarioNumber === 6
                  ? 'text-rose-400'
                  : setup.scenarioNumber === 3 || setup.scenarioNumber === 5 || setup.scenarioNumber === 7
                    ? 'text-emerald-400'
                    : setup.scenarioNumber === 8 || setup.scenarioNumber === 9
                      ? 'text-amber-300'
                      : 'text-sky-300'
              }`}
            >
              Scenario {setup.scenarioNumber}
            </div>
            <div className="text-[11px] text-slate-300">{setup.scenarioBias}</div>
          </div>

          <div className="px-0 lg:px-4 py-1">
            <div className="text-[11px] text-slate-400">9:25 Support EOS</div>
            <div className="mt-0.5 text-base font-bold font-mono tabular-nums text-sky-300">
              {setup.anchorSupportEos.toFixed(2)}
            </div>
            <div className="text-[11px] text-slate-400 font-mono tabular-nums">
              Strike {setup.anchorSupportStrike} · Step ±{setup.strikeStep}
            </div>
          </div>

          <div className="pr-4 lg:px-4 py-1">
            <div className="text-[11px] text-slate-400">9:25 Resistance EOR</div>
            <div className="mt-0.5 text-base font-bold font-mono tabular-nums text-amber-300">
              {setup.anchorResistanceEor.toFixed(2)}
            </div>
            <div className="text-[11px] text-slate-400 font-mono tabular-nums">
              Strike {setup.anchorResistanceStrike} · Live Spot {setup.spotPrice.toFixed(1)}
            </div>
          </div>

          <div className="pl-0 lg:pl-4 py-1">
            <div className="text-[11px] text-slate-400 flex items-center gap-1">
              <Activity className="w-3 h-3 text-slate-400" />
              India VIX Filter
            </div>
            {vix && vixRegime ? (
              <>
                <div className="mt-0.5 flex items-baseline gap-2 font-mono tabular-nums">
                  <span className="text-base font-bold text-white">{vix.value.toFixed(2)}</span>
                  <span className={`text-[11px] font-sans font-semibold ${vixRegime.toneClass}`}>
                    {vixRegime.label}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">{vixRegime.note}</div>
              </>
            ) : (
              <div className="mt-1 text-xs text-slate-400">
                Loading live India VIX... Check volatility before selecting Risky vs Ultra Safe.
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-300">
            <Crosshair
              className={`w-3.5 h-3.5 shrink-0 ${
                coaStatus === 'FULL_ALIGN' || coaStatus === 'PARTIAL_ALIGN'
                  ? 'text-emerald-400'
                  : 'text-amber-400'
              }`}
            />
            <span className="font-semibold text-white">
              {coaStatus === 'FULL_ALIGN'
                ? 'Auto Paper Engine ON (Full Align):'
                : coaStatus === 'PARTIAL_ALIGN'
                  ? 'Auto Paper Engine ON (Soft Align):'
                  : 'Auto Paper Engine BLOCKED:'}
            </span>
            <span className="font-mono tabular-nums">
              Spot {setup.spotPrice.toFixed(1)} ·{' '}
              {coaStatus === 'FULL_ALIGN' || coaStatus === 'PARTIAL_ALIGN'
                ? 'Allowed in [S-1 EOS ↔ R+1 EOR] (09:25–15:00 IST).'
                : `Waiting Soft/Full Align — never opposite (Now: ${coaStatus ?? 'WAIT'}).`}
            </span>
          </div>
        </div>
      </section>

      {/* Ultra-compact COA 2.0 Strip (placed right before Support / Resistance) */}
      {coaSummary && (
        <div className="bg-[#0E141F] border border-slate-800 rounded-lg px-3.5 py-2 space-y-1 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono tabular-nums">
              <span className="text-[11px] font-sans font-semibold text-slate-400 uppercase tracking-wide">
                COA 2.0
              </span>
              <span className="text-white font-bold">
                ATM {coaSummary.anchorStrike}: {coaSummary.stateLabel}
              </span>
              <span className="text-slate-500">·</span>
              <span
                className={
                  coaSummary.bias === 'BULLISH'
                    ? 'text-emerald-300 font-semibold'
                    : coaSummary.bias === 'BEARISH'
                      ? 'text-rose-300 font-semibold'
                      : 'text-slate-300'
                }
              >
                {coaSummary.bias}
              </span>
              <span className="text-slate-500">·</span>
              <span
                className={`px-1.5 py-0.5 text-[10px] rounded border font-bold ${
                  coaSummary.status === 'FULL_ALIGN'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : coaSummary.status === 'PARTIAL_ALIGN'
                      ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                      : coaSummary.status === 'CONFLICT'
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                        : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                }`}
              >
                {coaSummary.status === 'PARTIAL_ALIGN' ? 'SOFT_ALIGN' : coaSummary.status}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] tabular-nums">
              {coaSummary.windowsSummary && (
                <span className="text-slate-400">{coaSummary.windowsSummary}</span>
              )}
              {coaSummary.newsShortTag && (
                <span
                  className={`px-1.5 py-0.5 rounded border ${
                    coaSummary.newsRiskHigh
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                      : 'bg-slate-800/80 border-slate-700 text-slate-300'
                  }`}
                >
                  {coaSummary.newsShortTag}
                </span>
              )}
            </div>
          </div>
          {coaSummary.briefReason && (
            <div className="text-[11px] text-slate-400 leading-snug">
              {coaSummary.briefReason}
              {coaSummary.newsRiskHigh
                ? ' · Major news alert — trade blocked nahi hai, sirf alignment & tight SL watch active.'
                : ''}
            </div>
          )}
        </div>
      )}

      {/* Main 2-Column Risky / Safe / Ultra Safe Trade Price Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {renderSidePanel(setup.supportPlan, true)}
        {renderSidePanel(setup.resistancePlan, false)}
      </div>
    </div>
  );
};
