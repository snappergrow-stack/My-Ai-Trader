import React, { useMemo, useState } from 'react';
import { CheckCircle2, ExternalLink, Trash2, XCircle } from 'lucide-react';
import {
  type SavedTradePlanDoc,
  type TradePlanStatus,
} from '../lib/googleSheetsClient';
import { ConfirmActionModal } from './ConfirmActionModal';

interface TradeJournalViewProps {
  plans: SavedTradePlanDoc[];
  loading: boolean;
  spreadsheetUrl?: string | null;
  onUpdateStatus: (id: string, status: TradePlanStatus, notes: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const TERMINAL_STATUSES = new Set<TradePlanStatus>(['target_hit', 'sl_hit', 'closed']);

function statusLabel(status: TradePlanStatus): string {
  switch (status) {
    case 'planned':
      return 'Planned';
    case 'active':
      return 'Active';
    case 'target_hit':
      return 'Target Hit';
    case 'sl_hit':
      return 'Stop Loss';
    case 'closed':
      return 'Closed';
  }
}

function statusClass(status: TradePlanStatus): string {
  switch (status) {
    case 'planned':
      return 'text-amber-300';
    case 'active':
      return 'text-sky-300';
    case 'target_hit':
      return 'text-emerald-400';
    case 'sl_hit':
      return 'text-rose-400';
    case 'closed':
      return 'text-slate-400';
  }
}

type PendingJournalAction =
  | { type: 'status'; plan: SavedTradePlanDoc; nextStatus: TradePlanStatus }
  | { type: 'delete'; plan: SavedTradePlanDoc };

export const TradeJournalView: React.FC<TradeJournalViewProps> = ({
  plans,
  loading,
  spreadsheetUrl = null,
  onUpdateStatus,
  onDelete,
}) => {
  const [filter, setFilter] = useState<'all' | 'open' | 'closed'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingJournalAction | null>(null);

  const niftyPlans = useMemo(() => plans.filter((p) => p.symbol === 'NIFTY'), [plans]);

  const filtered = useMemo(() => {
    if (filter === 'open') return niftyPlans.filter((p) => !TERMINAL_STATUSES.has(p.status));
    if (filter === 'closed') return niftyPlans.filter((p) => TERMINAL_STATUSES.has(p.status));
    return niftyPlans;
  }, [niftyPlans, filter]);

  const executeConfirmedAction = async () => {
    if (!pendingAction) return;
    const { plan } = pendingAction;
    setBusyId(plan.id);
    try {
      if (pendingAction.type === 'status') {
        await onUpdateStatus(plan.id, pendingAction.nextStatus, plan.notes);
      } else {
        await onDelete(plan.id);
      }
      setPendingAction(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#111722] border border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-md">
          {(['all', 'open', 'closed'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded capitalize transition-colors whitespace-nowrap cursor-pointer ${
                filter === tab ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="text-xs font-mono tabular-nums text-slate-400">
            {niftyPlans.filter((p) => p.status === 'target_hit').length} targets hit
            <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
            {niftyPlans.filter((p) => p.status === 'sl_hit').length} stop losses
            <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
            {niftyPlans.filter((p) => !TERMINAL_STATUSES.has(p.status)).length} open
          </div>
          {spreadsheetUrl && (
            <a
              href={spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 text-xs font-medium bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40 rounded inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Google Sheet
            </a>
          )}
        </div>
      </div>

      {loading && niftyPlans.length === 0 ? (
        <div className="bg-[#111722] border border-slate-800 rounded-lg p-8 text-center text-sm text-slate-400">
          Loading saved trade plans from Google Sheet...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-[#111722] border border-slate-800 rounded-lg p-10 text-center space-y-2">
          <h3 className="text-sm font-semibold text-white">No Trade Plans Logged</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Saved CE/PE trade setups are stored inside the <span className="font-mono text-slate-200">Trade_Journal</span>{' '}
            tab of your live Google Sheet (<span className="font-mono text-slate-200">My AI TRADER — Live Option Chain &amp; Logs</span>).
          </p>
        </div>
      ) : (
        <div className="bg-[#111722] border border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="bg-[#0D131D] border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2.5 px-3 text-left font-medium">Logged</th>
                  <th className="py-2.5 px-3 text-left font-medium">Contract</th>
                  <th className="py-2.5 px-3 text-left font-medium">Scenario / Zone</th>
                  <th className="py-2.5 px-3 text-right font-medium">Entry Spot</th>
                  <th className="py-2.5 px-3 text-right font-medium">Option LTP</th>
                  <th className="py-2.5 px-3 text-right font-medium">Target / SL</th>
                  <th className="py-2.5 px-3 text-left font-medium">Status</th>
                  <th className="py-2.5 px-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filtered.map((plan) => {
                  const locked = TERMINAL_STATUSES.has(plan.status);
                  const isBusy = busyId === plan.id;
                  return (
                    <tr key={plan.id} className="hover:bg-slate-800/30">
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                        {new Date(plan.createdAtMs).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: false,
                          timeZone: 'Asia/Kolkata',
                        })}
                      </td>
                      <td className="py-2.5 px-3 font-semibold whitespace-nowrap">
                        {plan.entryZoneLabel.startsWith('SELL') ? (
                          <span className="text-amber-300">
                            Sell {plan.symbol} {plan.strikePrice} {plan.side}
                          </span>
                        ) : (
                          <span className={plan.side === 'CE' ? 'text-emerald-400' : 'text-rose-400'}>
                            Buy {plan.symbol} {plan.strikePrice} {plan.side}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                        Scenario {plan.scenarioNumber} · {plan.entryZoneLabel}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-100">
                        {plan.entrySpot.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                        ₹{plan.optionLtp.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span className="text-emerald-400">{plan.targetSpot.toFixed(1)}</span>
                        <span className="text-slate-600 mx-1">/</span>
                        <span className="text-rose-400">{plan.stopLossSpot.toFixed(1)}</span>
                      </td>
                      <td className={`py-2.5 px-3 font-medium whitespace-nowrap ${statusClass(plan.status)}`}>
                        {statusLabel(plan.status)}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {!locked && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  setPendingAction({ type: 'status', plan, nextStatus: 'target_hit' })
                                }
                                className="px-2 py-1 text-[11px] bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-700/60 rounded inline-flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" /> Target
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  setPendingAction({ type: 'status', plan, nextStatus: 'sl_hit' })
                                }
                                className="px-2 py-1 text-[11px] bg-rose-600/20 hover:bg-rose-600/35 text-rose-300 border border-rose-700/60 rounded inline-flex items-center gap-1 cursor-pointer"
                              >
                                <XCircle className="w-3 h-3" /> SL
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setPendingAction({ type: 'delete', plan })}
                            className="p-1 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                            aria-label="Delete trade plan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmActionModal
        open={Boolean(pendingAction)}
        title={
          pendingAction?.type === 'delete'
            ? 'Delete Row from Google Sheet?'
            : 'Update Trade Status in Google Sheet?'
        }
        description={
          pendingAction?.type === 'delete'
            ? `This will permanently remove ${pendingAction.plan.symbol} ${pendingAction.plan.strikePrice} ${pendingAction.plan.side} from your Google Sheet's Trade_Journal tab.`
            : pendingAction?.type === 'status'
              ? `Update ${pendingAction.plan.symbol} ${pendingAction.plan.strikePrice} ${pendingAction.plan.side} to "${statusLabel(pendingAction.nextStatus)}" inside your Google Sheet's Trade_Journal tab?`
              : ''
        }
        confirmLabel={pendingAction?.type === 'delete' ? 'Delete from Sheet' : 'Update Sheet'}
        tone={pendingAction?.type === 'delete' ? 'rose' : 'emerald'}
        busy={Boolean(pendingAction && busyId === pendingAction.plan.id)}
        onConfirm={executeConfirmedAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
};
