import { GoogleGenAI } from '@google/genai';
import cookieParser from 'cookie-parser';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  buildGoogleAppsScriptManifestJson,
  buildGoogleAppsScriptTemplate,
} from './server/appsScriptTemplate.ts';
import {
  alignMarketNewsWithClock,
  fetchIndiaBusinessMarketNews,
} from './server/marketNewsService.ts';
import {
  addSheetTradePlan,
  configureAppsScriptBridge,
  connectGoogleSheetsSession,
  deleteSheetDateData,
  deleteSheetTradePlan,
  disconnectAppsScriptBridge,
  disconnectGoogleSheetsSession,
  flushPendingSyncQueueViaBridge,
  getBridgeConfigPublic,
  getBridgeSecret,
  getConnectedGoogleSheetsToken,
  getConnectedUserEmail,
  getGoogleSheetsStatus,
  getIstClockDetails,
  getManualEsrForDate,
  getRestored924AnchorFromSheets,
  getServerPaperBook,
  getServerRestoredAnchorRecord,
  getServerRunnerTelemetry,
  hasActiveGoogleSheetsToken,
  hydrateFromAppsScriptBridge,
  listSheetSnapshots,
  listSheetTradePlans,
  LOG_INTERVAL_MINUTES,
  record924AnchorToGoogleSheets,
  recordServerTelemetryTick,
  recordSnapshotToGoogleSheets,
  runBackgroundGoogleSheetsAutoSaveTick,
  runServerPaperTradingTick,
  setConnectedUserEmail,
  setManualEsrForDate,
  setServerAnchorRecord,
  setServerPaperBook,
  syncFromGoogleSheets,
  syncSharedAppStateToBridge,
  type TradePlanStatus,
  updateGoogleSheetsTokenInMemory,
  updateSheetTradePlanStatus,
} from './server/googleSheetsStorage.ts';
import { type MarketNewsResult } from './src/lib/marketNews.ts';
import {
  getSessionCookieOptions,
  readSessionFromRequest,
  SESSION_COOKIE_NAME,
  signSessionCookie,
  type VerifiedSessionUser,
} from './server/sessionAuth.ts';
import type { AiBrainRequestPayload, AiBrainResponse } from './src/lib/aiTradeBrain.ts';
import type { AnalysisBasis, IndexSymbol, OptionChainPayload, StrikeRow } from './src/lib/ltpEngine.ts';
import type { PaperBookState } from './src/lib/paperTrading.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_SYMBOLS = new Set<IndexSymbol>(['NIFTY']);

const SYMBOL_CONFIG: Record<
  IndexSymbol,
  { step: number; defaultLot: number; growwSlug: string; yahooTicker: string }
> = {
  NIFTY: {
    step: 50,
    defaultLot: 65,
    growwSlug: 'nifty',
    yahooTicker: '^NSEI',
  },
};

const BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
};

interface CacheEntry {
  data: OptionChainPayload;
  fetchedAt: number;
}
const chainCache = new Map<string, CacheEntry>();

// Server-side rolling 3.5-hour history of REAL live NSE snapshots per symbol+expiry
export interface LiveHistoryPoint {
  capturedAtMs: number;
  timestamp: string;
  symbol: IndexSymbol;
  expiryDate: string;
  spotPrice: number;
  spotChange?: number;
  lotSize: number;
  source: OptionChainPayload['source'];
  strikes: StrikeRow[];
}

const HISTORY_RETENTION_MS = 270 * 60 * 1000; // 4.5 hours so 15m..4h Option Chain & Market Rukh lookbacks have real data
const MIN_HISTORY_GAP_MS = 20_000; // Store at most once every 20s per symbol/expiry (~630 compact frames max)
const liveHistoryMap = new Map<string, LiveHistoryPoint[]>();

function recordLiveHistoryPoint(payload: OptionChainPayload) {
  const key = `${payload.symbol}:${payload.expiryDate}`;
  const now = Date.now();
  const list = liveHistoryMap.get(key) ?? [];
  const last = list[list.length - 1];

  if (!last || now - last.capturedAtMs >= MIN_HISTORY_GAP_MS) {
    // Store the active ±12 strikes around spot to keep memory compact and fast
    const step = SYMBOL_CONFIG[payload.symbol].step;
    const atm = Math.round(payload.spotPrice / step) * step;
    const compactStrikes = payload.strikes.filter((s) => Math.abs(s.strike - atm) <= step * 12);

    list.push({
      capturedAtMs: now,
      timestamp: payload.timestamp,
      symbol: payload.symbol,
      expiryDate: payload.expiryDate,
      spotPrice: payload.spotPrice,
      spotChange: payload.spotChange,
      lotSize: payload.lotSize ?? SYMBOL_CONFIG[payload.symbol].defaultLot,
      source: payload.source,
      strikes: compactStrikes.length > 0 ? compactStrikes : payload.strikes.slice(0, 25),
    });

    const cutoff = now - HISTORY_RETENTION_MS;
    const trimmed = list.filter((p) => p.capturedAtMs >= cutoff);
    liveHistoryMap.set(key, trimmed);
  }
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 6500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function formatIstTime(date = new Date()): string {
  return (
    date.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      timeZone: 'Asia/Kolkata',
    }) + ' IST'
  );
}

function getIstClock(date = new Date()): {
  dateKey: string;
  hour: number;
  minute: number;
  second: number;
  timeLabel: string;
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const yyyy = get('year');
  const mm = get('month');
  const dd = get('day');
  const hh = Number(get('hour'));
  const mi = Number(get('minute'));
  const ss = Number(get('second'));

  return {
    dateKey: `${yyyy}-${mm}-${dd}`,
    hour: hh,
    minute: mi,
    second: ss,
    timeLabel: `${String(hh).padStart(2, '0')}:${String(mi).padStart(2, '0')}:${String(ss).padStart(2, '0')} IST`,
  };
}

export interface Anchor924Record {
  symbol: IndexSymbol;
  istDate: string;
  capturedAtMs: number;
  capturedAtLabel: string;
  capturedType: 'exact_927' | 'exact_924' | 'manual_lock';
  payload: OptionChainPayload;
}

// Stores today's 09:27 AM IST option chain anchor per symbol (keyed by `${symbol}:${istDate}`)
const anchor924Store = new Map<string, Anchor924Record>();
const latestPayloadBySymbol = new Map<IndexSymbol, OptionChainPayload>();

function getAnchorPayloadMap(dateKey: string): Map<IndexSymbol, OptionChainPayload> {
  const map = new Map<IndexSymbol, OptionChainPayload>();
  for (const sym of ['NIFTY'] as IndexSymbol[]) {
    const rec = anchor924Store.get(`${sym}:${dateKey}`);
    if (rec?.payload) {
      map.set(sym, rec.payload);
    } else {
      const serverAnchor = getServerRestoredAnchorRecord();
      if (serverAnchor && serverAnchor.istDate === dateKey && serverAnchor.payload.symbol === sym) {
        anchor924Store.set(`${sym}:${dateKey}`, {
          symbol: sym,
          istDate: dateKey,
          capturedAtMs: Date.now(),
          capturedAtLabel: serverAnchor.capturedAtLabel,
          capturedType: serverAnchor.capturedType,
          payload: serverAnchor.payload,
        });
        map.set(sym, serverAnchor.payload);
      } else {
        const restored = getRestored924AnchorFromSheets(sym, dateKey);
        if (restored) {
          anchor924Store.set(`${sym}:${dateKey}`, {
            symbol: sym,
            istDate: dateKey,
            capturedAtMs: Date.now(),
            capturedAtLabel: restored.timestamp,
            capturedType: 'exact_927',
            payload: restored,
          });
          map.set(sym, restored);
        }
      }
    }
  }
  return map;
}

function maybeRecord924Anchor(payload: OptionChainPayload) {
  latestPayloadBySymbol.set(payload.symbol, payload);
  const clock = getIstClock();
  const key = `${payload.symbol}:${clock.dateKey}`;
  if (anchor924Store.has(key)) return;

  // Automatically lock the real live fetch right at 09:25 AM IST (09:25:00 - 09:25:59)
  if (clock.hour === 9 && clock.minute === 25) {
    const rec: Anchor924Record = {
      symbol: payload.symbol,
      istDate: clock.dateKey,
      capturedAtMs: Date.now(),
      capturedAtLabel: clock.timeLabel,
      capturedType: 'exact_927',
      payload,
    };
    anchor924Store.set(key, rec);
    setServerAnchorRecord({
      istDate: clock.dateKey,
      capturedAtLabel: clock.timeLabel,
      capturedType: 'exact_927',
      payload,
    });
    void record924AnchorToGoogleSheets(payload);
    console.log(`[9:25 AM IST Anchor] Automatically locked ${payload.symbol} at ${clock.timeLabel}`);
  }
}

// Estimate Black-Scholes Implied Volatility when an exchange feed omits IV
function normalCdf(x: number): number {
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;
  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x) / Math.sqrt(2);
  const t = 1 / (1 + p * absX);
  const y = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-absX * absX);
  return 0.5 * (1 + sign * y);
}

function estimateIvPct(
  optionPrice: number,
  spot: number,
  strike: number,
  yearsToExpiry: number,
  isCall: boolean
): number {
  if (optionPrice <= 0.1 || spot <= 0 || strike <= 0 || yearsToExpiry <= 0) return 0;
  const r = 0.065; // India ~6.5% risk-free rate
  const intrinsic = isCall ? Math.max(0, spot - strike) : Math.max(0, strike - spot);
  if (optionPrice <= intrinsic + 0.05) return 0;

  let lo = 0.03;
  let hi = 1.8;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) * 0.5;
    const sqrtT = Math.sqrt(yearsToExpiry);
    const d1 = (Math.log(spot / strike) + (r + 0.5 * mid * mid) * yearsToExpiry) / (mid * sqrtT);
    const d2 = d1 - mid * sqrtT;
    const price = isCall
      ? spot * normalCdf(d1) - strike * Math.exp(-r * yearsToExpiry) * normalCdf(d2)
      : strike * Math.exp(-r * yearsToExpiry) * normalCdf(-d2) - spot * normalCdf(-d1);
    if (price > optionPrice) hi = mid;
    else lo = mid;
  }
  return Math.round(((lo + hi) * 50) * 100) / 100;
}

function computeYearsToExpiry(expiryIso: string): number {
  const parsed = Date.parse(`${expiryIso}T10:00:00Z`); // 15:30 IST = 10:00 UTC
  if (Number.isNaN(parsed)) return 5 / 365;
  const diffMs = Math.max(60 * 60 * 1000, parsed - Date.now());
  return diffMs / (365 * 24 * 60 * 60 * 1000);
}

// --- Real Live NSE Option Chain Relay via Groww Derivatives Feed (direct NSE contract tokens) ---

interface GrowwOptionLeg {
  strikePrice?: number;
  ltp?: number;
  open?: number;
  close?: number;
  dayChange?: number;
  openInterest?: number;
  prevOpenInterest?: number;
  volume?: number;
  marketLot?: number;
  lastTradeTime?: number;
}

interface GrowwDerivativesResponse {
  livePrice?: {
    value?: number;
    dayChange?: number;
    dayChangePerc?: number;
    close?: number;
  };
  optionChain?: {
    expiryDetailsDto?: {
      expiryDates?: string[];
      currentExpiry?: string;
      expiryLotSize?: number;
    };
    optionChains?: Array<{
      strikePrice?: number;
      callOption?: GrowwOptionLeg | null;
      putOption?: GrowwOptionLeg | null;
    }>;
  };
}

async function fetchRealLiveNseViaGroww(
  symbol: IndexSymbol,
  requestedExpiry?: string
): Promise<OptionChainPayload | null> {
  const cfg = SYMBOL_CONFIG[symbol];
  const baseUrl = `https://groww.in/v1/api/option_chain_service/v1/option_chain/derivatives/${cfg.growwSlug}`;
  const url =
    requestedExpiry && /^\d{4}-\d{2}-\d{2}$/.test(requestedExpiry)
      ? `${baseUrl}?expiry=${encodeURIComponent(requestedExpiry)}`
      : baseUrl;

  try {
    const res = await fetchWithTimeout(
      url,
      {
        method: 'GET',
        headers: {
          ...BROWSER_HEADERS,
          Referer: 'https://groww.in/options',
        },
      },
      6500
    );
    if (!res.ok) return null;

    const json = (await res.json()) as GrowwDerivativesResponse;
    const rawChains = json?.optionChain?.optionChains;
    if (!Array.isArray(rawChains) || rawChains.length === 0) return null;

    const expiryDetails = json.optionChain?.expiryDetailsDto;
    const expiryDates = Array.isArray(expiryDetails?.expiryDates)
      ? expiryDetails!.expiryDates!.filter((d) => typeof d === 'string').slice(0, 8)
      : [];
    const activeExpiry = expiryDetails?.currentExpiry || expiryDates[0] || 'Current Expiry';
    const lotSize = Number(expiryDetails?.expiryLotSize) || cfg.defaultLot;

    const spotPrice = Number(json.livePrice?.value) || 0;
    const spotChange = Number(json.livePrice?.dayChange) || 0;
    const spotChangePct = Number(json.livePrice?.dayChangePerc) || 0;
    if (spotPrice <= 0) return null;

    const yearsToExpiry = computeYearsToExpiry(activeExpiry);
    const atm = Math.round(spotPrice / cfg.step) * cfg.step;

    const strikes: StrikeRow[] = [];
    for (const item of rawChains) {
      const rawStrike = Number(item.strikePrice);
      if (!Number.isFinite(rawStrike) || rawStrike <= 0) continue;
      // Groww returns strikePrice in paise (e.g. 2590000 -> 25900)
      const strike = rawStrike >= 100000 ? rawStrike / 100 : rawStrike;

      // Filter to ±20 strikes around ATM for fast, clean payload & accurate analysis
      if (Math.abs(strike - atm) > cfg.step * 20) continue;

      const ce = item.callOption;
      const pe = item.putOption;

      const ceLtp = Math.max(0, Math.round((Number(ce?.ltp) || 0) * 100) / 100);
      const peLtp = Math.max(0, Math.round((Number(pe?.ltp) || 0) * 100) / 100);

      const ceOi = Math.max(0, Math.round(Number(ce?.openInterest) || 0));
      const cePrevOi = Math.max(0, Math.round(Number(ce?.prevOpenInterest) || ceOi));
      const peOi = Math.max(0, Math.round(Number(pe?.openInterest) || 0));
      const pePrevOi = Math.max(0, Math.round(Number(pe?.prevOpenInterest) || peOi));

      const ceChgOi = ceOi - cePrevOi;
      const peChgOi = peOi - pePrevOi;

      const ceDayChg = Number(ce?.dayChange) || 0;
      const peDayChg = Number(pe?.dayChange) || 0;

      const ceVol = Math.max(0, Math.round(Number(ce?.volume) || 0));
      const peVol = Math.max(0, Math.round(Number(pe?.volume) || 0));

      strikes.push({
        strike,
        ceOi,
        ceChgOi,
        ceVol,
        ceLtp,
        ceChgLtp: Math.round(ceDayChg * 100) / 100,
        ceIv: estimateIvPct(ceLtp, spotPrice, strike, yearsToExpiry, true),
        peOi,
        peChgOi,
        peVol,
        peLtp,
        peChgLtp: Math.round(peDayChg * 100) / 100,
        peIv: estimateIvPct(peLtp, spotPrice, strike, yearsToExpiry, false),
      });
    }

    strikes.sort((a, b) => a.strike - b.strike);
    if (strikes.length === 0) return null;

    const totalVol = strikes.reduce((acc, s) => acc + s.ceVol + s.peVol, 0);
    const feedNote =
      totalVol > 0
        ? '100% Real Live NSE Exchange Option Chain (LTP, OI, Change in OI, Volume)'
        : 'Real NSE Exchange Option Chain (Market closed / pre-open — showing latest NSE closing LTP & OI)';

    return {
      symbol,
      spotPrice: Math.round(spotPrice * 100) / 100,
      spotChange: Math.round(spotChange * 100) / 100,
      spotChangePct: Math.round(spotChangePct * 100) / 100,
      expiryDate: activeExpiry,
      expiryDates: expiryDates.length > 0 ? expiryDates : [activeExpiry],
      lotSize,
      timestamp: formatIstTime(),
      source: 'nse_live',
      feedNote,
      strikes,
    };
  } catch {
    return null;
  }
}

// --- Raw NSE JSON Normalizer (for manual NSE JSON paste / import) ---

interface RawNseRecordItem {
  strikePrice?: number;
  expiryDate?: string;
  CE?: {
    openInterest?: number;
    changeinOpenInterest?: number;
    totalTradedVolume?: number;
    lastPrice?: number;
    change?: number;
    impliedVolatility?: number;
  };
  PE?: {
    openInterest?: number;
    changeinOpenInterest?: number;
    totalTradedVolume?: number;
    lastPrice?: number;
    change?: number;
    impliedVolatility?: number;
  };
}

interface RawNseOptionChainJson {
  records?: {
    expiryDates?: string[];
    underlyingValue?: number;
    timestamp?: string;
    data?: RawNseRecordItem[];
  };
}

function normalizeNseJson(
  raw: RawNseOptionChainJson,
  symbol: IndexSymbol,
  requestedExpiry?: string,
  source: 'nse_live' | 'imported_nse' = 'imported_nse'
): OptionChainPayload | null {
  const records = raw?.records;
  if (!records || !Array.isArray(records.data) || records.data.length === 0) {
    return null;
  }

  const expiryDates = Array.isArray(records.expiryDates)
    ? records.expiryDates.filter((d) => typeof d === 'string')
    : [];
  const activeExpiry =
    requestedExpiry && expiryDates.includes(requestedExpiry)
      ? requestedExpiry
      : expiryDates[0] ?? records.data[0]?.expiryDate ?? 'Current Expiry';

  const spotPrice = Number(records.underlyingValue);
  if (!Number.isFinite(spotPrice) || spotPrice <= 0) return null;

  const rowsForExpiry = records.data.filter(
    (item) => !item.expiryDate || item.expiryDate === activeExpiry
  );

  const strikeMap = new Map<number, StrikeRow>();
  for (const item of rowsForExpiry) {
    const strike = Number(item.strikePrice);
    if (!Number.isFinite(strike) || strike <= 0) continue;
    strikeMap.set(strike, {
      strike,
      ceOi: Math.max(0, Math.round(Number(item.CE?.openInterest) || 0)),
      ceChgOi: Math.round(Number(item.CE?.changeinOpenInterest) || 0),
      ceVol: Math.max(0, Math.round(Number(item.CE?.totalTradedVolume) || 0)),
      ceLtp: Math.max(0, Math.round((Number(item.CE?.lastPrice) || 0) * 100) / 100),
      ceChgLtp: Math.round((Number(item.CE?.change) || 0) * 100) / 100,
      ceIv: Math.max(0, Math.round((Number(item.CE?.impliedVolatility) || 0) * 100) / 100),
      peOi: Math.max(0, Math.round(Number(item.PE?.openInterest) || 0)),
      peChgOi: Math.round(Number(item.PE?.changeinOpenInterest) || 0),
      peVol: Math.max(0, Math.round(Number(item.PE?.totalTradedVolume) || 0)),
      peLtp: Math.max(0, Math.round((Number(item.PE?.lastPrice) || 0) * 100) / 100),
      peChgLtp: Math.round((Number(item.PE?.change) || 0) * 100) / 100,
      peIv: Math.max(0, Math.round((Number(item.PE?.impliedVolatility) || 0) * 100) / 100),
    });
  }

  const strikes = Array.from(strikeMap.values()).sort((a, b) => a.strike - b.strike);
  if (strikes.length === 0) return null;

  return {
    symbol,
    spotPrice: Math.round(spotPrice * 100) / 100,
    expiryDate: activeExpiry,
    expiryDates: expiryDates.length > 0 ? expiryDates.slice(0, 8) : [activeExpiry],
    lotSize: SYMBOL_CONFIG[symbol].defaultLot,
    timestamp: records.timestamp || formatIstTime(),
    source,
    feedNote: 'Imported directly from NSE India Option Chain JSON',
    strikes,
  };
}

// Background collector: fetches real NSE data for NIFTY only so 5m/15m Google Sheets auto-save, Paper Trading, & 9:27 AM IST anchor run even when phone is closed
let warmRealHistoryInFlight = false;
async function warmRealHistory() {
  if (warmRealHistoryInFlight) return;
  warmRealHistoryInFlight = true;
  try {
    const live = await fetchRealLiveNseViaGroww('NIFTY');
    recordServerTelemetryTick(live?.spotPrice ?? null);
    const clock = getIstClock();
    const anchorMap = getAnchorPayloadMap(clock.dateKey);
    if (live) {
      chainCache.set('NIFTY:default', { data: live, fetchedAt: Date.now() });
      recordLiveHistoryPoint(live);
      maybeRecord924Anchor(live);
      const histKey = `NIFTY:${live.expiryDate}`;
      const histList = liveHistoryMap.get(histKey) ?? [];
      const nowMs = Date.now();
      const targetPrevMs = nowMs - 10 * 60_000;
      let prevPoint: LiveHistoryPoint | null = null;
      let bestPrevDiff = Infinity;
      for (const h of histList) {
        if (nowMs - h.capturedAtMs < 60_000 || h.strikes.length === 0) continue;
        const diff = Math.abs(h.capturedAtMs - targetPrevMs);
        if (diff < bestPrevDiff) {
          bestPrevDiff = diff;
          prevPoint = h;
        }
      }
      const prevPayload: OptionChainPayload | null = prevPoint
        ? {
            symbol: prevPoint.symbol,
            spotPrice: prevPoint.spotPrice,
            spotChange: prevPoint.spotChange,
            lotSize: prevPoint.lotSize,
            expiryDate: prevPoint.expiryDate,
            expiryDates: [prevPoint.expiryDate],
            timestamp: prevPoint.timestamp,
            source: prevPoint.source,
            feedNote: 'Previous rolling snapshot',
            strikes: prevPoint.strikes,
          }
        : null;
      const historyCandidates = histList.map((h) => ({
        capturedAtMs: h.capturedAtMs,
        timestamp: h.timestamp,
        symbol: h.symbol,
        expiryDate: h.expiryDate,
        spotPrice: h.spotPrice,
        sourceLabel: 'Live Buffer' as const,
        strikes: h.strikes,
      }));
      runServerPaperTradingTick(
        live,
        anchorMap.get('NIFTY') ?? null,
        prevPayload,
        historyCandidates,
        cachedMarketNews
      );
    }
    await runBackgroundGoogleSheetsAutoSaveTick(latestPayloadBySymbol, anchorMap);
    await flushPendingSyncQueueViaBridge();
  } catch (err) {
    console.error('[warmRealHistory] Background tick error:', err);
  } finally {
    warmRealHistoryInFlight = false;
  }
}

// --- Gemini AI Trade Brain Client (Server-Side Only) ---
let cachedGenAi: GoogleGenAI | null = null;
function getServerGenAi(): GoogleGenAI | null {
  const apiKey = (process.env['GEMINI_API_KEY'] || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedGenAi) {
    cachedGenAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedGenAi;
}

// --- Live India Business Market News Result (60s upstream fetch + instant 3s clock alignment) ---
let cachedMarketNews: MarketNewsResult | null = null;
let marketNewsInFlight: Promise<MarketNewsResult> | null = null;
const NEWS_REFRESH_INTERVAL_MS = 60 * 1000;

async function fetchLiveMarketNews(forceRefresh = false): Promise<MarketNewsResult> {
  const clock = getIstClockDetails();
  if (
    !forceRefresh &&
    cachedMarketNews &&
    !cachedMarketNews.error &&
    cachedMarketNews.dateKey === clock.dateKey &&
    Date.now() - cachedMarketNews.updatedAtMs < NEWS_REFRESH_INTERVAL_MS
  ) {
    return alignMarketNewsWithClock(cachedMarketNews, clock);
  }
  if (marketNewsInFlight) return marketNewsInFlight;

  marketNewsInFlight = (async (): Promise<MarketNewsResult> => {
    try {
      const result = await fetchIndiaBusinessMarketNews(clock);
      if (!result.error) {
        cachedMarketNews = result;
      }
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        dateKey: clock.dateKey,
        updatedAtIst: clock.timeLabel,
        updatedAtMs: Date.now(),
        serverTickIst: clock.timeLabel,
        overallBias: cachedMarketNews?.overallBias ?? 'NEUTRAL',
        riskLevel: cachedMarketNews?.riskLevel ?? 'LOW',
        estimatedNiftyPoints: cachedMarketNews?.estimatedNiftyPoints ?? '—',
        headline: 'Live India Business News fetch error',
        niftyImpactSummary: msg,
        upcomingEvents: cachedMarketNews?.upcomingEvents ?? [],
        items: cachedMarketNews?.items ?? [],
        sources: cachedMarketNews?.sources ?? [],
        error: `Live News error: ${msg}`,
      };
    } finally {
      marketNewsInFlight = null;
    }
  })();

  return marketNewsInFlight;
}

const AI_BRAIN_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    headline: { type: 'string' },
    intradayBias: { type: 'string' },
    nextWatchInstruction: { type: 'string' },
    orderDecisions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          orderId: { type: 'string' },
          action: {
            type: 'string',
            enum: ['KEEP_LIMIT', 'DELETE_AND_REPLACE_LIMIT', 'CANCEL_INVALID'],
          },
          rootCause: { type: 'string' },
          suggestedLimitPrice: { type: 'number' },
          explanation: { type: 'string' },
        },
        required: ['orderId', 'action', 'rootCause', 'suggestedLimitPrice', 'explanation'],
      },
    },
    positionDecisions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          positionId: { type: 'string' },
          action: {
            type: 'string',
            enum: ['HOLD', 'TRAIL_SL', 'BOOK_PROFIT_LIMIT', 'EXIT_SL_LIMIT'],
          },
          newTrailingSlSpot: { type: 'number' },
          newTargetOptionLtp: { type: 'number' },
          explanation: { type: 'string' },
        },
        required: ['positionId', 'action', 'newTrailingSlSpot', 'newTargetOptionLtp', 'explanation'],
      },
    },
  },
  required: ['headline', 'intradayBias', 'nextWatchInstruction', 'orderDecisions', 'positionDecisions'],
};

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));

  // 1. Live Real NSE Option Chain endpoint (strictly NIFTY only — NEVER fabricates fake data)
  app.get('/api/nse/option-chain', async (req, res) => {
    const rawSymbol = String(req.query.symbol || 'NIFTY').toUpperCase() as IndexSymbol;
    if (!ALLOWED_SYMBOLS.has(rawSymbol)) {
      return res.status(400).json({
        error: 'Unsupported index. Only NIFTY data is enabled.',
      });
    }

    const rawExpiry =
      typeof req.query.expiry === 'string' && req.query.expiry.trim()
        ? req.query.expiry.trim().slice(0, 32)
        : undefined;
    const cacheKey = `${rawSymbol}:${rawExpiry ?? 'default'}`;
    const cached = chainCache.get(cacheKey);

    // 2.5-second cache aligns cleanly with 3-second live polling
    if (cached && Date.now() - cached.fetchedAt < 2500) {
      return res.json(cached.data);
    }

    const liveData = await fetchRealLiveNseViaGroww(rawSymbol, rawExpiry);
    if (liveData) {
      chainCache.set(cacheKey, { data: liveData, fetchedAt: Date.now() });
      recordLiveHistoryPoint(liveData);
      maybeRecord924Anchor(liveData);
      return res.json(liveData);
    }

    // If live upstream temporarily times out, return last verified real NSE snapshot if < 2 min old; never fake data
    if (cached && Date.now() - cached.fetchedAt < 120_000) {
      return res.json({
        ...cached.data,
        feedNote: 'Temporary upstream delay — displaying last verified real NSE snapshot',
      });
    }

    return res.status(503).json({
      error:
        'Live NSE option chain feed is temporarily unreachable. No synthetic data will be substituted — click Retry or use Paste NSE JSON.',
    });
  });

  // 2. Server-side rolling history endpoint for 5m / 15m / 30m / 45m / 1h / 2h / 3h comparison
  app.get('/api/nse/history', (req, res) => {
    const rawSymbol = String(req.query.symbol || 'NIFTY').toUpperCase() as IndexSymbol;
    if (!ALLOWED_SYMBOLS.has(rawSymbol)) {
      return res.status(400).json({
        error: 'Unsupported index. Only NIFTY data is enabled.',
      });
    }
    const rawExpiry =
      typeof req.query.expiry === 'string' && req.query.expiry.trim()
        ? req.query.expiry.trim().slice(0, 32)
        : '';

    let points: LiveHistoryPoint[] = [];
    if (rawExpiry) {
      points = liveHistoryMap.get(`${rawSymbol}:${rawExpiry}`) ?? [];
    }
    if (points.length === 0) {
      // Pick the key matching symbol with most points
      for (const [key, list] of liveHistoryMap.entries()) {
        if (key.startsWith(`${rawSymbol}:`) && list.length > points.length) {
          points = list;
        }
      }
    }

    return res.json({
      symbol: rawSymbol,
      count: points.length,
      points,
    });
  });

  // 3. Safe parser for user-pasted raw NSE Option Chain JSON
  app.post('/api/nse/parse-json', (req, res) => {
    const rawSymbol = String(req.body?.symbol || 'NIFTY').toUpperCase() as IndexSymbol;
    if (!ALLOWED_SYMBOLS.has(rawSymbol)) {
      return res.status(400).json({ error: 'Only NIFTY data is supported.' });
    }
    const payload = req.body?.rawJson as RawNseOptionChainJson | undefined;
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ error: 'Invalid NSE option chain JSON payload.' });
    }
    const normalized = normalizeNseJson(payload, rawSymbol, undefined, 'imported_nse');
    if (!normalized) {
      return res.status(422).json({
        error: 'Could not extract strikes from JSON. Expected NSE option-chain-indices response format.',
      });
    }
    return res.json(normalized);
  });

  // 4. 9:27 AM IST Anchor Snapshot endpoints (auto-captured at 09:27 IST or manually locked by trader, persisted in Google Sheets)
  app.get(['/api/nse/anchor-927', '/api/nse/anchor-924'], (req, res) => {
    const rawSymbol = String(req.query.symbol || 'NIFTY').toUpperCase() as IndexSymbol;
    if (!ALLOWED_SYMBOLS.has(rawSymbol)) {
      return res.status(400).json({ error: 'Only NIFTY data is supported.' });
    }
    const clock = getIstClock();
    const key = `${rawSymbol}:${clock.dateKey}`;
    let anchor = anchor924Store.get(key) ?? null;
    if (!anchor) {
      const restored = getRestored924AnchorFromSheets(rawSymbol, clock.dateKey);
      if (restored) {
        anchor = {
          symbol: rawSymbol,
          istDate: clock.dateKey,
          capturedAtMs: Date.now(),
          capturedAtLabel: restored.timestamp,
          capturedType: 'exact_927',
          payload: restored,
        };
        anchor924Store.set(key, anchor);
      }
    }

    return res.json({
      symbol: rawSymbol,
      istDate: clock.dateKey,
      istTime: clock.timeLabel,
      anchor,
    });
  });

  // 4b. Live India VIX endpoint (hardcoded Yahoo Finance ^INDIAVIX chart endpoint — zero fake values)
  let vixCache: { fetchedAt: number; value: number; change: number; changePct: number } | null = null;
  app.get('/api/nse/vix', async (_req, res) => {
    if (vixCache && Date.now() - vixCache.fetchedAt < 15_000) {
      return res.json(vixCache);
    }
    try {
      const resp = await fetch(
        'https://query1.finance.yahoo.com/v8/finance/chart/%5EINDIAVIX?interval=1d&range=2d',
        { headers: BROWSER_HEADERS, signal: AbortSignal.timeout(8000) }
      );
      if (!resp.ok) {
        return res.status(503).json({ error: 'India VIX feed unavailable.' });
      }
      const data = (await resp.json()) as {
        chart?: {
          result?: Array<{
            meta?: { regularMarketPrice?: number; chartPreviousClose?: number; previousClose?: number };
          }>;
        };
      };
      const meta = data?.chart?.result?.[0]?.meta;
      const value = Number(meta?.regularMarketPrice);
      const prev = Number(meta?.chartPreviousClose ?? meta?.previousClose ?? value);
      if (!Number.isFinite(value) || value <= 0) {
        return res.status(503).json({ error: 'India VIX quote missing.' });
      }
      const change = Math.round((value - prev) * 100) / 100;
      const changePct = prev > 0 ? Math.round(((value - prev) / prev) * 10000) / 100 : 0;
      vixCache = {
        fetchedAt: Date.now(),
        value: Math.round(value * 100) / 100,
        change,
        changePct,
      };
      return res.json(vixCache);
    } catch {
      return res.status(503).json({ error: 'Unable to fetch live India VIX.' });
    }
  });

  // 4c. Live NIFTY 50 Intraday & Daily Candlestick Chart endpoint (supports 1m, 3m, 5m, 10m, 15m, 30m, 1h, 1d)
  type NiftyChartInterval = '1m' | '3m' | '5m' | '10m' | '15m' | '30m' | '1h' | '1d';
  interface NiftyChartCandle {
    timeMs: number;
    timeIst: string;
    dateIst: string;
    open: number;
    high: number;
    low: number;
    close: number;
  }
  interface NiftyChartPayload {
    symbol: 'NIFTY';
    interval: NiftyChartInterval;
    spotPrice: number;
    previousClose: number;
    dayHigh: number;
    dayLow: number;
    istDate: string;
    source: 'yahoo_live_nsei' | 'groww_nifty_chart';
    candles: NiftyChartCandle[];
  }
  const ALLOWED_CHART_INTERVALS = new Set<NiftyChartInterval>([
    '1m',
    '3m',
    '5m',
    '10m',
    '15m',
    '30m',
    '1h',
    '1d',
  ]);
  const niftyChartCache = new Map<string, { fetchedAt: number; data: NiftyChartPayload }>();

  app.get('/api/nse/nifty-chart', async (req, res) => {
    const rawInterval = String(req.query.interval || '5m') as NiftyChartInterval;
    const interval: NiftyChartInterval = ALLOWED_CHART_INTERVALS.has(rawInterval) ? rawInterval : '5m';

    const yahooParams: Record<NiftyChartInterval, { yfInterval: string; range: string; resampleMins?: number }> = {
      '1m': { yfInterval: '1m', range: '5d' },
      '3m': { yfInterval: '1m', range: '5d', resampleMins: 3 },
      '5m': { yfInterval: '5m', range: '5d' },
      '10m': { yfInterval: '5m', range: '5d', resampleMins: 10 },
      '15m': { yfInterval: '15m', range: '1mo' },
      '30m': { yfInterval: '30m', range: '1mo' },
      '1h': { yfInterval: '60m', range: '1mo' },
      '1d': { yfInterval: '1d', range: '6mo' },
    };
    const cfg = yahooParams[interval];
    const clock = getIstClock();

    const cached = niftyChartCache.get(interval);
    const liveSpot = latestPayloadBySymbol.get('NIFTY')?.spotPrice;

    const patchWithLiveSpot = (base: NiftyChartPayload): NiftyChartPayload => {
      if (!liveSpot || !Number.isFinite(liveSpot) || liveSpot <= 0 || base.candles.length === 0) {
        return base;
      }
      const nextCandles = base.candles.slice();
      const last = { ...nextCandles[nextCandles.length - 1] };
      if (last.dateIst === clock.dateKey) {
        last.close = Math.round(liveSpot * 100) / 100;
        last.high = Math.max(last.high, last.close);
        last.low = Math.min(last.low, last.close);
        nextCandles[nextCandles.length - 1] = last;
      }
      return {
        ...base,
        spotPrice: Math.round(liveSpot * 100) / 100,
        dayHigh: Math.max(base.dayHigh, liveSpot),
        dayLow: Math.min(base.dayLow, liveSpot),
        candles: nextCandles,
      };
    };

    if (cached && Date.now() - cached.fetchedAt < 12_000) {
      return res.json(patchWithLiveSpot(cached.data));
    }

    const formatCandleMeta = (ms: number, daily = false) => {
      const d = new Date(ms);
      const dateParts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(d);
      const y = dateParts.find((p) => p.type === 'year')?.value ?? '';
      const m = dateParts.find((p) => p.type === 'month')?.value ?? '';
      const day = dateParts.find((p) => p.type === 'day')?.value ?? '';
      const timeIst = daily
        ? `${day}/${m}`
        : d.toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
            timeZone: 'Asia/Kolkata',
          });
      return { timeIst, dateIst: `${y}-${m}-${day}` };
    };

    const resampleCandlesIst = (rawList: NiftyChartCandle[], bucketMins: number): NiftyChartCandle[] => {
      if (rawList.length === 0) return [];
      const buckets = new Map<string, NiftyChartCandle>();
      const order: string[] = [];
      for (const c of rawList) {
        const [hh, mm] = c.timeIst.split(':').map(Number);
        if (!Number.isFinite(hh) || !Number.isFinite(mm)) continue;
        const minsFromOpen = Math.max(0, hh * 60 + mm - (9 * 60 + 15));
        const bucketStartMins = 9 * 60 + 15 + Math.floor(minsFromOpen / bucketMins) * bucketMins;
        const bHh = String(Math.floor(bucketStartMins / 60)).padStart(2, '0');
        const bMm = String(bucketStartMins % 60).padStart(2, '0');
        const key = `${c.dateIst}_${bHh}:${bMm}`;
        const existing = buckets.get(key);
        if (!existing) {
          buckets.set(key, {
            ...c,
            timeIst: `${bHh}:${bMm}`,
          });
          order.push(key);
        } else {
          existing.high = Math.max(existing.high, c.high);
          existing.low = Math.min(existing.low, c.low);
          existing.close = c.close;
        }
      }
      return order.map((k) => buckets.get(k)!);
    };

    try {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/%5ENSEI?interval=${cfg.yfInterval}&range=${cfg.range}`;
      const resp = await fetchWithTimeout(url, { headers: BROWSER_HEADERS }, 7500);
      if (resp.ok) {
        const json = (await resp.json()) as {
          chart?: {
            result?: Array<{
              meta?: {
                regularMarketPrice?: number;
                chartPreviousClose?: number;
                previousClose?: number;
                regularMarketDayHigh?: number;
                regularMarketDayLow?: number;
              };
              timestamp?: number[];
              indicators?: {
                quote?: Array<{
                  open?: Array<number | null>;
                  high?: Array<number | null>;
                  low?: Array<number | null>;
                  close?: Array<number | null>;
                }>;
              };
            }>;
          };
        };

        const result = json?.chart?.result?.[0];
        const timestamps = result?.timestamp ?? [];
        const quote = result?.indicators?.quote?.[0];
        const opens = quote?.open ?? [];
        const highs = quote?.high ?? [];
        const lows = quote?.low ?? [];
        const closes = quote?.close ?? [];

        let candles: NiftyChartCandle[] = [];
        for (let i = 0; i < timestamps.length; i++) {
          const tsSec = Number(timestamps[i]);
          const o = Number(opens[i]);
          const h = Number(highs[i]);
          const l = Number(lows[i]);
          const c = Number(closes[i]);
          if (
            !Number.isFinite(tsSec) ||
            !Number.isFinite(o) ||
            !Number.isFinite(h) ||
            !Number.isFinite(l) ||
            !Number.isFinite(c) ||
            o <= 0 ||
            c <= 0
          ) {
            continue;
          }
          const timeMs = tsSec * 1000;
          const { timeIst, dateIst } = formatCandleMeta(timeMs, interval === '1d');
          candles.push({
            timeMs,
            timeIst,
            dateIst,
            open: Math.round(o * 100) / 100,
            high: Math.round(h * 100) / 100,
            low: Math.round(l * 100) / 100,
            close: Math.round(c * 100) / 100,
          });
        }

        if (cfg.resampleMins && candles.length > 0) {
          candles = resampleCandlesIst(candles, cfg.resampleMins);
        }

        if (candles.length > 0) {
          const lastCandle = candles[candles.length - 1];
          const todayBars = candles.filter((c) => c.dateIst === clock.dateKey);
          const spotPrice =
            Number(result?.meta?.regularMarketPrice) || lastCandle.close;
          const previousClose =
            Number(result?.meta?.previousClose ?? result?.meta?.chartPreviousClose) ||
            candles[0].open;
          const dayHigh =
            Number(result?.meta?.regularMarketDayHigh) ||
            Math.max(...(todayBars.length > 0 ? todayBars : candles).map((c) => c.high));
          const dayLow =
            Number(result?.meta?.regularMarketDayLow) ||
            Math.min(...(todayBars.length > 0 ? todayBars : candles).map((c) => c.low));

          const payload: NiftyChartPayload = {
            symbol: 'NIFTY',
            interval,
            spotPrice: Math.round(spotPrice * 100) / 100,
            previousClose: Math.round(previousClose * 100) / 100,
            dayHigh: Math.round(dayHigh * 100) / 100,
            dayLow: Math.round(dayLow * 100) / 100,
            istDate: clock.dateKey,
            source: 'yahoo_live_nsei',
            candles,
          };
          niftyChartCache.set(interval, { fetchedAt: Date.now(), data: payload });
          return res.json(patchWithLiveSpot(payload));
        }
      }
    } catch {
      // Fall through to Groww fallback
    }

    // Fallback: Groww NSE NIFTY intraday series
    try {
      const intervalMins =
        interval === '1m'
          ? 1
          : interval === '3m'
            ? 3
            : interval === '10m'
              ? 10
              : interval === '15m'
                ? 15
                : interval === '30m'
                  ? 30
                  : interval === '1h'
                    ? 60
                    : 5;
      const gUrl = `https://groww.in/v1/api/charting_service/v2/chart/delayed/exchange/NSE/segment/CASH/NIFTY/daily?intervalInMinutes=${intervalMins}&minimal=true`;
      const gResp = await fetchWithTimeout(gUrl, { headers: BROWSER_HEADERS }, 6500);
      if (gResp.ok) {
        const gJson = (await gResp.json()) as { candles?: Array<[number, number]> };
        const pts = Array.isArray(gJson.candles) ? gJson.candles : [];
        const candles: NiftyChartCandle[] = [];
        for (let i = 0; i < pts.length; i++) {
          const [tsSec, price] = pts[i];
          if (!Number.isFinite(tsSec) || !Number.isFinite(price) || price <= 0) continue;
          const prevPrice = i > 0 && pts[i - 1]?.[1] > 0 ? pts[i - 1][1] : price;
          const o = Math.round(prevPrice * 100) / 100;
          const c = Math.round(price * 100) / 100;
          const timeMs = tsSec * 1000;
          const { timeIst, dateIst } = formatCandleMeta(timeMs);
          candles.push({
            timeMs,
            timeIst,
            dateIst,
            open: o,
            high: Math.max(o, c),
            low: Math.min(o, c),
            close: c,
          });
        }
        if (candles.length > 0) {
          const spotPrice = candles[candles.length - 1].close;
          const payload: NiftyChartPayload = {
            symbol: 'NIFTY',
            interval,
            spotPrice,
            previousClose: candles[0].open,
            dayHigh: Math.max(...candles.map((c) => c.high)),
            dayLow: Math.min(...candles.map((c) => c.low)),
            istDate: clock.dateKey,
            source: 'groww_nifty_chart',
            candles,
          };
          niftyChartCache.set(interval, { fetchedAt: Date.now(), data: payload });
          return res.json(patchWithLiveSpot(payload));
        }
      }
    } catch {
      // Handled below
    }

    if (cached) {
      return res.json(patchWithLiveSpot(cached.data));
    }

    return res.status(503).json({ error: 'Live NIFTY 50 chart feed temporarily unavailable.' });
  });

  let firebaseWebApiKey = '';
  try {
    const rawCfg = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsedCfg = JSON.parse(rawCfg) as { apiKey?: string };
    firebaseWebApiKey = String(parsedCfg.apiKey || '').trim();
  } catch {
    firebaseWebApiKey = '';
  }

  const verifiedIdTokenCache = new Map<string, { user: VerifiedSessionUser; expiresAt: number }>();

  async function verifyFirebaseIdTokenUser(idToken: string): Promise<VerifiedSessionUser | null> {
    if (!idToken || !firebaseWebApiKey) return null;
    const cached = verifiedIdTokenCache.get(idToken);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.user;
    }
    try {
      const resp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
          signal: AbortSignal.timeout(6000),
        }
      );
      if (!resp.ok) return null;
      const body = (await resp.json()) as {
        users?: Array<{ localId?: string; email?: string; displayName?: string }>;
      };
      const rawUser = body?.users?.[0];
      const email = rawUser?.email?.trim();
      const uid = rawUser?.localId?.trim() || email;
      if (!email || !uid) return null;
      const user: VerifiedSessionUser = {
        uid,
        email,
        displayName: rawUser?.displayName?.trim() || email.split('@')[0] || 'Trader',
      };
      verifiedIdTokenCache.set(idToken, { user, expiresAt: Date.now() + 5 * 60_000 });
      if (verifiedIdTokenCache.size > 50) {
        const firstKey = verifiedIdTokenCache.keys().next().value;
        if (firstKey) verifiedIdTokenCache.delete(firstKey);
      }
      return user;
    } catch {
      return null;
    }
  }

  function extractBearerToken(req: express.Request): string | null {
    const header = String(req.headers.authorization || '').trim();
    if (!header.toLowerCase().startsWith('bearer ')) return null;
    const tok = header.slice(7).trim();
    return tok || null;
  }

  async function resolveSheetsSession(
    req: express.Request
  ): Promise<{ token: string | null; isDirectOAuth: boolean; verifiedEmail: string | null } | null> {
    const raw = extractBearerToken(req);
    if (raw) {
      if (raw.startsWith('firebase:')) {
        const idToken = raw.slice('firebase:'.length).trim();
        const user = await verifyFirebaseIdTokenUser(idToken);
        if (user) {
          const activeTok = getConnectedGoogleSheetsToken(user.email);
          return { token: activeTok, isDirectOAuth: false, verifiedEmail: user.email };
        }
      } else {
        return { token: raw, isDirectOAuth: true, verifiedEmail: null };
      }
    }

    const cookieUser = readSessionFromRequest(req);
    if (cookieUser) {
      const activeTok = getConnectedGoogleSheetsToken(cookieUser.email);
      return { token: activeTok, isDirectOAuth: false, verifiedEmail: cookieUser.email };
    }
    return null;
  }

  async function resolveSheetsAccessToken(
    req: express.Request
  ): Promise<{ token: string; isDirectOAuth: boolean } | null> {
    const session = await resolveSheetsSession(req);
    if (!session || !session.token) return null;
    return { token: session.token, isDirectOAuth: session.isDirectOAuth };
  }

  function isAuthExpiredError(err: unknown): boolean {
    if (!(err instanceof Error)) return false;
    return err.name === 'GoogleAuthExpiredError' || /\b401\b|expired|invalid.*token/i.test(err.message);
  }

  // --- Persistent 30-day HttpOnly Server Session Routes (prevents repeated login prompts in Chrome/iframe) ---
  app.get('/api/auth/session', (req, res) => {
    const user = readSessionFromRequest(req);
    if (!user) {
      return res.json({ authenticated: false, user: null });
    }
    return res.json({ authenticated: true, user });
  });

  app.post('/api/auth/session', async (req, res) => {
    const raw = extractBearerToken(req);
    const idToken = raw?.startsWith('firebase:')
      ? raw.slice('firebase:'.length).trim()
      : typeof req.body?.idToken === 'string'
        ? req.body.idToken.trim()
        : '';

    if (!idToken) {
      return res.status(400).json({ error: 'Firebase ID token required.' });
    }
    const user = await verifyFirebaseIdTokenUser(idToken);
    if (!user) {
      return res.status(401).json({ error: 'Invalid or expired Google session token.' });
    }

    setConnectedUserEmail(user.email);
    const cookieVal = signSessionCookie(user);
    res.cookie(SESSION_COOKIE_NAME, cookieVal, getSessionCookieOptions(req));
    return res.json({ authenticated: true, user });
  });

  app.post('/api/auth/logout', (req, res) => {
    res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions(req));
    disconnectGoogleSheetsSession();
    return res.json({ ok: true });
  });

  // --- Cloud Server Health & Autonomous Wake-up Cron Tick ---
  app.get('/api/health', (_req, res) => {
    const t = getServerRunnerTelemetry();
    return res.json({
      ok: true,
      istTime: t.istTime,
      serverStartedAtIst: t.serverStartedAtIst,
      uptimeSec: t.uptimeSec,
      totalBackgroundFetches: t.totalBackgroundFetches,
      windowActive: t.windowActive,
      bridgeConnected: t.bridgeConnected,
    });
  });

  app.all('/api/cron/tick', async (_req, res) => {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const weekday = fmt.find((p) => p.type === 'weekday')?.value ?? '';
    const hour = Number(fmt.find((p) => p.type === 'hour')?.value ?? '0') % 24;
    const minute = Number(fmt.find((p) => p.type === 'minute')?.value ?? '0');
    const mins = hour * 60 + minute;
    const istTimeLabel = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} IST`;
    if (weekday === 'Sat' || weekday === 'Sun' || mins < 480 || mins > 960) {
      return res.json({
        ok: true,
        skipped: true,
        reason: 'Outside Mon–Fri 08:00–16:00 IST ping window',
        istTime: istTimeLabel,
      });
    }

    await warmRealHistory();
    const t = getServerRunnerTelemetry();
    return res.json({
      ok: true,
      istTime: t.istTime,
      spotPrice: t.lastSpotPrice,
      totalBackgroundFetches: t.totalBackgroundFetches,
      bridgeConnected: t.bridgeConnected,
      uptimeSec: t.uptimeSec,
    });
  });

  app.post(['/api/nse/anchor-927', '/api/nse/anchor-924'], async (req, res) => {
    const rawSymbol = String(req.body?.symbol || 'NIFTY').toUpperCase() as IndexSymbol;
    if (!ALLOWED_SYMBOLS.has(rawSymbol)) {
      return res.status(400).json({ error: 'Only NIFTY data is supported.' });
    }

    const clock = getIstClock();
    const key = `${rawSymbol}:${clock.dateKey}`;
    const existing = anchor924Store.get(key);
    if (existing) {
      return res.json({
        symbol: rawSymbol,
        istDate: clock.dateKey,
        istTime: clock.timeLabel,
        alreadyLocked: true,
        anchor: existing,
      });
    }

    const rawExpiry =
      typeof req.body?.expiry === 'string' && req.body.expiry.trim()
        ? req.body.expiry.trim().slice(0, 32)
        : undefined;

    const liveData = await fetchRealLiveNseViaGroww(rawSymbol, rawExpiry);
    if (!liveData) {
      return res.status(503).json({ error: 'Could not fetch live NSE chain to lock 9:27 anchor.' });
    }

    const record: Anchor924Record = {
      symbol: rawSymbol,
      istDate: clock.dateKey,
      capturedAtMs: Date.now(),
      capturedAtLabel: clock.timeLabel,
      capturedType: clock.hour === 9 && clock.minute === 25 ? 'exact_927' : 'manual_lock',
      payload: liveData,
    };
    anchor924Store.set(key, record);
    setServerAnchorRecord({
      istDate: clock.dateKey,
      capturedAtLabel: clock.timeLabel,
      capturedType: record.capturedType,
      payload: liveData,
    });
    const resolvedAuth = await resolveSheetsAccessToken(req);
    const token = resolvedAuth?.token;
    if (resolvedAuth?.isDirectOAuth && token) {
      updateGoogleSheetsTokenInMemory(token);
    }
    try {
      await recordSnapshotToGoogleSheets(liveData, {
        tokenOverride: token,
        saveLog: true,
        saveChain: true,
        triggerType: 'AUTO_927',
        tagPrefix: '[9:25 AM IST]',
        anchorPayload: liveData,
      });
    } catch (err) {
      console.error('[Anchor 9:25] Google Sheet save failed:', err);
    }

    return res.json({
      symbol: rawSymbol,
      istDate: clock.dateKey,
      istTime: clock.timeLabel,
      alreadyLocked: false,
      anchor: record,
    });
  });

  // --- Autonomous Server State Mirroring + 24/7 Google Apps Script Bridge Endpoints ---
  app.get('/api/server/state', async (req, res) => {
    const session = await resolveSheetsSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Session required.', needsAuth: true });
    }
    if (session.isDirectOAuth && session.token) {
      updateGoogleSheetsTokenInMemory(session.token);
    }
    const clock = getIstClockDetails();
    const anchorMap = getAnchorPayloadMap(clock.dateKey);
    const anchorRec = anchor924Store.get(`NIFTY:${clock.dateKey}`) ?? null;
    const livePayload = latestPayloadBySymbol.get('NIFTY') ?? chainCache.get('NIFTY:default')?.data ?? null;

    let historyPoints: LiveHistoryPoint[] = [];
    if (livePayload?.expiryDate) {
      historyPoints = liveHistoryMap.get(`NIFTY:${livePayload.expiryDate}`) ?? [];
    }
    if (historyPoints.length === 0) {
      for (const [k, list] of liveHistoryMap.entries()) {
        if (k.startsWith('NIFTY:') && list.length > historyPoints.length) {
          historyPoints = list;
        }
      }
    }

    return res.json({
      telemetry: getServerRunnerTelemetry(),
      sheetsStatus: getGoogleSheetsStatus(),
      snapshots: listSheetSnapshots('NIFTY', 250),
      plans: listSheetTradePlans(),
      anchor927: anchorRec ?? (anchorMap.has('NIFTY') ? {
        symbol: 'NIFTY',
        istDate: clock.dateKey,
        capturedAtMs: Date.now(),
        capturedAtLabel: anchorMap.get('NIFTY')!.timestamp,
        capturedType: 'exact_927',
        payload: anchorMap.get('NIFTY')!,
      } : null),
      manualEsrValue: getManualEsrForDate(clock.dateKey),
      paperBook: getServerPaperBook(),
      liveChain: livePayload,
      serverHistory: historyPoints,
    });
  });

  app.post('/api/server/esr-value', async (req, res) => {
    const session = await resolveSheetsSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Session required.', needsAuth: true });
    }
    const rawVal = req.body?.value;
    if (rawVal === null || rawVal === undefined || rawVal === '') {
      const saved = setManualEsrForDate(null);
      return res.json({ ok: true, manualEsrValue: saved });
    }
    const num = Number(rawVal);
    if (!Number.isFinite(num) || Math.abs(num) > 2500) {
      return res.status(400).json({ error: 'Invalid ESR VALUE.' });
    }
    const saved = setManualEsrForDate(num);
    return res.json({ ok: true, manualEsrValue: saved });
  });

  app.post('/api/server/paper-book', async (req, res) => {
    const session = await resolveSheetsSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Session required.', needsAuth: true });
    }
    const incomingBook = req.body?.paperBook as Partial<PaperBookState> | undefined;
    if (!incomingBook || typeof incomingBook !== 'object') {
      return res.status(400).json({ error: 'Invalid paperBook payload.' });
    }
    const saved = setServerPaperBook(incomingBook);
    return res.json({ ok: true, paperBook: saved });
  });

  app.get('/api/server/bridge', async (req, res) => {
    const session = await resolveSheetsSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Session required.', needsAuth: true });
    }
    const cfg = getBridgeConfigPublic();
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.get('host') || '');
    const serverBaseUrl = host ? `${proto}://${host}` : '';
    const bridgeSecret = getBridgeSecret();
    const appsScriptCode = buildGoogleAppsScriptTemplate({
      bridgeSecret,
      serverBaseUrl,
      spreadsheetId: cfg.spreadsheetId,
    });
    const appsScriptManifestJson = buildGoogleAppsScriptManifestJson();
    return res.json({
      ...cfg,
      bridgeSecret,
      appsScriptCode,
      appsScriptManifestJson,
      serverBaseUrl,
    });
  });

  app.post('/api/server/bridge', async (req, res) => {
    const session = await resolveSheetsSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Session required.', needsAuth: true });
    }
    const rawUrl = String(req.body?.bridgeUrl || '').trim();
    const rawSecret =
      typeof req.body?.bridgeSecret === 'string' && req.body.bridgeSecret.trim()
        ? req.body.bridgeSecret.trim()
        : null;
    if (!rawUrl) {
      return res.status(400).json({ error: 'Please paste your Google Apps Script Web App URL.' });
    }
    try {
      const cfg = await configureAppsScriptBridge(rawUrl, rawSecret);
      return res.json({
        ok: true,
        bridge: cfg,
        sheetsStatus: getGoogleSheetsStatus(),
        snapshots: listSheetSnapshots('NIFTY', 250),
        plans: listSheetTradePlans(),
      });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed connecting Apps Script Bridge.',
      });
    }
  });

  app.post('/api/server/bridge/sync-now', async (req, res) => {
    const session = await resolveSheetsSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Session required.', needsAuth: true });
    }
    const ok = await hydrateFromAppsScriptBridge();
    const flushed = await flushPendingSyncQueueViaBridge();
    await syncSharedAppStateToBridge();
    return res.json({
      ok,
      flushed,
      sheetsStatus: getGoogleSheetsStatus(),
      telemetry: getServerRunnerTelemetry(),
      snapshots: listSheetSnapshots('NIFTY', 150),
      plans: listSheetTradePlans(),
    });
  });

  app.delete('/api/server/bridge', async (req, res) => {
    const session = await resolveSheetsSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Session required.', needsAuth: true });
    }
    disconnectAppsScriptBridge();
    return res.json({ ok: true, sheetsStatus: getGoogleSheetsStatus() });
  });

  // 4c. Live Google Sheets Storage Endpoints (NIFTY only — Date-wise tabs: YYYY-MM-DD_Log_5m & YYYY-MM-DD_Chain_15m + Trade_Journal)
  app.post('/api/sheets/resume', async (req, res) => {
    const session = await resolveSheetsSession(req);
    const cookieUser = readSessionFromRequest(req);
    const verifiedEmail = session?.verifiedEmail || cookieUser?.email || null;

    if (!verifiedEmail && !session) {
      return res.json({ resumed: false, sheetsConnected: false });
    }

    const serverEmail = getConnectedUserEmail();
    if (
      verifiedEmail &&
      serverEmail &&
      verifiedEmail.trim().toLowerCase() !== serverEmail.trim().toLowerCase()
    ) {
      return res.json({ resumed: false, sheetsConnected: false });
    }

    const activeTok = session?.token || (verifiedEmail ? getConnectedGoogleSheetsToken(verifiedEmail) : null);
    if (!activeTok) {
      const st = getGoogleSheetsStatus();
      return res.json({
        resumed: true,
        sheetsConnected: st.bridgeConnected,
        needsGoogleReauth: !st.bridgeConnected,
        status: st,
        snapshots: listSheetSnapshots('NIFTY', 250),
        plans: listSheetTradePlans(),
      });
    }

    try {
      await syncFromGoogleSheets(activeTok);
      return res.json({
        resumed: true,
        sheetsConnected: true,
        status: getGoogleSheetsStatus(),
        snapshots: listSheetSnapshots('NIFTY', 250),
        plans: listSheetTradePlans(),
      });
    } catch (err) {
      const authExpired = isAuthExpiredError(err);
      const st = getGoogleSheetsStatus();
      return res.json({
        resumed: true,
        sheetsConnected: st.bridgeConnected || !authExpired,
        needsGoogleReauth: authExpired && !st.bridgeConnected,
        status: st,
        snapshots: listSheetSnapshots('NIFTY', 250),
        plans: listSheetTradePlans(),
      });
    }
  });

  app.post('/api/sheets/connect', async (req, res) => {
    const raw = extractBearerToken(req);
    const token = raw && !raw.startsWith('firebase:') ? raw : null;
    if (!token) {
      return res.status(401).json({
        error: 'Google sign-in required to connect Google Sheets.',
        needsAuth: true,
      });
    }
    try {
      const enableBackground = req.body?.enableBackground !== false;
      const status = await connectGoogleSheetsSession(token, enableBackground);
      return res.json({
        status,
        snapshots: listSheetSnapshots('NIFTY', 150),
        plans: listSheetTradePlans(),
      });
    } catch (err) {
      const statusCode = isAuthExpiredError(err) ? 401 : 502;
      return res.status(statusCode).json({
        error: err instanceof Error ? err.message : 'Failed connecting Google Sheets.',
        needsAuth: statusCode === 401,
      });
    }
  });

  app.post('/api/sheets/disconnect', (_req, res) => {
    disconnectGoogleSheetsSession();
    return res.json({ ok: true });
  });

  app.get('/api/sheets/status', async (req, res) => {
    const session = await resolveSheetsSession(req);
    if (!session && !hasActiveGoogleSheetsToken()) {
      return res.status(401).json({
        error: 'Google sign-in required.',
        needsAuth: true,
      });
    }
    if (session?.isDirectOAuth && session.token) {
      updateGoogleSheetsTokenInMemory(session.token);
    }
    return res.json(getGoogleSheetsStatus());
  });

  app.get('/api/sheets/snapshots', async (req, res) => {
    const session = await resolveSheetsSession(req);
    if (!session) {
      return res.status(401).json({
        error: 'Google sign-in required to read Google Sheet logs.',
        needsAuth: true,
      });
    }
    const { token, isDirectOAuth } = session;
    if (isDirectOAuth && token) {
      updateGoogleSheetsTokenInMemory(token);
    }

    try {
      if (req.query.refresh === '1') {
        if (token) {
          await syncFromGoogleSheets(token);
        } else if (getBridgeConfigPublic().bridgeConnected) {
          await hydrateFromAppsScriptBridge();
          await flushPendingSyncQueueViaBridge();
        } else {
          return res.status(401).json({
            error: 'Google Sheets OAuth session expired (~60m). Reconnect or enable 24/7 Bridge.',
            needsAuth: true,
          });
        }
      }
      const maxCount = Number(req.query.limit) || 150;
      return res.json({
        snapshots: listSheetSnapshots('NIFTY', maxCount),
        plans: listSheetTradePlans(),
        status: getGoogleSheetsStatus(),
      });
    } catch (err) {
      if (req.query.refresh !== '1' && isAuthExpiredError(err)) {
        const maxCount = Number(req.query.limit) || 150;
        return res.json({
          snapshots: listSheetSnapshots('NIFTY', maxCount),
          plans: listSheetTradePlans(),
          status: getGoogleSheetsStatus(),
        });
      }
      const statusCode = isAuthExpiredError(err) ? 401 : 502;
      return res.status(statusCode).json({
        error: err instanceof Error ? err.message : 'Failed loading Google Sheets logs.',
        needsAuth: statusCode === 401,
      });
    }
  });

  app.post('/api/sheets/save-now', async (req, res) => {
    const session = await resolveSheetsSession(req);
    const bridgeReady = getBridgeConfigPublic().bridgeConnected;
    if (!session || (!session.token && !bridgeReady)) {
      return res.status(401).json({
        error: 'Google sign-in or 24/7 Bridge required to save snapshot to Google Sheet.',
        needsAuth: true,
      });
    }
    const token = session.token ?? undefined;
    if (session.isDirectOAuth && token) {
      updateGoogleSheetsTokenInMemory(token);
    }

    const bodyPayload = req.body?.payload as OptionChainPayload | undefined;
    const rawSymbol = String(req.body?.symbol || bodyPayload?.symbol || 'NIFTY').toUpperCase() as IndexSymbol;
    if (!ALLOWED_SYMBOLS.has(rawSymbol)) {
      return res.status(400).json({ error: 'Only NIFTY data is supported.' });
    }
    const basis = (req.body?.basis as AnalysisBasis) || 'combined';
    const tagPrefix = typeof req.body?.tagPrefix === 'string' ? req.body.tagPrefix.slice(0, 40) : '[Manual]';

    let targetPayload: OptionChainPayload | null =
      bodyPayload && Array.isArray(bodyPayload.strikes) && bodyPayload.strikes.length > 0
        ? bodyPayload
        : latestPayloadBySymbol.get(rawSymbol) ?? null;

    if (!targetPayload) {
      targetPayload = await fetchRealLiveNseViaGroww(rawSymbol);
    }
    if (!targetPayload) {
      return res.status(503).json({ error: 'Live NSE data unavailable to save into Google Sheet.' });
    }

    try {
      const clock = getIstClock();
      const anchorMap = getAnchorPayloadMap(clock.dateKey);
      const snapshot = await recordSnapshotToGoogleSheets(targetPayload, {
        tokenOverride: token,
        saveLog: true,
        saveChain: true,
        triggerType: 'MANUAL',
        basis,
        tagPrefix,
        anchorPayload: anchorMap.get(rawSymbol) ?? null,
      });
      return res.json({
        snapshot,
        status: getGoogleSheetsStatus(),
      });
    } catch (err) {
      const statusCode = isAuthExpiredError(err) ? 401 : 502;
      return res.status(statusCode).json({
        error: err instanceof Error ? err.message : 'Failed writing snapshot to Google Sheet.',
        needsAuth: statusCode === 401,
      });
    }
  });

  app.get('/api/sheets/trade-plans', async (req, res) => {
    const session = await resolveSheetsSession(req);
    if (!session) {
      return res.status(401).json({
        error: 'Google sign-in required to view Trade_Journal.',
        needsAuth: true,
      });
    }
    if (session.isDirectOAuth && session.token) {
      updateGoogleSheetsTokenInMemory(session.token);
    }
    return res.json({ plans: listSheetTradePlans() });
  });

  app.post('/api/sheets/trade-plans', async (req, res) => {
    const session = await resolveSheetsSession(req);
    const bridgeReady = getBridgeConfigPublic().bridgeConnected;
    if (!session || (!session.token && !bridgeReady)) {
      return res.status(401).json({
        error: 'Google sign-in or 24/7 Bridge required to add a Trade_Journal row.',
        needsAuth: true,
      });
    }
    const token = session.token ?? null;
    if (session.isDirectOAuth && token) {
      updateGoogleSheetsTokenInMemory(token);
    }

    const rawSymbol = String(req.body?.symbol || '').toUpperCase() as IndexSymbol;
    if (!ALLOWED_SYMBOLS.has(rawSymbol)) {
      return res.status(400).json({ error: 'Only NIFTY trade plans are supported.' });
    }
    const side = req.body?.side === 'PE' ? 'PE' : 'CE';
    try {
      const plan = await addSheetTradePlan(token, {
        symbol: rawSymbol,
        scenarioNumber: Number(req.body?.scenarioNumber) || 1,
        side,
        strikePrice: Number(req.body?.strikePrice) || 1,
        entryZoneLabel: String(req.body?.entryZoneLabel || 'EOS'),
        entrySpot: Number(req.body?.entrySpot) || 1,
        optionLtp: Number(req.body?.optionLtp) || 0,
        targetSpot: Number(req.body?.targetSpot) || 1,
        stopLossSpot: Number(req.body?.stopLossSpot) || 1,
        notes: String(req.body?.notes || ''),
      });
      return res.json({ plan });
    } catch (err) {
      const statusCode = isAuthExpiredError(err) ? 401 : 502;
      return res.status(statusCode).json({
        error: err instanceof Error ? err.message : 'Failed saving trade plan to Google Sheet.',
        needsAuth: statusCode === 401,
      });
    }
  });

  app.patch('/api/sheets/trade-plans/:id', async (req, res) => {
    const session = await resolveSheetsSession(req);
    const bridgeReady = getBridgeConfigPublic().bridgeConnected;
    if (!session || (!session.token && !bridgeReady)) {
      return res.status(401).json({
        error: 'Google sign-in or 24/7 Bridge required to update Trade_Journal.',
        needsAuth: true,
      });
    }
    const token = session.token ?? null;
    if (session.isDirectOAuth && token) {
      updateGoogleSheetsTokenInMemory(token);
    }

    const id = String(req.params.id || '');
    const status = String(req.body?.status || 'planned') as TradePlanStatus;
    const notes = String(req.body?.notes || '');
    try {
      const updated = await updateSheetTradePlanStatus(token, id, status, notes);
      if (!updated) {
        return res.status(404).json({ error: 'Trade plan not found in Google Sheet journal.' });
      }
      return res.json({ plan: updated });
    } catch (err) {
      const statusCode = isAuthExpiredError(err) ? 401 : 502;
      return res.status(statusCode).json({
        error: err instanceof Error ? err.message : 'Failed updating trade plan in Google Sheet.',
        needsAuth: statusCode === 401,
      });
    }
  });

  app.delete('/api/sheets/trade-plans/:id', async (req, res) => {
    const session = await resolveSheetsSession(req);
    const bridgeReady = getBridgeConfigPublic().bridgeConnected;
    if (!session || (!session.token && !bridgeReady)) {
      return res.status(401).json({
        error: 'Google sign-in or 24/7 Bridge required to delete Trade_Journal rows.',
        needsAuth: true,
      });
    }
    const token = session.token ?? null;
    if (session.isDirectOAuth && token) {
      updateGoogleSheetsTokenInMemory(token);
    }

    const id = String(req.params.id || '');
    try {
      const deleted = await deleteSheetTradePlan(token, id);
      if (!deleted) {
        return res.status(404).json({ error: 'Trade plan not found in Google Sheet journal.' });
      }
      return res.json({ ok: true });
    } catch (err) {
      const statusCode = isAuthExpiredError(err) ? 401 : 502;
      return res.status(statusCode).json({
        error: err instanceof Error ? err.message : 'Failed deleting trade plan from Google Sheet.',
        needsAuth: statusCode === 401,
      });
    }
  });

  // Delete ONLY a single date's 5m Log + 5m Option Chain data (strictly preserves Trade_Journal & taken trades)
  app.delete('/api/sheets/date-data/:dateKey', async (req, res) => {
    const session = await resolveSheetsSession(req);
    const bridgeReady = getBridgeConfigPublic().bridgeConnected;
    const token = session?.token ?? null;
    if (session?.isDirectOAuth && token) {
      updateGoogleSheetsTokenInMemory(token);
    }
    let dateKey = String(req.params.dateKey || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) && dateKey) {
      const parsed = new Date(dateKey);
      if (!Number.isNaN(parsed.getTime())) {
        dateKey = getIstClockDetails(parsed).dateKey;
      }
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      return res.status(400).json({ error: 'Invalid dateKey format (expected YYYY-MM-DD).' });
    }
    try {
      const result = await deleteSheetDateData(bridgeReady || token ? token : null, dateKey);
      return res.json({ ok: true, ...result });
    } catch (err) {
      const statusCode = isAuthExpiredError(err) ? 401 : 502;
      return res.status(statusCode).json({
        error: err instanceof Error ? err.message : 'Failed deleting date data from Google Sheet.',
        needsAuth: statusCode === 401,
      });
    }
  });

  // Live Market News Result (Gemini + Google Search Grounding)
  app.get('/api/news-result', async (_req, res) => {
    const result = await fetchLiveMarketNews(false);
    return res.json(result);
  });

  app.post('/api/news-result/refresh', async (_req, res) => {
    const result = await fetchLiveMarketNews(true);
    return res.json(result);
  });

  // 5. Autonomous Gemini AI Trade Brain Supervision Route (Strict LIMIT orders only)
  const AI_BRAIN_MODELS = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const;
  const modelCooldownUntil = new Map<string, { untilMs: number; message: string }>();

  const parseRetryDelayMs = (errMsg: string): number => {
    const match = errMsg.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
    if (match && (match[1] || match[2] || match[3])) {
      const hours = Number(match[1] || 0);
      const mins = Number(match[2] || 0);
      const secs = Number(match[3] || 0);
      const totalMs = Math.round((hours * 3600 + mins * 60 + secs) * 1000);
      if (totalMs > 0) return Math.max(60_000, totalMs);
    }
    return 15 * 60_000;
  };

  const isRateLimitMessage = (errMsg: string): boolean =>
    /\b429\b|rate limit|resource_exhausted|quota/i.test(errMsg);

  app.post('/api/ai/trade-brain', async (req, res) => {
    const ai = getServerGenAi();
    if (!ai) {
      return res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Secrets to enable Gemini AI Brain reviews (local 3s LIMIT order watchdog remains active).',
      });
    }

    const body = req.body as AiBrainRequestPayload | undefined;
    if (!body || !ALLOWED_SYMBOLS.has(body.symbol)) {
      return res.status(400).json({ error: 'Valid symbol snapshot is required for AI Trade Brain review.' });
    }

    const systemInstruction = `You are an institutional Indian NSE NIFTY 50 Index Options Risk & Execution Desk Trader operating Chart of Accuracy (COA) 1.0 rules with 9:27 AM IST EOS/EOR anchors.
Core Execution Rules you MUST strictly obey:
1. NEVER recommend or place MARKET orders. Every entry and exit MUST strictly be a LIMIT order rounded to NSE 0.05 tick.
2. When any pending LIMIT order has not executed (stale >6-9s, price drifted below/above limit, spread slip, or error), identify the exact root cause and output DELETE_AND_REPLACE_LIMIT with a fresh NSE 0.05-ticked suggestedLimitPrice right at or 0.05-0.15 better than liveOptionLtp, UNLESS Scenario turned No-Trade (8 or 9) or Spot already violated stopLossSpot (then output CANCEL_INVALID).
3. For OPEN OTM Sell positions:
   - Monitor both the 50-pt Spot SL (stopLossSpot) and the option's decay Target (targetOptionLtp).
   - If liveOptionLtp <= targetOptionLtp (or favorable >= 1:1 target achieved), recommend BOOK_PROFIT_LIMIT so profit is captured via a LIMIT buy-to-close order.
   - If Spot has moved >50% of the way toward 1:1 target or option decayed >=25%, recommend TRAIL_SL with a tighter protective newTrailingSlSpot (locking breakeven or profit).
   - If Spot breached stopLossSpot or option spiked past stopLossOptionLtp, recommend EXIT_SL_LIMIT.
   - Otherwise HOLD and advise clearly.
4. Keep explanations concise, crisp, actionable in plain trading English/Hinglish.`;

    const serializedInput = JSON.stringify({
      marketSnapshot: {
        symbol: body.symbol,
        expiryDate: body.expiryDate,
        istTime: body.istTime,
        scenarioNumber: body.scenarioNumber,
        scenarioBias: body.scenarioBias,
        spotPrice: body.spotPrice,
        anchor927Support: `${body.anchorSupportStrike} (EOS ${body.anchorSupportEos}, ${body.supportState})`,
        anchor927Resistance: `${body.anchorResistanceStrike} (EOR ${body.anchorResistanceEor}, ${body.resistanceState})`,
        indiaVix: body.indiaVix,
        marketRukhDirection: body.marketRukhDirection,
      },
      pendingLimitOrders: body.pendingOrders ?? [],
      openPositions: body.openPositions ?? [],
    });

    const now = Date.now();
    const availableModels = AI_BRAIN_MODELS.filter((m) => {
      const cd = modelCooldownUntil.get(m);
      return !cd || now >= cd.untilMs;
    });

    if (availableModels.length === 0) {
      let soonestUntilMs = Infinity;
      let latestMsg = 'Gemini AI free-tier rate limit active. Local 3s LIMIT watchdog remains active.';
      for (const m of AI_BRAIN_MODELS) {
        const cd = modelCooldownUntil.get(m);
        if (cd && cd.untilMs < soonestUntilMs) {
          soonestUntilMs = cd.untilMs;
          latestMsg = cd.message;
        }
      }
      const retryAfterSec = Math.max(60, Math.ceil((soonestUntilMs - now) / 1000));
      return res.status(429).json({ error: latestMsg, retryAfterSec });
    }

    let lastErrMsg = 'AI Trade Brain request failed.';
    let lastWasRateLimit = false;
    let minRetryAfterSec = 0;

    for (const modelName of availableModels) {
      try {
        const interaction = await ai.interactions.create({
          model: modelName,
          store: false,
          system_instruction: systemInstruction,
          input: serializedInput,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: AI_BRAIN_RESPONSE_SCHEMA,
          },
        });

        const modelStep = interaction.steps?.find((s) => s.type === 'model_output');
        const textContent = modelStep?.content?.find((c) => c.type === 'text');
        const rawText = textContent?.text?.trim();
        if (!rawText) {
          lastErrMsg = 'AI Trade Brain returned an empty response.';
          continue;
        }

        const parsed = JSON.parse(rawText) as Omit<AiBrainResponse, 'reviewedAtIst' | 'model'>;
        const responsePayload: AiBrainResponse = {
          headline: String(parsed.headline || 'Live intraday monitoring active'),
          intradayBias: String(parsed.intradayBias || body.scenarioBias || 'Neutral'),
          nextWatchInstruction: String(
            parsed.nextWatchInstruction || 'Watching 9:27 EOS/EOR zones with strict LIMIT orders.'
          ),
          orderDecisions: Array.isArray(parsed.orderDecisions) ? parsed.orderDecisions : [],
          positionDecisions: Array.isArray(parsed.positionDecisions) ? parsed.positionDecisions : [],
          reviewedAtIst: formatIstTime(),
          model: modelName,
        };

        return res.json(responsePayload);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'AI Trade Brain request failed.';
        lastErrMsg = msg;
        if (isRateLimitMessage(msg)) {
          lastWasRateLimit = true;
          const delayMs = parseRetryDelayMs(msg);
          const delaySec = Math.ceil(delayMs / 1000);
          minRetryAfterSec = minRetryAfterSec === 0 ? delaySec : Math.min(minRetryAfterSec, delaySec);
          modelCooldownUntil.set(modelName, { untilMs: Date.now() + delayMs, message: msg });
          console.warn(`[AI Trade Brain] ${modelName} rate-limited; cooling down for ${delaySec}s.`);
          continue;
        }
        console.error(`[AI Trade Brain] ${modelName} error:`, msg);
        return res.status(502).json({ error: msg });
      }
    }

    if (lastWasRateLimit) {
      return res.status(429).json({
        error: lastErrMsg,
        retryAfterSec: Math.max(60, minRetryAfterSec || 900),
      });
    }

    return res.status(502).json({ error: lastErrMsg });
  });

  // Vite middleware in development; static bundle in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  let lastTriggered5mBucket = '';

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`My AI TRADER server running on http://0.0.0.0:${PORT}`);
    // Hydrate from Apps Script Bridge on boot (if configured), then collect real NSE baseline
    void hydrateFromAppsScriptBridge().finally(() => {
      void warmRealHistory();
    });

    // Autonomous 15s market-hours scheduler + 60s off-hours baseline
    let lastMinuteTick = -1;
    setInterval(() => {
      const clock = getIstClockDetails();
      if (clock.inAutoSaveWindow) {
        void warmRealHistory();
      } else if (clock.minutesOfDay !== lastMinuteTick) {
        lastMinuteTick = clock.minutesOfDay;
        void warmRealHistory();
      }

      if (clock.hour === 9 && clock.minute === 27) {
        const missing = (['NIFTY'] as IndexSymbol[]).some(
          (sym) => !anchor924Store.has(`${sym}:${clock.dateKey}`)
        );
        if (missing) {
          void warmRealHistory();
        }
      }

      if (clock.inAutoSaveWindow) {
        const bucket5mKey = `${clock.dateKey}:${Math.floor(clock.minutesOfDay / LOG_INTERVAL_MINUTES)}`;
        if (bucket5mKey !== lastTriggered5mBucket) {
          lastTriggered5mBucket = bucket5mKey;
          void warmRealHistory();
        }
      }
    }, 15_000);
  });
}

startServer();
