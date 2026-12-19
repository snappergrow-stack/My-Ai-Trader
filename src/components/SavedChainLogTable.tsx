import React from 'react';
import { ArrowDown, ArrowUp, ExternalLink, FileSpreadsheet } from 'lucide-react';
import { type SavedSnapshotDoc } from '../lib/googleSheetsClient';
import {
  COA_SCENARIOS,
  resolveSnapshotShiftTargets,
  type AnalysisBasis,
  type ShiftState,
} from '../lib/ltpEngine';

interface SavedChainLogTableProps {
  snapshots: SavedSnapshotDoc[];
  basis: AnalysisBasis;
  loading?: boolean;
  activeId?: string | null;
  maxHeightClass?: string;
  headerNote?: string;
  hideHeaderNote?: boolean;
  only5mLog?: boolean;
  title?: string;
  onSelectSnapshot?: (snapshot: SavedSnapshotDoc) => void;
  spreadsheetUrl?: string | null;
  showOpenSheetButton?: boolean;
}

export function formatSnapshotLogTime(ms: number): string {
  return new Date(ms).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  });
}

function getIst5mBucketKey(ms: number): { key: string; slotLabel: string } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(ms));
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const yyyy = get('year');
  const mm = get('month');
  const dd = get('day');
  const hh = Number(get('hour')) || 0;
  const mi = Number(get('minute')) || 0;
  const totalMins = hh * 60 + mi;
  const bucketMins = Math.floor(totalMins / 5) * 5;
  const slotHh = String(Math.floor(bucketMins / 60)).padStart(2, '0');
  const slotMm = String(bucketMins % 60).padStart(2, '0');
  return {
    key: `${yyyy}-${mm}-${dd}:${bucketMins}`,
    slotLabel: `${slotHh}:${slotMm}`,
  };
}

function ShiftTargetBadge({
  state,
  pct,
  targetStrike,
}: {
  state: ShiftState;
  pct: number;
  targetStrike: number | null;
}) {
  if (state === 'Strong') {
    return <span className="text-slate-200 font-medium">Strong</span>;
  }
  return (
    <span className="inline-flex items-center gap-0.5 text-amber-400 font-mono">
      {state === 'WTT' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
      {state} {pct.toFixed(0)}%{targetStrike ? ` to ${targetStrike}` : ''}
    </span>
  );
}

export const SavedChainLogTable: React.FC<SavedChainLogTableProps> = ({
  snapshots,
  basis,
  loading = false,
  activeId = null,
  maxHeightClass = 'max-h-72',
  headerNote = 'Separate date sheets auto-save 5m Log (08:50–15:45 IST)',
  hideHeaderNote = false,
  only5mLog = false,
  title = 'Live Log',
  onSelectSnapshot,
  spreadsheetUrl = null,
  showOpenSheetButton = true,
}) => {
  const displaySnapshots = React.useMemo(() => {
    const uniqueById = snapshots.filter(
      (snap, idx, arr) => snap.id && arr.findIndex((s) => s.id === snap.id) === idx
    );

    if (!only5mLog) {
      return uniqueById;
    }

    // Live Log includes BOTH standalone 5m ticks (AUTO_5M) AND 15m ticks (AUTO_15M, which also save a 5m Log row at :00/:15/:30/:45),
    // deduplicated to 1 clean row per continuous 5-minute IST interval (09:15, 09:20, 09:25, 09:30, ...)
    const scheduled5m = uniqueById.filter(
      (snap) => snap.triggerType === 'AUTO_5M' || snap.triggerType === 'AUTO_15M'
    );

    const byBucket = new Map<string, SavedSnapshotDoc>();
    for (const snap of scheduled5m) {
      const { key } = getIst5mBucketKey(snap.capturedAtMs);
      const existing = byBucket.get(key);
      if (!existing || snap.capturedAtMs < existing.capturedAtMs) {
        byBucket.set(key, snap);
      }
    }

    return Array.from(byBucket.values()).sort((a, b) => b.capturedAtMs - a.capturedAtMs);
  }, [snapshots, only5mLog]);

  return (
    <section className="bg-[#111722] border border-slate-800 rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-semibold text-white">{title}</h3>
          {only5mLog && displaySnapshots.length > 0 && (
            <span className="text-[11px] font-mono text-slate-400 tabular-nums">
              · {displaySnapshots.length} × 5m slots
            </span>
          )}
        </div>
        {(!hideHeaderNote || (showOpenSheetButton && spreadsheetUrl)) && (
          <div className="flex flex-wrap items-center gap-3">
            {!hideHeaderNote && <span className="text-xs text-slate-400">{headerNote}</span>}
            {showOpenSheetButton && spreadsheetUrl && (
              <a
                href={spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 text-[11px] font-medium bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40 rounded inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-3 h-3" />
                Open Google Sheet
              </a>
            )}
          </div>
        )}
      </div>

      {loading && displaySnapshots.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-400">
          Loading live 5-minute Google Sheet log...
        </div>
      ) : displaySnapshots.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-400">
          No 5-minute log entries yet — background sync auto-saves every 5 minutes during 08:50 AM – 03:45 PM IST.
        </div>
      ) : (
        <div className={`overflow-x-auto ${maxHeightClass} overflow-y-auto`}>
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 bg-[#0D131D] border-b border-slate-800 text-slate-400 z-10">
              <tr>
                <th className="py-2 px-3 text-left font-medium whitespace-nowrap">Captured (IST)</th>
                <th className="py-2 px-3 text-left font-medium whitespace-nowrap">Date Tab</th>
                <th className="py-2 px-3 text-left font-medium whitespace-nowrap">Type</th>
                <th className="py-2 px-3 text-left font-medium whitespace-nowrap">Index</th>
                <th className="py-2 px-3 text-right font-medium whitespace-nowrap">Spot</th>
                <th className="py-2 px-3 text-left font-medium whitespace-nowrap">Scenario</th>
                <th className="py-2 px-3 text-left font-medium whitespace-nowrap">Support</th>
                <th className="py-2 px-3 text-left font-medium whitespace-nowrap">Resistance</th>
                <th className="py-2 px-3 text-right font-medium whitespace-nowrap">EOS / EOR</th>
                <th className="py-2 px-3 text-left font-medium whitespace-nowrap">Rule Signal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {displaySnapshots.map((snap, idx) => {
                const isSelected = activeId === snap.id;
                const rule = COA_SCENARIOS[snap.scenarioNumber] ?? COA_SCENARIOS[1];
                const { supportTargetStrike, resistanceTargetStrike } =
                  resolveSnapshotShiftTargets(snap, basis);

                const isAnchor927 = snap.triggerType === 'AUTO_927' || snap.triggerType === 'AUTO_924';
                const typeBadge = only5mLog
                  ? '5m Log'
                  : isAnchor927
                    ? '9:27 Anchor'
                    : snap.hasChainData
                      ? '15m Chain'
                      : '5m Log';

                const tabLabel = snap.sheetTabName || (snap.dateIst ? `${snap.dateIst}_Log_5m` : 'Today');
                const { slotLabel } = getIst5mBucketKey(snap.capturedAtMs);
                const prev5mSnap = only5mLog ? displaySnapshots[idx + 1] : undefined;
                const spotDelta =
                  prev5mSnap && prev5mSnap.spotPrice > 0 ? snap.spotPrice - prev5mSnap.spotPrice : null;

                return (
                  <tr
                    key={snap.id}
                    onClick={onSelectSnapshot ? () => onSelectSnapshot(snap) : undefined}
                    className={`transition-colors ${onSelectSnapshot ? 'cursor-pointer' : ''} ${
                      isSelected ? 'bg-emerald-500/10' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                      {only5mLog ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="text-emerald-300 font-semibold">{slotLabel}</span>
                          <span className="text-[10px] text-slate-500">
                            ({formatSnapshotLogTime(snap.capturedAtMs)})
                          </span>
                        </span>
                      ) : (
                        formatSnapshotLogTime(snap.capturedAtMs)
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[10px] text-slate-400 whitespace-nowrap">
                      {tabLabel}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`font-mono text-[10px] font-semibold ${
                          !only5mLog && isAnchor927
                            ? 'text-amber-300'
                            : !only5mLog && snap.hasChainData
                              ? 'text-emerald-300'
                              : 'text-sky-300'
                        }`}
                      >
                        {typeBadge}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-white whitespace-nowrap">
                      {snap.symbol}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-100 whitespace-nowrap">
                      <span>{snap.spotPrice.toFixed(2)}</span>
                      {spotDelta !== null && (
                        <span
                          className={`ml-1.5 text-[10px] ${
                            spotDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {spotDelta >= 0 ? '+' : ''}
                          {spotDelta.toFixed(1)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-emerald-300 whitespace-nowrap">
                      #{snap.scenarioNumber} · {rule.bias}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="font-mono text-slate-200 mr-1.5">{snap.supportStrike}</span>
                      <ShiftTargetBadge
                        state={snap.supportState}
                        pct={snap.supportStrengthPct}
                        targetStrike={supportTargetStrike}
                      />
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="font-mono text-slate-200 mr-1.5">{snap.resistanceStrike}</span>
                      <ShiftTargetBadge
                        state={snap.resistanceState}
                        pct={snap.resistanceStrengthPct}
                        targetStrike={resistanceTargetStrike}
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className="text-emerald-400">{snap.eosPrice.toFixed(1)}</span>
                      <span className="text-slate-600 mx-1">/</span>
                      <span className="text-rose-400">{snap.eorPrice.toFixed(1)}</span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-200 max-w-[220px] truncate">
                      {snap.recommendedAction}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
