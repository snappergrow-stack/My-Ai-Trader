import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  ChevronDown,
  Crosshair,
  Download,
  Lock,
  Magnet,
  Maximize2,
  Minimize2,
  Minus,
  RefreshCw,
  RotateCcw,
  Ruler,
  SlidersHorizontal,
  Square,
  Trash2,
  TrendingUp,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  computeAtr,
  computeBollingerBands,
  computeDailyPivots,
  computeEma,
  computeHeikinAshi,
  computeMacd,
  computeRsi,
  computeSessionTwap,
  computeSma,
  computeSupertrend,
  type ChartOhlcCandle,
} from '../lib/chartStudies';
import { INDEX_CONFIG, type LtpAnalysisResult } from '../lib/ltpEngine';

export type NiftyChartInterval = '1m' | '3m' | '5m' | '10m' | '15m' | '30m' | '1h' | '1d';
export type ChartDisplayStyle = 'candle' | 'hollow' | 'heikin_ashi' | 'ohlc_bar' | 'mountain' | 'line';
export type DrawingTool = 'pointer' | 'trendline' | 'hline' | 'fib' | 'rect' | 'measure';

export type OverlayStudyId =
  | 'ema9'
  | 'ema20'
  | 'ema50'
  | 'sma20'
  | 'twap'
  | 'bb'
  | 'supertrend'
  | 'pivots';
export type PaneStudyId = 'rsi' | 'macd' | 'atr';

interface ChartAnchorPoint {
  timeMs: number;
  price: number;
}

type SavedDrawing =
  | { id: string; type: 'hline'; price: number }
  | { id: string; type: 'trendline' | 'fib' | 'rect' | 'measure'; a: ChartAnchorPoint; b: ChartAnchorPoint };

interface NiftyChartResponse {
  symbol: 'NIFTY';
  interval: NiftyChartInterval;
  spotPrice: number;
  previousClose: number;
  dayHigh: number;
  dayLow: number;
  istDate: string;
  source: string;
  candles: ChartOhlcCandle[];
}

interface NiftyLiveChartProps {
  analysis: LtpAnalysisResult;
  spotChange?: number;
  locking924?: boolean;
  onLock924?: () => void;
}

interface ViewportState {
  start: number;
  count: number;
}

const MIN_VISIBLE_CANDLES = 6;
const DRAWINGS_STORAGE_KEY = 'my_ai_trader_nifty_chart_drawings_v1';

function getPanBounds(total: number, count: number): { minStart: number; maxStart: number } {
  const minStart = -Math.min(10, Math.max(2, count * 0.22));
  const maxStart = Math.max(0, total - Math.max(4, count * 0.22));
  return { minStart, maxStart };
}

const INTERVAL_OPTIONS: Array<{ id: NiftyChartInterval; label: string; seconds: number }> = [
  { id: '1m', label: '1m', seconds: 60 },
  { id: '3m', label: '3m', seconds: 180 },
  { id: '5m', label: '5m', seconds: 300 },
  { id: '10m', label: '10m', seconds: 600 },
  { id: '15m', label: '15m', seconds: 900 },
  { id: '30m', label: '30m', seconds: 1800 },
  { id: '1h', label: '1H', seconds: 3600 },
  { id: '1d', label: '1D', seconds: 86400 },
];

const DISPLAY_STYLE_OPTIONS: Array<{ id: ChartDisplayStyle; label: string }> = [
  { id: 'candle', label: 'Candle' },
  { id: 'hollow', label: 'Hollow Candle' },
  { id: 'heikin_ashi', label: 'Heikin Ashi' },
  { id: 'ohlc_bar', label: 'OHLC Bar' },
  { id: 'mountain', label: 'Mountain' },
  { id: 'line', label: 'Line' },
];

const OVERLAY_STUDY_OPTIONS: Array<{ id: OverlayStudyId; label: string; color: string }> = [
  { id: 'ema9', label: 'EMA (9)', color: '#38bdf8' },
  { id: 'ema20', label: 'EMA (20)', color: '#f59e0b' },
  { id: 'ema50', label: 'EMA (50)', color: '#a855f7' },
  { id: 'sma20', label: 'SMA (20)', color: '#e2e8f0' },
  { id: 'twap', label: 'Session Mean (TWAP)', color: '#f472b6' },
  { id: 'bb', label: 'Bollinger Bands (20, 2)', color: '#60a5fa' },
  { id: 'supertrend', label: 'Supertrend (10, 3)', color: '#10b981' },
  { id: 'pivots', label: 'Floor Pivots + CPR', color: '#94a3b8' },
];

const PANE_STUDY_OPTIONS: Array<{ id: PaneStudyId; label: string }> = [
  { id: 'rsi', label: 'RSI (14)' },
  { id: 'macd', label: 'MACD (12, 26, 9)' },
  { id: 'atr', label: 'ATR (14)' },
];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function loadSavedDrawings(): SavedDrawing[] {
  try {
    const raw = window.localStorage.getItem(DRAWINGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const NiftyLiveChart: React.FC<NiftyLiveChartProps> = ({
  analysis,
  spotChange = 0,
  locking924 = false,
  onLock924,
}) => {
  const clipId = useId().replace(/:/g, '_');

  const [interval, setIntervalState] = useState<NiftyChartInterval>('5m');
  const [displayStyle, setDisplayStyle] = useState<ChartDisplayStyle>('candle');
  const [activeOverlays, setActiveOverlays] = useState<OverlayStudyId[]>([]);
  const [activePanes, setActivePanes] = useState<PaneStudyId[]>([]);
  const [showDrawingRail, setShowDrawingRail] = useState<boolean>(false);
  const [openMenu, setOpenMenu] = useState<'options' | null>(null);

  // ChartIQ Drawing Tools
  const [activeTool, setActiveTool] = useState<DrawingTool>('pointer');
  const [magnetOn, setMagnetOn] = useState<boolean>(true);
  const [drawings, setDrawings] = useState<SavedDrawing[]>(() => loadSavedDrawings());
  const [draftAnchor, setDraftAnchor] = useState<ChartAnchorPoint | null>(null);
  const [draftPreview, setDraftPreview] = useState<ChartAnchorPoint | null>(null);

  // 9:27 EOR/EOS Controls
  const [showLiveOverlay, setShowLiveOverlay] = useState<boolean>(false);
  const [showOuterBounds, setShowOuterBounds] = useState<boolean>(false);
  const [fitEorEos, setFitEorEos] = useState<boolean>(true);
  const [expanded, setExpanded] = useState<boolean>(false);

  const [chartData, setChartData] = useState<NiftyChartResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [candleCountdown, setCandleCountdown] = useState<string>('');

  // Continuous viewport, Y scale & 2D Y pan offset
  const [viewport, setViewport] = useState<ViewportState | null>(null);
  const [yScaleFactor, setYScaleFactor] = useState<number>(1);
  const [yPanOffset, setYPanOffset] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [activeAxisDrag, setActiveAxisDrag] = useState<'x' | 'y' | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);
  const [dims, setDims] = useState<{ width: number; height: number }>({ width: 920, height: 390 });

  useEffect(() => {
    try {
      window.localStorage.setItem(DRAWINGS_STORAGE_KEY, JSON.stringify(drawings));
    } catch {
      // ignore storage errors
    }
  }, [drawings]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const w = Math.max(280, Math.floor(el.clientWidth));
      setDims({ width: w, height: expanded ? 510 : 385 });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [expanded]);

  // Live bar-close countdown timer like ChartIQ / Kite
  useEffect(() => {
    const tfCfg = INTERVAL_OPTIONS.find((x) => x.id === interval);
    if (!tfCfg || interval === '1d') {
      setCandleCountdown('');
      return;
    }
    const updateTimer = () => {
      const now = new Date();
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).formatToParts(now);
      const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
      const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
      const ss = Number(parts.find((p) => p.type === 'second')?.value ?? 0);
      const totalSec = hh * 3600 + mm * 60 + ss;
      const openSec = 9 * 3600 + 15 * 60;
      const closeSec = 15 * 3600 + 30 * 60;
      if (totalSec < openSec || totalSec >= closeSec) {
        setCandleCountdown('Closed');
        return;
      }
      const rem = tfCfg.seconds - ((totalSec - openSec) % tfCfg.seconds);
      const rMin = Math.floor(rem / 60);
      const rSec = rem % 60;
      setCandleCountdown(`${String(rMin).padStart(2, '0')}:${String(rSec).padStart(2, '0')}`);
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(id);
  }, [interval]);

  const fetchChart = useCallback(async (tf: NiftyChartInterval) => {
    try {
      const res = await fetch(`/api/nse/nifty-chart?interval=${tf}`);
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.error || `Chart feed HTTP ${res.status}`);
      }
      const data = (await res.json()) as NiftyChartResponse;
      setChartData(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load NIFTY 50 chart.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    setViewport(null);
    setYScaleFactor(1);
    setHoverIdx(null);
    setDraftAnchor(null);
    setDraftPreview(null);
    void fetchChart(interval);
    const id = window.setInterval(() => {
      void fetchChart(interval);
    }, 15_000);
    return () => window.clearInterval(id);
  }, [interval, fetchChart]);

  // Patch rightmost bar with 3-second live spot price
  const rawCandles = useMemo(() => {
    const raw = chartData?.candles ?? [];
    if (raw.length === 0) return [];
    return raw.map((c, idx) => {
      if (idx === raw.length - 1 && analysis.spotPrice > 0 && c.dateIst === chartData?.istDate) {
        const close = analysis.spotPrice;
        return {
          ...c,
          close,
          high: Math.max(c.high, close),
          low: Math.min(c.low, close),
        };
      }
      return c;
    });
  }, [chartData, analysis.spotPrice]);

  // Display series (Heikin Ashi converts OHLC visually while indicators use standard OHLC as in ChartIQ)
  const displayCandles = useMemo(
    () => (displayStyle === 'heikin_ashi' ? computeHeikinAshi(rawCandles) : rawCandles),
    [rawCandles, displayStyle]
  );

  // Compute default viewport framing cleanly (today's session on intraday, or last 90 bars on 1h/1d)
  const defaultViewport = useMemo<ViewportState>(() => {
    const total = displayCandles.length;
    if (total === 0) return { start: 0, count: 1 };
    if (interval === '1m' || interval === '3m' || interval === '5m' || interval === '10m') {
      const targetDate = chartData?.istDate;
      const todayIdx = targetDate ? displayCandles.findIndex((c) => c.dateIst === targetDate) : -1;
      if (todayIdx >= 0 && total - todayIdx >= 8) {
        const rawCount = total - todayIdx;
        const rightPad = Math.max(3, Math.round(rawCount * 0.08));
        return { start: todayIdx, count: rawCount + rightPad };
      }
      const fallbackCount = Math.min(total, 80);
      const rightPad = Math.max(3, Math.round(fallbackCount * 0.08));
      return { start: total - fallbackCount, count: fallbackCount + rightPad };
    }
    const rawCount = Math.min(total, 85);
    const rightPad = Math.max(3, Math.round(rawCount * 0.08));
    return { start: total - rawCount, count: rawCount + rightPad };
  }, [displayCandles, chartData?.istDate, interval]);

  const effectiveViewport = useMemo<ViewportState>(() => {
    const total = displayCandles.length;
    if (total === 0) return { start: 0, count: 1 };
    if (!viewport) return defaultViewport;

    const minCount = Math.min(MIN_VISIBLE_CANDLES, total);
    const maxCount = Math.max(total * 1.25, minCount);
    const count = clamp(viewport.count, minCount, maxCount);
    const { minStart, maxStart } = getPanBounds(total, count);
    const start = clamp(viewport.start, minStart, maxStart);
    return { start, count };
  }, [displayCandles.length, viewport, defaultViewport]);

  const isZoomed =
    viewport !== null || yScaleFactor !== 1 || Math.abs(yPanOffset) > 0.01;

  const sliceStartIdx = clamp(Math.floor(effectiveViewport.start), 0, Math.max(0, displayCandles.length - 1));
  const sliceEndIdx = clamp(
    Math.ceil(effectiveViewport.start + effectiveViewport.count),
    0,
    Math.max(0, displayCandles.length - 1)
  );
  const visibleSlice = useMemo(
    () => (displayCandles.length > 0 ? displayCandles.slice(sliceStartIdx, sliceEndIdx + 1) : []),
    [displayCandles, sliceStartIdx, sliceEndIdx]
  );

  // --- Technical Studies (computed on real OHLC candles) ---
  const studies = useMemo(() => {
    const closes = rawCandles.map((c) => c.close);
    return {
      ema9: activeOverlays.includes('ema9') ? computeEma(closes, 9) : [],
      ema20: activeOverlays.includes('ema20') ? computeEma(closes, 20) : [],
      ema50: activeOverlays.includes('ema50') ? computeEma(closes, 50) : [],
      sma20: activeOverlays.includes('sma20') ? computeSma(closes, 20) : [],
      twap: activeOverlays.includes('twap') ? computeSessionTwap(rawCandles) : [],
      bb: activeOverlays.includes('bb') ? computeBollingerBands(rawCandles, 20, 2) : [],
      supertrend: activeOverlays.includes('supertrend') ? computeSupertrend(rawCandles, 10, 3) : [],
      pivots: activeOverlays.includes('pivots')
        ? computeDailyPivots(rawCandles, chartData?.istDate || '')
        : null,
      rsi: activePanes.includes('rsi') ? computeRsi(closes, 14) : [],
      macd: activePanes.includes('macd') ? computeMacd(closes, 12, 26, 9) : [],
      atr: activePanes.includes('atr') ? computeAtr(rawCandles, 14) : [],
    };
  }, [rawCandles, activeOverlays, activePanes, chartData?.istDate]);

  // 9:27 AM IST EOR & EOS horizontal levels
  const has924Anchor = Boolean(analysis.anchor924);
  const eor924Price = analysis.anchor924 ? analysis.anchor924.eorPrice : analysis.eorPrice;
  const eos924Price = analysis.anchor924 ? analysis.anchor924.eosPrice : analysis.eosPrice;
  const eor924Plus1 = analysis.anchor924 ? analysis.anchor924.eorPlus1 : analysis.eorPlus1;
  const eos924Minus1 = analysis.anchor924 ? analysis.anchor924.eosMinus1 : analysis.eosMinus1;
  const eorStrikeLabel = analysis.anchor924
    ? analysis.anchor924.resistanceStrike
    : analysis.resistance.primaryStrike;
  const eosStrikeLabel = analysis.anchor924
    ? analysis.anchor924.supportStrike
    : analysis.support.primaryStrike;

  // Locate 09:27 IST candle index in today's session
  const anchor924CandleIdx = useMemo(() => {
    if (displayCandles.length === 0 || interval === '1d') return -1;
    const targetDate = chartData?.istDate;
    let bestIdx = -1;
    let bestDiff = Infinity;
    for (let idx = 0; idx < displayCandles.length; idx++) {
      const c = displayCandles[idx];
      if (targetDate && c.dateIst !== targetDate) continue;
      const [hh, mm] = c.timeIst.split(':').map(Number);
      if (!Number.isFinite(hh) || !Number.isFinite(mm)) continue;
      const mins = hh * 60 + mm;
      const diff = Math.abs(mins - (9 * 60 + 27));
      if (diff <= 15 && diff < bestDiff) {
        bestDiff = diff;
        bestIdx = idx;
      }
    }
    return bestIdx;
  }, [displayCandles, chartData?.istDate, interval]);

  // Nearest-bar lookup by timestamp for saved drawings
  const timeMsToIndex = useCallback(
    (timeMs: number): number => {
      if (displayCandles.length === 0) return 0;
      let lo = 0;
      let hi = displayCandles.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (displayCandles[mid].timeMs < timeMs) lo = mid + 1;
        else hi = mid;
      }
      if (lo > 0) {
        const prevDiff = Math.abs(displayCandles[lo - 1].timeMs - timeMs);
        const curDiff = Math.abs(displayCandles[lo].timeMs - timeMs);
        if (prevDiff < curDiff) return lo - 1;
      }
      return lo;
    },
    [displayCandles]
  );

  // Price Geometry
  const chartGeometry = useMemo(() => {
    const { width, height } = dims;
    const padLeft = 10;
    const padRight = 96;
    const padTop = 20;
    const padBottom = 28;
    const plotW = Math.max(120, width - padLeft - padRight);
    const plotH = Math.max(120, height - padTop - padBottom);

    let minPrice = visibleSlice.length > 0 ? visibleSlice[0].low : analysis.spotPrice;
    let maxPrice = visibleSlice.length > 0 ? visibleSlice[0].high : analysis.spotPrice;

    for (let i = 0; i < visibleSlice.length; i++) {
      const c = visibleSlice[i];
      if (c.low < minPrice) minPrice = c.low;
      if (c.high > maxPrice) maxPrice = c.high;
      const gIdx = sliceStartIdx + i;
      const bbPt = studies.bb[gIdx];
      if (bbPt?.upper !== null && bbPt?.upper !== undefined) maxPrice = Math.max(maxPrice, bbPt.upper);
      if (bbPt?.lower !== null && bbPt?.lower !== undefined) minPrice = Math.min(minPrice, bbPt.lower);
    }

    if (sliceEndIdx >= displayCandles.length - 1 && analysis.spotPrice > 0) {
      minPrice = Math.min(minPrice, analysis.spotPrice);
      maxPrice = Math.max(maxPrice, analysis.spotPrice);
    }

    const candleSpan = Math.max(15, maxPrice - minPrice);
    const notZoomedX = effectiveViewport.count >= defaultViewport.count * 0.85;
    const includeLevel = (price: number) =>
      price > 0 &&
      (fitEorEos
        ? notZoomedX ||
          (price >= minPrice - candleSpan * 0.65 && price <= maxPrice + candleSpan * 0.65)
        : false);

    if (includeLevel(eor924Price)) {
      maxPrice = Math.max(maxPrice, eor924Price);
      minPrice = Math.min(minPrice, eor924Price);
    }
    if (includeLevel(eos924Price)) {
      maxPrice = Math.max(maxPrice, eos924Price);
      minPrice = Math.min(minPrice, eos924Price);
    }
    if (showLiveOverlay && has924Anchor) {
      if (includeLevel(analysis.liveEorPrice)) maxPrice = Math.max(maxPrice, analysis.liveEorPrice);
      if (includeLevel(analysis.liveEosPrice)) minPrice = Math.min(minPrice, analysis.liveEosPrice);
    }
    if (showOuterBounds) {
      if (includeLevel(eor924Plus1)) maxPrice = Math.max(maxPrice, eor924Plus1);
      if (includeLevel(eos924Minus1)) minPrice = Math.min(minPrice, eos924Minus1);
    }

    const baseSpan = Math.max(18, maxPrice - minPrice);
    const midPrice = (maxPrice + minPrice) * 0.5 + yPanOffset;
    const scaledSpan = (baseSpan * 1.18) / clamp(yScaleFactor, 0.15, 8.0);
    const yMin = midPrice - scaledSpan * 0.5;
    const yMax = midPrice + scaledSpan * 0.5;
    const ySpan = Math.max(8, yMax - yMin);

    const priceToY = (p: number) => padTop + ((yMax - p) / ySpan) * plotH;
    const yToPrice = (y: number) => yMax - ((y - padTop) / plotH) * ySpan;
    const count = Math.max(1, effectiveViewport.count);
    const stepX = plotW / count;
    const indexToX = (globalIdx: number) =>
      padLeft + (globalIdx - effectiveViewport.start + 0.5) * stepX;
    const xToIndex = (x: number) =>
      clamp(Math.floor(effectiveViewport.start + (x - padLeft) / stepX), 0, Math.max(0, displayCandles.length - 1));

    const strikeStep = INDEX_CONFIG[analysis.symbol].strikeStep;
    const esrOffset = analysis.anchor924?.offsetPts927 ?? analysis.offsetPts927 ?? 0;
    const gridTicks: number[] = [];
    const minM = Math.ceil((yMin - esrOffset) / strikeStep);
    const maxM = Math.floor((yMax - esrOffset) / strikeStep);
    const totalLevels = Math.max(0, maxM - minM + 1);
    const mStep =
      totalLevels > 0 && plotH / totalLevels < 14
        ? Math.ceil(totalLevels / Math.max(4, Math.floor(plotH / 18)))
        : 1;
    for (let m = minM; m <= maxM; m += mStep) {
      const lvl = Math.round((m * strikeStep + esrOffset) * 100) / 100;
      if (lvl >= yMin && lvl <= yMax) {
        gridTicks.push(lvl);
      }
    }

    const xTicks: { idx: number; label: string }[] = [];
    if (visibleSlice.length > 0) {
      const targetTicks = Math.min(6, visibleSlice.length);
      for (let t = 0; t < targetTicks; t++) {
        const localIdx =
          targetTicks === 1
            ? 0
            : Math.round((t * (visibleSlice.length - 1)) / (targetTicks - 1));
        const globalIdx = sliceStartIdx + localIdx;
        if (displayCandles[globalIdx]) {
          xTicks.push({ idx: globalIdx, label: displayCandles[globalIdx].timeIst });
        }
      }
    }

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      plotW,
      plotH,
      yMin,
      yMax,
      ySpan,
      priceToY,
      yToPrice,
      indexToX,
      xToIndex,
      stepX,
      gridTicks,
      xTicks,
    };
  }, [
    dims,
    visibleSlice,
    sliceStartIdx,
    sliceEndIdx,
    displayCandles,
    effectiveViewport,
    defaultViewport.count,
    studies.bb,
    analysis.symbol,
    analysis.spotPrice,
    analysis.liveEorPrice,
    analysis.liveEosPrice,
    analysis.offsetPts927,
    analysis.anchor924?.offsetPts927,
    eor924Price,
    eos924Price,
    eor924Plus1,
    eos924Minus1,
    has924Anchor,
    showLiveOverlay,
    showOuterBounds,
    fitEorEos,
    yScaleFactor,
    yPanOffset,
  ]);

  // Helper: Resolve ChartAnchorPoint from client coordinates (with Magnet OHLC snap)
  const resolveAnchorFromClient = useCallback(
    (clientX: number, clientY: number): ChartAnchorPoint | null => {
      const svgEl = svgRef.current;
      if (!svgEl || displayCandles.length === 0) return null;
      const rect = svgEl.getBoundingClientRect();
      const relX = clientX - rect.left;
      const relY = clientY - rect.top;
      const idx = chartGeometry.xToIndex(relX);
      const candle = displayCandles[idx];
      if (!candle) return null;

      let price = chartGeometry.yToPrice(relY);
      if (magnetOn) {
        const candidates = [candle.open, candle.high, candle.low, candle.close];
        let best = price;
        let bestDist = Infinity;
        for (const cand of candidates) {
          const d = Math.abs(cand - price);
          if (d < bestDist) {
            bestDist = d;
            best = cand;
          }
        }
        const pxDist = Math.abs(chartGeometry.priceToY(best) - relY);
        if (pxDist <= 28) {
          price = best;
        }
      }
      return {
        timeMs: candle.timeMs,
        price: Math.round(price * 100) / 100,
      };
    },
    [displayCandles, chartGeometry, magnetOn]
  );

  // Refs for native non-passive touch, wheel, and drag gesture handlers
  const stateRef = useRef({
    allLen: 0,
    viewport: effectiveViewport,
    geometry: chartGeometry,
    yScale: yScaleFactor,
    yPan: yPanOffset,
    tool: activeTool,
    draft: draftAnchor,
    resolveAnchor: resolveAnchorFromClient,
  });
  stateRef.current = {
    allLen: displayCandles.length,
    viewport: effectiveViewport,
    geometry: chartGeometry,
    yScale: yScaleFactor,
    yPan: yPanOffset,
    tool: activeTool,
    draft: draftAnchor,
    resolveAnchor: resolveAnchorFromClient,
  };

  const applyZoom = useCallback((factor: number, anchorRatio = 0.5) => {
    const { allLen, viewport: vp } = stateRef.current;
    if (allLen <= 0) return;
    const minCount = Math.min(MIN_VISIBLE_CANDLES, allLen);
    const maxCount = Math.max(allLen * 1.25, minCount);
    const nextCount = clamp(vp.count * factor, minCount, maxCount);
    const anchorCandle = vp.start + anchorRatio * vp.count;
    const { minStart, maxStart } = getPanBounds(allLen, nextCount);
    const nextStart = clamp(anchorCandle - anchorRatio * nextCount, minStart, maxStart);
    setViewport({ start: nextStart, count: nextCount });
  }, []);

  const resetZoom = useCallback(() => {
    setViewport(null);
    setYScaleFactor(1);
    setYPanOffset(0);
    setHoverIdx(null);
  }, []);

  const handlePlaceDrawingPoint = useCallback(
    (pt: ChartAnchorPoint) => {
      const tool = stateRef.current.tool;
      if (tool === 'pointer') return;
      if (tool === 'hline') {
        setDrawings((prev) => [
          ...prev,
          { id: `d_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, type: 'hline', price: pt.price },
        ]);
        setActiveTool('pointer');
        return;
      }
      const curDraft = stateRef.current.draft;
      if (!curDraft) {
        setDraftAnchor(pt);
        setDraftPreview(pt);
      } else {
        setDrawings((prev) => [
          ...prev,
          {
            id: `d_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            type: tool,
            a: curDraft,
            b: pt,
          },
        ]);
        setDraftAnchor(null);
        setDraftPreview(null);
        if (tool !== 'trendline') {
          setActiveTool('pointer');
        }
      }
    },
    []
  );

  // Native non-passive touch (2-finger pinch + Y-axis vertical scale + X-axis time scale + 1-finger 2D pan + double-tap reset), wheel zoom & mouse 2D drag
  const hasCandles = displayCandles.length > 0;
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || !hasCandles) return;

    type GestureState =
      | { kind: 'none' }
      | {
          kind: 'pinch';
          initialDist: number;
          initialStart: number;
          initialCount: number;
          anchorCandle: number;
        }
      | {
          kind: 'touch_2d_pan';
          startX: number;
          startY: number;
          relX: number;
          initialStart: number;
          initialCount: number;
          initialYPan: number;
          initialYSpan: number;
          moved: boolean;
        }
      | {
          kind: 'mouse_pan';
          startX: number;
          startY: number;
          initialStart: number;
          initialCount: number;
          initialYPan: number;
          initialYSpan: number;
        }
      | {
          kind: 'y_axis_drag';
          startY: number;
          initialYScale: number;
          moved: boolean;
        }
      | {
          kind: 'x_axis_drag';
          startX: number;
          initialCount: number;
          rightEdge: number;
          moved: boolean;
        };

    let gesture: GestureState = { kind: 'none' };
    let lastTapMs = 0;
    let lastTapX = 0;
    let lastTapY = 0;

    const getTouchDist = (t1: Touch, t2: Touch) =>
      Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);

    const onTouchStart = (e: TouchEvent) => {
      const { allLen, viewport: vp, geometry: geo, yScale, yPan, tool, resolveAnchor } = stateRef.current;
      if (allLen === 0) return;

      if (e.cancelable) e.preventDefault();

      if (e.touches.length === 2) {
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.max(14, getTouchDist(t1, t2));
        const rect = svgEl.getBoundingClientRect();
        const midX = (t1.clientX + t2.clientX) * 0.5;
        const anchorRatio = clamp((midX - rect.left - geo.padLeft) / geo.plotW, 0, 1);
        gesture = {
          kind: 'pinch',
          initialDist: dist,
          initialStart: vp.start,
          initialCount: vp.count,
          anchorCandle: vp.start + anchorRatio * vp.count,
        };
        setHoverIdx(null);
        setActiveAxisDrag(null);
        setIsDragging(true);
      } else if (e.touches.length === 1) {
        const t = e.touches[0];
        const rect = svgEl.getBoundingClientRect();
        const relX = t.clientX - rect.left;
        const relY = t.clientY - rect.top;

        // 1) Touching the Right Vertical Price Scale Column -> Vertical stretch / compress
        if (relX >= geo.padLeft + geo.plotW - 14) {
          gesture = {
            kind: 'y_axis_drag',
            startY: t.clientY,
            initialYScale: yScale,
            moved: false,
          };
          setActiveAxisDrag('y');
          setHoverIdx(null);
          setIsDragging(true);
          return;
        }

        // 2) Touching the Bottom Horizontal Time Frame Strip -> Horizontal stretch / compress
        if (relY >= geo.padTop + geo.plotH - 10 && relX < geo.padLeft + geo.plotW - 14) {
          gesture = {
            kind: 'x_axis_drag',
            startX: t.clientX,
            initialCount: vp.count,
            rightEdge: vp.start + vp.count,
            moved: false,
          };
          setActiveAxisDrag('x');
          setHoverIdx(null);
          setIsDragging(true);
          return;
        }

        if (tool !== 'pointer') {
          const pt = resolveAnchor(t.clientX, t.clientY);
          if (pt) handlePlaceDrawingPoint(pt);
          gesture = { kind: 'none' };
          return;
        }

        // 3) Touching anywhere inside main chart plot -> Immediate smooth 2D Pan (Horizontal + Vertical)
        gesture = {
          kind: 'touch_2d_pan',
          startX: t.clientX,
          startY: t.clientY,
          relX,
          initialStart: vp.start,
          initialCount: vp.count,
          initialYPan: yPan,
          initialYSpan: geo.ySpan,
          moved: false,
        };
        setIsDragging(true);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      const { allLen, geometry: geo } = stateRef.current;
      if (allLen === 0) return;

      if (e.cancelable) e.preventDefault();

      if (e.touches.length === 2) {
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.max(14, getTouchDist(t1, t2));
        const rect = svgEl.getBoundingClientRect();
        const midX = (t1.clientX + t2.clientX) * 0.5;
        const curRatio = clamp((midX - rect.left - geo.padLeft) / geo.plotW, 0, 1);

        if (gesture.kind !== 'pinch') {
          const { viewport: vp } = stateRef.current;
          gesture = {
            kind: 'pinch',
            initialDist: dist,
            initialStart: vp.start,
            initialCount: vp.count,
            anchorCandle: vp.start + curRatio * vp.count,
          };
          return;
        }

        const scale = dist / gesture.initialDist;
        const minCount = Math.min(MIN_VISIBLE_CANDLES, allLen);
        const maxCount = Math.max(allLen * 1.25, minCount);
        const nextCount = clamp(gesture.initialCount / scale, minCount, maxCount);
        const { minStart, maxStart } = getPanBounds(allLen, nextCount);
        const nextStart = clamp(gesture.anchorCandle - curRatio * nextCount, minStart, maxStart);
        setViewport({ start: nextStart, count: nextCount });
        return;
      }

      if (e.touches.length === 1) {
        const t = e.touches[0];

        if (gesture.kind === 'y_axis_drag') {
          const dy = t.clientY - gesture.startY;
          if (Math.abs(dy) > 3) gesture.moved = true;
          const nextScale = clamp(gesture.initialYScale * Math.exp(-dy * 0.0065), 0.15, 8.0);
          setYScaleFactor(nextScale);
          return;
        }

        if (gesture.kind === 'x_axis_drag') {
          const dx = t.clientX - gesture.startX;
          if (Math.abs(dx) > 3) gesture.moved = true;
          const minCount = Math.min(MIN_VISIBLE_CANDLES, allLen);
          const maxCount = Math.max(allLen * 1.25, minCount);
          const nextCount = clamp(gesture.initialCount * Math.exp(-dx * 0.0065), minCount, maxCount);
          const { minStart, maxStart } = getPanBounds(allLen, nextCount);
          const nextStart = clamp(gesture.rightEdge - nextCount, minStart, maxStart);
          setViewport({ start: nextStart, count: nextCount });
          return;
        }

        if (gesture.kind === 'touch_2d_pan') {
          const dx = t.clientX - gesture.startX;
          const dy = t.clientY - gesture.startY;
          if (Math.hypot(dx, dy) > 4) {
            gesture.moved = true;
            setHoverIdx(null);
          }
          const deltaCandles = (-dx / geo.plotW) * gesture.initialCount;
          const deltaPrice = (dy / geo.plotH) * gesture.initialYSpan;
          const { minStart, maxStart } = getPanBounds(allLen, gesture.initialCount);
          setViewport({
            start: clamp(gesture.initialStart + deltaCandles, minStart, maxStart),
            count: gesture.initialCount,
          });
          setYPanOffset(gesture.initialYPan + deltaPrice);
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 1 && gesture.kind === 'pinch') {
        const t = e.touches[0];
        const { viewport: vp, geometry: geo, yPan } = stateRef.current;
        const rect = svgEl.getBoundingClientRect();
        gesture = {
          kind: 'touch_2d_pan',
          startX: t.clientX,
          startY: t.clientY,
          relX: t.clientX - rect.left,
          initialStart: vp.start,
          initialCount: vp.count,
          initialYPan: yPan,
          initialYSpan: geo.ySpan,
          moved: true,
        };
        return;
      }

      if (e.touches.length === 0) {
        const now = Date.now();
        if (gesture.kind === 'touch_2d_pan' && !gesture.moved) {
          if (
            now - lastTapMs < 280 &&
            Math.hypot(gesture.startX - lastTapX, gesture.startY - lastTapY) < 28
          ) {
            resetZoom();
            lastTapMs = 0;
          } else {
            lastTapMs = now;
            lastTapX = gesture.startX;
            lastTapY = gesture.startY;
            const { geometry: geo } = stateRef.current;
            if (gesture.relX >= geo.padLeft && gesture.relX <= geo.padLeft + geo.plotW) {
              const tappedIdx = geo.xToIndex(gesture.relX);
              setHoverIdx((prev) => (prev === tappedIdx ? null : tappedIdx));
            }
          }
        } else if (
          (gesture.kind === 'y_axis_drag' || gesture.kind === 'x_axis_drag') &&
          !gesture.moved
        ) {
          if (now - lastTapMs < 280) {
            resetZoom();
            lastTapMs = 0;
          } else {
            lastTapMs = now;
          }
        }
        gesture = { kind: 'none' };
        setActiveAxisDrag(null);
        setIsDragging(false);
      }
    };

    const onWheel = (e: WheelEvent) => {
      const { allLen, viewport: vp, geometry: geo } = stateRef.current;
      if (allLen === 0) return;

      const rect = svgEl.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const relY = e.clientY - rect.top;
      if (relX < 0 || relX > rect.width || relY < 0 || relY > rect.height) return;

      e.preventDefault();

      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && !e.ctrlKey) {
        const deltaCandles = (e.deltaX / geo.plotW) * vp.count;
        const { minStart, maxStart } = getPanBounds(allLen, vp.count);
        setViewport({ start: clamp(vp.start + deltaCandles, minStart, maxStart), count: vp.count });
        return;
      }

      const anchorRatio = clamp((relX - geo.padLeft) / geo.plotW, 0, 1);
      const zoomFactor = Math.exp(e.deltaY * (e.ctrlKey ? 0.008 : 0.0022));
      const minCount = Math.min(MIN_VISIBLE_CANDLES, allLen);
      const maxCount = Math.max(allLen * 1.25, minCount);
      const nextCount = clamp(vp.count * zoomFactor, minCount, maxCount);
      const anchorCandle = vp.start + anchorRatio * vp.count;
      const { minStart, maxStart } = getPanBounds(allLen, nextCount);
      const nextStart = clamp(anchorCandle - anchorRatio * nextCount, minStart, maxStart);
      setViewport({ start: nextStart, count: nextCount });
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const { allLen, viewport: vp, geometry: geo, yScale, yPan, tool, resolveAnchor } = stateRef.current;
      if (allLen === 0) return;
      const rect = svgEl.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const relY = e.clientY - rect.top;

      if (relX >= geo.padLeft + geo.plotW - 14) {
        gesture = { kind: 'y_axis_drag', startY: e.clientY, initialYScale: yScale, moved: false };
        setActiveAxisDrag('y');
        setIsDragging(true);
        return;
      }

      if (relY >= geo.padTop + geo.plotH - 10 && relX < geo.padLeft + geo.plotW - 14) {
        gesture = {
          kind: 'x_axis_drag',
          startX: e.clientX,
          initialCount: vp.count,
          rightEdge: vp.start + vp.count,
          moved: false,
        };
        setActiveAxisDrag('x');
        setIsDragging(true);
        return;
      }

      if (tool !== 'pointer' && relX >= geo.padLeft && relX <= geo.padLeft + geo.plotW) {
        const pt = resolveAnchor(e.clientX, e.clientY);
        if (pt) handlePlaceDrawingPoint(pt);
        return;
      }

      gesture = {
        kind: 'mouse_pan',
        startX: e.clientX,
        startY: e.clientY,
        initialStart: vp.start,
        initialCount: vp.count,
        initialYPan: yPan,
        initialYSpan: geo.ySpan,
      };
      setIsDragging(true);
    };

    const onWindowMouseMove = (e: MouseEvent) => {
      const { allLen, geometry: geo } = stateRef.current;
      if (gesture.kind === 'mouse_pan') {
        const dx = e.clientX - gesture.startX;
        const dy = e.clientY - gesture.startY;
        const deltaCandles = (-dx / geo.plotW) * gesture.initialCount;
        const deltaPrice = (dy / geo.plotH) * gesture.initialYSpan;
        const { minStart, maxStart } = getPanBounds(allLen, gesture.initialCount);
        setViewport({
          start: clamp(gesture.initialStart + deltaCandles, minStart, maxStart),
          count: gesture.initialCount,
        });
        setYPanOffset(gesture.initialYPan + deltaPrice);
      } else if (gesture.kind === 'y_axis_drag') {
        const dy = e.clientY - gesture.startY;
        const nextScale = clamp(gesture.initialYScale * Math.exp(-dy * 0.0065), 0.15, 8.0);
        setYScaleFactor(nextScale);
      } else if (gesture.kind === 'x_axis_drag') {
        const dx = e.clientX - gesture.startX;
        const minCount = Math.min(MIN_VISIBLE_CANDLES, allLen);
        const maxCount = Math.max(allLen * 1.25, minCount);
        const nextCount = clamp(gesture.initialCount * Math.exp(-dx * 0.0065), minCount, maxCount);
        const { minStart, maxStart } = getPanBounds(allLen, nextCount);
        const nextStart = clamp(gesture.rightEdge - nextCount, minStart, maxStart);
        setViewport({ start: nextStart, count: nextCount });
      }
    };

    const onWindowMouseUp = () => {
      if (
        gesture.kind === 'mouse_pan' ||
        gesture.kind === 'y_axis_drag' ||
        gesture.kind === 'x_axis_drag'
      ) {
        gesture = { kind: 'none' };
        setIsDragging(false);
        setActiveAxisDrag(null);
      }
    };

    svgEl.addEventListener('touchstart', onTouchStart, { passive: false });
    svgEl.addEventListener('touchmove', onTouchMove, { passive: false });
    svgEl.addEventListener('touchend', onTouchEnd, { passive: true });
    svgEl.addEventListener('touchcancel', onTouchEnd, { passive: true });
    svgEl.addEventListener('wheel', onWheel, { passive: false });
    svgEl.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);

    return () => {
      svgEl.removeEventListener('touchstart', onTouchStart);
      svgEl.removeEventListener('touchmove', onTouchMove);
      svgEl.removeEventListener('touchend', onTouchEnd);
      svgEl.removeEventListener('touchcancel', onTouchEnd);
      svgEl.removeEventListener('wheel', onWheel);
      svgEl.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
    };
  }, [hasCandles, interval, handlePlaceDrawingPoint, resetZoom]);

  const activeIdx =
    hoverIdx !== null && displayCandles[hoverIdx]
      ? hoverIdx
      : Math.max(0, displayCandles.length - 1);
  const activeCandle = displayCandles[activeIdx] ?? null;

  const distToEor = eor924Price - analysis.spotPrice;
  const distToEos = analysis.spotPrice - eos924Price;

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isDragging || displayCandles.length === 0 || e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const { padLeft, plotW } = chartGeometry;
    if (relX < padLeft || relX > padLeft + plotW) {
      setHoverIdx(null);
      return;
    }
    const idx = chartGeometry.xToIndex(relX);
    setHoverIdx(idx);

    if (activeTool !== 'pointer' && draftAnchor) {
      const pt = resolveAnchorFromClient(e.clientX, e.clientY);
      if (pt) setDraftPreview(pt);
    }
  };

  // Helper to build SVG path from numeric series across visible slice
  const buildSeriesPath = useCallback(
    (series: Array<number | null>): string => {
      if (series.length === 0) return '';
      let d = '';
      let started = false;
      for (let i = sliceStartIdx; i <= sliceEndIdx; i++) {
        const val = series[i];
        if (val === null || val === undefined || !Number.isFinite(val)) {
          started = false;
          continue;
        }
        const x = chartGeometry.indexToX(i).toFixed(1);
        const y = chartGeometry.priceToY(val).toFixed(1);
        d += `${started ? 'L' : 'M'}${x},${y} `;
        started = true;
      }
      return d.trim();
    },
    [sliceStartIdx, sliceEndIdx, chartGeometry]
  );

  // Price line / mountain paths
  const linePathD = useMemo(() => {
    if ((displayStyle !== 'line' && displayStyle !== 'mountain') || visibleSlice.length === 0) {
      return '';
    }
    return visibleSlice
      .map((c, idx) => {
        const globalIdx = sliceStartIdx + idx;
        return `${idx === 0 ? 'M' : 'L'}${chartGeometry.indexToX(globalIdx).toFixed(1)},${chartGeometry
          .priceToY(c.close)
          .toFixed(1)}`;
      })
      .join(' ');
  }, [displayStyle, visibleSlice, sliceStartIdx, chartGeometry]);

  const areaPathD = useMemo(() => {
    if (displayStyle !== 'mountain' || visibleSlice.length === 0) return '';
    const baseBottom = (chartGeometry.padTop + chartGeometry.plotH).toFixed(1);
    const firstX = chartGeometry.indexToX(sliceStartIdx).toFixed(1);
    const lastX = chartGeometry.indexToX(sliceStartIdx + visibleSlice.length - 1).toFixed(1);
    return `${linePathD} L${lastX},${baseBottom} L${firstX},${baseBottom} Z`;
  }, [displayStyle, visibleSlice, sliceStartIdx, chartGeometry, linePathD]);

  // CSV Export (ChartIQ feature)
  const handleExportCsv = () => {
    if (rawCandles.length === 0) return;
    const headers = [
      'Date_IST',
      'Time_IST',
      'Open',
      'High',
      'Low',
      'Close',
      'EMA9',
      'EMA20',
      'RSI14',
      '927_EOR',
      '927_EOS',
    ];
    const rows = rawCandles.map((c, i) => [
      c.dateIst,
      c.timeIst,
      c.open.toFixed(2),
      c.high.toFixed(2),
      c.low.toFixed(2),
      c.close.toFixed(2),
      studies.ema9[i] != null ? studies.ema9[i]!.toFixed(2) : '',
      studies.ema20[i] != null ? studies.ema20[i]!.toFixed(2) : '',
      studies.rsi[i] != null ? studies.rsi[i]!.toFixed(2) : '',
      eor924Price.toFixed(2),
      eos924Price.toFixed(2),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NIFTY50_${interval}_${chartData?.istDate || 'live'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleOverlayStudy = (id: OverlayStudyId) => {
    setActiveOverlays((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const togglePaneStudy = (id: PaneStudyId) => {
    setActivePanes((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const eorY = chartGeometry.priceToY(eor924Price);
  const eosY = chartGeometry.priceToY(eos924Price);
  const spotY = chartGeometry.priceToY(analysis.spotPrice);
  const liveEorY = chartGeometry.priceToY(analysis.liveEorPrice);
  const liveEosY = chartGeometry.priceToY(analysis.liveEosPrice);
  const eorPlus1Y = chartGeometry.priceToY(eor924Plus1);
  const eosMinus1Y = chartGeometry.priceToY(eos924Minus1);

  const plotBottom = chartGeometry.padTop + chartGeometry.plotH;
  const eorVisible = eorY >= chartGeometry.padTop - 4 && eorY <= plotBottom + 4;
  const eosVisible = eosY >= chartGeometry.padTop - 4 && eosY <= plotBottom + 4;

  // Prevent right-axis price tags from overlapping
  const rightAxisTags = useMemo(() => {
    const rawTags: Array<{
      id: string;
      rawY: number;
      label: string;
      bg: string;
      fg: string;
    }> = [
      {
        id: 'spot',
        rawY: spotY,
        label: candleCountdown
          ? `${analysis.spotPrice.toFixed(1)} · ${candleCountdown}`
          : `LTP ${analysis.spotPrice.toFixed(1)}`,
        bg: spotChange >= 0 ? '#10b981' : '#f43f5e',
        fg: '#ffffff',
      },
    ];
    if (eorVisible) {
      rawTags.push({
        id: 'eor',
        rawY: eorY,
        label: `9:27 EOR ${eor924Price.toFixed(1)}`,
        bg: '#f59e0b',
        fg: '#0b0f17',
      });
    }
    if (eosVisible) {
      rawTags.push({
        id: 'eos',
        rawY: eosY,
        label: `9:27 EOS ${eos924Price.toFixed(1)}`,
        bg: '#38bdf8',
        fg: '#0b0f17',
      });
    }

    rawTags.sort((a, b) => a.rawY - b.rawY);
    const placed: Array<(typeof rawTags)[number] & { y: number }> = [];
    for (const tag of rawTags) {
      let y = clamp(tag.rawY, chartGeometry.padTop + 9, plotBottom - 9);
      for (const prev of placed) {
        if (Math.abs(y - prev.y) < 19) {
          y = prev.y + 19;
        }
      }
      placed.push({ ...tag, y });
    }
    return placed;
  }, [
    spotY,
    eorY,
    eosY,
    eorVisible,
    eosVisible,
    eor924Price,
    eos924Price,
    analysis.spotPrice,
    spotChange,
    candleCountdown,
    chartGeometry.padTop,
    plotBottom,
  ]);

  const totalStudiesCount = activeOverlays.length + activePanes.length;

  return (
    <section className="bg-[#111722] border border-slate-800/90 rounded-lg">
      {/* Clean ChartIQ Top Toolbar */}
      <div
        ref={menuWrapRef}
        className="px-4 py-2.5 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-2.5 relative z-20"
      >
        {/* Title & Live Spot */}
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-400 shrink-0" />
            <h2 className="text-sm font-semibold text-white whitespace-nowrap">
              NIFTY 50 Pro Chart ({interval})
            </h2>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-400">
            Spot{' '}
            <strong className="text-white">
              {analysis.spotPrice.toLocaleString('en-IN', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </strong>
          </div>
        </div>

        {/* Clean Controls Row */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Periodicity / Timeframe Buttons */}
          <div className="flex items-center gap-0.5 p-0.5 bg-[#0B0F17] border border-slate-800 rounded-md overflow-x-auto max-w-full">
            {INTERVAL_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setIntervalState(opt.id)}
                className={`px-2 py-1 text-[11px] font-mono font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  interval === opt.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowOuterBounds((s) => !s)}
            className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
              showOuterBounds
                ? 'bg-slate-800 border-slate-600 text-slate-100'
                : 'bg-[#0B0F17] border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
            title="Show EOR+1 & EOS-1 outer bounds"
          >
            EOS-1/EOR+1
          </button>

          {!has924Anchor && onLock924 && (
            <button
              type="button"
              onClick={onLock924}
              disabled={locking924}
              className="px-2.5 py-1 text-xs font-medium bg-[#182234] hover:bg-slate-700 text-amber-200 border border-amber-500/40 rounded-md inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Lock className="w-3 h-3 text-amber-400" />
              {locking924 ? 'Locking...' : 'Lock 9:27'}
            </button>
          )}

          {isZoomed && (
            <button
              type="button"
              onClick={resetZoom}
              className="px-2 py-1 text-xs font-medium bg-[#0B0F17] border border-emerald-500/40 text-emerald-300 hover:text-white rounded-md inline-flex items-center gap-1 cursor-pointer"
              title="Reset chart zoom & axis scale"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}

          {/* Compact ChartIQ Options Menu (Styles / Studies / Drawing Tools / Fit 9:24 / CSV) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'options' ? null : 'options'))}
              className={`p-1.5 rounded-md border inline-flex items-center gap-1 transition-colors cursor-pointer ${
                openMenu === 'options' || totalStudiesCount > 0 || showDrawingRail
                  ? 'bg-slate-800 border-emerald-500/45 text-emerald-300'
                  : 'bg-[#0B0F17] border-slate-800 text-slate-300 hover:text-white'
              }`}
              title="ChartIQ Options (Styles, Studies, Drawing Tools, CSV)"
              aria-label="ChartIQ Options"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>

            {openMenu === 'options' && (
              <div className="absolute right-0 mt-1.5 w-64 max-h-[70vh] overflow-y-auto bg-[#111722] border border-slate-700 rounded-lg shadow-2xl py-2 z-30">
                <div className="px-3 pb-1 text-[10px] font-semibold text-slate-500">
                  Quick Chart Tools
                </div>
                <button
                  type="button"
                  onClick={() => setShowDrawingRail((v) => !v)}
                  className="w-full text-left px-3 py-1.5 text-xs flex items-center justify-between text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  <span>Drawing Toolbar</span>
                  <span className={showDrawingRail ? 'text-emerald-400 font-semibold' : 'text-slate-500'}>
                    {showDrawingRail ? 'ON' : 'Off'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setFitEorEos((s) => !s)}
                  className="w-full text-left px-3 py-1.5 text-xs flex items-center justify-between text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  <span>Auto-Fit 9:27 EOR/EOS</span>
                  <span className={fitEorEos ? 'text-emerald-400 font-semibold' : 'text-slate-500'}>
                    {fitEorEos ? 'ON' : 'Off'}
                  </span>
                </button>
                {has924Anchor && (
                  <button
                    type="button"
                    onClick={() => setShowLiveOverlay((s) => !s)}
                    className="w-full text-left px-3 py-1.5 text-xs flex items-center justify-between text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    <span>Live EOR/EOS Overlay</span>
                    <span className={showLiveOverlay ? 'text-emerald-400 font-semibold' : 'text-slate-500'}>
                      {showLiveOverlay ? 'ON' : 'Off'}
                    </span>
                  </button>
                )}
                <div className="px-3 py-1.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyZoom(0.72, 0.75)}
                    className="flex-1 py-1 text-[11px] bg-[#0B0F17] border border-slate-800 rounded text-slate-200 hover:bg-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <ZoomIn className="w-3 h-3" /> Zoom In
                  </button>
                  <button
                    type="button"
                    onClick={() => applyZoom(1.38, 0.75)}
                    className="flex-1 py-1 text-[11px] bg-[#0B0F17] border border-slate-800 rounded text-slate-200 hover:bg-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <ZoomOut className="w-3 h-3" /> Zoom Out
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    disabled={rawCandles.length === 0}
                    className="py-1 px-2 text-[11px] bg-[#0B0F17] border border-slate-800 rounded text-slate-200 hover:bg-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                    title="Export CSV"
                  >
                    <Download className="w-3 h-3" />
                  </button>
                </div>

                <div className="my-1.5 border-t border-slate-800" />
                <div className="px-3 pb-1 text-[10px] font-semibold text-slate-500">
                  Display Style
                </div>
                {DISPLAY_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setDisplayStyle(opt.id);
                      setOpenMenu(null);
                    }}
                    className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between transition-colors cursor-pointer ${
                      displayStyle === opt.id
                        ? 'bg-emerald-600/20 text-emerald-300 font-semibold'
                        : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {displayStyle === opt.id && <span className="text-emerald-400">✓</span>}
                  </button>
                ))}

                <div className="my-1.5 border-t border-slate-800" />
                <div className="px-3 pb-1 text-[10px] font-semibold text-slate-500">
                  Price Overlays
                </div>
                {OVERLAY_STUDY_OPTIONS.map((st) => {
                  const enabled = activeOverlays.includes(st.id);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => toggleOverlayStudy(st.id)}
                      className="w-full text-left px-3 py-1.5 text-xs flex items-center justify-between text-slate-200 hover:bg-slate-800 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <span className="w-2.5 h-0.5 inline-block" style={{ backgroundColor: st.color }} />
                        {st.label}
                      </span>
                      <span className={enabled ? 'text-emerald-400 font-semibold' : 'text-slate-600'}>
                        {enabled ? 'ON' : 'Off'}
                      </span>
                    </button>
                  );
                })}

                <div className="my-1.5 border-t border-slate-800" />
                <div className="px-3 pb-1 text-[10px] font-semibold text-slate-500">
                  Lower Indicator Panes
                </div>
                {PANE_STUDY_OPTIONS.map((st) => {
                  const enabled = activePanes.includes(st.id);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => togglePaneStudy(st.id)}
                      className="w-full text-left px-3 py-1.5 text-xs flex items-center justify-between text-slate-200 hover:bg-slate-800 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Activity className="w-3.5 h-3.5 text-sky-400" />
                        {st.label}
                      </span>
                      <span className={enabled ? 'text-emerald-400 font-semibold' : 'text-slate-600'}>
                        {enabled ? 'ON' : 'Off'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void fetchChart(interval)}
            className="p-1.5 rounded-md bg-[#0B0F17] border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
            title="Refresh chart"
            aria-label="Refresh chart"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="p-1.5 rounded-md bg-[#0B0F17] border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
            title={expanded ? 'Compact height' : 'Expand height'}
            aria-label={expanded ? 'Compact height' : 'Expand height'}
          >
            {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Clean 9:27 EOR/EOS HUD Strip (inspect OHLC appears cleanly on hover only) */}
      <div className="px-4 py-1.5 border-b border-slate-800/70 bg-[#0D131D] flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <div className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3.5 h-0.5 bg-amber-400" aria-hidden="true" />
            <span className="text-amber-300 font-semibold">
              {has924Anchor ? '9:27 EOR' : '9:27 EOR (Live)'} {eor924Price.toFixed(1)}
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3.5 h-0.5 bg-sky-400" aria-hidden="true" />
            <span className="text-sky-300 font-semibold">
              {has924Anchor ? '9:27 EOS' : '9:27 EOS (Live)'} {eos924Price.toFixed(1)}
            </span>
          </div>

          {(analysis.anchor924 || analysis.offsetPts927 !== null) && (
            <span className="text-[11px] text-slate-400">
              ESR VALUE{' '}
              <strong
                className={
                  (analysis.anchor924?.offsetPts927 ?? analysis.offsetPts927 ?? 0) >= 0
                    ? 'text-emerald-300'
                    : 'text-rose-300'
                }
              >
                {(analysis.anchor924?.offsetPts927 ?? analysis.offsetPts927 ?? 0) >= 0 ? '+' : ''}
                {(analysis.anchor924?.offsetPts927 ?? analysis.offsetPts927 ?? 0).toFixed(1)}
              </strong>
            </span>
          )}
        </div>

        {hoverIdx !== null && activeCandle && (
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
            <span className="text-slate-400">{activeCandle.timeIst}</span>
            <span>O {activeCandle.open.toFixed(1)}</span>
            <span className="text-emerald-400">H {activeCandle.high.toFixed(1)}</span>
            <span className="text-rose-400">L {activeCandle.low.toFixed(1)}</span>
            <span
              className={`font-semibold ${
                activeCandle.close >= activeCandle.open ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              C {activeCandle.close.toFixed(1)}
            </span>
          </div>
        )}
      </div>

      {/* Main Chart Body: Optional Left Drawing Rail + Main Price SVG + Optional Lower Panes */}
      <div className="flex bg-[#0B0F17]">
        {/* Optional Left Vertical ChartIQ Drawing Toolbar (hidden by default for full mobile width) */}
        {showDrawingRail && (
          <div
            className="w-10 shrink-0 border-r border-slate-800/80 bg-[#0D131D] py-2 flex flex-col items-center gap-1 select-none"
            aria-label="Chart drawing tools"
          >
            {(
              [
                { id: 'pointer', label: 'Crosshair / Pan', icon: <Crosshair className="w-4 h-4" /> },
                { id: 'trendline', label: 'Trendline (tap/click 2 points)', icon: <TrendingUp className="w-4 h-4" /> },
                { id: 'hline', label: 'Horizontal Line (tap/click price)', icon: <Minus className="w-4 h-4" /> },
                {
                  id: 'fib',
                  label: 'Fibonacci Retracement (2 points)',
                  icon: <span className="text-[11px] font-mono font-bold">Fib</span>,
                },
                { id: 'rect', label: 'Zone Rectangle (2 corners)', icon: <Square className="w-3.5 h-3.5" /> },
                { id: 'measure', label: 'Measure Range (2 points)', icon: <Ruler className="w-4 h-4" /> },
              ] as const
            ).map((tool) => {
              const active = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => {
                    setActiveTool(tool.id);
                    setDraftAnchor(null);
                    setDraftPreview(null);
                  }}
                  title={tool.label}
                  aria-label={tool.label}
                  className={`w-7 h-7 rounded flex items-center justify-center transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {tool.icon}
                </button>
              );
            })}

            <div className="w-5 border-t border-slate-800 my-1" />

            <button
              type="button"
              onClick={() => setMagnetOn((m) => !m)}
              title={`Magnet Snap to OHLC (${magnetOn ? 'ON' : 'OFF'})`}
              aria-label="Toggle Magnet Snap"
              className={`w-7 h-7 rounded flex items-center justify-center transition-colors cursor-pointer ${
                magnetOn
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'text-slate-500 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              <Magnet className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              disabled={drawings.length === 0 && !draftAnchor}
              onClick={() => {
                if (draftAnchor) {
                  setDraftAnchor(null);
                  setDraftPreview(null);
                } else {
                  setDrawings((prev) => prev.slice(0, -1));
                }
              }}
              title="Undo last drawing"
              aria-label="Undo last drawing"
              className="w-7 h-7 rounded flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              disabled={drawings.length === 0 && !draftAnchor}
              onClick={() => {
                setDrawings([]);
                setDraftAnchor(null);
                setDraftPreview(null);
              }}
              title="Clear all drawings"
              aria-label="Clear all drawings"
              className="w-7 h-7 rounded flex items-center justify-center text-slate-400 hover:text-rose-400 hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Right Side: Main SVG Plot + Lower Pane Sub-Charts */}
        <div
          ref={containerRef}
          style={{ touchAction: 'none' }}
          className="flex-1 min-w-0 select-none"
        >
          {activeTool !== 'pointer' && (
            <div className="px-3 py-1 bg-emerald-950/35 border-b border-emerald-800/40 text-[11px] text-emerald-200 flex items-center justify-between gap-2">
              <span>
                {activeTool === 'hline'
                  ? 'Tap or click on the chart to place a Horizontal Line.'
                  : !draftAnchor
                    ? `Drawing ${activeTool.toUpperCase()}: tap/click first anchor point on chart.`
                    : `Tap/click second point to finish ${activeTool.toUpperCase()}.`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setActiveTool('pointer');
                  setDraftAnchor(null);
                  setDraftPreview(null);
                }}
                className="underline font-medium hover:text-white cursor-pointer"
              >
                Done
              </button>
            </div>
          )}

          {error && displayCandles.length === 0 ? (
            <div className="h-[340px] flex flex-col items-center justify-center gap-2 text-xs text-slate-400 px-4 text-center">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void fetchChart(interval)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md cursor-pointer"
              >
                Retry Chart
              </button>
            </div>
          ) : displayCandles.length === 0 ? (
            <div className="h-[385px] flex items-center justify-center text-xs text-slate-400">
              Loading live NIFTY 50 {interval} candles...
            </div>
          ) : (
            <>
              <svg
                ref={svgRef}
                width={chartGeometry.width}
                height={chartGeometry.height}
                viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                onPointerMove={handlePointerMove}
                onPointerLeave={() => {
                  setHoverIdx(null);
                  setDraftPreview(null);
                }}
                onDoubleClick={resetZoom}
                style={{ touchAction: 'none' }}
                className={`block w-full ${
                  activeTool !== 'pointer'
                    ? 'cursor-crosshair'
                    : isDragging
                      ? 'cursor-grabbing'
                      : 'cursor-crosshair'
                }`}
                role="img"
                aria-label="Live NIFTY 50 pro chart with ChartIQ styles, indicators, drawing tools, two-finger pinch zoom, and 9:27 EOR/EOS lines"
              >
                <defs>
                  <clipPath id={clipId}>
                    <rect
                      x={chartGeometry.padLeft}
                      y={chartGeometry.padTop}
                      width={chartGeometry.plotW}
                      height={chartGeometry.plotH}
                    />
                  </clipPath>
                  <linearGradient id={`${clipId}_grad`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Calculated EOR / EOS Horizontal Grid Lines & Right Scale Labels */}
                {chartGeometry.gridTicks.map((tickPrice, i) => {
                  const y = chartGeometry.priceToY(tickPrice);
                  const isSolidEorOrEos =
                    Math.abs(tickPrice - eor924Price) < 0.4 || Math.abs(tickPrice - eos924Price) < 0.4;
                  const collidesWithTag = rightAxisTags.some((tag) => Math.abs(y - tag.y) < 13);
                  return (
                    <g key={`grid-${i}-${tickPrice}`}>
                      {!isSolidEorOrEos && (
                        <line
                          x1={chartGeometry.padLeft}
                          x2={chartGeometry.padLeft + chartGeometry.plotW}
                          y1={y}
                          y2={y}
                          stroke="#334155"
                          strokeOpacity="0.65"
                          strokeWidth="1"
                          strokeDasharray="3 4"
                        />
                      )}
                      {!collidesWithTag && (
                        <text
                          x={chartGeometry.padLeft + chartGeometry.plotW + 8}
                          y={y + 3.5}
                          fill="#94a3b8"
                          fontSize="10"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {tickPrice.toFixed(1)}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Right Y-Axis Divider */}
                <line
                  x1={chartGeometry.padLeft + chartGeometry.plotW}
                  x2={chartGeometry.padLeft + chartGeometry.plotW}
                  y1={chartGeometry.padTop}
                  y2={plotBottom}
                  stroke="#1e293b"
                  strokeWidth="1"
                />

                {/* Clipped Plot Area */}
                <g clipPath={`url(#${clipId})`}>
                  {/* Vertical 09:27 AM IST Anchor Candle Marker */}
                  {anchor924CandleIdx >= 0 && (
                    <g>
                      <line
                        x1={chartGeometry.indexToX(anchor924CandleIdx)}
                        x2={chartGeometry.indexToX(anchor924CandleIdx)}
                        y1={chartGeometry.padTop}
                        y2={plotBottom}
                        stroke="#f59e0b"
                        strokeOpacity="0.45"
                        strokeWidth="1"
                        strokeDasharray="4 4"
                      />
                      <text
                        x={clamp(
                          chartGeometry.indexToX(anchor924CandleIdx) + 5,
                          chartGeometry.padLeft + 4,
                          chartGeometry.padLeft + chartGeometry.plotW - 72
                        )}
                        y={chartGeometry.padTop + 11}
                        fill="#fbbf24"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight="600"
                      >
                        09:27 IST
                      </text>
                    </g>
                  )}

                  {/* Daily Floor Pivots & CPR */}
                  {activeOverlays.includes('pivots') && studies.pivots && (
                    <g>
                      {(
                        [
                          { label: 'R2', val: studies.pivots.r2, color: '#fb7185' },
                          { label: 'R1', val: studies.pivots.r1, color: '#fda4af' },
                          { label: 'TC', val: studies.pivots.tc, color: '#818cf8' },
                          { label: 'PP', val: studies.pivots.pp, color: '#cbd5e1' },
                          { label: 'BC', val: studies.pivots.bc, color: '#818cf8' },
                          { label: 'S1', val: studies.pivots.s1, color: '#6ee7b7' },
                          { label: 'S2', val: studies.pivots.s2, color: '#34d399' },
                        ] as const
                      ).map((lv) => {
                        const y = chartGeometry.priceToY(lv.val);
                        if (y < chartGeometry.padTop || y > plotBottom) return null;
                        return (
                          <g key={`piv-${lv.label}`}>
                            <line
                              x1={chartGeometry.padLeft}
                              x2={chartGeometry.padLeft + chartGeometry.plotW}
                              y1={y}
                              y2={y}
                              stroke={lv.color}
                              strokeOpacity="0.45"
                              strokeWidth="1"
                              strokeDasharray="2 3"
                            />
                            <text
                              x={chartGeometry.padLeft + chartGeometry.plotW - 76}
                              y={y - 3}
                              fill={lv.color}
                              fontSize="9.5"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {lv.label} {lv.val.toFixed(0)}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  )}

                  {/* Outer EOR+1 / EOS-1 Bounds */}
                  {showOuterBounds && eor924Plus1 > 0 && (
                    <g>
                      <line
                        x1={chartGeometry.padLeft}
                        x2={chartGeometry.padLeft + chartGeometry.plotW}
                        y1={eorPlus1Y}
                        y2={eorPlus1Y}
                        stroke="#fb7185"
                        strokeOpacity="0.65"
                        strokeWidth="1"
                        strokeDasharray="3 4"
                      />
                      <text
                        x={chartGeometry.padLeft + 6}
                        y={Math.max(chartGeometry.padTop + 11, eorPlus1Y - 4)}
                        fill="#fda4af"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        EOR+1 ({eor924Plus1.toFixed(1)})
                      </text>
                    </g>
                  )}

                  {showOuterBounds && eos924Minus1 > 0 && (
                    <g>
                      <line
                        x1={chartGeometry.padLeft}
                        x2={chartGeometry.padLeft + chartGeometry.plotW}
                        y1={eosMinus1Y}
                        y2={eosMinus1Y}
                        stroke="#34d399"
                        strokeOpacity="0.65"
                        strokeWidth="1"
                        strokeDasharray="3 4"
                      />
                      <text
                        x={chartGeometry.padLeft + 6}
                        y={Math.min(plotBottom - 5, eosMinus1Y + 12)}
                        fill="#6ee7b7"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        EOS-1 ({eos924Minus1.toFixed(1)})
                      </text>
                    </g>
                  )}

                  {/* 9:27 EOR & EOS Zones + Solid Horizontal Lines */}
                  {eorVisible && (
                    <g>
                      <rect
                        x={chartGeometry.padLeft}
                        y={Math.max(chartGeometry.padTop, eorY - 5)}
                        width={chartGeometry.plotW}
                        height={10}
                        fill="#f59e0b"
                        fillOpacity="0.08"
                      />
                      <line
                        x1={chartGeometry.padLeft}
                        x2={chartGeometry.padLeft + chartGeometry.plotW}
                        y1={eorY}
                        y2={eorY}
                        stroke="#f59e0b"
                        strokeWidth="2"
                      />
                      <text
                        x={chartGeometry.padLeft + 6}
                        y={Math.max(chartGeometry.padTop + 12, eorY - 6)}
                        fill="#fbbf24"
                        fontSize="10.5"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {has924Anchor ? '9:27 EOR' : '9:27 EOR (Live)'} · {eor924Price.toFixed(1)} (Res {eorStrikeLabel})
                      </text>
                    </g>
                  )}

                  {eosVisible && (
                    <g>
                      <rect
                        x={chartGeometry.padLeft}
                        y={Math.max(chartGeometry.padTop, eosY - 5)}
                        width={chartGeometry.plotW}
                        height={10}
                        fill="#38bdf8"
                        fillOpacity="0.08"
                      />
                      <line
                        x1={chartGeometry.padLeft}
                        x2={chartGeometry.padLeft + chartGeometry.plotW}
                        y1={eosY}
                        y2={eosY}
                        stroke="#38bdf8"
                        strokeWidth="2"
                      />
                      <text
                        x={chartGeometry.padLeft + 6}
                        y={Math.min(plotBottom - 6, eosY + 14)}
                        fill="#7dd3fc"
                        fontSize="10.5"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {has924Anchor ? '9:27 EOS' : '9:27 EOS (Live)'} · {eos924Price.toFixed(1)} (Sup {eosStrikeLabel})
                      </text>
                    </g>
                  )}

                  {/* Optional Live Shifted EOR / EOS Comparison Lines */}
                  {showLiveOverlay && has924Anchor && (
                    <g>
                      <line
                        x1={chartGeometry.padLeft}
                        x2={chartGeometry.padLeft + chartGeometry.plotW}
                        y1={liveEorY}
                        y2={liveEorY}
                        stroke="#fb923c"
                        strokeOpacity="0.7"
                        strokeWidth="1.2"
                        strokeDasharray="5 4"
                      />
                      <line
                        x1={chartGeometry.padLeft}
                        x2={chartGeometry.padLeft + chartGeometry.plotW}
                        y1={liveEosY}
                        y2={liveEosY}
                        stroke="#2dd4bf"
                        strokeOpacity="0.7"
                        strokeWidth="1.2"
                        strokeDasharray="5 4"
                      />
                    </g>
                  )}

                  {/* Bollinger Bands Overlay */}
                  {activeOverlays.includes('bb') && studies.bb.length > 0 && (
                    <g fill="none">
                      <path
                        d={buildSeriesPath(studies.bb.map((b) => b.upper))}
                        stroke="#60a5fa"
                        strokeOpacity="0.65"
                        strokeWidth="1.1"
                      />
                      <path
                        d={buildSeriesPath(studies.bb.map((b) => b.middle))}
                        stroke="#93c5fd"
                        strokeOpacity="0.45"
                        strokeWidth="1"
                        strokeDasharray="3 3"
                      />
                      <path
                        d={buildSeriesPath(studies.bb.map((b) => b.lower))}
                        stroke="#60a5fa"
                        strokeOpacity="0.65"
                        strokeWidth="1.1"
                      />
                    </g>
                  )}

                  {/* Moving Averages & Session TWAP Overlays */}
                  {activeOverlays.includes('sma20') && (
                    <path
                      d={buildSeriesPath(studies.sma20)}
                      fill="none"
                      stroke="#e2e8f0"
                      strokeOpacity="0.75"
                      strokeWidth="1.2"
                    />
                  )}
                  {activeOverlays.includes('twap') && (
                    <path
                      d={buildSeriesPath(studies.twap)}
                      fill="none"
                      stroke="#f472b6"
                      strokeWidth="1.3"
                      strokeDasharray="4 2"
                    />
                  )}
                  {activeOverlays.includes('ema50') && (
                    <path
                      d={buildSeriesPath(studies.ema50)}
                      fill="none"
                      stroke="#a855f7"
                      strokeWidth="1.3"
                    />
                  )}
                  {activeOverlays.includes('ema20') && (
                    <path
                      d={buildSeriesPath(studies.ema20)}
                      fill="none"
                      stroke="#f59e0b"
                      strokeOpacity="0.85"
                      strokeWidth="1.3"
                    />
                  )}
                  {activeOverlays.includes('ema9') && (
                    <path
                      d={buildSeriesPath(studies.ema9)}
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth="1.3"
                    />
                  )}

                  {/* Supertrend (10, 3) Colored Trailing Segments */}
                  {activeOverlays.includes('supertrend') && studies.supertrend.length > 0 && (
                    <g fill="none">
                      {visibleSlice.map((_, i) => {
                        const gIdx = sliceStartIdx + i;
                        if (gIdx === 0) return null;
                        const prev = studies.supertrend[gIdx - 1];
                        const cur = studies.supertrend[gIdx];
                        if (!prev?.value || !cur?.value) return null;
                        return (
                          <line
                            key={`st-${gIdx}`}
                            x1={chartGeometry.indexToX(gIdx - 1)}
                            x2={chartGeometry.indexToX(gIdx)}
                            y1={chartGeometry.priceToY(prev.value)}
                            y2={chartGeometry.priceToY(cur.value)}
                            stroke={cur.direction === 1 ? '#10b981' : '#f43f5e'}
                            strokeWidth="1.6"
                          />
                        );
                      })}
                    </g>
                  )}

                  {/* ChartIQ Price Display Styles */}
                  {displayStyle === 'mountain' || displayStyle === 'line' ? (
                    <g>
                      {displayStyle === 'mountain' && (
                        <path d={areaPathD} fill={`url(#${clipId}_grad)`} />
                      )}
                      <path
                        d={linePathD}
                        fill="none"
                        stroke="#10b981"
                        strokeWidth="2"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    </g>
                  ) : displayStyle === 'ohlc_bar' ? (
                    <g>
                      {visibleSlice.map((c, idx) => {
                        const globalIdx = sliceStartIdx + idx;
                        const x = chartGeometry.indexToX(globalIdx);
                        const bullish = c.close >= c.open;
                        const color = bullish ? '#10b981' : '#f43f5e';
                        const tick = clamp(chartGeometry.stepX * 0.34, 2, 7);
                        return (
                          <g key={`bar-${c.timeMs}-${globalIdx}`}>
                            <line
                              x1={x}
                              x2={x}
                              y1={chartGeometry.priceToY(c.high)}
                              y2={chartGeometry.priceToY(c.low)}
                              stroke={color}
                              strokeWidth="1.5"
                            />
                            <line
                              x1={x - tick}
                              x2={x}
                              y1={chartGeometry.priceToY(c.open)}
                              y2={chartGeometry.priceToY(c.open)}
                              stroke={color}
                              strokeWidth="1.5"
                            />
                            <line
                              x1={x}
                              x2={x + tick}
                              y1={chartGeometry.priceToY(c.close)}
                              y2={chartGeometry.priceToY(c.close)}
                              stroke={color}
                              strokeWidth="1.5"
                            />
                          </g>
                        );
                      })}
                    </g>
                  ) : (
                    <g>
                      {visibleSlice.map((c, idx) => {
                        const globalIdx = sliceStartIdx + idx;
                        const x = chartGeometry.indexToX(globalIdx);
                        const bullish = c.close >= c.open;
                        const color = bullish ? '#10b981' : '#f43f5e';
                        const yHigh = chartGeometry.priceToY(c.high);
                        const yLow = chartGeometry.priceToY(c.low);
                        const yOpen = chartGeometry.priceToY(c.open);
                        const yClose = chartGeometry.priceToY(c.close);
                        const bodyTop = Math.min(yOpen, yClose);
                        const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
                        const candleW = clamp(chartGeometry.stepX * 0.66, 2, 22);
                        const wickW = clamp(candleW * 0.16, 1.1, 2.2);
                        const isHovered = hoverIdx === globalIdx;
                        const hollowBull = displayStyle === 'hollow' && bullish;

                        return (
                          <g
                            key={`c-${c.timeMs}-${globalIdx}`}
                            opacity={hoverIdx !== null && !isHovered ? 0.78 : 1}
                          >
                            <line
                              x1={x}
                              x2={x}
                              y1={yHigh}
                              y2={yLow}
                              stroke={color}
                              strokeWidth={isHovered ? wickW + 0.6 : wickW}
                            />
                            <rect
                              x={x - candleW / 2}
                              y={bodyTop}
                              width={candleW}
                              height={bodyH}
                              fill={hollowBull ? '#0B0F17' : color}
                              stroke={hollowBull ? color : undefined}
                              strokeWidth={hollowBull ? 1.4 : undefined}
                              rx={0.5}
                            />
                          </g>
                        );
                      })}
                    </g>
                  )}

                  {/* User Drawings + Active Draft Preview */}
                  {[
                    ...drawings,
                    ...(draftAnchor && draftPreview && activeTool !== 'pointer' && activeTool !== 'hline'
                      ? [{ id: '__draft__', type: activeTool, a: draftAnchor, b: draftPreview } as SavedDrawing]
                      : []),
                  ].map((d) => {
                    if (d.type === 'hline') {
                      const y = chartGeometry.priceToY(d.price);
                      if (y < chartGeometry.padTop || y > plotBottom) return null;
                      return (
                        <g key={d.id}>
                          <line
                            x1={chartGeometry.padLeft}
                            x2={chartGeometry.padLeft + chartGeometry.plotW}
                            y1={y}
                            y2={y}
                            stroke="#a855f7"
                            strokeWidth="1.5"
                          />
                          <text
                            x={chartGeometry.padLeft + 8}
                            y={y - 4}
                            fill="#d8b4fe"
                            fontSize="10"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            Line {d.price.toFixed(1)}
                          </text>
                        </g>
                      );
                    }

                    const x1 = chartGeometry.indexToX(timeMsToIndex(d.a.timeMs));
                    const y1 = chartGeometry.priceToY(d.a.price);
                    const x2 = chartGeometry.indexToX(timeMsToIndex(d.b.timeMs));
                    const y2 = chartGeometry.priceToY(d.b.price);

                    if (d.type === 'trendline') {
                      return (
                        <g key={d.id}>
                          <line
                            x1={x1}
                            x2={x2}
                            y1={y1}
                            y2={y2}
                            stroke="#e2e8f0"
                            strokeWidth="1.7"
                          />
                          <circle cx={x1} cy={y1} r="3" fill="#38bdf8" />
                          <circle cx={x2} cy={y2} r="3" fill="#38bdf8" />
                        </g>
                      );
                    }

                    if (d.type === 'rect') {
                      const rx = Math.min(x1, x2);
                      const ry = Math.min(y1, y2);
                      const rw = Math.max(4, Math.abs(x2 - x1));
                      const rh = Math.max(4, Math.abs(y2 - y1));
                      return (
                        <rect
                          key={d.id}
                          x={rx}
                          y={ry}
                          width={rw}
                          height={rh}
                          fill="#38bdf8"
                          fillOpacity="0.12"
                          stroke="#38bdf8"
                          strokeWidth="1.2"
                        />
                      );
                    }

                    if (d.type === 'measure') {
                      const ptsDiff = d.b.price - d.a.price;
                      const pctDiff = d.a.price > 0 ? (ptsDiff / d.a.price) * 100 : 0;
                      const barsDiff = Math.abs(timeMsToIndex(d.b.timeMs) - timeMsToIndex(d.a.timeMs));
                      const rx = Math.min(x1, x2);
                      const ry = Math.min(y1, y2);
                      const rw = Math.max(4, Math.abs(x2 - x1));
                      const rh = Math.max(4, Math.abs(y2 - y1));
                      const isPos = ptsDiff >= 0;
                      return (
                        <g key={d.id}>
                          <rect
                            x={rx}
                            y={ry}
                            width={rw}
                            height={rh}
                            fill={isPos ? '#10b981' : '#f43f5e'}
                            fillOpacity="0.14"
                            stroke={isPos ? '#10b981' : '#f43f5e'}
                            strokeWidth="1.2"
                          />
                          <text
                            x={rx + 6}
                            y={Math.max(chartGeometry.padTop + 14, ry + 14)}
                            fill="#ffffff"
                            fontSize="10"
                            fontWeight="700"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {isPos ? '+' : ''}
                            {ptsDiff.toFixed(1)}p ({pctDiff.toFixed(2)}%) · {barsDiff}b
                          </text>
                        </g>
                      );
                    }

                    // Fibonacci Retracement (0%, 23.6%, 38.2%, 50%, 61.8%, 78.6%, 100%)
                    const leftX = Math.min(x1, x2);
                    const rightX = Math.max(x1, x2, leftX + 60);
                    const span = d.b.price - d.a.price;
                    const levels = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
                    return (
                      <g key={d.id}>
                        <line
                          x1={x1}
                          x2={x2}
                          y1={y1}
                          y2={y2}
                          stroke="#94a3b8"
                          strokeDasharray="3 3"
                          strokeWidth="1"
                        />
                        {levels.map((r) => {
                          const p = d.a.price + span * r;
                          const fy = chartGeometry.priceToY(p);
                          const color = r === 0.5 || r === 0.618 ? '#fbbf24' : '#94a3b8';
                          return (
                            <g key={`${d.id}-fib-${r}`}>
                              <line
                                x1={leftX}
                                x2={rightX}
                                y1={fy}
                                y2={fy}
                                stroke={color}
                                strokeWidth={r === 0.5 || r === 0.618 ? 1.4 : 1}
                              />
                              <text
                                x={leftX + 4}
                                y={fy - 3}
                                fill={color}
                                fontSize="9.5"
                                fontFamily="JetBrains Mono, monospace"
                              >
                                {(r * 100).toFixed(1)}% ({p.toFixed(1)})
                              </text>
                            </g>
                          );
                        })}
                      </g>
                    );
                  })}

                  {/* Current Spot Reference Dotted Line */}
                  <line
                    x1={chartGeometry.padLeft}
                    x2={chartGeometry.padLeft + chartGeometry.plotW}
                    y1={spotY}
                    y2={spotY}
                    stroke={spotChange >= 0 ? '#10b981' : '#f43f5e'}
                    strokeOpacity="0.85"
                    strokeWidth="1"
                    strokeDasharray="2 3"
                  />

                  {/* Edge indicators if deeply zoomed past EOR or EOS */}
                  {!eorVisible && (
                    <text
                      x={chartGeometry.padLeft + 6}
                      y={eorY < chartGeometry.padTop ? chartGeometry.padTop + 12 : plotBottom - 6}
                      fill="#fbbf24"
                      fontSize="10"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {eorY < chartGeometry.padTop ? '▲' : '▼'} 9:27 EOR {eor924Price.toFixed(1)}
                    </text>
                  )}
                  {!eosVisible && (
                    <text
                      x={chartGeometry.padLeft + 6}
                      y={eosY < chartGeometry.padTop ? chartGeometry.padTop + 24 : plotBottom - 6}
                      fill="#7dd3fc"
                      fontSize="10"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {eosY < chartGeometry.padTop ? '▲' : '▼'} 9:27 EOS {eos924Price.toFixed(1)}
                    </text>
                  )}

                  {/* Interactive Crosshair */}
                  {hoverIdx !== null && displayCandles[hoverIdx] && (
                    <g pointerEvents="none">
                      <line
                        x1={chartGeometry.indexToX(hoverIdx)}
                        x2={chartGeometry.indexToX(hoverIdx)}
                        y1={chartGeometry.padTop}
                        y2={plotBottom}
                        stroke="#94a3b8"
                        strokeOpacity="0.45"
                        strokeWidth="1"
                        strokeDasharray="3 3"
                      />
                      <line
                        x1={chartGeometry.padLeft}
                        x2={chartGeometry.padLeft + chartGeometry.plotW}
                        y1={chartGeometry.priceToY(displayCandles[hoverIdx].close)}
                        y2={chartGeometry.priceToY(displayCandles[hoverIdx].close)}
                        stroke="#94a3b8"
                        strokeOpacity="0.35"
                        strokeWidth="1"
                        strokeDasharray="3 3"
                      />
                      <circle
                        cx={chartGeometry.indexToX(hoverIdx)}
                        cy={chartGeometry.priceToY(displayCandles[hoverIdx].close)}
                        r="3.5"
                        fill="#ffffff"
                        stroke="#0b0f17"
                        strokeWidth="1.5"
                      />
                    </g>
                  )}
                </g>

                {/* Interactive Right Y-Axis Drag Zone (Touch or Mouse drag Up/Down to stretch/compress vertical price scale) */}
                <rect
                  x={chartGeometry.padLeft + chartGeometry.plotW}
                  y={chartGeometry.padTop}
                  width={chartGeometry.padRight}
                  height={chartGeometry.plotH}
                  fill={activeAxisDrag === 'y' ? 'rgba(56, 189, 248, 0.08)' : 'transparent'}
                  style={{ cursor: 'ns-resize' }}
                />

                {/* Interactive Bottom X-Axis Time-Frame Drag Zone (Touch or Mouse drag Left/Right to stretch/compress time scale) */}
                <rect
                  x={chartGeometry.padLeft}
                  y={plotBottom}
                  width={chartGeometry.plotW}
                  height={chartGeometry.padBottom}
                  fill={activeAxisDrag === 'x' ? 'rgba(16, 185, 129, 0.08)' : 'transparent'}
                  style={{ cursor: 'ew-resize' }}
                />

                {/* Right Y-Axis Tags for 9:27 EOR, 9:27 EOS, and Live Spot */}
                {rightAxisTags.map((tag) => (
                  <g
                    key={tag.id}
                    pointerEvents="none"
                    transform={`translate(${chartGeometry.padLeft + chartGeometry.plotW + 3}, ${tag.y})`}
                  >
                    <rect x={0} y={-9} width={90} height={18} rx={3} fill={tag.bg} />
                    <text
                      x={4}
                      y={3.5}
                      fill={tag.fg}
                      fontSize="9"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {tag.label}
                    </text>
                  </g>
                ))}

                {/* X-Axis IST Time Labels */}
                <line
                  x1={chartGeometry.padLeft}
                  x2={chartGeometry.padLeft + chartGeometry.plotW}
                  y1={plotBottom}
                  y2={plotBottom}
                  stroke="#1e293b"
                  strokeWidth="1"
                  pointerEvents="none"
                />
                {chartGeometry.xTicks.map((t, i) => {
                  const x = chartGeometry.indexToX(t.idx);
                  if (x < chartGeometry.padLeft + 10 || x > chartGeometry.padLeft + chartGeometry.plotW - 10) {
                    return null;
                  }
                  return (
                    <text
                      key={`xtick-${i}-${t.idx}`}
                      x={x}
                      y={plotBottom + 17}
                      textAnchor="middle"
                      fill="#64748b"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                      pointerEvents="none"
                    >
                      {t.label}
                    </text>
                  );
                })}
              </svg>

              {/* Lower ChartIQ Indicator Sub-Panes (RSI 14, MACD, ATR) */}
              {activePanes.includes('rsi') && studies.rsi.length > 0 && (
                <div className="border-t border-slate-800/80 px-0 pt-1">
                  <div className="px-3 flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <span>RSI (14)</span>
                    <span className="text-sky-300 font-semibold">
                      {studies.rsi[activeIdx] != null ? studies.rsi[activeIdx]!.toFixed(1) : '—'}
                    </span>
                  </div>
                  <svg
                    width={chartGeometry.width}
                    height={72}
                    viewBox={`0 0 ${chartGeometry.width} 72`}
                    className="block w-full"
                  >
                    {[30, 50, 70].map((lvl) => {
                      const y = 8 + ((100 - lvl) / 100) * 56;
                      return (
                        <g key={`rsi-grid-${lvl}`}>
                          <line
                            x1={chartGeometry.padLeft}
                            x2={chartGeometry.padLeft + chartGeometry.plotW}
                            y1={y}
                            y2={y}
                            stroke={lvl === 50 ? '#334155' : '#475569'}
                            strokeOpacity="0.45"
                            strokeDasharray="2 3"
                          />
                          <text
                            x={chartGeometry.padLeft + chartGeometry.plotW + 8}
                            y={y + 3}
                            fill="#64748b"
                            fontSize="9"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {lvl}
                          </text>
                        </g>
                      );
                    })}
                    <path
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth="1.5"
                      d={(() => {
                        let d = '';
                        let started = false;
                        for (let i = sliceStartIdx; i <= sliceEndIdx; i++) {
                          const v = studies.rsi[i];
                          if (v == null) {
                            started = false;
                            continue;
                          }
                          const x = chartGeometry.indexToX(i).toFixed(1);
                          const y = (8 + ((100 - v) / 100) * 56).toFixed(1);
                          d += `${started ? 'L' : 'M'}${x},${y} `;
                          started = true;
                        }
                        return d.trim();
                      })()}
                    />
                  </svg>
                </div>
              )}

              {activePanes.includes('macd') && studies.macd.length > 0 && (() => {
                let minV = -1;
                let maxV = 1;
                for (let i = sliceStartIdx; i <= sliceEndIdx; i++) {
                  const m = studies.macd[i];
                  if (!m) continue;
                  if (m.macd != null) {
                    minV = Math.min(minV, m.macd);
                    maxV = Math.max(maxV, m.macd);
                  }
                  if (m.signal != null) {
                    minV = Math.min(minV, m.signal);
                    maxV = Math.max(maxV, m.signal);
                  }
                  if (m.histogram != null) {
                    minV = Math.min(minV, m.histogram);
                    maxV = Math.max(maxV, m.histogram);
                  }
                }
                const span = Math.max(2, maxV - minV);
                const toY = (v: number) => 8 + ((maxV - v) / span) * 60;
                const zeroY = toY(0);
                const curM = studies.macd[activeIdx];
                return (
                  <div className="border-t border-slate-800/80 pt-1">
                    <div className="px-3 flex items-center justify-between text-[10px] font-mono text-slate-400">
                      <span>MACD (12, 26, 9)</span>
                      <span>
                        <span className="text-sky-300">
                          {curM?.macd != null ? curM.macd.toFixed(1) : '—'}
                        </span>
                        <span className="text-slate-600 mx-1.5">/</span>
                        <span className="text-amber-300">
                          {curM?.signal != null ? curM.signal.toFixed(1) : '—'}
                        </span>
                      </span>
                    </div>
                    <svg
                      width={chartGeometry.width}
                      height={76}
                      viewBox={`0 0 ${chartGeometry.width} 76`}
                      className="block w-full"
                    >
                      <line
                        x1={chartGeometry.padLeft}
                        x2={chartGeometry.padLeft + chartGeometry.plotW}
                        y1={zeroY}
                        y2={zeroY}
                        stroke="#475569"
                        strokeDasharray="2 3"
                      />
                      {visibleSlice.map((_, idx) => {
                        const gIdx = sliceStartIdx + idx;
                        const h = studies.macd[gIdx]?.histogram;
                        if (h == null) return null;
                        const x = chartGeometry.indexToX(gIdx);
                        const y = toY(h);
                        const bw = clamp(chartGeometry.stepX * 0.55, 1.5, 14);
                        return (
                          <rect
                            key={`mh-${gIdx}`}
                            x={x - bw / 2}
                            y={Math.min(zeroY, y)}
                            width={bw}
                            height={Math.max(1, Math.abs(y - zeroY))}
                            fill={h >= 0 ? '#10b981' : '#f43f5e'}
                            fillOpacity="0.65"
                          />
                        );
                      })}
                      <path
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth="1.3"
                        d={(() => {
                          let d = '';
                          let started = false;
                          for (let i = sliceStartIdx; i <= sliceEndIdx; i++) {
                            const v = studies.macd[i]?.macd;
                            if (v == null) {
                              started = false;
                              continue;
                            }
                            d += `${started ? 'L' : 'M'}${chartGeometry.indexToX(i).toFixed(1)},${toY(v).toFixed(1)} `;
                            started = true;
                          }
                          return d.trim();
                        })()}
                      />
                      <path
                        fill="none"
                        stroke="#f59e0b"
                        strokeWidth="1.3"
                        d={(() => {
                          let d = '';
                          let started = false;
                          for (let i = sliceStartIdx; i <= sliceEndIdx; i++) {
                            const v = studies.macd[i]?.signal;
                            if (v == null) {
                              started = false;
                              continue;
                            }
                            d += `${started ? 'L' : 'M'}${chartGeometry.indexToX(i).toFixed(1)},${toY(v).toFixed(1)} `;
                            started = true;
                          }
                          return d.trim();
                        })()}
                      />
                    </svg>
                  </div>
                );
              })()}

              {activePanes.includes('atr') && studies.atr.length > 0 && (() => {
                let minV = Infinity;
                let maxV = -Infinity;
                for (let i = sliceStartIdx; i <= sliceEndIdx; i++) {
                  const v = studies.atr[i];
                  if (v == null) continue;
                  minV = Math.min(minV, v);
                  maxV = Math.max(maxV, v);
                }
                if (!Number.isFinite(minV)) {
                  minV = 0;
                  maxV = 20;
                }
                const span = Math.max(1, maxV - minV);
                const toY = (v: number) => 8 + ((maxV - v) / span) * 48;
                return (
                  <div className="border-t border-slate-800/80 pt-1">
                    <div className="px-3 flex items-center justify-between text-[10px] font-mono text-slate-400">
                      <span>ATR (14)</span>
                      <span className="text-amber-300 font-semibold">
                        {studies.atr[activeIdx] != null ? studies.atr[activeIdx]!.toFixed(1) : '—'}
                      </span>
                    </div>
                    <svg
                      width={chartGeometry.width}
                      height={64}
                      viewBox={`0 0 ${chartGeometry.width} 64`}
                      className="block w-full"
                    >
                      <path
                        fill="none"
                        stroke="#f59e0b"
                        strokeWidth="1.4"
                        d={(() => {
                          let d = '';
                          let started = false;
                          for (let i = sliceStartIdx; i <= sliceEndIdx; i++) {
                            const v = studies.atr[i];
                            if (v == null) {
                              started = false;
                              continue;
                            }
                            d += `${started ? 'L' : 'M'}${chartGeometry.indexToX(i).toFixed(1)},${toY(v).toFixed(1)} `;
                            started = true;
                          }
                          return d.trim();
                        })()}
                      />
                    </svg>
                  </div>
                );
              })()}
            </>
          )}
        </div>
      </div>
    </section>
  );
};
