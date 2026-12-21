import React, { useEffect, useMemo, useState } from 'react';
import {
  ExternalLink,
  FileSpreadsheet,
  Pause,
  Play,
  RefreshCw,
  SkipBack,
  SkipForward,
  Trash2,
} from 'lucide-react';
import {
  type GoogleSheetsStatus,
  type SavedSnapshotDoc,
} from '../lib/googleSheetsClient';
import {
  analyzeOptionChain,
  type AnalysisBasis,
  type IndexSymbol,
  type OptionChainPayload,
} from '../lib/ltpEngine';
import { CoaMatrix } from './CoaMatrix';
import { OptionChainTable } from './OptionChainTable';
import { formatSnapshotLogTime, SavedChainLogTable } from './SavedChainLogTable';

interface HistoryViewProps {
  snapshots: SavedSnapshotDoc[];
  sheetsStatus: GoogleSheetsStatus | null;
  loading: boolean;
  basis: AnalysisBasis;
  onRefresh: () => void;
  onSaveCurrentNow: () => void;
  onReconnectSheets?: () => void;
  onOpenCloudServer?: () => void;
  onDeleteDateData?: (dateKey: string) => Promise<void>;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  snapshots,
  sheetsStatus,
  loading,
  basis,
  onRefresh,
  onSaveCurrentNow,
  onReconnectSheets,
  onOpenCloudServer,
  onDeleteDateData,
}) => {
  const [symbolFilter] = useState<IndexSymbol>('NIFTY');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [deleteDateKey, setDeleteDateKey] = useState<string>('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deletingDate, setDeletingDate] = useState(false);

  const availableDateKeys = useMemo(() => {
    const map = new Map<string, { logs: number; chains: number }>();
    const fmtIstDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    for (const s of snapshots) {
      const raw = String(s.dateIst || '').trim();
      let dk = '';
      if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        dk = raw;
      } else if (s.sheetTabName && /^(\d{4}-\d{2}-\d{2})_/.test(s.sheetTabName)) {
        dk = s.sheetTabName.match(/^(\d{4}-\d{2}-\d{2})_/)![1];
      } else if (raw) {
        const parsed = new Date(raw);
        if (!Number.isNaN(parsed.getTime())) {
          dk = fmtIstDate.format(parsed);
        }
      }
      if (!dk && s.capturedAtMs > 0) {
        dk = fmtIstDate.format(new Date(s.capturedAtMs));
      }
      if (!dk) continue;
      const cur = map.get(dk) ?? { logs: 0, chains: 0 };
      cur.logs += 1;
      if (s.strikes.length > 0 || s.hasChainData) cur.chains += 1;
      map.set(dk, cur);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([dateKey, counts]) => ({ dateKey, ...counts }));
  }, [snapshots]);

  const effectiveDeleteDate =
    deleteDateKey && availableDateKeys.some((d) => d.dateKey === deleteDateKey)
      ? deleteDateKey
      : availableDateKeys[0]?.dateKey ?? '';

  const filteredLogs = useMemo(() => {
    const list = snapshots.filter((s) => s.symbol === symbolFilter);
    return [...list].sort((a, b) => a.capturedAtMs - b.capturedAtMs);
  }, [snapshots, symbolFilter]);

  const replayableChains = useMemo(
    () => filteredLogs.filter((s) => s.strikes.length > 0),
    [filteredLogs]
  );

  const activeIndex = useMemo(() => {
    if (replayableChains.length === 0) return -1;
    if (!selectedId) return replayableChains.length - 1;
    const idx = replayableChains.findIndex((s) => s.id === selectedId);
    return idx >= 0 ? idx : replayableChains.length - 1;
  }, [replayableChains, selectedId]);

  const activeSnapshot = activeIndex >= 0 ? replayableChains[activeIndex] : null;

  useEffect(() => {
    if (!isPlaying || replayableChains.length < 2) return;
    const timer = window.setInterval(() => {
      setSelectedId((prevId) => {
        const curIdx = replayableChains.findIndex((s) => s.id === prevId);
        const nextIdx = curIdx < 0 || curIdx >= replayableChains.length - 1 ? 0 : curIdx + 1;
        return replayableChains[nextIdx]?.id ?? null;
      });
    }, 1800);
    return () => window.clearInterval(timer);
  }, [isPlaying, replayableChains]);

  const replayedAnalysis = useMemo(() => {
    if (!activeSnapshot || activeSnapshot.strikes.length === 0) return null;
    const payload: OptionChainPayload = {
      symbol: activeSnapshot.symbol,
      spotPrice: activeSnapshot.spotPrice,
      expiryDate: activeSnapshot.expiryDate,
      expiryDates: [activeSnapshot.expiryDate],
      timestamp: formatSnapshotLogTime(activeSnapshot.capturedAtMs),
      source: activeSnapshot.source,
      feedNote: 'Live Google Sheets Option Chain Snapshot',
      strikes: activeSnapshot.strikes,
    };
    return analyzeOptionChain(payload, basis);
  }, [activeSnapshot, basis]);

  return (
    <div className="space-y-5">
      {/* Live Google Sheet Summary Strip */}
      <div className="bg-[#111722] border border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <FileSpreadsheet className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="text-sm font-semibold text-white">
              Live Google Sheet:{' '}
              <span className="font-mono text-emerald-300">
                {sheetsStatus?.spreadsheetName || 'My AI TRADER — Live Option Chain & Logs'}
              </span>
            </div>
            <div className="text-xs text-slate-400 font-mono tabular-nums">
              5m Logs: {sheetsStatus?.logRowsCount ?? snapshots.length} rows
              <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
              5m Option Chains: {sheetsStatus?.chainBatchesCount ?? replayableChains.length} batches ({sheetsStatus?.chainRowsCount ?? 0} strike rows)
              <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
              Background Scheduler: {sheetsStatus?.windowActive ? 'ACTIVE (08:50–15:45 IST)' : 'Armed for 08:50–15:45 IST'}
            </div>
            {sheetsStatus && (
              <div className="text-[11px] text-slate-400 font-mono flex flex-wrap items-center gap-2">
                <span>
                  Today&apos;s Tabs: <strong className="text-slate-200">{sheetsStatus.activeDateTabLog}</strong> &amp;{' '}
                  <strong className="text-emerald-300">{sheetsStatus.activeDateTabChain}</strong>
                </span>
                <span
                  className={
                    sheetsStatus.bridgeConnected
                      ? 'text-emerald-400 font-semibold'
                      : 'text-slate-400'
                  }
                >
                  · Sync: {sheetsStatus.bridgeConnected ? '24/7 Apps Script Bridge (Auto)' : 'OAuth Session'}
                </span>
                {sheetsStatus.pendingBufferCount > 0 && (
                  <span className="text-amber-300">
                    · {sheetsStatus.pendingBufferCount} queued rows waiting sync
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {sheetsStatus?.spreadsheetUrl && (
          <a
            href={sheetsStatus.spreadsheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open Google Sheet
          </a>
        )}
      </div>

      {/* Filter & Controls */}
      <div className="bg-[#111722] border border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-md">
            <span className="px-3 py-1.5 text-xs font-semibold rounded bg-slate-800 text-white whitespace-nowrap">
              NIFTY 50 Only
            </span>
          </div>
          <span className="text-xs text-slate-400 font-mono tabular-nums">
            {filteredLogs.length} log entries · {replayableChains.length} 5m option chains
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!sheetsStatus?.bridgeConnected && onOpenCloudServer && (
            <button
              type="button"
              onClick={onOpenCloudServer}
              className="px-3 py-1.5 text-xs font-medium bg-sky-600/20 hover:bg-sky-600/35 text-sky-200 border border-sky-500/45 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              Setup 24/7 Auto-Sync
            </button>
          )}
          {sheetsStatus?.tokenExpired && !sheetsStatus?.bridgeConnected && onReconnectSheets && (
            <button
              type="button"
              onClick={onReconnectSheets}
              className="px-3 py-1.5 text-xs font-medium bg-amber-600/20 hover:bg-amber-600/35 text-amber-200 border border-amber-500/45 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              Sync Queued to Drive{sheetsStatus.pendingBufferCount > 0 ? ` (${sheetsStatus.pendingBufferCount})` : ''}
            </button>
          )}
          <button
            type="button"
            onClick={onSaveCurrentNow}
            className="px-3 py-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            Save Log + Chain Now
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="px-3 py-1.5 text-xs font-medium bg-[#0B0F17] hover:bg-slate-800 text-slate-200 border border-slate-800 rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync Sheet
          </button>
        </div>
      </div>

      {loading && snapshots.length === 0 ? (
        <div className="bg-[#111722] border border-slate-800 rounded-lg p-8 text-center text-sm text-slate-400">
          Syncing live Google Sheet tabs...
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="bg-[#111722] border border-slate-800 rounded-lg p-10 text-center space-y-3">
          <h3 className="text-sm font-semibold text-white">No Google Sheet Records Yet</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Separate date tabs (<span className="font-mono text-slate-200">YYYY-MM-DD_Log_5m</span> &amp;{' '}
            <span className="font-mono text-slate-200">YYYY-MM-DD_Chain_15m</span>) automatically record 5-minute logs
            and 5-minute option chains during 08:50 AM – 03:45 PM IST. Click &ldquo;Save Log + Chain Now&rdquo; to
            write a snapshot immediately.
          </p>
          <button
            type="button"
            onClick={onSaveCurrentNow}
            className="px-4 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded-md transition-colors cursor-pointer"
          >
            Save First Snapshot to Google Sheet
          </button>
        </div>
      ) : (
        <>
          {/* Time-Travel Scrubber for 5-Minute Option Chain Replay */}
          {activeSnapshot && (
            <div className="bg-[#111722] border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      const prev = Math.max(0, activeIndex - 1);
                      setSelectedId(replayableChains[prev]?.id ?? null);
                    }}
                    disabled={activeIndex <= 0}
                    className="p-1.5 rounded bg-[#0B0F17] border border-slate-800 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
                    aria-label="Previous option chain snapshot"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPlaying((p) => !p)}
                    disabled={replayableChains.length < 2}
                    className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {isPlaying ? 'Pause Replay' : 'Replay 5m Chains'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      const next = Math.min(replayableChains.length - 1, activeIndex + 1);
                      setSelectedId(replayableChains[next]?.id ?? null);
                    }}
                    disabled={activeIndex >= replayableChains.length - 1}
                    className="p-1.5 rounded bg-[#0B0F17] border border-slate-800 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
                    aria-label="Next option chain snapshot"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                </div>

                <div className="text-xs font-mono tabular-nums text-slate-300">
                  Chain {activeIndex + 1} / {replayableChains.length}
                  <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
                  <span className="text-white font-semibold">{activeSnapshot.symbol}</span>
                  <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
                  <span>{formatSnapshotLogTime(activeSnapshot.capturedAtMs)}</span>
                </div>
              </div>

              {replayableChains.length > 1 && (
                <input
                  type="range"
                  min={0}
                  max={replayableChains.length - 1}
                  value={activeIndex}
                  onChange={(e) => {
                    setIsPlaying(false);
                    const idx = Number(e.target.value);
                    setSelectedId(replayableChains[idx]?.id ?? null);
                  }}
                  aria-label="Historical option chain timeline scrubber"
                  className="w-full accent-emerald-500 cursor-pointer"
                />
              )}
            </div>
          )}

          {/* Full 5-Minute Log + 15-Minute Chain Table */}
          <SavedChainLogTable
            snapshots={[...filteredLogs].reverse()}
            basis={basis}
            loading={loading}
            activeId={activeSnapshot?.id ?? null}
            headerNote="Click any 5m Chain / 9:25 Anchor row to replay its option chain below"
            spreadsheetUrl={sheetsStatus?.spreadsheetUrl ?? null}
            showOpenSheetButton={false}
            onSelectSnapshot={(snap) => {
              if (snap.strikes.length > 0) {
                setIsPlaying(false);
                setSelectedId(snap.id);
              }
            }}
          />

          {/* Replayed Snapshot Matrix & Option Chain */}
          {replayedAnalysis && activeSnapshot && (
            <div className="space-y-5">
              {/* COA 1.0 Rules hidden from UI (kept intact in code) */}
              {Boolean(0) && <CoaMatrix activeScenarioNumber={replayedAnalysis.scenario.number} compact />}
              <OptionChainTable
                analysis={replayedAnalysis}
                expiryDate={activeSnapshot.expiryDate}
                isHistoricalReplay
              />
            </div>
          )}
        </>
      )}

      {/* Delete Sheet Data by Date (Strictly Preserves Trade_Journal & Taken Trades) */}
      {onDeleteDateData && availableDateKeys.length > 0 && (
        <section className="bg-[#111722] border border-rose-900/45 rounded-lg p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Trash2 className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Delete Sheet Data by Date (Trades Safe Rahengi)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Dropdown se date select karein — us din ka <span className="font-mono text-slate-300">5m Log</span> aur{' '}
                  <span className="font-mono text-slate-300">5m Option Chain</span> data delete hoga. Li hui trades (
                  <span className="font-mono text-emerald-300">Trade_Journal</span>) bilkul safe rahengi.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={effectiveDeleteDate}
              onChange={(e) => {
                setDeleteDateKey(e.target.value);
                setConfirmingDelete(false);
              }}
              aria-label="Select date to delete sheet data"
              className="w-full sm:w-auto max-w-full min-w-0 bg-[#0B0F17] border border-slate-700 rounded-md px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-rose-500"
            >
              {availableDateKeys.map((d) => (
                <option key={d.dateKey} value={d.dateKey}>
                  {d.dateKey} ({d.logs} logs · {d.chains} chains)
                </option>
              ))}
            </select>

            {!confirmingDelete ? (
              <button
                type="button"
                disabled={!effectiveDeleteDate || deletingDate}
                onClick={() => setConfirmingDelete(true)}
                className="px-3.5 py-2 text-xs font-semibold rounded-md bg-rose-600/20 hover:bg-rose-600/35 text-rose-200 border border-rose-500/45 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Selected Date Data
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={deletingDate}
                  onClick={async () => {
                    if (!effectiveDeleteDate) return;
                    setDeletingDate(true);
                    try {
                      await onDeleteDateData(effectiveDeleteDate);
                      setConfirmingDelete(false);
                    } finally {
                      setDeletingDate(false);
                    }
                  }}
                  className="px-3.5 py-2 text-xs font-semibold rounded-md bg-rose-600 hover:bg-rose-500 text-white transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {deletingDate ? 'Deleting...' : `Confirm Delete ${effectiveDeleteDate}`}
                </button>
                <button
                  type="button"
                  disabled={deletingDate}
                  onClick={() => setConfirmingDelete(false)}
                  className="px-3 py-2 text-xs font-medium rounded-md bg-[#0B0F17] border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
