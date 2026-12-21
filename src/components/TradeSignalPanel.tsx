import React, { useEffect, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BellRing,
  BookmarkPlus,
  ShieldAlert,
  TrendingDown,
  X,
} from 'lucide-react';
import {
  INDEX_CONFIG,
  type LtpAnalysisResult,
  type SellTradeRecommendation,
  type TradeRecommendation,
} from '../lib/ltpEngine';
import { type CustomLtpWatch } from '../lib/tradeAlerts';

interface TradeSignalPanelProps {
  analysis: LtpAnalysisResult;
  lotSize?: number;
  onLogTrade: (rec: TradeRecommendation) => void;
  onLogSellTrade: (rec: SellTradeRecommendation) => void;
  loggingKey?: string | null;
  customLtpWatch: CustomLtpWatch | null;
  onSetCustomLtpWatch: (watch: CustomLtpWatch | null) => void;
}

type TradeMode = 'both' | 'buy' | 'sell';

function formatNum(n: number): string {
  return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export const TradeSignalPanel: React.FC<TradeSignalPanelProps> = ({
  analysis,
  lotSize: liveLotSize,
  onLogTrade,
  onLogSellTrade,
  loggingKey,
  customLtpWatch,
  onSetCustomLtpWatch,
}) => {
  const [mode, setMode] = useState<TradeMode>('both');
  const [watchStrike, setWatchStrike] = useState<number>(analysis.atmStrike);
  const [watchSide, setWatchSide] = useState<'CE' | 'PE'>('CE');
  const [watchCondition, setWatchCondition] = useState<'lte' | 'gte'>('lte');
  const [watchPriceInput, setWatchPriceInput] = useState<string>('');

  const {
    scenario,
    recommendations,
    sellRecommendations,
    spotPrice,
    eosPrice,
    eorPrice,
    using924Anchor,
    symbol,
    marketDirection,
    directionDetail,
  } = analysis;
  const lotSize = liveLotSize ?? analysis.lotSize ?? INDEX_CONFIG[symbol].lotSize;

  useEffect(() => {
    const primaryRec = recommendations[0];
    if (primaryRec) {
      setWatchStrike(primaryRec.recommendedStrike);
      setWatchSide(primaryRec.side);
    } else {
      setWatchStrike(analysis.atmStrike);
    }
  }, [symbol, analysis.atmStrike, recommendations.length]);

  const strikeOptions = analysis.enrichedStrikes.map((s) => s.strike);
  const selectedRow = analysis.enrichedStrikes.find((s) => s.strike === watchStrike);
  const currentWatchLiveLtp = selectedRow
    ? watchSide === 'CE'
      ? selectedRow.ceLtp
      : selectedRow.peLtp
    : 0;

  const handleApplyCustomWatch = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(watchPriceInput);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    onSetCustomLtpWatch({
      symbol,
      strike: watchStrike,
      side: watchSide,
      condition: watchCondition,
      targetLtp: Math.round(parsed * 100) / 100,
    });
  };

  const hasAny = recommendations.length > 0 || sellRecommendations.length > 0;
  const showBuy = mode === 'both' || mode === 'buy';
  const showSell = mode === 'both' || mode === 'sell';

  return (
    <div className="bg-[#111722] border border-slate-800/90 rounded-lg flex flex-col justify-between h-full">
      <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">Where to Buy &amp; Sell</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            <span
              className={
                marketDirection === 'Bullish'
                  ? 'text-emerald-400 font-medium'
                  : marketDirection === 'Bearish'
                    ? 'text-rose-400 font-medium'
                    : marketDirection === 'Conflicted'
                      ? 'text-amber-400 font-medium'
                      : 'text-slate-200 font-medium'
              }
            >
              {marketDirection}
            </span>
            <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
            <span>Scenario {scenario.number}</span>
            <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Lot {lotSize}</span>
            <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
            <span className={using924Anchor ? 'text-amber-300 font-medium' : 'text-slate-400'}>
              {using924Anchor ? '9:25 EOS/EOR' : 'Live EOS/EOR'}
            </span>
          </p>
        </div>

        {/* Buy / Sell / Both Switcher */}
        <div className="flex items-center gap-1 p-0.5 bg-[#0B0F17] border border-slate-800 rounded-md shrink-0">
          {(
            [
              { id: 'both', label: 'Buy + Sell' },
              { id: 'buy', label: 'Buy' },
              { id: 'sell', label: 'Sell (Max Pts)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                mode === tab.id ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <p className="text-slate-300 leading-relaxed flex-1">{directionDetail}</p>
          <div className="font-mono text-[11px] tabular-nums text-slate-400 shrink-0">
            Spot {formatNum(spotPrice)} · EOS {eosPrice.toFixed(1)} / EOR {eorPrice.toFixed(1)}
          </div>
        </div>

        {!hasAny ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-4 bg-rose-950/20 border border-rose-900/50 rounded-md">
            <ShieldAlert className="w-6 h-6 text-rose-400 mb-2" />
            <div className="text-sm font-semibold text-rose-300">
              No Buy or Sell Trade — Scenario {scenario.number}
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-md">
              Both Support and Resistance are shifting in opposing directions (Red on both ends). Stay out until one
              side turns Strong or both align.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {/* OPTION BUYING SIGNALS */}
            {showBuy && recommendations.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-slate-400">Option Buying Setup</div>
                <div
                  className={`grid gap-2.5 ${
                    recommendations.length === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                  }`}
                >
                  {recommendations.map((rec) => {
                    const isCe = rec.side === 'CE';
                    const entryTrigger = rec.eodSpot ?? rec.entrySpot;
                    const keyId = `BUY_${rec.side}`;
                    return (
                      <div
                        key={`buy-${rec.side}-${rec.entryZoneLabel}`}
                        className="bg-[#0D131D] border border-slate-800 rounded-md p-3 flex flex-col justify-between gap-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1">
                              {isCe ? (
                                <ArrowUpRight className="w-4 h-4 text-emerald-400 shrink-0" />
                              ) : (
                                <ArrowDownRight className="w-4 h-4 text-rose-400 shrink-0" />
                              )}
                              <span
                                className={`text-xs font-bold ${
                                  isCe ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                Buy {symbol} {rec.recommendedStrike} {rec.side}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              @ {rec.entryZoneLabel} ·{' '}
                              <span
                                className={
                                  rec.proximity === 'AT_ZONE'
                                    ? 'text-emerald-400 font-semibold'
                                    : rec.proximity === 'APPROACHING'
                                      ? 'text-amber-300'
                                      : 'text-slate-400'
                                }
                              >
                                {rec.proximity === 'AT_ZONE'
                                  ? 'At Zone'
                                  : `${rec.distancePts.toFixed(1)} pts away`}
                              </span>
                            </div>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0">
                            <div className="text-xs font-semibold text-white">₹{rec.optionLtp.toFixed(2)}</div>
                            <div
                              className={`text-[10px] ${
                                rec.optionChgLtp >= 0 ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {rec.optionChgLtp >= 0 ? '+' : ''}
                              {rec.optionChgLtp.toFixed(2)}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-800/80 font-mono tabular-nums text-[11px]">
                          <div>
                            <div className="text-[10px] font-sans text-slate-500">Entry Spot</div>
                            <div className="font-semibold text-emerald-300">{entryTrigger.toFixed(1)}</div>
                          </div>
                          <div>
                            <div className="text-[10px] font-sans text-slate-500">Target</div>
                            <div className="font-semibold text-slate-100">{rec.targetSpot.toFixed(1)}</div>
                          </div>
                          <div>
                            <div className="text-[10px] font-sans text-slate-500">Stop Loss</div>
                            <div className="font-semibold text-rose-300">{rec.stopLossSpot.toFixed(1)}</div>
                          </div>
                        </div>

                        <div>
                          <button
                            type="button"
                            onClick={() => onLogTrade(rec)}
                            disabled={loggingKey === keyId}
                            className={`w-full py-1.5 px-2.5 rounded text-[11px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                              isCe
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                : 'bg-rose-600 hover:bg-rose-500 text-white'
                            } disabled:opacity-50`}
                          >
                            <BookmarkPlus className="w-3.5 h-3.5" />
                            {loggingKey === keyId
                              ? 'Saving...'
                              : `Save Buy ${rec.recommendedStrike} ${rec.side}`}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* OPTION SELLING SIGNALS (MAXIMUM POINTS CAPTURE) */}
            {showSell && sellRecommendations.length > 0 && (
              <div className="space-y-2 pt-1 border-t border-slate-800/80">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-amber-300">
                    Option Selling Setup (Maximum Points Capture)
                  </span>
                  <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                    Directional + Theta Decay
                  </span>
                </div>

                <div
                  className={`grid gap-2.5 ${
                    sellRecommendations.length === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                  }`}
                >
                  {sellRecommendations.map((sell) => {
                    const entryTrigger = sell.eodSpot ?? sell.entrySpot;
                    const keyId = `SELL_${sell.side}`;
                    return (
                      <div
                        key={`sell-${sell.side}-${sell.entryZoneLabel}`}
                        className="bg-[#121622] border border-amber-500/35 rounded-md p-3 flex flex-col justify-between gap-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1">
                              <TrendingDown className="w-4 h-4 text-amber-400 shrink-0" />
                              <span className="text-xs font-bold text-amber-300">
                                Sell {symbol} {sell.sellStrike} {sell.side}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              {sell.strategyLabel}
                            </div>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0">
                            <div className="text-xs font-semibold text-emerald-300">
                              +{sell.estimatedCapturePts.toFixed(1)} pts
                            </div>
                            <div className="text-[10px] text-slate-400">
                              ₹{sell.estimatedProfitPerLot.toLocaleString('en-IN')}/lot
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-800/80 font-mono tabular-nums text-[11px]">
                          <div>
                            <div className="text-[10px] font-sans text-slate-500">Sell @ LTP</div>
                            <div className="font-semibold text-amber-200">
                              ₹{sell.sellPremiumLtp.toFixed(1)}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Spot {entryTrigger.toFixed(1)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] font-sans text-slate-500">Target LTP</div>
                            <div className="font-semibold text-emerald-300">
                              ₹{sell.estimatedTargetLtp.toFixed(1)}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Spot {sell.targetSpot.toFixed(1)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] font-sans text-slate-500">Spot SL</div>
                            <div className="font-semibold text-rose-300">
                              {sell.stopLossSpot.toFixed(1)}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {sell.distancePts.toFixed(0)} pts away
                            </div>
                          </div>
                        </div>

                        <div>
                          <button
                            type="button"
                            onClick={() => onLogSellTrade(sell)}
                            disabled={loggingKey === keyId}
                            className="w-full py-1.5 px-2.5 rounded text-[11px] font-medium inline-flex items-center justify-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-slate-950 font-semibold transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5" />
                            {loggingKey === keyId
                              ? 'Saving...'
                              : `Save Sell ${sell.sellStrike} ${sell.side}`}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Custom Exact Option LTP Price Watch (Inline hairline footer, zero card nesting) */}
        <div className="pt-3 border-t border-slate-800/80 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
              <BellRing className="w-3.5 h-3.5 text-emerald-400" />
              Exact LTP Price Alert
            </span>
            {customLtpWatch && customLtpWatch.symbol === symbol ? (
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-emerald-300">
                Watching {customLtpWatch.strike} {customLtpWatch.side}{' '}
                {customLtpWatch.condition === 'lte' ? '<=' : '>='} ₹{customLtpWatch.targetLtp.toFixed(1)}
                <button
                  type="button"
                  onClick={() => onSetCustomLtpWatch(null)}
                  className="text-slate-400 hover:text-rose-400 cursor-pointer"
                  title="Clear custom LTP alert"
                  aria-label="Clear custom LTP alert"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ) : (
              <span className="text-slate-500">Auto-alerts active on EOS/EOR/EOD zones</span>
            )}
          </div>

          <form onSubmit={handleApplyCustomWatch} className="flex flex-wrap items-center gap-1.5">
            <select
              value={watchStrike}
              onChange={(e) => setWatchStrike(Number(e.target.value))}
              aria-label="Alert strike"
              className="bg-[#0B0F17] border border-slate-800 rounded px-2 py-1 text-[11px] font-mono text-slate-200 focus:outline-none focus:border-emerald-500"
            >
              {strikeOptions.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              value={watchSide}
              onChange={(e) => setWatchSide(e.target.value === 'PE' ? 'PE' : 'CE')}
              aria-label="Alert side"
              className="bg-[#0B0F17] border border-slate-800 rounded px-2 py-1 text-[11px] font-mono text-slate-200 focus:outline-none focus:border-emerald-500"
            >
              <option value="CE">CE</option>
              <option value="PE">PE</option>
            </select>

            <select
              value={watchCondition}
              onChange={(e) => setWatchCondition(e.target.value === 'gte' ? 'gte' : 'lte')}
              aria-label="Alert condition"
              className="bg-[#0B0F17] border border-slate-800 rounded px-2 py-1 text-[11px] font-mono text-slate-200 focus:outline-none focus:border-emerald-500"
            >
              <option value="lte">LTP &lt;=</option>
              <option value="gte">LTP &gt;=</option>
            </select>

            <input
              type="number"
              step="0.05"
              min="0.05"
              value={watchPriceInput}
              onChange={(e) => setWatchPriceInput(e.target.value)}
              placeholder={currentWatchLiveLtp > 0 ? `Now ₹${currentWatchLiveLtp.toFixed(1)}` : 'Target ₹'}
              aria-label="Target option LTP price"
              className="w-24 bg-[#0B0F17] border border-slate-800 rounded px-2 py-1 text-[11px] font-mono tabular-nums text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />

            <button
              type="submit"
              className="px-2.5 py-1 text-[11px] font-medium bg-[#182234] hover:bg-slate-700 text-slate-100 border border-slate-700 rounded transition-colors whitespace-nowrap cursor-pointer"
            >
              Set Alert
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
