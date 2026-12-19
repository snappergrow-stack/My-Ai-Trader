import React, { useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { COA_SCENARIOS, type CoaScenarioRule, type ShiftState } from '../lib/ltpEngine';

interface CoaMatrixProps {
  activeScenarioNumber: number;
  selectedScenario?: number;
  onSelectScenario?: (num: number) => void;
  compact?: boolean;
  showOriginalPhoto?: boolean;
}

function StateCell({ state, compact }: { state: ShiftState; compact?: boolean }) {
  if (state === 'Strong') {
    return (
      <span className={`font-semibold text-slate-100 ${compact ? 'text-[11px]' : 'text-xs'}`}>
        Strong
      </span>
    );
  }
  if (state === 'WTT') {
    return (
      <div
        className="inline-flex flex-col items-center justify-center text-amber-400"
        title="Weak Towards Top (Lower Strike — Bearish)"
      >
        <ArrowUp className={compact ? 'w-4 h-4 stroke-[2.5]' : 'w-5 h-5 stroke-[2.5]'} />
        {!compact && <span className="text-[10px] font-medium text-amber-300/90 mt-0.5">WTT</span>}
      </div>
    );
  }
  return (
    <div
      className="inline-flex flex-col items-center justify-center text-amber-400"
      title="Weak Towards Bottom (Higher Strike — Bullish)"
    >
      <ArrowDown className={compact ? 'w-4 h-4 stroke-[2.5]' : 'w-5 h-5 stroke-[2.5]'} />
      {!compact && <span className="text-[10px] font-medium text-amber-300/90 mt-0.5">WTB</span>}
    </div>
  );
}

export const CoaMatrix: React.FC<CoaMatrixProps> = ({
  activeScenarioNumber,
  selectedScenario,
  onSelectScenario,
  compact = false,
  showOriginalPhoto = false,
}) => {
  const [photoError, setPhotoError] = useState(false);
  const scenarios: CoaScenarioRule[] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => COA_SCENARIOS[n]);
  const highlighted = selectedScenario ?? activeScenarioNumber;
  const activeRule = COA_SCENARIOS[highlighted] ?? COA_SCENARIOS[1];

  return (
    <div className="bg-[#111722] border border-slate-800/90 rounded-lg overflow-hidden">
      <div className="flex items-center justify-between gap-4 px-4 py-3 border-b border-slate-800/80">
        <div>
          <h2 className="text-sm font-semibold text-white">Chart of Accuracy 1.0</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Live Scenario {activeScenarioNumber}
            <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
            <span className="text-slate-200">{COA_SCENARIOS[activeScenarioNumber]?.bias}</span>
          </p>
        </div>
        <div className="text-xs text-slate-400 hidden sm:flex items-center gap-3 whitespace-nowrap shrink-0">
          <span className="inline-flex items-center gap-1 text-amber-400">
            <ArrowUp className="w-3.5 h-3.5" /> WTT (Lower Strike)
          </span>
          <span className="text-slate-700" aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 text-amber-400">
            <ArrowDown className="w-3.5 h-3.5" /> WTB (Higher Strike)
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-center">
          <thead>
            <tr className="border-b border-slate-800 bg-[#0D131D]">
              <th className="text-left px-3 py-2 text-xs font-medium text-slate-400 w-32 border-r border-slate-800 whitespace-nowrap">
                Rule Matrix
              </th>
              {scenarios.map((s) => {
                const isLive = s.number === activeScenarioNumber;
                const isSelected = s.number === highlighted;
                return (
                  <th
                    key={s.number}
                    onClick={() => onSelectScenario?.(s.number)}
                    className={`py-2 px-1.5 font-mono text-xs font-semibold border-r border-slate-800/70 last:border-r-0 transition-colors ${
                      onSelectScenario ? 'cursor-pointer hover:bg-slate-800/70' : ''
                    } ${
                      isLive
                        ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-inset ring-emerald-400/60'
                        : isSelected
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-300'
                    }`}
                  >
                    <span className="tabular-nums">{s.number}</span>
                    {isLive && (
                      <span className="block text-[9px] font-sans font-semibold text-emerald-300 mt-0.5">
                        LIVE
                      </span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {/* Row 1: Trading @ EOS */}
            <tr className="border-b border-slate-800/80">
              <td className="text-left px-3 py-2.5 text-xs font-semibold text-slate-200 border-r border-slate-800 bg-[#0F1520] whitespace-nowrap">
                Trading @ EOS
              </td>
              {scenarios.map((s) => {
                const isHighlighted = s.number === highlighted;
                return (
                  <td
                    key={s.number}
                    onClick={() => onSelectScenario?.(s.number)}
                    className={`px-1.5 border-r border-slate-900/60 last:border-r-0 transition-opacity ${
                      compact ? 'py-2' : 'py-3'
                    } ${onSelectScenario ? 'cursor-pointer' : ''} ${
                      s.eosAllowed
                        ? 'bg-emerald-600/85 text-white'
                        : 'bg-red-600/80 text-red-100/85'
                    } ${isHighlighted ? 'ring-2 ring-inset ring-white opacity-100' : 'opacity-80 hover:opacity-100'}`}
                  >
                    {s.eosAllowed ? (
                      <span className={`font-semibold leading-tight block ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
                        {compact && s.eosLabel.length > 6 ? 'CE (EOS/D)' : s.eosLabel}
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium opacity-75">No CE</span>
                    )}
                  </td>
                );
              })}
            </tr>

            {/* Row 2: Support */}
            <tr className="border-b border-slate-800/80">
              <td className="text-left px-3 py-2.5 text-xs font-semibold text-slate-200 border-r border-slate-800 bg-[#0F1520] whitespace-nowrap">
                Support (PE)
              </td>
              {scenarios.map((s) => {
                const isHighlighted = s.number === highlighted;
                return (
                  <td
                    key={s.number}
                    onClick={() => onSelectScenario?.(s.number)}
                    className={`px-1.5 border-r border-slate-800/70 last:border-r-0 ${
                      compact ? 'py-2' : 'py-3'
                    } ${onSelectScenario ? 'cursor-pointer' : ''} ${
                      isHighlighted ? 'bg-slate-800/90 ring-1 ring-inset ring-amber-400/50' : 'bg-[#121926]'
                    }`}
                  >
                    <StateCell state={s.supportState} compact={compact} />
                  </td>
                );
              })}
            </tr>

            {/* Row 3: Resistance */}
            <tr className="border-b border-slate-800/80">
              <td className="text-left px-3 py-2.5 text-xs font-semibold text-slate-200 border-r border-slate-800 bg-[#0F1520] whitespace-nowrap">
                Resistance (CE)
              </td>
              {scenarios.map((s) => {
                const isHighlighted = s.number === highlighted;
                return (
                  <td
                    key={s.number}
                    onClick={() => onSelectScenario?.(s.number)}
                    className={`px-1.5 border-r border-slate-800/70 last:border-r-0 ${
                      compact ? 'py-2' : 'py-3'
                    } ${onSelectScenario ? 'cursor-pointer' : ''} ${
                      isHighlighted ? 'bg-slate-800/90 ring-1 ring-inset ring-amber-400/50' : 'bg-[#121926]'
                    }`}
                  >
                    <StateCell state={s.resistanceState} compact={compact} />
                  </td>
                );
              })}
            </tr>

            {/* Row 4: Trading @ EOR */}
            <tr>
              <td className="text-left px-3 py-2.5 text-xs font-semibold text-slate-200 border-r border-slate-800 bg-[#0F1520] whitespace-nowrap">
                Trading @ EOR
              </td>
              {scenarios.map((s) => {
                const isHighlighted = s.number === highlighted;
                return (
                  <td
                    key={s.number}
                    onClick={() => onSelectScenario?.(s.number)}
                    className={`px-1.5 border-r border-slate-900/60 last:border-r-0 transition-opacity ${
                      compact ? 'py-2' : 'py-3'
                    } ${onSelectScenario ? 'cursor-pointer' : ''} ${
                      s.eorAllowed
                        ? 'bg-emerald-600/85 text-white'
                        : 'bg-red-600/80 text-red-100/85'
                    } ${isHighlighted ? 'ring-2 ring-inset ring-white opacity-100' : 'opacity-80 hover:opacity-100'}`}
                  >
                    {s.eorAllowed ? (
                      <span className={`font-semibold leading-tight block ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
                        {compact && s.eorLabel.length > 6 ? 'PE (EOR/D)' : s.eorLabel}
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium opacity-75">No PE</span>
                    )}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>

      {/* Selected Scenario Rule Summary */}
      <div className="px-4 py-3 bg-[#0D131D] border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="text-slate-300">
          <span className="font-semibold text-white">Scenario {activeRule.number}:</span>{' '}
          {activeRule.summary}
        </div>
        <div className="font-mono text-slate-400 shrink-0 whitespace-nowrap">
          EOS: {activeRule.eosAllowed ? 'SAFE BUY CE' : 'RED / AVOID'}
          <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
          EOR: {activeRule.eorAllowed ? 'SAFE BUY PE' : 'RED / AVOID'}
        </div>
      </div>

      {showOriginalPhoto && (
        <div className="p-4 border-t border-slate-800/80 bg-[#0B0F17]">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-semibold text-slate-300">Uploaded Reference Chart</h3>
            <span className="text-xs text-slate-500">Original 9-scenario rule table</span>
          </div>
          {!photoError ? (
            <div className="rounded-md overflow-hidden border border-slate-800 bg-white p-2">
              <img
                src="/assets/aistudio/shared_image_b04cc1c1.jpg"
                alt="Chart of Accuracy 1.0 nine scenario trading rules for EOS and EOR"
                referrerPolicy="no-referrer"
                onError={() => setPhotoError(true)}
                className="w-full max-w-4xl mx-auto h-auto object-contain"
              />
            </div>
          ) : (
            <div className="rounded-md border border-slate-800 bg-[#111722] p-6 text-center text-xs text-slate-400">
              Reference image unavailable — interactive Chart of Accuracy 1.0 table above contains all 9 rules verbatim.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
