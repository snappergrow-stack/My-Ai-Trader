import React from 'react';
import {
  Activity,
  AlertTriangle,
  Brain,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wrench,
  XCircle,
} from 'lucide-react';
import { INDEX_CONFIG, type FinalTradeDeskSetup } from '../lib/ltpEngine';
import type { PaperBookState, PaperLimitOrder } from '../lib/paperTrading';

interface AiTradeBrainViewProps {
  setup: FinalTradeDeskSetup | null;
  book: PaperBookState;
  aiReviewing: boolean;
  aiError: string | null;
  lastBrainRunIst: string | null;
  onRunAiReviewNow: () => void;
  onForceRecoverOrder: (orderId: string) => void;
  onQueueLimitExit: (positionId: string) => void;
}

function getOrderBadge(status: PaperLimitOrder['status']) {
  if (status === 'PENDING_LIMIT') {
    return 'text-amber-300 border-amber-500/40 bg-amber-500/10';
  }
  if (status === 'FILLED') {
    return 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10';
  }
  if (status === 'DELETED_REPLACED') {
    return 'text-sky-300 border-sky-500/40 bg-sky-500/10';
  }
  return 'text-rose-300 border-rose-500/40 bg-rose-500/10';
}

export const AiTradeBrainView: React.FC<AiTradeBrainViewProps> = ({
  setup,
  book,
  aiReviewing,
  aiError,
  lastBrainRunIst,
  onRunAiReviewNow,
  onForceRecoverOrder,
  onQueueLimitExit,
}) => {
  const pendingOrders = book.pendingOrders.filter((o) => o.status === 'PENDING_LIMIT');
  const recoveredOrders = book.orderHistory.filter(
    (o) => o.status === 'DELETED_REPLACED' || o.status === 'CANCELLED_INVALID'
  );
  const openPositions = book.positions.filter((p) => p.status === 'OPEN');
  const latestAi = book.lastAiReview;

  return (
    <div className="space-y-5">
      {/* Top AI Trade Brain Supervisor Strip */}
      <section className="bg-[#111722] border border-slate-800/90 rounded-lg overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-bold text-white flex items-center gap-2">
              <Brain className="w-4 h-4 text-emerald-400 shrink-0" />
              AI Trade Brain — All-Day Autonomous Supervision &amp; LIMIT Order Recovery
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              {setup
                ? `Monitoring ${INDEX_CONFIG[setup.symbol].label} · Scenario ${setup.scenarioNumber} · Strictly LIMIT Orders ONLY (Never Market Orders) · Auto-deletes failed/stalled orders & re-places corrected LIMIT orders immediately.`
                : 'Waiting for live NSE chain to begin autonomous intraday supervision.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="px-2.5 py-1.5 text-xs font-semibold rounded border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 inline-flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" />
              Watchdog ON (3s)
            </span>

            <button
              type="button"
              onClick={onRunAiReviewNow}
              disabled={aiReviewing || !setup}
              className="px-3 py-1.5 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${aiReviewing ? 'animate-spin' : ''}`} />
              {aiReviewing ? 'AI Reviewing...' : 'Run AI Brain Review'}
            </button>
          </div>
        </div>

        {/* 4 Summary Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-800/80">
          <div className="p-4">
            <div className="text-[11px] text-slate-400">Execution Mode</div>
            <div className="mt-1 text-base font-bold font-mono text-emerald-300">
              LIMIT ONLY
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Market orders strictly blocked (0.05 tick)
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] text-slate-400">Pending LIMIT Queue</div>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-300">
              {pendingOrders.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Checked every 3s for non-fill &amp; price drift
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] text-slate-400">Auto-Fixed / Replaced Orders</div>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums text-sky-300">
              {recoveredOrders.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Error cleared · Old deleted · Fresh LIMIT sent
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] text-slate-400">Open Trades Supervised</div>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums text-white">
              {openPositions.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
              {lastBrainRunIst ? `AI Synced ${lastBrainRunIst}` : 'Ready for AI deep check'}
            </div>
          </div>
        </div>
      </section>

      {/* Gemini AI Live Consultation Card */}
      <section className="bg-[#111722] border border-slate-800/90 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">
              Expert AI Trade Brain Assessment
            </h2>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            {latestAi ? `${latestAi.model} · ${latestAi.reviewedAtIst}` : 'Automatic + On-Demand'}
          </span>
        </div>

        {aiError && (
          <div className="flex items-start gap-2 text-xs text-amber-200 bg-amber-950/30 border border-amber-500/35 rounded px-3 py-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">AI Consultation Notice</div>
              <div className="text-amber-100/85 mt-0.5">{aiError}</div>
            </div>
          </div>
        )}

        {latestAi ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
            <div className="bg-[#0B0F17] border border-slate-800 rounded p-3">
              <div className="text-[11px] text-slate-400">Headline Call</div>
              <div className="mt-1 font-semibold text-white">{latestAi.headline}</div>
            </div>
            <div className="bg-[#0B0F17] border border-slate-800 rounded p-3">
              <div className="text-[11px] text-slate-400">Intraday Bias &amp; Regime</div>
              <div className="mt-1 font-medium text-emerald-300">{latestAi.intradayBias}</div>
            </div>
            <div className="bg-[#0B0F17] border border-slate-800 rounded p-3">
              <div className="text-[11px] text-slate-400">Next Watch Instruction</div>
              <div className="mt-1 text-slate-200">{latestAi.nextWatchInstruction}</div>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            AI Brain runs automatically when a LIMIT order stalls/fails or every 15 minutes during active positions, or click <strong className="text-slate-200">Run AI Brain Review</strong> above.
          </p>
        )}
      </section>

      {/* Active Pending LIMIT Orders + Manual Trigger Check */}
      <section className="bg-[#111722] border border-slate-800/90 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-400" />
            Live LIMIT Order Queue ({pendingOrders.length} Active)
          </h2>
          <span className="text-[11px] font-mono text-slate-400">
            Non-Fill &gt; 8.5s or Drift &gt; ₹0.35 → Delete &amp; Re-Place LIMIT
          </span>
        </div>

        {pendingOrders.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            No stuck or pending LIMIT orders right now. Whenever a rule triggers, it enters strictly as a LIMIT order here first.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                  <th className="py-2.5 px-3 font-medium">Contract &amp; Side</th>
                  <th className="py-2.5 px-3 font-medium text-right">Order Type</th>
                  <th className="py-2.5 px-3 font-medium text-right">Limit ₹</th>
                  <th className="py-2.5 px-3 font-medium text-right">Live LTP ₹</th>
                  <th className="py-2.5 px-3 font-medium text-right">Opt Target / Spot SL</th>
                  <th className="py-2.5 px-3 font-medium">Status / Note</th>
                  <th className="py-2.5 px-3 font-medium text-right">Fix Now</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                {pendingOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 font-sans">
                      <div className="font-semibold text-white">
                        {ord.transactionType} {ord.lots}L {ord.symbol} {ord.otmStrike} {ord.optionSide}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {ord.createdAtIst} · Retry #{ord.retryCount}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px]">
                        LIMIT
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-amber-200">
                      ₹{ord.limitPrice.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-white">
                      ₹{ord.liveOptionLtp.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[11px]">
                      <span className="text-emerald-300">₹{ord.targetOptionLtp.toFixed(1)}</span>
                      <span className="text-slate-600"> / </span>
                      <span className="text-rose-300">{ord.stopLossSpot.toFixed(1)}</span>
                    </td>
                    <td className="py-2.5 px-3 font-sans text-[11px] text-slate-300 max-w-xs">
                      {ord.aiResolutionNote || 'Waiting live tick match for LIMIT fill'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-sans">
                      <button
                        type="button"
                        onClick={() => onForceRecoverOrder(ord.id)}
                        className="px-2.5 py-1 text-[11px] font-medium bg-[#0B0F17] hover:bg-sky-950/50 text-sky-300 border border-sky-500/40 rounded inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Wrench className="w-3 h-3" />
                        Delete &amp; Re-Place LIMIT
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* AI-Supervised Open Positions (Option Target + Trailing Spot SL) */}
      <section className="bg-[#111722] border border-slate-800/90 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            AI-Managed Open Positions ({openPositions.length})
          </h2>
          <span className="text-[11px] font-mono text-slate-400">
            Tracks Option Target LTP + Spot SL + Auto Profit-Lock Trail
          </span>
        </div>

        {openPositions.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            No open positions right now. Open trades automatically receive option decay targets, trailing SL, and LIMIT exits.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {openPositions.map((pos) => {
              const effectiveSl =
                pos.trailingSlSpot !== null
                  ? pos.optionSide === 'PE'
                    ? Math.max(pos.stopLossSpot, pos.trailingSlSpot)
                    : Math.min(pos.stopLossSpot, pos.trailingSlSpot)
                  : pos.stopLossSpot;
              return (
                <div key={pos.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1 min-w-[220px] flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white">
                        {pos.symbol} {pos.otmStrike} {pos.optionSide}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {pos.totalLots}L ({pos.totalQty}) · LIMIT Sell @ ₹{pos.avgSellLtp.toFixed(2)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">
                      {pos.aiLastManagedNote || 'Monitoring Option Decay Target & Spot SL every 3s'}
                    </p>
                  </div>

                  <div className="grid grid-cols-4 gap-4 font-mono tabular-nums text-xs">
                    <div>
                      <div className="text-[10px] font-sans text-slate-500">Live Opt LTP</div>
                      <div className="font-semibold text-white">₹{pos.currentLtp.toFixed(2)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-sans text-slate-500">Option Target</div>
                      <div className="font-semibold text-emerald-300">
                        ₹{pos.targetOptionLtp.toFixed(2)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-sans text-slate-500">
                        {pos.trailingSlSpot !== null ? 'Trailed Spot SL' : 'Spot SL'}
                      </div>
                      <div className="font-semibold text-rose-300">{effectiveSl.toFixed(1)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-sans text-slate-500">Live MTM</div>
                      <div
                        className={`font-bold ${
                          pos.unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {pos.unrealizedPnl >= 0 ? '+' : '-'}₹{Math.abs(pos.unrealizedPnl).toFixed(0)}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onQueueLimitExit(pos.id)}
                    className="px-3 py-1.5 text-xs font-medium bg-[#0B0F17] hover:bg-rose-950/50 text-slate-200 hover:text-rose-200 border border-slate-700 rounded cursor-pointer whitespace-nowrap"
                  >
                    Exit via LIMIT
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Auto-Recovered / Deleted & Replaced Order History + All-Day AI Decision Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-[#111722] border border-slate-800/90 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              Order Execution &amp; Error Recovery Audit ({book.orderHistory.length})
            </h2>
            <span className="text-[11px] font-mono text-slate-400">LIMIT Orders Only</span>
          </div>

          {book.orderHistory.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              Completed, deleted, and replaced LIMIT orders will appear here with exact causes.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/70 max-h-96 overflow-y-auto">
              {book.orderHistory.slice(0, 35).map((ord) => (
                <div key={`${ord.id}_${ord.updatedAtMs}`} className="p-3 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">
                      {ord.transactionType} {ord.lots}L {ord.symbol} {ord.otmStrike} {ord.optionSide}{' '}
                      <span className="font-mono text-amber-200">@ ₹{ord.limitPrice.toFixed(2)}</span>
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-mono ${getOrderBadge(ord.status)}`}
                    >
                      {ord.status.replace('_', ' ')}
                    </span>
                  </div>
                  {ord.failureCause && (
                    <div className="text-[11px] text-rose-300 flex items-start gap-1.5">
                      <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        <strong>{ord.errorCode}:</strong> {ord.failureCause}
                      </span>
                    </div>
                  )}
                  {ord.aiResolutionNote && (
                    <div className="text-[11px] text-sky-300 flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{ord.aiResolutionNote}</span>
                    </div>
                  )}
                  <div className="text-[10px] font-mono text-slate-500">
                    {ord.updatedAtIst} · Live LTP ₹{ord.liveOptionLtp.toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-[#111722] border border-slate-800/90 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              All-Day AI Brain Monitor Log ({book.brainLogs.length})
            </h2>
            <span className="text-[11px] font-mono text-slate-400">Live 08:50–15:45 IST</span>
          </div>

          {book.brainLogs.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              All autonomous supervision decisions, SL trails, order replacements, and target exits appear here.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/70 max-h-96 overflow-y-auto">
              {book.brainLogs.slice(0, 45).map((log) => (
                <div key={log.id} className="p-3 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{log.title}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-mono ${
                        log.source === 'AI_GEMINI'
                          ? 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10'
                          : 'text-slate-300 border-slate-700 bg-slate-800/60'
                      }`}
                    >
                      {log.source === 'AI_GEMINI' ? 'AI BRAIN' : 'WATCHDOG'}
                    </span>
                  </div>
                  {log.errorSolved && (
                    <div className="text-[11px] text-amber-300 font-medium">
                      Error Resolved: {log.errorSolved}
                    </div>
                  )}
                  <p className="text-[11px] text-slate-400 leading-relaxed">{log.detail}</p>
                  <div className="text-[10px] font-mono text-slate-500">{log.timeIst}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
