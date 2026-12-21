import React, { useEffect, useState } from 'react';
import { Check, Crosshair, Pencil, RotateCcw, X } from 'lucide-react';
import { INDEX_CONFIG, type IndexSymbol, type LtpAnalysisResult } from '../lib/ltpEngine';

interface EorEos927ViewProps {
  symbol: IndexSymbol;
  analysis: LtpAnalysisResult | null;
  manualEsrValue: number | null;
  onSaveManualEsr: (val: number) => void;
  onResetManualEsr: () => void;
}

export const EorEos927View: React.FC<EorEos927ViewProps> = ({
  symbol,
  analysis,
  manualEsrValue,
  onSaveManualEsr,
  onResetManualEsr,
}) => {
  const step = INDEX_CONFIG[symbol].strikeStep;
  const [editingEsr, setEditingEsr] = useState(false);
  const [esrInput, setEsrInput] = useState('');

  const currentEsr = analysis?.offsetPts927 ?? 0;

  useEffect(() => {
    if (!editingEsr && analysis?.offsetPts927 !== null && analysis?.offsetPts927 !== undefined) {
      setEsrInput(String(analysis.offsetPts927));
    }
  }, [editingEsr, analysis?.offsetPts927]);

  if (!analysis) {
    return (
      <section className="bg-[#111722] border border-slate-800/90 rounded-lg p-6 text-center text-sm text-slate-400">
        Loading live {INDEX_CONFIG[symbol].label} Option Chain to calculate EOR / EOS...
      </section>
    );
  }

  const anchor = analysis.anchor924;
  const atmStrike = anchor ? anchor.atmStrike927 : analysis.atmStrike;
  const refSpot = anchor ? anchor.spotPrice : analysis.spotPrice;
  const isManual = manualEsrValue !== null && analysis.isManualEsrOverride;

  const handleOpenEdit = () => {
    setEsrInput(String(currentEsr));
    setEditingEsr(true);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(esrInput.trim());
    if (!Number.isFinite(parsed)) return;
    onSaveManualEsr(Math.round(parsed * 100) / 100);
    setEditingEsr(false);
  };

  return (
    <div className="space-y-5">
      {/* Clean Overview Card: Spot, Nearest ATM Strike, Editable ESR VALUE */}
      <section className="bg-[#111722] border border-slate-800/90 rounded-lg p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <Crosshair className="w-5 h-5 text-amber-400 shrink-0" />
          <h2 className="text-sm sm:text-base font-semibold text-white">
            EOR / EOS Calculator
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Live Spot */}
          <div className="bg-[#0B0F17] border border-slate-800 rounded-lg px-3.5 py-3">
            <div className="text-[11px] text-slate-400">
              {anchor ? '9:25 Spot' : 'Live Spot'}
            </div>
            <div className="text-base font-bold font-mono tabular-nums text-white mt-0.5">
              {refSpot.toFixed(2)}
            </div>
          </div>

          {/* Nearest ATM Strike */}
          <div className="bg-[#0B0F17] border border-amber-500/30 rounded-lg px-3.5 py-3">
            <div className="text-[11px] text-amber-300/90">Nearest ATM Strike</div>
            <div className="text-base font-bold font-mono tabular-nums text-amber-300 mt-0.5">
              {atmStrike}
            </div>
          </div>

          {/* Editable ESR VALUE */}
          <div className="bg-[#0B0F17] border border-emerald-500/35 rounded-lg px-3.5 py-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold tracking-wide text-emerald-300">
                ESR VALUE {isManual ? '(Edited)' : ''}
              </span>
              {isManual && !editingEsr && (
                <button
                  type="button"
                  onClick={() => {
                    onResetManualEsr();
                    setEditingEsr(false);
                  }}
                  title="Reset to auto-calculated ESR VALUE"
                  className="text-[10px] font-medium text-slate-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Auto ({analysis.autoEsrValue !== null ? analysis.autoEsrValue.toFixed(2) : '—'})
                </button>
              )}
            </div>

            {editingEsr ? (
              <form onSubmit={handleSaveEdit} className="mt-1.5 flex items-center gap-1.5">
                <input
                  type="number"
                  step="0.01"
                  value={esrInput}
                  onChange={(e) => setEsrInput(e.target.value)}
                  autoFocus
                  aria-label="Edit ESR VALUE"
                  className="w-full min-w-0 px-2.5 py-1 rounded bg-[#111722] border border-emerald-500/60 text-sm font-bold font-mono tabular-nums text-white focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="submit"
                  title="Save ESR VALUE"
                  aria-label="Save ESR VALUE"
                  className="p-1.5 rounded bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40 cursor-pointer shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingEsr(false)}
                  title="Cancel editing"
                  aria-label="Cancel editing ESR VALUE"
                  className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <div className="mt-0.5 flex items-center justify-between gap-2">
                <span
                  className={`text-base font-bold font-mono tabular-nums ${
                    currentEsr >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {currentEsr >= 0 ? '+' : ''}
                  {currentEsr.toFixed(2)} pts
                </span>
                <button
                  type="button"
                  onClick={handleOpenEdit}
                  title="Edit ESR VALUE"
                  aria-label="Edit ESR VALUE"
                  className="p-1.5 rounded-md bg-[#111722] hover:bg-slate-800 text-slate-300 hover:text-emerald-300 border border-slate-700/80 transition-colors cursor-pointer shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Clean Strike-by-Strike EOR & EOS Table (No Formula Columns) */}
      <section className="bg-[#111722] border border-slate-800/90 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-white">
            All {INDEX_CONFIG[symbol].label} Strikes — EOR &amp; EOS Table
          </h3>
          <span className="text-xs font-mono text-slate-400">
            {analysis.enrichedStrikes.length} Strikes · Step {step} · ESR VALUE{' '}
            {currentEsr >= 0 ? '+' : ''}
            {currentEsr.toFixed(2)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono tabular-nums border-collapse">
            <thead>
              <tr className="bg-[#0D131D] border-b border-slate-800 text-slate-400">
                <th className="py-2.5 px-3 text-left font-medium">Strike</th>
                <th className="py-2.5 px-3 text-right font-semibold text-sky-300">Calculated EOS</th>
                <th className="py-2.5 px-3 text-right font-semibold text-amber-300">Calculated EOR</th>
                <th className="py-2.5 px-3 text-right font-medium text-slate-400">CE LTP</th>
                <th className="py-2.5 px-3 text-right font-medium text-slate-400">PE LTP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {analysis.enrichedStrikes.map((row) => {
                const isAtm927 = row.strike === atmStrike;
                const isSup = row.strike === analysis.support.primaryStrike || row.is924Support;
                const isRes = row.strike === analysis.resistance.primaryStrike || row.is924Resistance;

                return (
                  <tr
                    key={`eor-eos-row-${row.strike}`}
                    className={
                      isAtm927
                        ? 'bg-amber-500/10'
                        : isSup
                          ? 'bg-sky-500/5'
                          : isRes
                            ? 'bg-rose-500/5'
                            : 'hover:bg-slate-800/35'
                    }
                  >
                    <td className="py-2 px-3 text-left whitespace-nowrap">
                      <span className={isAtm927 ? 'text-amber-300 font-bold' : 'text-white font-semibold'}>
                        {row.strike}
                      </span>
                      {isAtm927 && (
                        <span className="ml-1.5 text-[10px] font-sans font-semibold text-amber-300">
                          ATM
                        </span>
                      )}
                      {isSup && (
                        <span className="ml-1.5 text-[10px] font-sans font-semibold text-sky-400">
                          SUP
                        </span>
                      )}
                      {isRes && (
                        <span className="ml-1.5 text-[10px] font-sans font-semibold text-rose-400">
                          RES
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right font-semibold text-sky-300 whitespace-nowrap">
                      {row.peDiversion.toFixed(2)}
                    </td>
                    <td className="py-2 px-3 text-right font-semibold text-amber-300 whitespace-nowrap">
                      {row.ceDiversion.toFixed(2)}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-300 whitespace-nowrap">
                      ₹{row.ceLtp.toFixed(1)}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-300 whitespace-nowrap">
                      ₹{row.peLtp.toFixed(1)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
