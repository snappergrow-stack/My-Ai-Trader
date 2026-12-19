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

interface FinalTradeDeskViewProps {
  setup: FinalTradeDeskSetup;
  expiryDate: string;
  vix: IndiaVixQuote | null;
  locking924: boolean;
  onLock924Once: () => void;
  onSetSpotLtpAlert: (tier: FinalTradeTierLevel, side: 'CE' | 'PE') => void;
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
      note: 'Healthy momentum — 9:27 EOS/EOR levels work reliably for both Safe & Ultra Safe.',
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

                  {/* Option Prices & 9:27 vs Live Comparison */}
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
                        {setup.using924Data ? '9:27 Level / Live Ref' : 'Live Level'}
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
                    <span className="text-[11px] font-mono text-sky-300">
                      {tier.tier === 'Risky' && setup.scenarioNumber >= 2 && setup.scenarioNumber <= 5
                        ? 'Auto Paper: Skipped (S2–5)'
                        : `Auto Paper Armed @ ${tier.triggerSpotPrice.toFixed(1)}`}
                    </span>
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

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {setup.using924Data ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500/10 border border-amber-500/35 text-xs font-medium text-amber-200 font-mono tabular-nums">
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                9:27 Locked ({setup.anchorCapturedLabel})
              </span>
            ) : (
              <button
                type="button"
                onClick={onLock924Once}
                disabled={locking924}
                className="px-3 py-1.5 text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-slate-950 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5" />
                {locking924 ? 'Locking...' : 'Lock 9:27 Baseline'}
              </button>
            )}
          </div>
        </div>

        {/* 4-Column Metric Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-800/80 border-t border-slate-800/80 pt-3">
          <div className="pr-4 py-1">
            <div className="text-[11px] text-slate-400">Active Scenario (15m Rule)</div>
            <div className="mt-0.5 text-base font-bold text-emerald-400">
              Scenario {setup.scenarioNumber}
            </div>
            <div className="text-[11px] text-slate-300">{setup.scenarioBias}</div>
          </div>

          <div className="px-0 lg:px-4 py-1">
            <div className="text-[11px] text-slate-400">9:27 Support EOS</div>
            <div className="mt-0.5 text-base font-bold font-mono tabular-nums text-sky-300">
              {setup.anchorSupportEos.toFixed(2)}
            </div>
            <div className="text-[11px] text-slate-400 font-mono tabular-nums">
              Strike {setup.anchorSupportStrike} · Step ±{setup.strikeStep}
            </div>
          </div>

          <div className="pr-4 lg:px-4 py-1">
            <div className="text-[11px] text-slate-400">9:27 Resistance EOR</div>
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

        {!setup.using924Data && (
          <div className="flex items-center gap-2 text-xs text-amber-200 bg-amber-950/25 border border-amber-500/30 rounded px-3 py-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              9:27 AM IST data is not locked yet for today — currently previewing EOR/EOS from the live chain. Auto-captures at 09:27 AM IST or click Lock 9:27 Baseline above.
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-300">
            <Crosshair className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="font-semibold text-white">Auto Paper Engine ON:</span>
            <span className="font-mono tabular-nums">
              Spot {setup.spotPrice.toFixed(1)} · Auto-executes LIMIT OTM Sell immediately when Spot hits Safe/Ultra EOR/EOS levels.
            </span>
          </div>
        </div>
      </section>

      {/* Main 2-Column Risky / Safe / Ultra Safe Trade Price Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {renderSidePanel(setup.supportPlan, true)}
        {renderSidePanel(setup.resistancePlan, false)}
      </div>
    </div>
  );
};
