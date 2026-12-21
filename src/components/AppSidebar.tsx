import React from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  Brain,
  ClipboardList,
  Crosshair,
  Database,
  GitCompareArrows,
  Newspaper,
  Server,
  ShieldCheck,
  Table2,
  TrendingDown,
  Wallet,
  X,
} from 'lucide-react';
import {
  INDEX_CONFIG,
  type IndexSymbol,
  type LtpAnalysisResult,
} from '../lib/ltpEngine';

export type SidebarNavTab =
  | 'live'
  | 'option-chain'
  | 'eor-eos'
  | 'coa-result'
  | 'final'
  | 'paper'
  | 'ai-brain'
  | 'news'
  | 'rules'
  | 'history'
  | 'journal'
  | 'server';

interface AppSidebarProps {
  activeTab: SidebarNavTab;
  onSelectTab: (tab: SidebarNavTab) => void;
  symbol: IndexSymbol;
  onSelectSymbol: (sym: IndexSymbol) => void;
  analysis: LtpAnalysisResult | null;
  spotChange?: number;
  snapshotsCount: number;
  tradePlansCount: number;
  paperOpenCount: number;
  pendingLimitCount: number;
  recoveredOrdersCount: number;
  aiReviewing: boolean;
  coaResultStatus?: 'FULL_ALIGN' | 'PARTIAL_ALIGN' | 'CONFLICT' | 'UNDEFINED_WAIT';
  officialScenarioNumber?: number;
  newsBias?: 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'VOLATILE_RISK';
  bridgeConnected?: boolean;
  themeMode?: 'night' | 'day';
  onToggleTheme?: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  activeTab,
  onSelectTab,
  symbol,
  onSelectSymbol,
  analysis,
  spotChange,
  snapshotsCount,
  tradePlansCount,
  paperOpenCount,
  pendingLimitCount,
  coaResultStatus,
  officialScenarioNumber,
  newsBias,
  bridgeConnected = false,
  mobileOpen,
  onCloseMobile,
}) => {
  const navItems: {
    id: SidebarNavTab;
    label: string;
    icon: React.ReactNode;
    meta?: string;
  }[] = [
    {
      id: 'live',
      label: 'Live Desk',
      icon: <Activity className="w-4 h-4" />,
      meta:
        officialScenarioNumber !== undefined
          ? `S${officialScenarioNumber}`
          : analysis
            ? `S${analysis.scenario.number}`
            : undefined,
    },
    {
      id: 'option-chain',
      label: 'Live Option Chain',
      icon: <Table2 className="w-4 h-4" />,
      meta: 'Live+Back',
    },
    {
      id: 'eor-eos',
      label: 'EOR / EOS',
      icon: <Crosshair className="w-4 h-4" />,
      meta:
        analysis?.offsetPts927 !== null && analysis?.offsetPts927 !== undefined
          ? `${analysis.offsetPts927 >= 0 ? '+' : ''}${analysis.offsetPts927.toFixed(1)}`
          : 'ESR',
    },
    {
      id: 'coa-result',
      label: 'COA Result',
      icon: <GitCompareArrows className="w-4 h-4" />,
      meta:
        coaResultStatus === 'FULL_ALIGN'
          ? 'ALIGN'
          : coaResultStatus === 'CONFLICT'
            ? 'CONFL'
            : coaResultStatus === 'PARTIAL_ALIGN'
              ? 'PART'
              : 'WAIT',
    },
    {
      id: 'final',
      label: 'Final Trade Desk',
      icon: <ShieldCheck className="w-4 h-4" />,
      meta: analysis?.using924Anchor ? '9:25' : '15m',
    },
    {
      id: 'paper',
      label: 'Paper Trading Desk',
      icon: <Wallet className="w-4 h-4" />,
      meta: paperOpenCount > 0 ? `${paperOpenCount} Open` : 'LIMIT',
    },
    {
      id: 'ai-brain',
      label: 'AI Trade Brain',
      icon: <Brain className="w-4 h-4" />,
      meta: pendingLimitCount > 0 ? `${pendingLimitCount} Pend` : 'AUTO',
    },
    {
      id: 'news',
      label: 'News Result',
      icon: <Newspaper className="w-4 h-4" />,
      meta:
        newsBias === 'BULLISH'
          ? 'BULL'
          : newsBias === 'BEARISH'
            ? 'BEAR'
            : newsBias === 'VOLATILE_RISK'
              ? 'RISK'
              : 'LIVE',
    },
    {
      id: 'history',
      label: 'Sheets DB',
      icon: <Database className="w-4 h-4" />,
      meta: snapshotsCount > 0 ? String(snapshotsCount) : 'G-Sheet',
    },
    {
      id: 'journal',
      label: 'Trade Journal',
      icon: <BookOpen className="w-4 h-4" />,
      meta: tradePlansCount > 0 ? String(tradePlansCount) : undefined,
    },
    {
      id: 'server',
      label: 'Cloud Server',
      icon: <Server className="w-4 h-4" />,
      meta: bridgeConnected ? '24/7' : 'LIVE',
    },
  ];

  const handleNavClick = (id: SidebarNavTab) => {
    onSelectTab(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full w-full overflow-x-hidden bg-[#0E141F] border-r border-slate-800/90 text-slate-200">
      {/* Brand Row */}
      <div className="h-14 px-4 border-b border-slate-800/90 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => handleNavClick('live')}
          className="text-base font-bold tracking-tight text-white whitespace-nowrap cursor-pointer"
        >
          My AI TRADER
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1 text-slate-400 hover:text-white cursor-pointer"
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Lists */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-800/80">
        {/* Section 1: Workspace Navigation List */}
        <div className="p-3 space-y-1">
          <div className="px-2 pb-1 text-[11px] font-semibold text-slate-500">Workspace</div>
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-emerald-600/15 text-emerald-300 border border-emerald-500/35'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white border border-transparent'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 whitespace-nowrap">
                  <span className={isActive ? 'text-emerald-400' : 'text-slate-400'}>
                    {item.icon}
                  </span>
                  {item.label}
                </span>
                {item.meta && (
                  <span
                    className={`text-[10px] font-mono tabular-nums ${
                      item.meta === 'AUTO' || item.meta === 'ALIGN'
                        ? 'text-emerald-400 font-semibold'
                        : item.meta === 'CONFL'
                          ? 'text-rose-400 font-semibold'
                          : item.meta.includes('Pend') || item.meta === 'PART'
                            ? 'text-amber-300 font-semibold'
                            : 'text-slate-500'
                    }`}
                  >
                    {item.meta}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Section 2: NSE Index (NIFTY 50 Only) */}
        <div className="p-3 space-y-1">
          <div className="px-2 pb-1 text-[11px] font-semibold text-slate-500">Index</div>
          {(['NIFTY'] as IndexSymbol[]).map((sym) => {
            const selected = symbol === sym;
            const cfg = INDEX_CONFIG[sym];
            return (
              <button
                key={sym}
                type="button"
                onClick={() => {
                  onSelectSymbol(sym);
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-left transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[#161F30] border border-slate-700 text-white'
                    : 'text-slate-300 hover:bg-slate-800/50 border border-transparent'
                }`}
              >
                <div>
                  <div className="text-xs font-semibold">{cfg.label}</div>
                  <div className="text-[10px] font-mono text-slate-500">
                    Lot {selected && analysis ? analysis.lotSize : cfg.lotSize} · Step {cfg.strikeStep}
                  </div>
                </div>
                {selected && analysis ? (
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-xs font-semibold text-white">
                      {analysis.spotPrice.toFixed(1)}
                    </div>
                    {typeof spotChange === 'number' && spotChange !== 0 && (
                      <div
                        className={`text-[10px] ${
                          spotChange >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {spotChange >= 0 ? '+' : ''}
                        {spotChange.toFixed(1)}
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="text-[10px] text-slate-500">Select</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Section 3: Active Trade Signals List */}
        <div className="p-3 space-y-2">
          <div className="px-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 inline-flex items-center gap-1.5">
              <ClipboardList className="w-3.5 h-3.5" />
              Active Trade List
            </span>
            {analysis && (
              <span className="text-[10px] font-mono text-slate-400">
                Scen {analysis.scenario.number}
              </span>
            )}
          </div>

          {!analysis ||
          (analysis.recommendations.length === 0 && analysis.sellRecommendations.length === 0) ? (
            <div className="px-2.5 py-2 text-[11px] text-slate-500">
              No active trade setup on Scenario {analysis?.scenario.number ?? '—'}.
            </div>
          ) : (
            <div className="space-y-1.5">
              {analysis.recommendations.map((rec) => {
                const isCe = rec.side === 'CE';
                return (
                  <div
                    key={`sb-buy-${rec.side}-${rec.recommendedStrike}`}
                    className="px-2.5 py-2 rounded-md bg-[#111722] border border-slate-800/90 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-[11px] font-semibold inline-flex items-center gap-1 ${
                          isCe ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {isCe ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        )}
                        {rec.recommendedStrike} {rec.side}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-white">
                        ₹{rec.optionLtp.toFixed(1)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400 font-mono tabular-nums">
                      <span>
                        {rec.proximity === 'AT_ZONE' ? 'AT ZONE' : `${rec.distancePts.toFixed(0)}p away`}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleNavClick('final')}
                        className="text-emerald-400 hover:text-emerald-300 font-sans font-semibold cursor-pointer"
                      >
                        Final Desk
                      </button>
                    </div>
                  </div>
                );
              })}

              {analysis.sellRecommendations.map((sell) => (
                <div
                  key={`sb-sell-${sell.side}-${sell.sellStrike}`}
                  className="px-2.5 py-2 rounded-md bg-[#111722] border border-amber-500/30 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-amber-300 inline-flex items-center gap-1">
                      <TrendingDown className="w-3.5 h-3.5" />
                      SELL {sell.sellStrike} {sell.side}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-emerald-300">
                      +{sell.estimatedCapturePts.toFixed(0)}p
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400 font-mono tabular-nums">
                    <span>LIMIT ₹{sell.sellPremiumLtp.toFixed(1)}</span>
                    <button
                      type="button"
                      onClick={() => handleNavClick('paper')}
                      className="text-amber-300 hover:text-amber-200 font-sans font-semibold cursor-pointer"
                    >
                      Paper Desk
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/65"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};
