import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { LtpAnalysisResult, StrikeEnriched } from '../lib/ltpEngine';

interface OptionChainTableProps {
  analysis: LtpAnalysisResult;
  expiryDate: string;
  isHistoricalReplay?: boolean;
}

function fmtInt(n: number): string {
  if (Math.abs(n) >= 100000) {
    return `${(n / 100000).toFixed(2)}L`;
  }
  if (Math.abs(n) >= 1000) {
    return `${(n / 1000).toFixed(1)}K`;
  }
  return n.toLocaleString('en-IN');
}

function cellHighlight(pct: number, side: 'CE' | 'PE'): string {
  if (pct >= 99.5) {
    return side === 'CE'
      ? 'bg-rose-500/25 text-rose-100 ring-1 ring-inset ring-rose-400/60 font-semibold'
      : 'bg-emerald-500/25 text-emerald-100 ring-1 ring-inset ring-emerald-400/60 font-semibold';
  }
  if (pct >= 75) {
    // Classic LTP Calculator Yellow Box for >= 75% WTT/WTB contender
    return 'bg-amber-400/25 text-amber-200 ring-1 ring-inset ring-amber-400/70 font-semibold';
  }
  return '';
}

export const OptionChainTable: React.FC<OptionChainTableProps> = ({
  analysis,
  expiryDate,
  isHistoricalReplay = false,
}) => {
  const [expandedStrike, setExpandedStrike] = useState<number | null>(null);
  const { enrichedStrikes, spotPrice, imaginaryLineLower, imaginaryLineUpper, eosPrice, eorPrice } = analysis;

  return (
    <div className="bg-[#111722] border border-slate-800/90 rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">
            {isHistoricalReplay ? 'Historical Option Chain Replay' : 'Live NSE Option Chain'}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Expiry {expiryDate}
            <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Imaginary Line {imaginaryLineLower} – {imaginaryLineUpper}
            </span>
            <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
            <span>Click any strike for OI &amp; LTP buildup</span>
          </p>
        </div>

        <div className="flex items-center gap-4 text-[11px] text-slate-400 whitespace-nowrap">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-rose-500/40 border border-rose-400/70" />
            100% Resistance
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500/40 border border-emerald-400/70" />
            100% Support
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-amber-400/35 border border-amber-400/80" />
            &ge;75% WTT/WTB Box
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs font-mono tabular-nums">
          <thead>
            <tr className="bg-[#0D131D] border-b border-slate-800 text-[11px] font-sans">
              <th colSpan={6} className="py-2 px-3 text-center font-semibold text-rose-300 border-r border-slate-800">
                CALLS (Resistance Side)
              </th>
              <th className="py-2 px-2 text-center font-semibold text-slate-200 border-r border-slate-800">
                STRIKE
              </th>
              <th colSpan={6} className="py-2 px-3 text-center font-semibold text-emerald-300">
                PUTS (Support Side)
              </th>
            </tr>
            <tr className="bg-[#0F1520] border-b border-slate-800 text-[11px] font-sans text-slate-400">
              <th className="py-2 px-2 text-right font-medium">EOR / Div</th>
              <th className="py-2 px-2 text-right font-medium">OI</th>
              <th className="py-2 px-2 text-right font-medium">Chg OI</th>
              <th className="py-2 px-2 text-right font-medium">Volume</th>
              <th className="py-2 px-2 text-right font-medium">IV</th>
              <th className="py-2 px-2 text-right font-medium border-r border-slate-800">LTP (Δ)</th>
              <th className="py-2 px-3 text-center font-medium border-r border-slate-800">Price</th>
              <th className="py-2 px-2 text-right font-medium">LTP (Δ)</th>
              <th className="py-2 px-2 text-right font-medium">IV</th>
              <th className="py-2 px-2 text-right font-medium">Volume</th>
              <th className="py-2 px-2 text-right font-medium">Chg OI</th>
              <th className="py-2 px-2 text-right font-medium">OI</th>
              <th className="py-2 px-2 text-right font-medium">EOS / Div</th>
            </tr>
          </thead>
          <tbody>
            {enrichedStrikes.map((row: StrikeEnriched, idx: number) => {
              const isItmCall = row.strike < spotPrice;
              const isItmPut = row.strike > spotPrice;
              const isExpanded = expandedStrike === row.strike;
              const nextStrike = enrichedStrikes[idx + 1]?.strike;
              const showImaginaryLineAfter =
                row.strike <= spotPrice && nextStrike !== undefined && nextStrike > spotPrice;

              return (
                <React.Fragment key={row.strike}>
                  <tr
                    onClick={() => setExpandedStrike(isExpanded ? null : row.strike)}
                    className={`border-b border-slate-800/50 cursor-pointer transition-colors hover:bg-slate-800/40 ${
                      row.isAtm ? 'bg-slate-800/30' : ''
                    }`}
                  >
                    {/* CALLS */}
                    <td
                      className={`py-2 px-2 text-right ${
                        isItmCall ? 'bg-[#151D2B]/70' : ''
                      } ${row.isResistance ? 'text-rose-300 font-semibold' : 'text-slate-400'}`}
                    >
                      {row.ceDiversion.toFixed(1)}
                    </td>
                    <td
                      className={`py-2 px-2 text-right ${
                        isItmCall ? 'bg-[#151D2B]/70' : ''
                      } ${cellHighlight(row.ceOiPct, 'CE')}`}
                    >
                      <div>{fmtInt(row.ceOi)}</div>
                      {row.ceOiPct >= 75 && (
                        <div className="text-[10px] opacity-80">{row.ceOiPct.toFixed(0)}%</div>
                      )}
                    </td>
                    <td
                      className={`py-2 px-2 text-right ${isItmCall ? 'bg-[#151D2B]/70' : ''} ${
                        row.ceChgOi > 0
                          ? 'text-emerald-400'
                          : row.ceChgOi < 0
                            ? 'text-rose-400'
                            : 'text-slate-500'
                      }`}
                    >
                      {row.ceChgOi > 0 ? '+' : ''}
                      {fmtInt(row.ceChgOi)}
                    </td>
                    <td
                      className={`py-2 px-2 text-right ${
                        isItmCall ? 'bg-[#151D2B]/70' : ''
                      } ${cellHighlight(row.ceVolPct, 'CE')}`}
                    >
                      <div>{fmtInt(row.ceVol)}</div>
                      {row.ceVolPct >= 75 && (
                        <div className="text-[10px] opacity-80">{row.ceVolPct.toFixed(0)}%</div>
                      )}
                    </td>
                    <td className={`py-2 px-2 text-right text-slate-400 ${isItmCall ? 'bg-[#151D2B]/70' : ''}`}>
                      {row.ceIv.toFixed(1)}
                    </td>
                    <td
                      className={`py-2 px-2 text-right border-r border-slate-800 ${
                        isItmCall ? 'bg-[#151D2B]/70' : ''
                      }`}
                    >
                      <div className="text-slate-100 font-medium">{row.ceLtp.toFixed(2)}</div>
                      <div
                        className={`text-[10px] ${
                          row.ceChgLtp >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {row.ceChgLtp >= 0 ? '+' : ''}
                        {row.ceChgLtp.toFixed(2)}
                      </div>
                    </td>

                    {/* STRIKE CENTER */}
                    <td className="py-2 px-2.5 text-center border-r border-slate-800 bg-[#0D131D]">
                      <div className="inline-flex items-center justify-center gap-1">
                        {isExpanded ? (
                          <ChevronDown className="w-3 h-3 text-slate-400" />
                        ) : (
                          <ChevronRight className="w-3 h-3 text-slate-600" />
                        )}
                        <span
                          className={`font-semibold ${
                            row.isAtm ? 'text-amber-300' : 'text-white'
                          }`}
                        >
                          {row.strike}
                        </span>
                      </div>
                      {(row.isSupport || row.isResistance || row.is924Support || row.is924Resistance) && (
                        <div className="text-[9px] font-sans font-semibold mt-0.5 tracking-tight space-x-1">
                          {row.isResistance && <span className="text-rose-400">RES</span>}
                          {row.isSupport && <span className="text-emerald-400">SUP</span>}
                          {row.is924Resistance && <span className="text-amber-300">9:27R</span>}
                          {row.is924Support && <span className="text-sky-300">9:27S</span>}
                        </div>
                      )}
                    </td>

                    {/* PUTS */}
                    <td className={`py-2 px-2 text-right ${isItmPut ? 'bg-[#151D2B]/70' : ''}`}>
                      <div className="text-slate-100 font-medium">{row.peLtp.toFixed(2)}</div>
                      <div
                        className={`text-[10px] ${
                          row.peChgLtp >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {row.peChgLtp >= 0 ? '+' : ''}
                        {row.peChgLtp.toFixed(2)}
                      </div>
                    </td>
                    <td className={`py-2 px-2 text-right text-slate-400 ${isItmPut ? 'bg-[#151D2B]/70' : ''}`}>
                      {row.peIv.toFixed(1)}
                    </td>
                    <td
                      className={`py-2 px-2 text-right ${
                        isItmPut ? 'bg-[#151D2B]/70' : ''
                      } ${cellHighlight(row.peVolPct, 'PE')}`}
                    >
                      <div>{fmtInt(row.peVol)}</div>
                      {row.peVolPct >= 75 && (
                        <div className="text-[10px] opacity-80">{row.peVolPct.toFixed(0)}%</div>
                      )}
                    </td>
                    <td
                      className={`py-2 px-2 text-right ${isItmPut ? 'bg-[#151D2B]/70' : ''} ${
                        row.peChgOi > 0
                          ? 'text-emerald-400'
                          : row.peChgOi < 0
                            ? 'text-rose-400'
                            : 'text-slate-500'
                      }`}
                    >
                      {row.peChgOi > 0 ? '+' : ''}
                      {fmtInt(row.peChgOi)}
                    </td>
                    <td
                      className={`py-2 px-2 text-right ${
                        isItmPut ? 'bg-[#151D2B]/70' : ''
                      } ${cellHighlight(row.peOiPct, 'PE')}`}
                    >
                      <div>{fmtInt(row.peOi)}</div>
                      {row.peOiPct >= 75 && (
                        <div className="text-[10px] opacity-80">{row.peOiPct.toFixed(0)}%</div>
                      )}
                    </td>
                    <td
                      className={`py-2 px-2 text-right ${
                        isItmPut ? 'bg-[#151D2B]/70' : ''
                      } ${row.isSupport ? 'text-emerald-300 font-semibold' : 'text-slate-400'}`}
                    >
                      {row.peDiversion.toFixed(1)}
                    </td>
                  </tr>

                  {/* Expanded Strike Detail Row */}
                  {isExpanded && (
                    <tr className="bg-[#0B1019] border-b border-slate-800">
                      <td colSpan={13} className="px-4 py-3 font-sans">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                          <div>
                            <div className="text-slate-400 font-medium mb-1">
                              Call ({row.strike} CE) OI &amp; LTP Analysis
                            </div>
                            <div className="text-slate-200">
                              Buildup: <span className="font-semibold text-rose-300">{row.ceBuildup}</span>
                            </div>
                            <div className="text-slate-400 font-mono mt-0.5">
                              Bearish Diversion (EOR): {row.ceDiversion.toFixed(2)} · OI {row.ceOiPct.toFixed(1)}% · Vol {row.ceVolPct.toFixed(1)}%
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-400 font-medium mb-1">
                              Put ({row.strike} PE) OI &amp; LTP Analysis
                            </div>
                            <div className="text-slate-200">
                              Buildup: <span className="font-semibold text-emerald-300">{row.peBuildup}</span>
                            </div>
                            <div className="text-slate-400 font-mono mt-0.5">
                              Bullish Diversion (EOS): {row.peDiversion.toFixed(2)} · OI {row.peOiPct.toFixed(1)}% · Vol {row.peVolPct.toFixed(1)}%
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-400 font-medium mb-1">Active Range Reference</div>
                            <div className="text-slate-300 font-mono">
                              Support EOS {eosPrice.toFixed(2)} · Resistance EOR {eorPrice.toFixed(2)}
                            </div>
                            <div className="text-slate-400 mt-0.5">
                              Straddle Sum: ₹{(row.ceLtp + row.peLtp).toFixed(2)}
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}

                  {/* Imaginary Line (Spot Price Separator) */}
                  {showImaginaryLineAfter && (
                    <tr className="bg-amber-500/10 border-y border-amber-400/70">
                      <td colSpan={13} className="py-1.5 px-4 text-center font-sans text-xs">
                        <span className="text-amber-300 font-semibold">Imaginary Line</span>
                        <span className="mx-2 text-amber-500/70" aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-white tabular-nums">
                          Spot {spotPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                        <span className="mx-2 text-amber-500/70" aria-hidden="true">·</span>
                        <span className="text-amber-200/80">
                          Above = ITM Calls / OTM Puts · Below = OTM Calls / ITM Puts
                        </span>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
