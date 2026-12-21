import React, { useMemo, useState } from 'react';
import {
  Ban,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Play,
  ShieldAlert,
  ShieldCheck,
  Square,
} from 'lucide-react';
import { INDEX_CONFIG, type FinalTradeDeskSetup } from '../lib/ltpEngine';
import {
  buildPaperPnlBreakdowns,
  getPositionDateMeta,
  type PaperBookState,
  type PaperPnlSummaryBucket,
  type PaperPosition,
  type PaperTradeSetupCandidate,
} from '../lib/paperTrading';

interface PaperTradingViewProps {
  setup: FinalTradeDeskSetup | null;
  expiryDate: string;
  book: PaperBookState;
  candidates: PaperTradeSetupCandidate[];
  onClosePosition: (positionId: string) => void;
}

type PnlReportTab = 'all' | 'date' | 'day' | 'month' | 'index';

function formatInr(amount: number): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
  return amount >= 0 ? `+₹${formatted}` : `-₹${formatted}`;
}

function formatRuleName(pos: PaperPosition): string {
  if (pos.entryRule === 'RISKY_TREND') {
    return pos.hasSafeAddOn
      ? `S${pos.scenarioNumber} Risky + Safe Add-On`
      : `S${pos.scenarioNumber} Risky`;
  }
  return pos.entryRule === 'ULTRA_SAFE' ? 'Ultra Safe' : 'Safe';
}

export const PaperTradingView: React.FC<PaperTradingViewProps> = ({
  setup,
  expiryDate,
  book,
  candidates,
  onClosePosition,
}) => {
  const [pnlTab, setPnlTab] = useState<PnlReportTab>('all');
  const [expandedTradeIds, setExpandedTradeIds] = useState<Record<string, boolean>>({});
  const [expandAllTrades, setExpandAllTrades] = useState(false);

  const openPositions = book.positions.filter((p) => p.status === 'OPEN');
  const closedPositions = book.positions.filter((p) => p.status !== 'OPEN');

  const totalUnrealized = openPositions.reduce((acc, p) => acc + p.unrealizedPnl, 0);
  const totalRealized = closedPositions.reduce((acc, p) => acc + p.realizedPnl, 0);
  const netPnl = totalUnrealized + totalRealized;
  const openLotsCount = openPositions.reduce((acc, p) => acc + p.totalLots, 0);
  const wins = closedPositions.filter((p) => p.realizedPnl > 0).length;
  const losses = closedPositions.filter((p) => p.realizedPnl < 0).length;

  const breakdowns = useMemo(() => buildPaperPnlBreakdowns(book.positions), [book.positions]);

  const supportCandidates = candidates.filter((c) => c.zoneSide === 'SUPPORT');
  const resistanceCandidates = candidates.filter((c) => c.zoneSide === 'RESISTANCE');

  const isTradeExpanded = (id: string) => expandAllTrades || Boolean(expandedTradeIds[id]);

  const toggleTradeExpanded = (id: string) => {
    if (expandAllTrades) {
      setExpandAllTrades(false);
      setExpandedTradeIds({ [id]: false });
      return;
    }
    setExpandedTradeIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderTradeFullDetail = (pos: PaperPosition) => {
    const dm = getPositionDateMeta(pos);
    const exitOrLiveLtp = pos.status === 'OPEN' ? pos.currentLtp : (pos.exitLtp ?? pos.currentLtp);
    const ptsCaptured = pos.avgSellLtp - exitOrLiveLtp;
    const pnl = pos.status === 'OPEN' ? pos.unrealizedPnl : pos.realizedPnl;
    const returnPct = pos.avgSellLtp > 0 ? (ptsCaptured / pos.avgSellLtp) * 100 : 0;
    const activeSlSpot = pos.trailingSlSpot ?? pos.stopLossSpot;
    const spotDiffFromEntry =
      pos.status === 'OPEN'
        ? setup?.symbol === pos.symbol
          ? setup.spotPrice - pos.spotAtEntry
          : null
        : typeof pos.spotAtExit === 'number'
          ? pos.spotAtExit - pos.spotAtEntry
          : null;

    const relatedOrders = [...book.pendingOrders, ...book.orderHistory]
      .filter(
        (o) =>
          o.positionId === pos.id ||
          (o.symbol === pos.symbol &&
            o.otmStrike === pos.otmStrike &&
            o.optionSide === pos.optionSide &&
            o.zoneSide === pos.zoneSide)
      )
      .slice(0, 8);

    return (
      <div className="px-4 py-3.5 bg-[#0B0F17] border-t border-slate-800/80 space-y-3 font-sans">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-x-4 gap-y-3 text-xs">
          <div>
            <div className="text-[11px] text-slate-500">Contract &amp; Expiry</div>
            <div className="font-semibold text-white mt-0.5">
              {pos.symbol} {pos.otmStrike} {pos.optionSide}
            </div>
            <div className="text-[11px] text-slate-400 font-mono">
              {pos.expiryDate || 'Current'} · {pos.zoneSide === 'SUPPORT' ? 'Support EOS' : 'Resistance EOR'}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500">Rule &amp; Order Mode</div>
            <div className="font-semibold text-slate-200 mt-0.5">{formatRuleName(pos)}</div>
            <div className="text-[11px] text-slate-400 font-mono">
              Scen #{pos.scenarioNumber} · {pos.entryOrderType}/{pos.exitOrderType}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500">Timing (IST)</div>
            <div className="font-mono text-slate-200 mt-0.5">In: {pos.openedAt}</div>
            <div className="text-[11px] text-slate-400 font-mono">
              {pos.closedAt ? `Out: ${pos.closedAt}` : `${dm.dateKey} (${dm.dayName}) · Live`}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500">Spot Entry → Exit/Live</div>
            <div className="font-mono tabular-nums text-white mt-0.5">
              {pos.spotAtEntry.toFixed(1)} →{' '}
              {pos.status === 'OPEN'
                ? setup?.symbol === pos.symbol
                  ? setup.spotPrice.toFixed(1)
                  : 'Live'
                : typeof pos.spotAtExit === 'number'
                  ? pos.spotAtExit.toFixed(1)
                  : '—'}
            </div>
            <div className="text-[11px] text-slate-400 font-mono tabular-nums">
              {spotDiffFromEntry !== null
                ? `Move: ${spotDiffFromEntry >= 0 ? '+' : ''}${spotDiffFromEntry.toFixed(1)} pts`
                : `Safe Ref: ${pos.safeReferenceSpot ? pos.safeReferenceSpot.toFixed(1) : '—'}`}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500">Option Sell → Exit/LTP</div>
            <div className="font-mono tabular-nums text-amber-200 mt-0.5">
              ₹{pos.avgSellLtp.toFixed(2)} → ₹{exitOrLiveLtp.toFixed(2)}
            </div>
            <div
              className={`text-[11px] font-mono tabular-nums ${
                ptsCaptured >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {ptsCaptured >= 0 ? '+' : ''}
              {ptsCaptured.toFixed(2)} pts ({returnPct >= 0 ? '+' : ''}
              {returnPct.toFixed(1)}%)
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500">Target / SL Caps &amp; P&amp;L</div>
            <div className="font-mono tabular-nums text-slate-300 mt-0.5">
              Opt Tgt ₹{pos.targetOptionLtp.toFixed(1)} · SL ₹{pos.stopLossOptionLtp.toFixed(1)}
            </div>
            <div className="text-[11px] font-mono tabular-nums">
              <span className="text-sky-300">Spot Tgt {pos.targetSpot.toFixed(1)}</span>
              <span className="text-slate-600 mx-1">·</span>
              <span className="text-rose-300">
                {pos.trailingSlSpot !== null ? 'Trail SL' : 'SL'} {activeSlSpot.toFixed(1)}
              </span>
              <span className="text-slate-600 mx-1">·</span>
              <span className={pnl >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                {formatInr(pnl)}
              </span>
            </div>
          </div>
        </div>

        {/* Individual Entry Legs */}
        {pos.legs.length > 0 && (
          <div className="pt-2.5 border-t border-slate-800/70">
            <div className="text-[11px] font-medium text-slate-400 mb-1.5">
              Entry Fill Legs ({pos.totalLots}L · {pos.totalQty} Qty total)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {pos.legs.map((leg) => (
                <div
                  key={leg.id}
                  className="px-2.5 py-1.5 bg-[#111722] border border-slate-800 rounded text-[11px] font-mono tabular-nums flex items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-sans font-semibold text-slate-200">{leg.label}</span>
                    <span className="text-slate-500 ml-1.5">
                      {leg.lots}L ({leg.qty})
                    </span>
                  </div>
                  <div className="text-right text-slate-300">
                    <span>@ ₹{leg.sellLtp.toFixed(2)}</span>
                    <span className="text-slate-500 ml-1.5">Spot {leg.spotAtFill.toFixed(1)}</span>
                    <span className="text-slate-500 ml-1.5">{leg.filledAt}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Saved Trade Reason, COA 1.0 / COA 2.0, History & News Conditions */}
        {(pos.entryReason ||
          pos.coa1Condition ||
          pos.coa2Condition ||
          pos.historyContext ||
          pos.newsCondition) && (
          <div className="pt-2.5 border-t border-slate-800/70 grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
            {pos.entryReason && (
              <div className="bg-[#111722] border border-slate-800 rounded px-2.5 py-1.5 text-slate-300">
                <span className="text-slate-500 mr-1">Reason:</span>
                <span className="text-white font-medium">{pos.entryReason}</span>
              </div>
            )}
            {pos.coa1Condition && (
              <div className="bg-[#111722] border border-slate-800 rounded px-2.5 py-1.5 text-slate-300">
                <span className="text-sky-400 font-semibold mr-1">COA 1.0:</span>
                <span>{pos.coa1Condition}</span>
              </div>
            )}
            {pos.coa2Condition && (
              <div className="bg-[#111722] border border-slate-800 rounded px-2.5 py-1.5 text-slate-300">
                <span className="text-emerald-400 font-semibold mr-1">COA 2.0:</span>
                <span>{pos.coa2Condition}</span>
              </div>
            )}
            {(pos.historyContext || pos.newsCondition) && (
              <div className="bg-[#111722] border border-slate-800 rounded px-2.5 py-1.5 text-slate-300 space-y-0.5">
                {pos.historyContext && (
                  <div>
                    <span className="text-amber-300 mr-1">History:</span>
                    <span className="font-mono text-[10px]">{pos.historyContext}</span>
                  </div>
                )}
                {pos.newsCondition && (
                  <div>
                    <span className="text-violet-300 mr-1">News:</span>
                    <span>{pos.newsCondition}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Linked LIMIT Orders + AI / Watchdog Resolution Note */}
        {(pos.aiLastManagedNote || pos.closeReason || relatedOrders.length > 0) && (
          <div className="pt-2.5 border-t border-slate-800/70 flex flex-col gap-1.5 text-[11px]">
            {(pos.closeReason || pos.aiLastManagedNote) && (
              <div className="text-slate-300">
                <span className="text-slate-500 mr-1.5">Execution / Supervision Note:</span>
                <span>{pos.aiLastManagedNote || pos.closeReason}</span>
              </div>
            )}
            {relatedOrders.length > 0 && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-400 font-mono">
                {relatedOrders.map((ord) => (
                  <span key={`${ord.id}_${ord.updatedAtMs}`}>
                    {ord.transactionType} {ord.lots}L LIMIT ₹{ord.limitPrice.toFixed(2)} (
                    {ord.status.replace('_', ' ')}) · {ord.updatedAtIst}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderCandidatePanel = (
    title: string,
    accentClass: string,
    items: PaperTradeSetupCandidate[],
    noTradeReason?: string
  ) => (
    <section className="bg-[#111722] border border-slate-800/90 rounded-lg overflow-hidden flex flex-col">
      <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between gap-2">
        <h2 className={`text-sm font-bold ${accentClass}`}>{title}</h2>
        <span className="text-[11px] font-mono text-slate-400">OTM Option Sell · 1:1 Target</span>
      </div>

      {items.length === 0 ? (
        <div className="p-8 flex-1 flex flex-col items-center justify-center text-center bg-rose-950/15">
          <ShieldAlert className="w-6 h-6 text-rose-400 mb-2" />
          <div className="text-xs font-semibold text-rose-300">No Trade on {title}</div>
          <p className="text-xs text-slate-400 mt-1 max-w-sm">
            {noTradeReason || 'Active COA Scenario prohibits trading this zone.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-800/80">
          {items.map((c) => {
            const alreadyTriggered = book.triggeredKeys.includes(c.ruleKey);
            const hasMatchingOpen = openPositions.some(
              (p) =>
                p.symbol === setup?.symbol &&
                p.zoneSide === c.zoneSide &&
                p.entryRule === c.ruleType
            );

            return (
              <div
                key={c.id}
                className={`p-4 space-y-2.5 ${!c.eligible ? 'bg-[#0D121B]/70 opacity-75' : ''}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-sm font-bold ${
                          !c.eligible
                            ? 'text-slate-400'
                            : c.ruleType === 'ULTRA_SAFE'
                              ? 'text-emerald-300'
                              : c.ruleType === 'SAFE'
                                ? 'text-sky-300'
                                : 'text-amber-300'
                        }`}
                      >
                        {c.tierLabel}
                      </span>
                      <span className="text-[11px] font-mono text-slate-300">
                        {c.eligible
                          ? `SELL ${c.lots} Lot${c.lots > 1 ? 's' : ''} · ${c.otmStrike} ${c.optionSide} (OTM)`
                          : 'Skipped'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                      {c.eligible ? c.ruleSummary : c.blockedReason}
                    </p>
                  </div>

                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-sm font-bold text-white">
                      Spot {c.triggerSpot.toFixed(1)}
                    </div>
                    <div
                      className={`text-[11px] font-medium ${
                        !c.eligible
                          ? 'text-slate-500'
                          : c.isAtZone
                            ? 'text-emerald-400'
                            : 'text-slate-400'
                      }`}
                    >
                      {!c.eligible
                        ? 'Blocked'
                        : c.isAtZone
                          ? 'AT ZONE'
                          : `${c.distancePts.toFixed(1)} pts away`}
                    </div>
                  </div>
                </div>

                {c.eligible ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/70 text-[11px]">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-slate-300">
                      <span>
                        LIMIT Sell: <strong className="text-white">₹{c.recommendedLimitPrice.toFixed(2)}</strong>
                      </span>
                      <span>
                        Opt Target: <strong className="text-emerald-300">₹{c.targetOptionLtp.toFixed(1)}</strong>
                      </span>
                      <span>
                        1:1 Spot: <strong className="text-sky-300">{c.targetSpot.toFixed(1)}</strong>
                      </span>
                      <span>
                        Spot SL ({book.stopLossPoints}p):{' '}
                        <strong className="text-rose-300">{c.stopLossSpot.toFixed(1)}</strong>
                      </span>
                    </div>

                    <span
                      className={`text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                        hasMatchingOpen && !c.isAddOnToExistingRisky
                          ? 'text-emerald-400'
                          : alreadyTriggered && !c.isAddOnToExistingRisky
                            ? 'text-slate-400'
                            : c.isAtZone
                              ? 'text-emerald-300'
                              : 'text-sky-300'
                      }`}
                    >
                      {hasMatchingOpen && !c.isAddOnToExistingRisky ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          Active in Book (Auto SL &amp; 1:1)
                        </>
                      ) : alreadyTriggered && !c.isAddOnToExistingRisky ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-slate-400" />
                          Auto-Executed Today
                        </>
                      ) : c.isAtZone ? (
                        <>
                          <Play className="w-3 h-3 text-emerald-400" />
                          AT ZONE · Auto-Executing LIMIT
                        </>
                      ) : c.isAddOnToExistingRisky ? (
                        `Auto Add +1L @ Spot ${c.triggerSpot.toFixed(1)} (${book.stopLossPoints}p SL)`
                      ) : (
                        `Auto-Armed @ Spot ${c.triggerSpot.toFixed(1)}`
                      )}
                    </span>
                  </div>
                ) : (
                  <div className="pt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                    <Ban className="w-3.5 h-3.5 text-slate-500" />
                    Risky level disabled in Scenarios 2–5
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  const renderLegs = (pos: PaperPosition) =>
    pos.legs.map((leg, i) => (
      <span key={leg.id} className="text-[11px] font-mono text-slate-400">
        {i > 0 && ' → '}
        {leg.label} @ ₹{leg.sellLtp.toFixed(1)}
      </span>
    ));

  const renderBucketTable = (rows: PaperPnlSummaryBucket[], periodHeader: string) => {
    if (rows.length === 0) {
      return (
        <div className="p-8 text-center text-xs text-slate-400">
          No paper trades recorded yet. Auto Paper places trades automatically when Spot hits EOR/EOS Risky, Safe, or Ultra Safe levels.
        </div>
      );
    }

    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-[11px] text-slate-400">
              <th className="py-2.5 px-3 font-medium">{periodHeader}</th>
              <th className="py-2.5 px-3 font-medium text-right">Trades</th>
              <th className="py-2.5 px-3 font-medium text-right">Win / Loss</th>
              <th className="py-2.5 px-3 font-medium text-right">Win %</th>
              <th className="py-2.5 px-3 font-medium text-right">Realized P&amp;L</th>
              <th className="py-2.5 px-3 font-medium text-right">Live MTM</th>
              <th className="py-2.5 px-3 font-medium text-right">Net P&amp;L</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
            {rows.map((row) => {
              const settled = row.wins + row.losses;
              const winPct = settled > 0 ? Math.round((row.wins / settled) * 100) : 0;
              return (
                <tr key={row.key} className="hover:bg-slate-800/30">
                  <td className="py-2.5 px-3 font-sans">
                    <span className="font-semibold text-white">{row.label}</span>
                    {row.subLabel && (
                      <span className="ml-2 text-[11px] text-slate-400">{row.subLabel}</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-200">
                    {row.totalTrades}
                    {row.openCount > 0 && (
                      <span className="text-[10px] text-amber-300 ml-1">({row.openCount} open)</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-300">
                    <span className="text-emerald-400">{row.wins}W</span>
                    <span className="text-slate-600 mx-1">/</span>
                    <span className="text-rose-400">{row.losses}L</span>
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-300">
                    {settled > 0 ? `${winPct}%` : '—'}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right ${
                      row.realizedPnl >= 0 ? 'text-sky-300' : 'text-rose-400'
                    }`}
                  >
                    {formatInr(row.realizedPnl)}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right ${
                      row.unrealizedPnl >= 0 ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {formatInr(row.unrealizedPnl)}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-bold ${
                      row.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {formatInr(row.netPnl)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header + 4-Column P&L Summary */}
      <section className="bg-[#111722] border border-slate-800/90 rounded-lg overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              Paper Trading Desk — Final Trade Desk Rules
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              {setup
                ? `Active ${INDEX_CONFIG[setup.symbol].label} (${expiryDate || 'Current'}) · Scenario ${setup.scenarioNumber}: ${
                    setup.scenarioNumber >= 2 && setup.scenarioNumber <= 5
                      ? 'Scenarios 2–5: Safe (1L OTM) & Ultra Safe (2L same OTM) only; Risky blocked · Target 1:1.'
                      : setup.scenarioNumber >= 8
                        ? 'Scenarios 8 & 9 prohibit fresh entries.'
                        : `Scenario ${setup.scenarioNumber}: Risky (1L OTM) → Safe Add (+1L, ${book.stopLossPoints}p SL) · Ultra Safe (2L OTM) · Target 1:1.`
                  }`
                : 'Waiting for live NSE option chain to evaluate Final Trade Desk paper rules.'}
            </p>
          </div>

          <div className="text-xs font-medium text-emerald-300 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <Play className="w-3.5 h-3.5" />
            <span>Auto Paper + AI Brain · LIMIT Only · 3s</span>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-800/80">
          <div className="p-4">
            <div className="text-[11px] text-slate-400">Net Paper P&amp;L</div>
            <div
              className={`mt-1 text-xl font-bold font-mono tabular-nums ${
                netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {formatInr(netPnl)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
              {book.lastUpdatedIst ? `Updated ${book.lastUpdatedIst}` : 'Ready on 3s live tick'}
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] text-slate-400">Live Unrealized MTM</div>
            <div
              className={`mt-1 text-xl font-bold font-mono tabular-nums ${
                totalUnrealized >= 0 ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {formatInr(totalUnrealized)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
              {openPositions.length} Open · {openLotsCount} Lots Active
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] text-slate-400">Realized P&amp;L</div>
            <div
              className={`mt-1 text-xl font-bold font-mono tabular-nums ${
                totalRealized >= 0 ? 'text-sky-300' : 'text-rose-400'
              }`}
            >
              {formatInr(totalRealized)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
              {wins}W / {losses}L ({closedPositions.length} closed)
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] text-slate-400">Lot, Target &amp; SL Rule</div>
            <div className="mt-1 text-base font-bold font-mono tabular-nums text-white">
              1L &amp; 2L · Target 1:1
            </div>
            <div className="text-[11px] text-amber-300 mt-0.5 font-mono">
              S2–5: Safe/Ultra · S1,6,7: Risky→Safe ({book.stopLossPoints}p SL)
            </div>
          </div>
        </div>
      </section>

      {/* Active Final Trade Desk Setups Eligible for Paper Execution */}
      {setup && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {renderCandidatePanel(
            'Support (EOS) — Sell OTM PE',
            'text-emerald-300',
            supportCandidates,
            setup.supportPlan.noTradeReason
          )}
          {renderCandidatePanel(
            'Resistance (EOR) — Sell OTM CE',
            'text-rose-300',
            resistanceCandidates,
            setup.resistancePlan.noTradeReason
          )}
        </div>
      )}

      {/* Open Paper Positions */}
      <section className="bg-[#111722] border border-slate-800/90 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">
            Open Paper Positions ({openPositions.length})
          </h2>
          <span className="text-xs font-mono text-slate-400">
            1:1 Target &amp; {book.stopLossPoints}-pt Spot SL Monitored Every 3s
          </span>
        </div>

        {openPositions.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No open paper positions right now. Auto Paper automatically sells OTM when Spot arrives at EOR/EOS Risky, Safe, or Ultra Safe triggers.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                  <th className="py-2.5 px-3 font-medium">Contract (OTM Sell)</th>
                  <th className="py-2.5 px-3 font-medium">Rule &amp; Scaling</th>
                  <th className="py-2.5 px-3 font-medium text-right">Entry Spot</th>
                  <th className="py-2.5 px-3 font-medium text-right">Lots (Qty)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Avg Sell</th>
                  <th className="py-2.5 px-3 font-medium text-right">Live LTP</th>
                  <th className="py-2.5 px-3 font-medium text-right">1:1 Target</th>
                  <th className="py-2.5 px-3 font-medium text-right">Spot SL</th>
                  <th className="py-2.5 px-3 font-medium text-right">Live MTM</th>
                  <th className="py-2.5 px-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                {openPositions.map((pos) => {
                  const openExpanded = isTradeExpanded(`open_${pos.id}`);
                  return (
                    <React.Fragment key={pos.id}>
                      <tr className="hover:bg-slate-800/30">
                        <td className="py-2.5 px-3 font-sans">
                          <div className="font-semibold text-white">
                            {pos.symbol} {pos.otmStrike} {pos.optionSide}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            Scen {pos.scenarioNumber} · {pos.openedAt}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-sans">
                          <div className="text-slate-200 font-medium">{formatRuleName(pos)}</div>
                          <div>{renderLegs(pos)}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-200">
                          {pos.spotAtEntry.toFixed(1)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-200">
                          {pos.totalLots}L ({pos.totalQty})
                        </td>
                        <td className="py-2.5 px-3 text-right text-amber-200">
                          ₹{pos.avgSellLtp.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-white">
                          ₹{pos.currentLtp.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-emerald-300">
                          ₹{pos.targetOptionLtp.toFixed(1)}
                          <div className="text-[10px] text-slate-400">Spot {pos.targetSpot.toFixed(1)}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right text-rose-300">
                          {(pos.trailingSlSpot ?? pos.stopLossSpot).toFixed(1)}
                          <div className="text-[10px] text-slate-500">
                            {pos.trailingSlSpot !== null ? 'Trailed SL' : `${pos.stopLossPoints}p SL`}
                          </div>
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-bold ${
                            pos.unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {formatInr(pos.unrealizedPnl)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-sans">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleTradeExpanded(`open_${pos.id}`)}
                              className="px-2 py-1 text-[11px] font-medium bg-[#0B0F17] hover:bg-slate-800 text-slate-300 border border-slate-700 rounded inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            >
                              {openExpanded ? (
                                <ChevronUp className="w-3 h-3" />
                              ) : (
                                <ChevronDown className="w-3 h-3" />
                              )}
                              Data
                            </button>
                            <button
                              type="button"
                              onClick={() => onClosePosition(pos.id)}
                              className="px-2.5 py-1 text-[11px] font-medium bg-[#0B0F17] hover:bg-rose-950/50 text-slate-200 hover:text-rose-200 border border-slate-700 rounded inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            >
                              <Square className="w-3 h-3" />
                              Exit
                            </button>
                          </div>
                        </td>
                      </tr>
                      {openExpanded && (
                        <tr>
                          <td colSpan={10} className="p-0">
                            {renderTradeFullDetail(pos)}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Complete Profit & Loss Ledger: Individual Trade Data + Date-Wise / Day-Wise / Month-Wise / Index-Wise */}
      <section className="bg-[#111722] border border-slate-800/90 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
              Every Trade Full Data &amp; P&amp;L Ledger ({book.positions.length} Trades)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Har ek trade ka complete entry/exit Spot, Option LTP, Target/SL, leg fills, aur Date/Day/Month/Index P&amp;L.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {pnlTab === 'all' && book.positions.length > 0 && (
              <button
                type="button"
                onClick={() => setExpandAllTrades((prev) => !prev)}
                className="px-2.5 py-1.5 text-xs font-medium bg-[#0B0F17] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded transition-colors whitespace-nowrap cursor-pointer"
              >
                {expandAllTrades ? 'Compact Rows' : 'Expand All Data'}
              </button>
            )}

            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-md">
              {(
                [
                  { id: 'all', label: 'All Trades Data' },
                  { id: 'date', label: 'Date-Wise' },
                  { id: 'day', label: 'Day-Wise' },
                  { id: 'month', label: 'Month-Wise' },
                  { id: 'index', label: 'Index-Wise' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPnlTab(tab.id)}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    pnlTab === tab.id
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {pnlTab === 'date' && renderBucketTable(breakdowns.byDate, 'Trading Date (IST)')}
        {pnlTab === 'day' && renderBucketTable(breakdowns.byWeekday, 'Day of Week')}
        {pnlTab === 'month' && renderBucketTable(breakdowns.byMonth, 'Month')}
        {pnlTab === 'index' && renderBucketTable(breakdowns.bySymbol, 'Index')}

        {pnlTab === 'all' && (
          <>
            {book.positions.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No paper trades logged yet. Auto Paper will record each trade&apos;s full entry/exit Spot, Option LTP, legs, and P&amp;L automatically.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                      <th className="py-2.5 px-3 font-medium">Date &amp; Time</th>
                      <th className="py-2.5 px-3 font-medium">Contract &amp; Rule</th>
                      <th className="py-2.5 px-3 font-medium text-right">Lots (Qty)</th>
                      <th className="py-2.5 px-3 font-medium text-right">Spot Entry → Exit</th>
                      <th className="py-2.5 px-3 font-medium text-right">Opt Sell → Exit/LTP</th>
                      <th className="py-2.5 px-3 font-medium text-right">Opt Pts</th>
                      <th className="py-2.5 px-3 font-medium text-right">1:1 Tgt / SL</th>
                      <th className="py-2.5 px-3 font-medium">Status</th>
                      <th className="py-2.5 px-3 font-medium text-right">P&amp;L</th>
                      <th className="py-2.5 px-3 font-medium text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                    {book.positions.map((pos) => {
                      const dm = getPositionDateMeta(pos);
                      const pnl = pos.status === 'OPEN' ? pos.unrealizedPnl : pos.realizedPnl;
                      const exitOrLiveLtp =
                        pos.status === 'OPEN' ? pos.currentLtp : (pos.exitLtp ?? pos.currentLtp);
                      const optPts = pos.avgSellLtp - exitOrLiveLtp;
                      const expanded = isTradeExpanded(pos.id);
                      const spotOutText =
                        pos.status === 'OPEN'
                          ? setup?.symbol === pos.symbol
                            ? setup.spotPrice.toFixed(1)
                            : 'Live'
                          : typeof pos.spotAtExit === 'number'
                            ? pos.spotAtExit.toFixed(1)
                            : '—';

                      return (
                        <React.Fragment key={pos.id}>
                          <tr className="text-slate-300 hover:bg-slate-800/30">
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className="text-white">{dm.dateKey}</div>
                              <div className="text-[11px] text-slate-500">
                                {dm.dayName} · {pos.openedAt}
                                {pos.closedAt ? ` → ${pos.closedAt}` : ''}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-sans">
                              <div className="font-semibold text-white">
                                {pos.symbol} {pos.otmStrike} {pos.optionSide}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                Scen {pos.scenarioNumber} · {formatRuleName(pos)} ·{' '}
                                {pos.zoneSide === 'SUPPORT' ? 'Support' : 'Resistance'}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              {pos.totalLots}L ({pos.totalQty})
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              {pos.spotAtEntry.toFixed(1)} → {spotOutText}
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              ₹{pos.avgSellLtp.toFixed(2)} → ₹{exitOrLiveLtp.toFixed(2)}
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right font-semibold whitespace-nowrap ${
                                optPts >= 0 ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {optPts >= 0 ? '+' : ''}
                              {optPts.toFixed(1)}
                            </td>
                            <td className="py-2.5 px-3 text-right text-[11px] whitespace-nowrap">
                              <span className="text-emerald-300">{pos.targetSpot.toFixed(1)}</span>
                              <span className="text-slate-600"> / </span>
                              <span className="text-rose-300">
                                {(pos.trailingSlSpot ?? pos.stopLossSpot).toFixed(1)}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-sans text-[11px] max-w-[190px]">
                              <span
                                className={
                                  pos.status === 'TARGET_HIT'
                                    ? 'text-emerald-400 font-medium'
                                    : pos.status === 'SL_HIT'
                                      ? 'text-rose-400 font-medium'
                                      : pos.status === 'OPEN'
                                        ? 'text-amber-300 font-medium'
                                        : 'text-slate-300'
                                }
                              >
                                {pos.status === 'OPEN'
                                  ? 'OPEN'
                                  : pos.closeReason || pos.status.replace('_', ' ')}
                              </span>
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right font-bold whitespace-nowrap ${
                                pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {formatInr(pnl)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-sans whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => toggleTradeExpanded(pos.id)}
                                className="px-2 py-1 text-[11px] font-medium bg-[#0B0F17] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded inline-flex items-center gap-1 cursor-pointer"
                              >
                                {expanded ? (
                                  <ChevronUp className="w-3 h-3" />
                                ) : (
                                  <ChevronDown className="w-3 h-3" />
                                )}
                                {expanded ? 'Hide' : 'Full Data'}
                              </button>
                            </td>
                          </tr>
                          {expanded && (
                            <tr>
                              <td colSpan={10} className="p-0">
                                {renderTradeFullDetail(pos)}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};
