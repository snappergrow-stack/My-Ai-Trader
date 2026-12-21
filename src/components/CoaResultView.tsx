import React from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Clock,
  Layers,
  PauseCircle,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  COA2_STATE_META,
  OFFICIAL_COA_MATRIX,
  type AlignmentStatus,
  type Coa2Slope,
  type CoaAlignmentResult,
  type StrikeCoa2Reading,
  type TouchGateOverride,
} from '../lib/coaAlignmentEngine';

interface CoaResultViewProps {
  result: CoaAlignmentResult | null;
  spotPrice: number;
  eosPrice: number;
  eorPrice: number;
  touchOverride: TouchGateOverride;
  onChangeTouchOverride: (mode: TouchGateOverride) => void;
}

function SlopeIcon({ slope }: { slope: Coa2Slope }) {
  if (slope === 'UP') return <ArrowUp className="w-3.5 h-3.5 text-emerald-400" />;
  if (slope === 'DOWN') return <ArrowDown className="w-3.5 h-3.5 text-rose-400" />;
  return <ArrowRight className="w-3.5 h-3.5 text-slate-400" />;
}

function formatDelta(val: number): string {
  const sign = val > 0 ? '+' : '';
  return `${sign}${Math.round(val).toLocaleString('en-IN')}`;
}

function statusTheme(status: AlignmentStatus) {
  switch (status) {
    case 'FULL_ALIGN':
      return {
        border: 'border-emerald-500/60',
        bg: 'bg-emerald-950/25',
        badgeBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50',
        text: 'text-emerald-300',
        verdictShort: 'READY — Trade Setup Clean',
        icon: <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0" />,
      };
    case 'PARTIAL_ALIGN':
      return {
        border: 'border-amber-500/55',
        bg: 'bg-amber-950/20',
        badgeBg: 'bg-amber-500/20 text-amber-300 border-amber-500/45',
        text: 'text-amber-300',
        verdictShort: 'CAUTION — Poora Confirm Nahi',
        icon: <AlertTriangle className="w-6 h-6 text-amber-400 shrink-0" />,
      };
    case 'CONFLICT':
      return {
        border: 'border-rose-500/60',
        bg: 'bg-rose-950/25',
        badgeBg: 'bg-rose-500/20 text-rose-300 border-rose-500/50',
        text: 'text-rose-300',
        verdictShort: 'NO TRADE — Dono COA Ulte',
        icon: <XCircle className="w-6 h-6 text-rose-400 shrink-0" />,
      };
    default:
      return {
        border: 'border-slate-600/70',
        bg: 'bg-[#111722]',
        badgeBg: 'bg-slate-800 text-slate-200 border-slate-600',
        text: 'text-slate-200',
        verdictShort: 'WAIT — Abhi Trade Mat Lo',
        icon: <Clock className="w-6 h-6 text-slate-300 shrink-0" />,
      };
  }
}

export const CoaResultView: React.FC<CoaResultViewProps> = ({
  result,
  spotPrice,
  eosPrice,
  eorPrice,
  touchOverride,
  onChangeTouchOverride,
}) => {
  if (!result) {
    return (
      <div className="bg-[#111722] border border-slate-800 rounded-lg p-10 text-center text-sm text-slate-400">
        Loading NIFTY 50 option chain for 4-Layer COA 1.0 × COA 2.0 alignment...
      </div>
    );
  }

  const theme = statusTheme(result.status);
  const strikeRows: StrikeCoa2Reading[] = [
    result.layer1.atmPlus1,
    result.layer1.anchor,
    result.layer1.atmMinus1,
    result.layer1.supportBoundary,
    result.layer1.resistanceBoundary,
  ].filter((x): x is StrikeCoa2Reading => Boolean(x));

  // Deduplicate exact same strike+role only if boundary equals ATM (keep distinct roles visible)
  const gates = [
    result.layer4.timeGate,
    result.layer4.touchGate,
    result.layer4.noiseGate,
    result.layer4.persistenceGate,
  ];

  return (
    <div className="space-y-5">
      {/* TOP CLEAR VERDICT CARD: Trade lena hai ya nahi? Kab lena hai? Dono COA kya keh rahe? */}
      <section className={`rounded-xl border ${theme.border} ${theme.bg} overflow-hidden`}>
        <div className="px-4 sm:px-5 py-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            {theme.icon}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2.5 py-0.5 text-[11px] font-mono font-bold rounded border ${theme.badgeBg}`}
                >
                  {result.status}
                </span>
                <span className="text-xs font-mono text-slate-400">
                  {result.computedAtIst}
                </span>
                <span
                  className={`text-[11px] font-mono border rounded px-2 py-0.5 ${
                    (result.status === 'FULL_ALIGN' || result.status === 'PARTIAL_ALIGN') &&
                    Boolean(result.scenarioVerification?.verified)
                      ? 'text-emerald-300 border-emerald-500/50 bg-emerald-500/15'
                      : 'text-amber-300 border-amber-500/40 bg-amber-500/10'
                  }`}
                >
                  {(result.status === 'FULL_ALIGN' || result.status === 'PARTIAL_ALIGN') &&
                  Boolean(result.scenarioVerification?.verified)
                    ? result.status === 'FULL_ALIGN'
                      ? 'Auto-Execute Gate: OPEN (Full Align)'
                      : 'Auto-Execute Gate: OPEN (Soft Align)'
                    : 'Auto-Execute Gate: BLOCKED (Opposite/Wait)'}
                </span>
                {result.scenarioVerification?.windowsSummary && (
                  <span className="text-[10px] font-mono text-sky-300/90 border border-sky-500/30 bg-sky-500/10 rounded px-2 py-0.5">
                    {result.scenarioVerification.windowsSummary}
                  </span>
                )}
              </div>
              <h2 className="text-base sm:text-lg font-bold text-white mt-1.5">
                {result.headline}
              </h2>
            </div>
          </div>

          <div className="text-right font-mono tabular-nums">
            <div className="text-[11px] text-slate-400">NIFTY Spot</div>
            <div className="text-base font-bold text-white">{spotPrice.toFixed(1)}</div>
            <div className="text-[10px] text-slate-400">
              EOS {eosPrice.toFixed(1)} · EOR {eorPrice.toFixed(1)}
            </div>
          </div>
        </div>

        {/* Plain-Language 3 Answers: Trade lena hai? Kab lena hai? */}
        <div className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="bg-[#0B0F17]/80 border border-slate-800 rounded-lg p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                1. Abhi Market Me Trade Lena Hai Ya Nahi?
              </div>
              <div className={`text-sm font-bold mt-1 ${theme.text}`}>{theme.verdictShort}</div>
              <p className="text-xs text-slate-200 mt-1.5 leading-relaxed">
                {result.tradeActionHindi}
              </p>
            </div>

            <div className="bg-[#0B0F17]/80 border border-slate-800 rounded-lg p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                2. Trade Kab Lena Hai? (Entry Condition)
              </div>
              <div className="text-sm font-semibold text-white mt-1 font-mono tabular-nums">
                {result.suggestedLevelNote}
              </div>
              <p className="text-xs text-slate-200 mt-1.5 leading-relaxed">
                {result.whenToEnterHindi}
              </p>
            </div>
          </div>

          {/* 3. Dono COA Kya Keh Rahe Hain? */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="bg-[#0B0F17]/80 border border-slate-800 rounded-lg p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-sky-400">
                  COA 1.0 Kya Keh Raha Hai
                </span>
                <span className="text-xs font-mono font-bold text-white">
                  {result.officialScenario.code} · {result.officialScenario.structureBias}
                </span>
              </div>
              <p className="text-xs text-slate-200 mt-1.5 leading-relaxed">
                {result.coa1SummaryHindi}
              </p>
              <div className="text-[11px] text-slate-400 mt-1.5">
                Hint: {result.officialScenario.tradeHint}
              </div>
            </div>

            <div className="bg-[#0B0F17]/80 border border-slate-800 rounded-lg p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-400">
                  COA 2.0 Kya Keh Raha Hai
                </span>
                <span className="text-xs font-mono font-bold text-white">
                  {result.layer1.anchor.stateLabel}
                </span>
              </div>
              <p className="text-xs text-slate-200 mt-1.5 leading-relaxed">
                {result.coa2SummaryHindi}
              </p>
              <div className="text-[11px] text-slate-400 mt-1.5">
                Basis: {result.layer4.rollingWindowLabel} (Deadband ±
                {result.layer4.deadbandContracts.toLocaleString('en-IN')})
                {result.baselineTimestamp ? ` vs ${result.baselineTimestamp}` : ''}
              </div>
            </div>
          </div>

          {result.reasons.length > 0 && (
            <div className="bg-[#0B0F17]/60 border border-slate-800/80 rounded-lg px-3.5 py-2.5">
              <div className="text-[11px] font-semibold text-slate-400 mb-1">
                Key Reasons (Abhi Ye Result Kyun Hai):
              </div>
              <ul className="space-y-1 text-xs text-slate-300">
                {result.reasons.map((r, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-slate-500 mt-0.5">•</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* LAYER 4: GATEKEEPER RULES */}
      <section className="bg-[#111722] border border-slate-800/90 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <h3 className="text-xs sm:text-sm font-semibold text-white">
              Layer 4 — Gatekeeper Rules (4 Mandatory Checks)
            </h3>
          </div>

          {/* Diagnostic Touch Gate Mode Selector (hidden while Touch Gate is OFF) */}
          {result.layer4.touchGate.disabled ? (
            <span className="px-2.5 py-1 text-[10px] font-mono font-semibold rounded border border-slate-700 bg-[#0B0F17] text-slate-400">
              Touch &amp; Persistence OFF
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-1 p-0.5 bg-[#0B0F17] border border-slate-800 rounded-md">
              {(
                [
                  { id: 'AUTO', label: 'Auto Touch' },
                  { id: 'FIRST_HIT', label: '1st Hit' },
                  { id: 'RETEST_2PLUS', label: '2nd+ Retest' },
                  { id: 'DIVERSION_EOD', label: 'Div/EOD' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeTouchOverride(opt.id)}
                  className={`px-2 py-1 text-[10px] font-medium rounded cursor-pointer transition-colors ${
                    touchOverride === opt.id
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {gates.map((g) => (
            <div
              key={g.id}
              className={`rounded-lg border p-3 ${
                g.disabled
                  ? 'bg-[#0B0F17]/60 border-slate-700/70 opacity-80'
                  : g.passed
                    ? 'bg-emerald-950/15 border-emerald-500/35'
                    : 'bg-rose-950/15 border-rose-500/35'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-200">{g.label}</span>
                {g.disabled ? (
                  <PauseCircle className="w-4 h-4 text-slate-400 shrink-0" />
                ) : g.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                )}
              </div>
              <div
                className={`text-xs font-mono font-bold mt-1.5 ${
                  g.disabled
                    ? 'text-slate-400'
                    : g.passed
                      ? 'text-emerald-300'
                      : 'text-rose-300'
                }`}
              >
                {g.disabled ? 'OFF' : g.passed ? 'PASS' : 'FAIL'} · {g.valueText}
              </div>
              <p className="text-[11px] text-slate-400 mt-1 leading-snug">{g.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* LAYER 1: 3-STRIKE EXACT MAPPING */}
      <section className="bg-[#111722] border border-slate-800/90 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-sky-400" />
            <h3 className="text-xs sm:text-sm font-semibold text-white">
              Layer 1 — Strike-to-Strike Exact Mapping (ATM, Boundary &amp; ATM±1)
            </h3>
          </div>
          <span
            className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded border ${
              result.layer1.passed
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                : result.layer1.contradiction
                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
            }`}
          >
            {result.layer1.passed
              ? 'PASS'
              : result.layer1.contradiction
                ? 'CONTRADICTION'
                : 'CAPPED'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#0B0F17] text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-4 py-2 font-medium">Role</th>
                <th className="px-3 py-2 font-medium">Strike</th>
                <th className="px-3 py-2 font-medium text-right">CE Δ OI</th>
                <th className="px-3 py-2 font-medium text-right">PE Δ OI</th>
                <th className="px-3 py-2 font-medium">COA 2.0 State</th>
                <th className="px-4 py-2 font-medium">Meaning</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {strikeRows.map((row) => (
                <tr
                  key={`${row.role}-${row.strike}`}
                  className={row.role === 'ATM_ANCHOR' ? 'bg-sky-950/20' : ''}
                >
                  <td className="px-4 py-2.5 font-medium text-slate-200 whitespace-nowrap">
                    {row.roleLabel}
                  </td>
                  <td className="px-3 py-2.5 font-mono font-bold text-white whitespace-nowrap">
                    {row.strike}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 justify-end">
                      <span
                        className={
                          row.ceSlope === 'UP'
                            ? 'text-emerald-300'
                            : row.ceSlope === 'DOWN'
                              ? 'text-rose-300'
                              : 'text-slate-400'
                        }
                      >
                        {formatDelta(row.ceDelta)}
                      </span>
                      <SlopeIcon slope={row.ceSlope} />
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 justify-end">
                      <span
                        className={
                          row.peSlope === 'UP'
                            ? 'text-emerald-300'
                            : row.peSlope === 'DOWN'
                              ? 'text-rose-300'
                              : 'text-slate-400'
                        }
                      >
                        {formatDelta(row.peDelta)}
                      </span>
                      <SlopeIcon slope={row.peSlope} />
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono font-semibold text-white whitespace-nowrap">
                    {row.stateLabel}
                  </td>
                  <td className="px-4 py-2.5 text-slate-400">{row.meaning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-2.5 bg-[#0B0F17]/60 border-t border-slate-800/80 text-[11px] text-slate-300 space-y-1">
          {result.layer1.notes.map((n, idx) => (
            <div key={idx}>• {n}</div>
          ))}
        </div>
      </section>

      {/* LAYER 2: GAME OF PERCENTAGE × COA 2.0 */}
      <section className="bg-[#111722] border border-slate-800/90 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs sm:text-sm font-semibold text-white">
            Layer 2 — Game of Percentage (WTB / WTT % Speed) × COA 2.0
          </h3>
          <span
            className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded border ${
              result.layer2.overallVerdict === 'MATCH'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                : result.layer2.overallVerdict === 'MISMATCH'
                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                  : 'bg-slate-800 text-slate-300 border-slate-600'
            }`}
          >
            {result.layer2.overallVerdict}
          </span>
        </div>

        <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {result.layer2.items.map((item) => {
            const vClass =
              item.verdict === 'MATCH'
                ? 'border-emerald-500/40 bg-emerald-950/15'
                : item.verdict === 'MISMATCH'
                  ? 'border-rose-500/40 bg-rose-950/15'
                  : 'border-slate-800 bg-[#0B0F17]/70';
            return (
              <div key={item.side} className={`rounded-lg border p-3.5 ${vClass} space-y-1.5`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">
                    {item.side}: {item.strike}{' '}
                    {item.officialState !== 'Strong'
                      ? `${item.officialState} → ${item.targetStrike ?? ''}`
                      : 'Strong'}
                  </span>
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200">
                    {item.verdict}
                  </span>
                </div>
                <div className="text-xs font-mono text-amber-300">
                  {item.officialState === 'Strong'
                    ? 'Yellow box inactive (Strong)'
                    : `${item.prevPct !== null ? `${item.prevPct.toFixed(1)}% → ` : ''}${item.livePct.toFixed(1)}% (${item.velocity}${item.pctDelta !== null ? ` ${item.pctDelta >= 0 ? '+' : ''}${item.pctDelta.toFixed(1)}%` : ''})`}
                </div>
                <div className="text-[11px] text-slate-300">
                  <strong>Force:</strong> {item.trueForce}
                </div>
                <div className="text-[11px] text-slate-400">
                  <strong>Strict Match:</strong> {item.expectedCoa2} · <strong>Live:</strong>{' '}
                  <span className="text-white font-mono">{item.actualCoa2}</span>
                </div>
                <p className="text-[11px] text-slate-400">{item.reason}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* LAYER 3: EXACT 9×9 ALIGNMENT MATRIX */}
      <section className="bg-[#111722] border border-slate-800/90 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs sm:text-sm font-semibold text-white">
              Layer 3 — Official 9 × 9 Alignment Matrix (Active: {result.officialScenario.code})
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Official LTP Calculator convention: WTT = Higher Strike (Bullish), WTB = Lower Strike (Bearish).
            </p>
          </div>
          <span
            className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded border ${
              result.layer3.verdict === 'STRICT'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                : result.layer3.verdict === 'CONFLICT'
                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
            }`}
          >
            {result.layer3.verdict}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[11px] text-left">
            <thead className="bg-[#0B0F17] text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-3 py-2 font-medium">Scenario</th>
                <th className="px-3 py-2 font-medium">Support + Res</th>
                <th className="px-3 py-2 font-medium">Structure Bias</th>
                <th className="px-3 py-2 font-medium">Strict COA 2.0</th>
                <th className="px-3 py-2 font-medium">Soft Align</th>
                <th className="px-3 py-2 font-medium">Direct Conflict</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {OFFICIAL_COA_MATRIX.map((row) => {
                const isActive = row.number === result.officialScenario.number;
                return (
                  <tr
                    key={row.code}
                    className={
                      isActive
                        ? 'bg-emerald-950/30 text-white font-semibold'
                        : 'text-slate-300 hover:bg-slate-800/30'
                    }
                  >
                    <td className="px-3 py-2 font-mono whitespace-nowrap">
                      {isActive && <span className="text-emerald-400 mr-1">▸</span>}
                      {row.code}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      S {row.supportState} + R {row.resistanceState}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">{row.structureBias}</td>
                    <td className="px-3 py-2 font-mono text-emerald-300 whitespace-nowrap">
                      {row.disabled
                        ? 'Alignment OFF'
                        : row.strictMatch.map((c) => COA2_STATE_META[c].shortLabel).join(', ')}
                    </td>
                    <td className="px-3 py-2 font-mono text-amber-300 whitespace-nowrap">
                      {row.disabled
                        ? 'Wait 1.2–1.7'
                        : row.softMatch.map((c) => COA2_STATE_META[c].shortLabel).join(', ')}
                    </td>
                    <td className="px-3 py-2 font-mono text-rose-300 whitespace-nowrap">
                      {row.disabled
                        ? 'All unreliable'
                        : row.directConflict.map((c) => COA2_STATE_META[c].shortLabel).join(', ')}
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
