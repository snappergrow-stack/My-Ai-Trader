import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Check, ChevronDown, Clock, Database } from 'lucide-react';
import { type SavedSnapshotDoc } from '../lib/googleSheetsClient';
import {
  analyzeOptionChain,
  formatLookbackLong,
  pickSnapshotForWindow,
  type AnalysisBasis,
  type Anchor924Data,
  type HistorySnapshotCandidate,
  type LookbackMinutes,
  type LtpAnalysisResult,
  type OptionChainPayload,
} from '../lib/ltpEngine';
import { OptionChainTable } from './OptionChainTable';

export type OptionChainBackMinutes = 15 | 30;

const CHAIN_BACK_OPTIONS: OptionChainBackMinutes[] = [15, 30];

function formatSavedDropdownTime(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  }) + ' IST';
}

function formatSavedDropdownDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  });
}

function getSavedTriggerLabel(snap: SavedSnapshotDoc): string {
  if (snap.triggerType === 'AUTO_927' || snap.triggerType === 'AUTO_924') return '9:27';
  if (snap.triggerType === 'MANUAL') return 'Manual';
  return '15m';
}

interface LiveAndPreviousOptionChainProps {
  analysis: LtpAnalysisResult;
  expiryDate: string;
  basis: AnalysisBasis;
  historyCandidates: HistorySnapshotCandidate[];
  savedSheetSnapshots?: SavedSnapshotDoc[];
  anchor924: Anchor924Data | null;
  use924Anchor: boolean;
  manualEsrValue?: number | null;
  onGoLiveDesk: () => void;
  showLiveDeskButton?: boolean;
}

export const LiveAndPreviousOptionChain: React.FC<LiveAndPreviousOptionChainProps> = ({
  analysis,
  expiryDate,
  basis,
  historyCandidates,
  savedSheetSnapshots = [],
  anchor924,
  use924Anchor,
  manualEsrValue = null,
  onGoLiveDesk,
  showLiveDeskButton = true,
}) => {
  const [backMinutes, setBackMinutes] = useState<OptionChainBackMinutes>(15);
  const [selectedSavedId, setSelectedSavedId] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close saved-time dropdown on outside click or Escape key
  useEffect(() => {
    if (!dropdownOpen) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDropdownOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [dropdownOpen]);

  // All sheet-saved option chains for this symbol (newest first, deduplicated by id)
  const savedChainList = useMemo(() => {
    const seen = new Set<string>();
    const list: SavedSnapshotDoc[] = [];
    for (const s of savedSheetSnapshots) {
      if (!s?.id || seen.has(s.id)) continue;
      if (s.symbol !== analysis.symbol) continue;
      if (!Array.isArray(s.strikes) || s.strikes.length === 0) continue;
      seen.add(s.id);
      list.push(s);
    }
    return list.sort((a, b) => b.capturedAtMs - a.capturedAtMs);
  }, [savedSheetSnapshots, analysis.symbol]);

  const selectedSavedSnapshot = useMemo(
    () => (selectedSavedId ? savedChainList.find((s) => s.id === selectedSavedId) ?? null : null),
    [selectedSavedId, savedChainList]
  );

  // If the previously selected snapshot disappeared (e.g. disconnected/re-synced), gracefully fall back to 15m/30m mode
  useEffect(() => {
    if (selectedSavedId && !selectedSavedSnapshot) {
      setSelectedSavedId(null);
    }
  }, [selectedSavedId, selectedSavedSnapshot]);

  const previousMatch = useMemo(() => {
    if (selectedSavedSnapshot) {
      const tsLabel = selectedSavedSnapshot.timeIst || formatSavedDropdownTime(selectedSavedSnapshot.capturedAtMs);
      const dateLabel = selectedSavedSnapshot.dateIst || formatSavedDropdownDate(selectedSavedSnapshot.capturedAtMs);
      const payload: OptionChainPayload = {
        symbol: selectedSavedSnapshot.symbol,
        spotPrice: selectedSavedSnapshot.spotPrice,
        expiryDate: selectedSavedSnapshot.expiryDate || expiryDate,
        expiryDates: [selectedSavedSnapshot.expiryDate || expiryDate],
        timestamp: tsLabel,
        source: selectedSavedSnapshot.source,
        feedNote: `Saved in Google Sheet (${dateLabel} · ${getSavedTriggerLabel(selectedSavedSnapshot)})`,
        strikes: selectedSavedSnapshot.strikes,
      };
      const prevAnalysis = analyzeOptionChain(
        payload,
        basis,
        undefined,
        anchor924,
        use924Anchor,
        manualEsrValue
      );
      return {
        mode: 'saved_time' as const,
        label: `${dateLabel} ${tsLabel}`,
        snapshotTime: tsLabel,
        snapshotDate: dateLabel,
        expiryDate: selectedSavedSnapshot.expiryDate || expiryDate,
        spotPrice: selectedSavedSnapshot.spotPrice,
        sourceLabel: `Google Sheet · ${getSavedTriggerLabel(selectedSavedSnapshot)}`,
        isExactWindow: true,
        elapsedMin: Math.max(0, Math.round((Date.now() - selectedSavedSnapshot.capturedAtMs) / 60_000)),
        analysis: prevAnalysis,
      };
    }

    if (historyCandidates.length === 0) return null;
    const picked = pickSnapshotForWindow(historyCandidates, Date.now(), backMinutes as LookbackMinutes);
    if (!picked.snapshot || !picked.snapshot.strikes || picked.snapshot.strikes.length === 0) {
      return null;
    }
    const snap = picked.snapshot;
    const payload: OptionChainPayload = {
      symbol: snap.symbol,
      spotPrice: snap.spotPrice,
      expiryDate: snap.expiryDate || expiryDate,
      expiryDates: [snap.expiryDate || expiryDate],
      timestamp: snap.timestamp,
      source: 'nse_live',
      feedNote: `Saved ${formatLookbackLong(backMinutes)} back snapshot (${snap.sourceLabel})`,
      strikes: snap.strikes,
    };
    const prevAnalysis = analyzeOptionChain(
      payload,
      basis,
      undefined,
      anchor924,
      use924Anchor,
      manualEsrValue
    );
    return {
      mode: 'lookback' as const,
      label: `${formatLookbackLong(backMinutes)} Back`,
      snapshotTime: snap.timestamp,
      snapshotDate: formatSavedDropdownDate(snap.capturedAtMs),
      expiryDate: snap.expiryDate || expiryDate,
      spotPrice: snap.spotPrice,
      sourceLabel: snap.sourceLabel,
      isExactWindow: picked.isExactWindow,
      elapsedMin: Math.max(0, Math.round((Date.now() - snap.capturedAtMs) / 60_000)),
      analysis: prevAnalysis,
    };
  }, [
    selectedSavedSnapshot,
    historyCandidates,
    backMinutes,
    expiryDate,
    basis,
    anchor924,
    use924Anchor,
    manualEsrValue,
  ]);

  return (
    <div className="space-y-5">
      {/* Direct Top Action Strip Right Above Live Option Chain */}
      <div className="bg-[#111722] border border-slate-800/90 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="text-sm font-semibold text-white">NIFTY 50 Option Chain</span>
          <span className="text-[11px] font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded">
            Live + Previous
          </span>
        </div>

        {showLiveDeskButton && (
          <button
            type="button"
            onClick={onGoLiveDesk}
            className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Activity className="w-3.5 h-3.5" />
            Live Desk
          </button>
        )}
      </div>

      {/* 1. Live Option Chain (Top) */}
      <OptionChainTable analysis={analysis} expiryDate={expiryDate} />

      {/* 2. Previous Saved Option Chain (Bottom) with 15 Min, 30 Min & Saved Sheet Time List Dropdown */}
      <section className="space-y-3">
        <div className="bg-[#111722] border border-slate-800/90 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-sky-400 shrink-0" />
              <h3 className="text-sm font-semibold text-white">
                Previous Saved Option Chain (
                {selectedSavedSnapshot
                  ? formatSavedDropdownTime(selectedSavedSnapshot.capturedAtMs)
                  : `${formatLookbackLong(backMinutes)} Back`}
                )
              </h3>
            </div>
            <p className="text-xs text-slate-400 flex flex-wrap items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              {previousMatch ? (
                <span className="font-mono tabular-nums">
                  Captured{' '}
                  <strong className="text-slate-200">
                    {previousMatch.mode === 'saved_time'
                      ? `${previousMatch.snapshotDate} ${previousMatch.snapshotTime}`
                      : previousMatch.snapshotTime}
                  </strong>
                  {' · '}
                  Spot <strong className="text-white">{previousMatch.spotPrice.toFixed(1)}</strong>
                  {' · '}
                  {previousMatch.mode === 'saved_time'
                    ? previousMatch.sourceLabel
                    : previousMatch.isExactWindow
                      ? `${previousMatch.elapsedMin}m ago (${previousMatch.sourceLabel})`
                      : `Earliest saved ${previousMatch.elapsedMin}m ago (${previousMatch.sourceLabel})`}
                </span>
              ) : (
                <span>
                  Collecting real 15m saved option chains ({savedChainList.length} sheet times saved)
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Only 15 Min & 30 Min Quick Back Buttons */}
            <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-md">
              {CHAIN_BACK_OPTIONS.map((mins) => {
                const active = !selectedSavedSnapshot && backMinutes === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      setSelectedSavedId(null);
                      setBackMinutes(mins);
                      setDropdownOpen(false);
                    }}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                      active ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {formatLookbackLong(mins)}
                  </button>
                );
              })}
            </div>

            {/* Saved Sheet Time List Dropdown */}
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setDropdownOpen((o) => !o)}
                aria-haspopup="listbox"
                aria-expanded={dropdownOpen}
                className={`px-3 py-2 text-xs font-semibold rounded-md border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  selectedSavedSnapshot
                    ? 'bg-sky-600/20 border-sky-500/60 text-sky-200'
                    : 'bg-[#0B0F17] border-slate-800 text-slate-200 hover:border-slate-700 hover:text-white'
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="font-mono tabular-nums">
                  {selectedSavedSnapshot
                    ? formatSavedDropdownTime(selectedSavedSnapshot.capturedAtMs)
                    : `Saved Times (${savedChainList.length})`}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                    dropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {dropdownOpen && (
                <div
                  role="listbox"
                  aria-label="Saved option chain timestamps"
                  className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-72 max-w-[calc(100vw-2rem)] bg-[#0D131D] border border-slate-700 rounded-lg shadow-2xl z-30 overflow-hidden"
                >
                  <div className="px-3 py-2 border-b border-slate-800 text-[11px] font-semibold text-slate-400 flex items-center justify-between">
                    <span>Sheet Saved Chain Times</span>
                    <span className="font-mono text-slate-500">{savedChainList.length}</span>
                  </div>

                  {savedChainList.length === 0 ? (
                    <div className="px-3 py-5 text-center text-xs text-slate-400">
                      Abhi koi Option Chain Google Sheet mein save nahi hui hai. Auto-save (15m / 9:27) ke baad yahan time list dikhegi.
                    </div>
                  ) : (
                    <div className="max-h-64 overflow-y-auto divide-y divide-slate-800/70">
                      {savedChainList.map((snap) => {
                        const isSelected = snap.id === selectedSavedSnapshot?.id;
                        const timeText = snap.timeIst || formatSavedDropdownTime(snap.capturedAtMs);
                        const dateText = formatSavedDropdownDate(snap.capturedAtMs);
                        const tag = getSavedTriggerLabel(snap);
                        return (
                          <button
                            key={snap.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              setSelectedSavedId(snap.id);
                              setDropdownOpen(false);
                            }}
                            className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-sky-600/20 text-white'
                                : 'hover:bg-slate-800/70 text-slate-200'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 font-mono tabular-nums text-xs">
                                <span className={isSelected ? 'text-sky-300 font-semibold' : 'text-white font-medium'}>
                                  {timeText}
                                </span>
                                <span className="text-[10px] text-slate-500">{dateText}</span>
                              </div>
                              <div className="text-[10px] font-mono text-slate-400 mt-0.5 tabular-nums">
                                Spot {snap.spotPrice.toFixed(1)} · Scen #{snap.scenarioNumber} · {tag}
                              </div>
                            </div>
                            {isSelected && <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {previousMatch ? (
          <OptionChainTable
            analysis={previousMatch.analysis}
            expiryDate={previousMatch.expiryDate}
            isHistoricalReplay
          />
        ) : (
          <div className="bg-[#111722] border border-slate-800 rounded-lg p-8 text-center text-xs text-slate-400">
            No saved option chain available yet for {formatLookbackLong(backMinutes)} back. Live snapshots &amp; Google Sheet 15m captures will appear here automatically.
          </div>
        )}
      </section>
    </div>
  );
};
