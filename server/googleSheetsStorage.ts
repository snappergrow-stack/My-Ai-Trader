import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  analyzeOptionChain,
  buildFinalTradeDeskSetup,
  INDEX_CONFIG,
  type AnalysisBasis,
  type DataSourceType,
  type HistorySnapshotCandidate,
  type IndexSymbol,
  type OptionChainPayload,
  type ShiftState,
  type StrikeRow,
} from '../src/lib/ltpEngine.ts';
import { evaluateCoaAlignment } from '../src/lib/coaAlignmentEngine.ts';
import {
  DEFAULT_PAPER_BOOK_STATE,
  evaluatePaperTradingTick,
  normalizePaperBookState,
  type CoaAutoTradeGate,
  type PaperBookState,
} from '../src/lib/paperTrading.ts';
import {
  evaluateNewsTradeGate,
  type MarketNewsResult,
} from '../src/lib/marketNews.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const RUNTIME_CACHE_FILE = path.resolve(__dirname, '..', '.nifty-runtime-cache.json');
const BRIDGE_KEY_FILE = path.resolve(__dirname, '..', '.nifty-bridge.key');

export type SheetTriggerType = 'AUTO_5M' | 'AUTO_15M' | 'AUTO_924' | 'AUTO_927' | 'MANUAL';
export type TradePlanStatus = 'planned' | 'active' | 'target_hit' | 'sl_hit' | 'closed';

export interface SheetSnapshotJoined {
  id: string;
  symbol: IndexSymbol;
  expiryDate: string;
  spotPrice: number;
  source: DataSourceType;
  triggerType: SheetTriggerType;
  hasChainData: boolean;
  scenarioNumber: number;
  supportStrike: number;
  supportState: ShiftState;
  supportStrengthPct: number;
  supportTargetStrike?: number;
  resistanceStrike: number;
  resistanceState: ShiftState;
  resistanceStrengthPct: number;
  resistanceTargetStrike?: number;
  eosPrice: number;
  eorPrice: number;
  recommendedSide: 'CE' | 'PE' | 'BOTH' | 'NONE';
  recommendedAction: string;
  pcr: number;
  strikes: StrikeRow[];
  capturedAtMs: number;
  dateIst: string;
  timeIst: string;
  sheetTabName: string;
}

export interface SheetTradePlanRecord {
  id: string;
  createdAtMs: number;
  updatedAtMs: number;
  createdIst: string;
  symbol: IndexSymbol;
  scenarioNumber: number;
  side: 'CE' | 'PE';
  strikePrice: number;
  entryZoneLabel: string;
  entrySpot: number;
  optionLtp: number;
  targetSpot: number;
  stopLossSpot: number;
  status: TradePlanStatus;
  notes: string;
}

export interface GoogleSheetsStatus {
  connected: boolean;
  tokenExpired: boolean;
  userEmail: string | null;
  spreadsheetId: string | null;
  spreadsheetName: string;
  spreadsheetUrl: string | null;
  backgroundSyncEnabled: boolean;
  bridgeConnected: boolean;
  bridgeUrlMasked: string | null;
  bridgeLastSyncIst: string | null;
  bridgeLastError: string | null;
  bridgeWritesCount: number;
  autoSyncMode: 'APPS_SCRIPT_24X7' | 'OAUTH_SESSION' | 'LOCAL_QUEUE_ONLY';
  activeDateTabLog: string;
  activeDateTabChain: string;
  availableDateTabs: string[];
  logRowsCount: number;
  chainRowsCount: number;
  chainBatchesCount: number;
  tradePlansCount: number;
  pendingBufferCount: number;
  lastLogSavedIst: string | null;
  lastChainSavedIst: string | null;
  lastError: string | null;
  logIntervalMinutes: number;
  chainIntervalMinutes: number;
  windowLabel: string;
  windowActive: boolean;
  istTime: string;
}

export interface ServerRunnerTelemetry {
  serverStartedAtMs: number;
  serverStartedAtIst: string;
  uptimeSec: number;
  lastTickAtMs: number | null;
  lastTickIst: string | null;
  lastNseFetchAtMs: number | null;
  lastNseFetchIst: string | null;
  lastSpotPrice: number | null;
  totalBackgroundFetches: number;
  nextScheduled5mIst: string;
  nextScheduled15mIst: string;
  bridgeConnected: boolean;
  bridgeUrlMasked: string | null;
  bridgeLastSyncIst: string | null;
  bridgeLastError: string | null;
  bridgeWritesCount: number;
  autoSyncMode: 'APPS_SCRIPT_24X7' | 'OAUTH_SESSION' | 'LOCAL_QUEUE_ONLY';
  windowActive: boolean;
  istTime: string;
  istDate: string;
}

export const SPREADSHEET_TITLE = 'My AI TRADER — Live Option Chain & Logs';
const TRADE_JOURNAL_TAB = 'Trade_Journal';

// Strict IST auto-save window: 08:50 AM (530 min) to 03:45 PM (945 min)
export const AUTO_SAVE_START_MIN = 8 * 60 + 50;
export const AUTO_SAVE_END_MIN = 15 * 60 + 45;
export const LOG_INTERVAL_MINUTES = 5;
export const CHAIN_INTERVAL_MINUTES = 5;

export function getLogTabName(dateIst: string): string {
  return `${dateIst}_Log_5m`;
}

export function getChainTabName(dateIst: string): string {
  return `${dateIst}_Chain_15m`;
}

function normalizeDateKeyIst(raw: unknown, capturedAtMs = 0, fallbackTabName = ''): string {
  const s = String(raw ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const tabMatch = fallbackTabName.match(/^(\d{4}-\d{2}-\d{2})_/);
  if (tabMatch) return tabMatch[1];
  if (s) {
    const parsed = new Date(s);
    if (!Number.isNaN(parsed.getTime())) {
      return getIstClockDetails(parsed).dateKey;
    }
  }
  if (capturedAtMs > 0) {
    return getIstClockDetails(new Date(capturedAtMs)).dateKey;
  }
  return s;
}

const LOG_HEADERS = [
  'Snapshot_ID',
  'Date_IST',
  'Time_IST',
  'Captured_At_Ms',
  'Trigger_Type',
  'Index',
  'Expiry',
  'Spot_Price',
  'Scenario_No',
  'Scenario_Bias',
  'Support_Strike',
  'Support_State',
  'Support_Pct',
  'Support_Target',
  'Resistance_Strike',
  'Resistance_State',
  'Resistance_Pct',
  'Resistance_Target',
  'EOS_Price',
  'EOR_Price',
  'PCR',
  'Recommended_Side',
  'Rule_Signal',
  'Source',
  'Has_Chain_Data',
];

const CHAIN_HEADERS = [
  'Batch_ID',
  'Date_IST',
  'Time_IST',
  'Captured_At_Ms',
  'Trigger_Type',
  'Index',
  'Expiry',
  'Spot_Price',
  'Scenario_No',
  'EOS_Price',
  'EOR_Price',
  'Strike',
  'CE_OI',
  'CE_Chg_OI',
  'CE_Vol',
  'CE_LTP',
  'CE_Chg_LTP',
  'CE_IV',
  'PE_OI',
  'PE_Chg_OI',
  'PE_Vol',
  'PE_LTP',
  'PE_Chg_LTP',
  'PE_IV',
];

const JOURNAL_HEADERS = [
  'Trade_ID',
  'Created_IST',
  'Created_At_Ms',
  'Updated_At_Ms',
  'Index',
  'Scenario_No',
  'Side',
  'Strike_Price',
  'Entry_Zone',
  'Entry_Spot',
  'Option_LTP',
  'Target_Spot',
  'Stop_Loss_Spot',
  'Status',
  'Notes',
];

export function getIstClockDetails(date = new Date()): {
  dateKey: string;
  dayName: string;
  isWeekday: boolean;
  hour: number;
  minute: number;
  second: number;
  minutesOfDay: number;
  timeLabel: string;
  inAutoSaveWindow: boolean;
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const dayName = parts.find((p) => p.type === 'weekday')?.value || 'Mon';
  const isWeekday = dayName !== 'Sat' && dayName !== 'Sun';
  const yyyy = get('year');
  const mm = get('month');
  const dd = get('day');
  const hh = Number(get('hour'));
  const mi = Number(get('minute'));
  const ss = Number(get('second'));
  const minutesOfDay = hh * 60 + mi;

  return {
    dateKey: `${yyyy}-${mm}-${dd}`,
    dayName,
    isWeekday,
    hour: hh,
    minute: mi,
    second: ss,
    minutesOfDay,
    timeLabel: `${String(hh).padStart(2, '0')}:${String(mi).padStart(2, '0')}:${String(ss).padStart(2, '0')} IST`,
    inAutoSaveWindow:
      isWeekday && minutesOfDay >= AUTO_SAVE_START_MIN && minutesOfDay <= AUTO_SAVE_END_MIN,
  };
}

// Strict in-memory OAuth token (never written to disk)
let activeAccessToken: string | null = null;
let tokenExpired = false;
let connectedUserEmail: string | null = null;
let backgroundSyncEnabled = true;

let activeSpreadsheetId: string | null = null;
let activeSpreadsheetUrl: string | null = null;
let knownSheetTabs = new Map<string, number>(); // title -> sheetId
let lastSyncError: string | null = null;

function loadOrCreatePersistentBridgeSecret(): string {
  const envSecret = (process.env['SHEETS_BRIDGE_SECRET'] || '').trim();
  if (envSecret.length >= 12) return envSecret;
  try {
    if (fs.existsSync(BRIDGE_KEY_FILE)) {
      const existing = fs.readFileSync(BRIDGE_KEY_FILE, 'utf8').trim();
      if (existing.length >= 12) return existing;
    }
  } catch {
    // ignore read errors
  }
  const generated = crypto.randomBytes(16).toString('hex');
  try {
    fs.writeFileSync(BRIDGE_KEY_FILE, generated, { mode: 0o600 });
  } catch {
    // ignore write errors
  }
  return generated;
}

function savePersistentBridgeSecret(secret: string): void {
  const cleaned = secret.trim();
  if (cleaned.length < 12) return;
  try {
    fs.writeFileSync(BRIDGE_KEY_FILE, cleaned, { mode: 0o600 });
  } catch {
    // ignore write errors
  }
}

// 24/7 Zero-Expiry Google Apps Script Bridge state (persisted locally + env override)
let bridgeUrl: string | null = validateAppsScriptBridgeUrl(process.env['SHEETS_BRIDGE_URL'] || '');
let bridgeSecret: string = loadOrCreatePersistentBridgeSecret();
let bridgeLastSyncIst: string | null = null;
let bridgeLastError: string | null = null;
let bridgeWritesCount = 0;

interface ServerAnchorCacheRecord {
  istDate: string;
  capturedAtLabel: string;
  capturedType: 'exact_927' | 'exact_924' | 'manual_lock';
  payload: OptionChainPayload;
}

// Shared Autonomous Server State (mirrored cleanly on app open/reload)
let manualEsrByDate: Record<string, number> = {};
let serverPaperBook: PaperBookState = DEFAULT_PAPER_BOOK_STATE;
let lastServerPaperSpot: number | undefined;
let serverRestoredAnchor927: ServerAnchorCacheRecord | null = null;

const bootClock = getIstClockDetails();
const serverStartedAtMs = Date.now();
const serverStartedAtIst = `${bootClock.dateKey} ${bootClock.timeLabel}`;
let lastTickAtMs: number | null = null;
let lastTickIst: string | null = null;
let lastNseFetchAtMs: number | null = null;
let lastNseFetchIst: string | null = null;
let lastSpotPrice: number | null = null;
let totalBackgroundFetches = 0;

let cachedSnapshots: SheetSnapshotJoined[] = [];
let cachedTradePlans: SheetTradePlanRecord[] = [];
let lastLogSavedIst: string | null = null;
let lastChainSavedIst: string | null = null;

interface PendingQueuedCapture {
  payload: OptionChainPayload;
  saveLog: boolean;
  saveChain: boolean;
  triggerType: SheetTriggerType;
  basis: AnalysisBasis;
  tagPrefix?: string;
  anchorPayload: OptionChainPayload | null;
  dateIst: string;
  timeIst: string;
  capturedAtMs: number;
}
let pendingSyncQueue: PendingQueuedCapture[] = [];

const completed5mBuckets = new Set<string>();
const completed15mBuckets = new Set<string>();
const completed924Keys = new Set<string>();

export function validateAppsScriptBridgeUrl(rawUrl: string): string | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (
      parsed.hostname !== 'script.google.com' &&
      parsed.hostname !== 'script.googleusercontent.com'
    ) {
      return null;
    }
    if (!parsed.pathname.includes('/macros/')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function maskBridgeUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const parts = parsed.pathname.split('/').filter(Boolean);
    const scriptId = parts.find((p) => p.length > 16) || '';
    const maskedId =
      scriptId.length > 12 ? `${scriptId.slice(0, 8)}...${scriptId.slice(-6)}` : 'configured';
    return `${parsed.origin}/macros/s/${maskedId}/exec`;
  } catch {
    return 'https://script.google.com/macros/.../exec';
  }
}

export function getManualEsrForDate(dateKey = getIstClockDetails().dateKey): number | null {
  const val = manualEsrByDate[dateKey];
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

export function setManualEsrForDate(val: number | null, dateKey = getIstClockDetails().dateKey): number | null {
  if (val === null || !Number.isFinite(val)) {
    delete manualEsrByDate[dateKey];
  } else {
    manualEsrByDate[dateKey] = Math.round(val * 100) / 100;
  }
  persistRuntimeCache();
  void syncSharedAppStateToBridge();
  return getManualEsrForDate(dateKey);
}

export function getServerPaperBook(): PaperBookState {
  return serverPaperBook;
}

export function setServerPaperBook(next: Partial<PaperBookState>): PaperBookState {
  serverPaperBook = normalizePaperBookState(next);
  persistRuntimeCache();
  void syncSharedAppStateToBridge();
  return serverPaperBook;
}

export function getServerRestoredAnchorRecord(): typeof serverRestoredAnchor927 {
  return serverRestoredAnchor927;
}

export function setServerAnchorRecord(rec: {
  istDate: string;
  capturedAtLabel: string;
  capturedType: 'exact_927' | 'exact_924' | 'manual_lock';
  payload: OptionChainPayload;
}): void {
  serverRestoredAnchor927 = rec;
  persistRuntimeCache();
  void syncSharedAppStateToBridge();
}

export function recordServerTelemetryTick(spotPrice?: number | null): void {
  const clk = getIstClockDetails();
  lastTickAtMs = Date.now();
  lastTickIst = clk.timeLabel;
  if (typeof spotPrice === 'number' && Number.isFinite(spotPrice) && spotPrice > 0) {
    lastNseFetchAtMs = lastTickAtMs;
    lastNseFetchIst = clk.timeLabel;
    lastSpotPrice = spotPrice;
    totalBackgroundFetches += 1;
  }
}

export function getBridgeSecret(): string {
  return bridgeSecret;
}

export function getBridgeConfigPublic(): {
  bridgeConnected: boolean;
  bridgeUrlMasked: string | null;
  bridgeLastSyncIst: string | null;
  bridgeLastError: string | null;
  bridgeWritesCount: number;
  spreadsheetId: string | null;
  spreadsheetUrl: string | null;
} {
  return {
    bridgeConnected: Boolean(bridgeUrl),
    bridgeUrlMasked: maskBridgeUrl(bridgeUrl),
    bridgeLastSyncIst,
    bridgeLastError,
    bridgeWritesCount,
    spreadsheetId: activeSpreadsheetId,
    spreadsheetUrl: activeSpreadsheetUrl,
  };
}

function persistRuntimeCache(): void {
  try {
    // Strictly public NSE captures, bridge config, & shared paper/ESR state — NEVER persists OAuth tokens
    const payload = {
      connectedUserEmail,
      activeSpreadsheetId,
      activeSpreadsheetUrl,
      bridgeUrl,
      bridgeSecret,
      bridgeLastSyncIst,
      bridgeWritesCount,
      manualEsrByDate,
      serverPaperBook,
      serverRestoredAnchor927,
      lastLogSavedIst,
      lastChainSavedIst,
      cachedSnapshots: cachedSnapshots.slice(-300),
      cachedTradePlans: cachedTradePlans.slice(0, 200),
      pendingSyncQueue: pendingSyncQueue.slice(-150),
      completed5mBuckets: Array.from(completed5mBuckets).slice(-300),
      completed15mBuckets: Array.from(completed15mBuckets).slice(-150),
      completed924Keys: Array.from(completed924Keys).slice(-30),
    };
    fs.writeFileSync(RUNTIME_CACHE_FILE, JSON.stringify(payload), 'utf8');
  } catch {
    // Ignore non-fatal cache write errors
  }
}

function loadRuntimeCache(): void {
  try {
    if (!fs.existsSync(RUNTIME_CACHE_FILE)) return;
    const raw = fs.readFileSync(RUNTIME_CACHE_FILE, 'utf8');
    if (!raw.trim()) return;
    const data = JSON.parse(raw) as {
      connectedUserEmail?: string | null;
      activeSpreadsheetId?: string | null;
      activeSpreadsheetUrl?: string | null;
      bridgeUrl?: string | null;
      bridgeSecret?: string | null;
      bridgeLastSyncIst?: string | null;
      bridgeWritesCount?: number;
      manualEsrByDate?: Record<string, number>;
      serverPaperBook?: Partial<PaperBookState>;
      serverRestoredAnchor927?: typeof serverRestoredAnchor927;
      lastLogSavedIst?: string | null;
      lastChainSavedIst?: string | null;
      cachedSnapshots?: SheetSnapshotJoined[];
      cachedTradePlans?: SheetTradePlanRecord[];
      pendingSyncQueue?: PendingQueuedCapture[];
      completed5mBuckets?: string[];
      completed15mBuckets?: string[];
      completed924Keys?: string[];
    };
    if (typeof data.connectedUserEmail === 'string') connectedUserEmail = data.connectedUserEmail;
    if (typeof data.activeSpreadsheetId === 'string') activeSpreadsheetId = data.activeSpreadsheetId;
    if (typeof data.activeSpreadsheetUrl === 'string') activeSpreadsheetUrl = data.activeSpreadsheetUrl;
    if (!bridgeUrl && typeof data.bridgeUrl === 'string') {
      bridgeUrl = validateAppsScriptBridgeUrl(data.bridgeUrl);
    }
    if (!process.env['SHEETS_BRIDGE_SECRET'] && typeof data.bridgeSecret === 'string' && data.bridgeSecret.length >= 12) {
      bridgeSecret = data.bridgeSecret;
      savePersistentBridgeSecret(data.bridgeSecret);
    }
    if (typeof data.bridgeLastSyncIst === 'string') bridgeLastSyncIst = data.bridgeLastSyncIst;
    if (typeof data.bridgeWritesCount === 'number') bridgeWritesCount = data.bridgeWritesCount;
    if (data.manualEsrByDate && typeof data.manualEsrByDate === 'object') {
      manualEsrByDate = data.manualEsrByDate;
    }
    if (data.serverPaperBook) {
      serverPaperBook = normalizePaperBookState(data.serverPaperBook);
    }
    if (data.serverRestoredAnchor927?.payload) {
      serverRestoredAnchor927 = data.serverRestoredAnchor927;
    }
    if (typeof data.lastLogSavedIst === 'string') lastLogSavedIst = data.lastLogSavedIst;
    if (typeof data.lastChainSavedIst === 'string') lastChainSavedIst = data.lastChainSavedIst;
    if (Array.isArray(data.cachedSnapshots)) cachedSnapshots = data.cachedSnapshots;
    if (Array.isArray(data.cachedTradePlans)) cachedTradePlans = data.cachedTradePlans;
    if (Array.isArray(data.pendingSyncQueue)) pendingSyncQueue = data.pendingSyncQueue;
    if (Array.isArray(data.completed5mBuckets)) {
      for (const k of data.completed5mBuckets) completed5mBuckets.add(k);
    }
    if (Array.isArray(data.completed15mBuckets)) {
      for (const k of data.completed15mBuckets) completed15mBuckets.add(k);
    }
    if (Array.isArray(data.completed924Keys)) {
      for (const k of data.completed924Keys) completed924Keys.add(k);
    }
    if (pendingSyncQueue.length > 0 && !activeAccessToken && !bridgeUrl) {
      tokenExpired = true;
    }
  } catch {
    // Ignore malformed cache on boot
  }
}

loadRuntimeCache();

let writeQueue: Promise<void> = Promise.resolve();
let idCounter = 0;

function nextId(prefix: string): string {
  idCounter = (idCounter + 1) % 100000;
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${Date.now()}_${idCounter}_${rand}`;
}

class GoogleAuthExpiredError extends Error {
  constructor(message = 'Google OAuth access token expired or unauthorized.') {
    super(message);
    this.name = 'GoogleAuthExpiredError';
  }
}

async function googleApiFetch(
  url: string,
  token: string,
  init: RequestInit = {}
): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init.headers ?? {}),
      Authorization: `Bearer ${token}`,
    },
    signal: AbortSignal.timeout(15000),
  });

  if (res.status === 401) {
    if (activeAccessToken === token) {
      activeAccessToken = null;
      tokenExpired = true;
      lastSyncError = 'Google session expired (~60m limit). Sign in again to resume & flush queued rows.';
    }
    throw new GoogleAuthExpiredError();
  }
  return res;
}

export async function verifyGoogleToken(token: string): Promise<{ email: string; displayName: string }> {
  const res = await fetch(
    'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)',
    {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000),
    }
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Invalid or expired Google token (HTTP ${res.status}): ${errText.slice(0, 140)}`);
  }
  const data = (await res.json()) as {
    user?: { emailAddress?: string; displayName?: string };
  };
  return {
    email: String(data?.user?.emailAddress || 'Google User'),
    displayName: String(data?.user?.displayName || 'Trader'),
  };
}

async function fetchSpreadsheetMetadata(spreadsheetId: string, token: string): Promise<void> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title)`;
  const res = await googleApiFetch(url, token);
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Failed reading Google Sheet metadata (HTTP ${res.status}): ${txt.slice(0, 160)}`);
  }
  const data = (await res.json()) as {
    spreadsheetId?: string;
    spreadsheetUrl?: string;
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  };
  if (data.spreadsheetUrl) activeSpreadsheetUrl = data.spreadsheetUrl;
  const nextTabs = new Map<string, number>();
  for (const s of data.sheets ?? []) {
    if (s.properties?.title && typeof s.properties.sheetId === 'number') {
      nextTabs.set(s.properties.title, s.properties.sheetId);
    }
  }
  knownSheetTabs = nextTabs;
}

async function ensureTabsAndHeaders(
  spreadsheetId: string,
  token: string,
  tabsNeeded: Array<{ title: string; headers: string[]; headerColor: { red: number; green: number; blue: number } }>
): Promise<void> {
  await fetchSpreadsheetMetadata(spreadsheetId, token);

  const missing = tabsNeeded.filter((t) => !knownSheetTabs.has(t.title));
  if (missing.length === 0) return;

  const addRes = await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requests: missing.map((m) => ({
          addSheet: {
            properties: {
              title: m.title,
              gridProperties: { frozenRowCount: 1 },
            },
          },
        })),
      }),
    }
  );
  if (!addRes.ok) {
    const txt = await addRes.text().catch(() => '');
    throw new Error(`Failed adding date sheet tab (HTTP ${addRes.status}): ${txt.slice(0, 160)}`);
  }

  await fetchSpreadsheetMetadata(spreadsheetId, token);

  // Write headers in one batchUpdate
  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: missing.map((m) => ({
          range: `'${m.title}'!A1`,
          values: [m.headers],
        })),
      }),
    }
  );

  // Style frozen header rows
  const styleRequests = missing
    .map((m) => {
      const sheetId = knownSheetTabs.get(m.title);
      if (typeof sheetId !== 'number') return null;
      return {
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: 0,
            endRowIndex: 1,
            startColumnIndex: 0,
            endColumnIndex: m.headers.length,
          },
          cell: {
            userEnteredFormat: {
              backgroundColor: m.headerColor,
              textFormat: {
                foregroundColor: { red: 1, green: 1, blue: 1 },
                bold: true,
                fontSize: 10,
              },
              horizontalAlignment: 'CENTER',
            },
          },
          fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
        },
      };
    })
    .filter(Boolean);

  if (styleRequests.length > 0) {
    await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      token,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests: styleRequests }),
      }
    ).catch(() => {
      // Non-critical styling failure
    });
  }
}

async function findOrCreateLiveSpreadsheet(token: string): Promise<{ id: string; url: string }> {
  const q = `name = '${SPREADSHEET_TITLE.replace(/'/g, "\\'")}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`;
  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q
  )}&fields=files(id,name,webViewLink)&orderBy=modifiedTime desc&pageSize=5`;

  const searchRes = await googleApiFetch(searchUrl, token);
  if (!searchRes.ok) {
    const txt = await searchRes.text().catch(() => '');
    throw new Error(`Google Drive search failed (HTTP ${searchRes.status}): ${txt.slice(0, 160)}`);
  }

  const searchData = (await searchRes.json()) as {
    files?: Array<{ id?: string; name?: string; webViewLink?: string }>;
  };

  const existing = searchData.files?.[0];
  if (existing?.id) {
    const id = existing.id;
    const url = existing.webViewLink || `https://docs.google.com/spreadsheets/d/${id}/edit`;
    activeSpreadsheetId = id;
    activeSpreadsheetUrl = url;

    const today = getIstClockDetails().dateKey;
    await ensureTabsAndHeaders(id, token, [
      {
        title: getLogTabName(today),
        headers: LOG_HEADERS,
        headerColor: { red: 0.06, green: 0.09, blue: 0.16 },
      },
      {
        title: getChainTabName(today),
        headers: CHAIN_HEADERS,
        headerColor: { red: 0.02, green: 0.31, blue: 0.23 },
      },
      {
        title: TRADE_JOURNAL_TAB,
        headers: JOURNAL_HEADERS,
        headerColor: { red: 0.12, green: 0.16, blue: 0.23 },
      },
    ]);
    return { id, url };
  }

  // Create new Google Spreadsheet with today's date tabs + Trade_Journal
  const today = getIstClockDetails().dateKey;
  const logTab = getLogTabName(today);
  const chainTab = getChainTabName(today);

  const createRes = await googleApiFetch('https://sheets.googleapis.com/v4/spreadsheets', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      properties: {
        title: SPREADSHEET_TITLE,
        timeZone: 'Asia/Kolkata',
      },
      sheets: [
        { properties: { title: logTab, gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: chainTab, gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: TRADE_JOURNAL_TAB, gridProperties: { frozenRowCount: 1 } } },
      ],
    }),
  });

  if (!createRes.ok) {
    const txt = await createRes.text().catch(() => '');
    throw new Error(`Failed creating Google Sheet (HTTP ${createRes.status}): ${txt.slice(0, 160)}`);
  }

  const created = (await createRes.json()) as {
    spreadsheetId?: string;
    spreadsheetUrl?: string;
  };
  if (!created.spreadsheetId) {
    throw new Error('Google Sheets API did not return a spreadsheetId.');
  }

  activeSpreadsheetId = created.spreadsheetId;
  activeSpreadsheetUrl =
    created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`;

  await fetchSpreadsheetMetadata(created.spreadsheetId, token);

  // Write headers to the 3 initial sheets
  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      created.spreadsheetId
    )}/values:batchUpdate`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: `'${logTab}'!A1`, values: [LOG_HEADERS] },
          { range: `'${chainTab}'!A1`, values: [CHAIN_HEADERS] },
          { range: `'${TRADE_JOURNAL_TAB}'!A1`, values: [JOURNAL_HEADERS] },
        ],
      }),
    }
  );

  // Style headers
  const tabsToStyle = [
    { title: logTab, len: LOG_HEADERS.length, color: { red: 0.06, green: 0.09, blue: 0.16 } },
    { title: chainTab, len: CHAIN_HEADERS.length, color: { red: 0.02, green: 0.31, blue: 0.23 } },
    { title: TRADE_JOURNAL_TAB, len: JOURNAL_HEADERS.length, color: { red: 0.12, green: 0.16, blue: 0.23 } },
  ];
  const styleRequests = tabsToStyle
    .map((t) => {
      const sheetId = knownSheetTabs.get(t.title);
      if (typeof sheetId !== 'number') return null;
      return {
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: 0,
            endRowIndex: 1,
            startColumnIndex: 0,
            endColumnIndex: t.len,
          },
          cell: {
            userEnteredFormat: {
              backgroundColor: t.color,
              textFormat: { foregroundColor: { red: 1, green: 1, blue: 1 }, bold: true, fontSize: 10 },
              horizontalAlignment: 'CENTER',
            },
          },
          fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
        },
      };
    })
    .filter(Boolean);

  if (styleRequests.length > 0) {
    await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(created.spreadsheetId)}:batchUpdate`,
      token,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests: styleRequests }),
      }
    ).catch(() => {});
  }

  return { id: created.spreadsheetId, url: activeSpreadsheetUrl };
}

export async function syncFromGoogleSheets(token: string): Promise<void> {
  if (!activeSpreadsheetId) {
    await findOrCreateLiveSpreadsheet(token);
  } else {
    await fetchSpreadsheetMetadata(activeSpreadsheetId, token);
  }
  const spreadsheetId = activeSpreadsheetId!;

  const allTabTitles = Array.from(knownSheetTabs.keys());
  const logTabs = allTabTitles.filter((t) => t.endsWith('_Log_5m')).sort().slice(-3);
  const chainTabs = allTabTitles.filter((t) => t.endsWith('_Chain_15m')).sort().slice(-3);
  const ranges: string[] = [
    ...logTabs.map((t) => `'${t}'!A2:Y1000`),
    ...chainTabs.map((t) => `'${t}'!A2:X5000`),
  ];
  if (knownSheetTabs.has(TRADE_JOURNAL_TAB)) {
    ranges.push(`'${TRADE_JOURNAL_TAB}'!A2:O500`);
  }
  if (ranges.length === 0) return;

  const params = new URLSearchParams();
  for (const r of ranges) params.append('ranges', r);

  const res = await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchGet?${params.toString()}`,
    token
  );
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Failed reading Google Sheet rows (HTTP ${res.status}): ${txt.slice(0, 160)}`);
  }

  const body = (await res.json()) as {
    valueRanges?: Array<{ range?: string; values?: string[][] }>;
  };

  const strikesByBatch = new Map<string, StrikeRow[]>();
  const loadedLogs: Array<Omit<SheetSnapshotJoined, 'strikes'>> = [];
  const loadedPlans: SheetTradePlanRecord[] = [];

  for (const vr of body.valueRanges ?? []) {
    const rangeName = vr.range || '';
    const rows = vr.values ?? [];

    if (rangeName.includes('_Chain_15m')) {
      for (const r of rows) {
        const batchId = String(r[0] || '');
        if (!batchId) continue;
        const rawSym = String(r[5] || '').toUpperCase();
        if (rawSym !== 'NIFTY') continue;
        const symbol = 'NIFTY' as IndexSymbol;
        const capturedAtMs = Number(r[3]) || 0;
        const triggerType = (String(r[4] || 'AUTO_15M') as SheetTriggerType);
        const strikeRow: StrikeRow = {
          strike: Number(r[11]) || 0,
          ceOi: Number(r[12]) || 0,
          ceChgOi: Number(r[13]) || 0,
          ceVol: Number(r[14]) || 0,
          ceLtp: Number(r[15]) || 0,
          ceChgLtp: Number(r[16]) || 0,
          ceIv: Number(r[17]) || 0,
          peOi: Number(r[18]) || 0,
          peChgOi: Number(r[19]) || 0,
          peVol: Number(r[20]) || 0,
          peLtp: Number(r[21]) || 0,
          peChgLtp: Number(r[22]) || 0,
          peIv: Number(r[23]) || 0,
        };
        const list = strikesByBatch.get(batchId) ?? [];
        list.push(strikeRow);
        strikesByBatch.set(batchId, list);

        if (capturedAtMs > 0 && triggerType === 'AUTO_15M') {
          const clk = getIstClockDetails(new Date(capturedAtMs));
          completed15mBuckets.add(
            `${symbol}:${clk.dateKey}:${Math.floor(clk.minutesOfDay / CHAIN_INTERVAL_MINUTES)}`
          );
        }
      }
    } else if (rangeName.includes('_Log_5m')) {
      const cleanTab = rangeName.split('!')[0]?.replace(/^'|'$/g, '') || '';
      for (const r of rows) {
        const id = String(r[0] || '');
        if (!id) continue;
        const rawSym = String(r[5] || '').toUpperCase();
        if (rawSym !== 'NIFTY') continue;
        const symbol = 'NIFTY' as IndexSymbol;
        const capturedAtMs = Number(r[3]) || 0;
        const triggerType = (String(r[4] || 'AUTO_5M') as SheetTriggerType);

        loadedLogs.push({
          id,
          dateIst: normalizeDateKeyIst(r[1], capturedAtMs, cleanTab),
          timeIst: String(r[2] || ''),
          capturedAtMs,
          triggerType,
          symbol,
          expiryDate: String(r[6] || ''),
          spotPrice: Number(r[7]) || 0,
          scenarioNumber: Number(r[8]) || 1,
          supportStrike: Number(r[10]) || 0,
          supportState: (String(r[11] || 'Strong') as ShiftState),
          supportStrengthPct: Number(r[12]) || 0,
          supportTargetStrike: Number(r[13]) || 0,
          resistanceStrike: Number(r[14]) || 0,
          resistanceState: (String(r[15] || 'Strong') as ShiftState),
          resistanceStrengthPct: Number(r[16]) || 0,
          resistanceTargetStrike: Number(r[17]) || 0,
          eosPrice: Number(r[18]) || 0,
          eorPrice: Number(r[19]) || 0,
          pcr: Number(r[20]) || 1,
          recommendedSide: (String(r[21] || 'NONE') as SheetSnapshotJoined['recommendedSide']),
          recommendedAction: String(r[22] || ''),
          source: (String(r[23] || 'nse_live') as DataSourceType),
          hasChainData: String(r[24] || '').toUpperCase() === 'YES',
          sheetTabName: cleanTab,
        });

        if (capturedAtMs > 0) {
          const clk = getIstClockDetails(new Date(capturedAtMs));
          if (triggerType === 'AUTO_5M' || triggerType === 'AUTO_15M') {
            completed5mBuckets.add(`${symbol}:${clk.dateKey}:${Math.floor(clk.minutesOfDay / 5)}`);
          }
          if (triggerType === 'AUTO_924' || triggerType === 'AUTO_927') {
            completed924Keys.add(`${symbol}:${clk.dateKey}`);
          }
        }
      }
    } else if (rangeName.includes(TRADE_JOURNAL_TAB)) {
      for (const r of rows) {
        const id = String(r[0] || '');
        if (!id) continue;
        const rawSym = String(r[4] || '').toUpperCase();
        if (rawSym !== 'NIFTY') continue;
        loadedPlans.push({
          id,
          createdIst: String(r[1] || ''),
          createdAtMs: Number(r[2]) || Date.now(),
          updatedAtMs: Number(r[3]) || Date.now(),
          symbol: 'NIFTY' as IndexSymbol,
          scenarioNumber: Number(r[5]) || 1,
          side: String(r[6]) === 'PE' ? 'PE' : 'CE',
          strikePrice: Number(r[7]) || 0,
          entryZoneLabel: String(r[8] || 'EOS'),
          entrySpot: Number(r[9]) || 0,
          optionLtp: Number(r[10]) || 0,
          targetSpot: Number(r[11]) || 0,
          stopLossSpot: Number(r[12]) || 0,
          status: (String(r[13] || 'planned') as TradePlanStatus),
          notes: String(r[14] || ''),
        });
      }
    }
  }

  const joined: SheetSnapshotJoined[] = loadedLogs
    .map((log) => {
      const strikes = strikesByBatch.get(log.id) ?? [];
      return {
        ...log,
        hasChainData: log.hasChainData || strikes.length > 0,
        strikes,
      };
    })
    .sort((a, b) => a.capturedAtMs - b.capturedAtMs);

  cachedSnapshots = joined;
  cachedTradePlans = loadedPlans.sort((a, b) => b.createdAtMs - a.createdAtMs);

  if (joined.length > 0) {
    const latest = joined[joined.length - 1];
    lastLogSavedIst = `${latest.dateIst} ${latest.timeIst}`;
    const latestChain = [...joined].reverse().find((s) => s.strikes.length > 0);
    if (latestChain) {
      lastChainSavedIst = `${latestChain.dateIst} ${latestChain.timeIst}`;
    }
  }
  lastSyncError = null;
  persistRuntimeCache();
}

function buildCompactStrikesForSheets(strikes: StrikeRow[], atmStrike: number): StrikeRow[] {
  const sorted = [...strikes].sort((a, b) => a.strike - b.strike);
  const atmIdx = Math.max(0, sorted.findIndex((r) => r.strike === atmStrike));
  const sliced = sorted.slice(Math.max(0, atmIdx - 12), Math.min(sorted.length, atmIdx + 13));
  return sliced.map((r) => ({
    strike: Number(r.strike) || 0,
    ceOi: Math.max(0, Math.round(Number(r.ceOi) || 0)),
    ceChgOi: Math.round(Number(r.ceChgOi) || 0),
    ceVol: Math.max(0, Math.round(Number(r.ceVol) || 0)),
    ceLtp: Math.max(0, Math.round((Number(r.ceLtp) || 0) * 100) / 100),
    ceChgLtp: Math.round((Number(r.ceChgLtp) || 0) * 100) / 100,
    ceIv: Math.max(0, Math.round((Number(r.ceIv) || 0) * 100) / 100),
    peOi: Math.max(0, Math.round(Number(r.peOi) || 0)),
    peChgOi: Math.round(Number(r.peChgOi) || 0),
    peVol: Math.max(0, Math.round(Number(r.peVol) || 0)),
    peLtp: Math.max(0, Math.round((Number(r.peLtp) || 0) * 100) / 100),
    peChgLtp: Math.round((Number(r.peChgLtp) || 0) * 100) / 100,
    peIv: Math.max(0, Math.round((Number(r.peIv) || 0) * 100) / 100),
  }));
}

async function appendCaptureToGoogleSheetsInternal(
  token: string,
  capture: PendingQueuedCapture
): Promise<SheetSnapshotJoined> {
  if (!activeSpreadsheetId) {
    await findOrCreateLiveSpreadsheet(token);
  }
  const spreadsheetId = activeSpreadsheetId!;

  const logTab = getLogTabName(capture.dateIst);
  const chainTab = getChainTabName(capture.dateIst);

  const neededTabs: Array<{
    title: string;
    headers: string[];
    headerColor: { red: number; green: number; blue: number };
  }> = [];
  if (capture.saveLog) {
    neededTabs.push({
      title: logTab,
      headers: LOG_HEADERS,
      headerColor: { red: 0.06, green: 0.09, blue: 0.16 },
    });
  }
  if (capture.saveChain) {
    neededTabs.push({
      title: chainTab,
      headers: CHAIN_HEADERS,
      headerColor: { red: 0.02, green: 0.31, blue: 0.23 },
    });
  }
  await ensureTabsAndHeaders(spreadsheetId, token, neededTabs);

  const anchorData = capture.anchorPayload
    ? {
        capturedAtLabel: capture.anchorPayload.timestamp,
        capturedType: 'exact_927' as const,
        payload: capture.anchorPayload,
      }
    : null;

  const analysis = analyzeOptionChain(
    capture.payload,
    capture.basis,
    undefined,
    anchorData,
    Boolean(anchorData),
    getManualEsrForDate(capture.dateIst)
  );
  const batchId = nextId(capture.saveChain ? 'chain' : 'log');

  const baseAction =
    analysis.scenario.recommendedSide === 'CE'
      ? analysis.scenario.eosLabel
      : analysis.scenario.recommendedSide === 'PE'
        ? analysis.scenario.eorLabel
        : analysis.scenario.recommendedSide === 'BOTH'
          ? 'Buy CE at EOS / Buy PE at EOR'
          : 'No Trade — Wait for Scenario Clarity';
  const actionText = (capture.tagPrefix ? `${capture.tagPrefix} ${baseAction}` : baseAction).slice(0, 140);

  const compactStrikes = capture.saveChain
    ? buildCompactStrikesForSheets(capture.payload.strikes, analysis.atmStrike)
    : [];

  if (capture.saveLog) {
    const logRowValues = [
      batchId,
      capture.dateIst,
      capture.timeIst,
      capture.capturedAtMs,
      capture.triggerType,
      capture.payload.symbol,
      capture.payload.expiryDate || 'Current',
      Number(capture.payload.spotPrice) || 0,
      analysis.scenario.number,
      analysis.scenario.bias,
      analysis.support.primaryStrike,
      analysis.support.state,
      analysis.support.secondaryPct,
      analysis.support.state === 'Strong' ? 0 : Number(analysis.support.secondaryStrike) || 0,
      analysis.resistance.primaryStrike,
      analysis.resistance.state,
      analysis.resistance.secondaryPct,
      analysis.resistance.state === 'Strong' ? 0 : Number(analysis.resistance.secondaryStrike) || 0,
      analysis.eosPrice,
      analysis.eorPrice,
      analysis.pcr,
      analysis.scenario.recommendedSide,
      actionText,
      capture.payload.source,
      compactStrikes.length > 0 ? 'YES' : 'NO',
    ];

    const appendRes = await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(`'${logTab}'!A1`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      token,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [logRowValues] }),
      }
    );
    if (!appendRes.ok) {
      const txt = await appendRes.text().catch(() => '');
      throw new Error(`Failed appending 5m Log to ${logTab} (HTTP ${appendRes.status}): ${txt.slice(0, 160)}`);
    }
    lastLogSavedIst = `${capture.dateIst} ${capture.timeIst}`;
  }

  if (capture.saveChain && compactStrikes.length > 0) {
    const chainRowsValues = compactStrikes.map((s) => [
      batchId,
      capture.dateIst,
      capture.timeIst,
      capture.capturedAtMs,
      capture.triggerType,
      capture.payload.symbol,
      capture.payload.expiryDate || 'Current',
      Number(capture.payload.spotPrice) || 0,
      analysis.scenario.number,
      analysis.eosPrice,
      analysis.eorPrice,
      s.strike,
      s.ceOi,
      s.ceChgOi,
      s.ceVol,
      s.ceLtp,
      s.ceChgLtp ?? 0,
      s.ceIv,
      s.peOi,
      s.peChgOi,
      s.peVol,
      s.peLtp,
      s.peChgLtp ?? 0,
      s.peIv,
    ]);

    const appendChainRes = await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(`'${chainTab}'!A1`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      token,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: chainRowsValues }),
      }
    );
    if (!appendChainRes.ok) {
      const txt = await appendChainRes.text().catch(() => '');
      throw new Error(
        `Failed appending 15m Option Chain to ${chainTab} (HTTP ${appendChainRes.status}): ${txt.slice(0, 160)}`
      );
    }
    lastChainSavedIst = `${capture.dateIst} ${capture.timeIst}`;
  }

  const joined: SheetSnapshotJoined = {
    id: batchId,
    symbol: capture.payload.symbol,
    expiryDate: capture.payload.expiryDate || 'Current',
    spotPrice: capture.payload.spotPrice,
    source: capture.payload.source,
    triggerType: capture.triggerType,
    hasChainData: compactStrikes.length > 0,
    scenarioNumber: analysis.scenario.number,
    supportStrike: analysis.support.primaryStrike,
    supportState: analysis.support.state,
    supportStrengthPct: analysis.support.secondaryPct,
    supportTargetStrike:
      analysis.support.state === 'Strong' ? 0 : Number(analysis.support.secondaryStrike) || 0,
    resistanceStrike: analysis.resistance.primaryStrike,
    resistanceState: analysis.resistance.state,
    resistanceStrengthPct: analysis.resistance.secondaryPct,
    resistanceTargetStrike:
      analysis.resistance.state === 'Strong' ? 0 : Number(analysis.resistance.secondaryStrike) || 0,
    eosPrice: analysis.eosPrice,
    eorPrice: analysis.eorPrice,
    recommendedSide: analysis.scenario.recommendedSide,
    recommendedAction: actionText,
    pcr: analysis.pcr,
    strikes: compactStrikes,
    capturedAtMs: capture.capturedAtMs,
    dateIst: capture.dateIst,
    timeIst: capture.timeIst,
    sheetTabName: logTab,
  };

  cachedSnapshots = [...cachedSnapshots.filter((s) => s.id !== joined.id), joined].slice(-400);
  lastSyncError = null;
  persistRuntimeCache();
  return joined;
}

function enqueueSheetWrite<T>(fn: () => Promise<T>): Promise<T> {
  const resultPromise = writeQueue.then(fn);
  writeQueue = resultPromise.then(
    () => undefined,
    () => undefined
  );
  return resultPromise;
}

function buildLocalSnapshotPreview(capture: PendingQueuedCapture): SheetSnapshotJoined {
  const anchorData = capture.anchorPayload
    ? {
        capturedAtLabel: capture.anchorPayload.timestamp,
        capturedType: 'exact_927' as const,
        payload: capture.anchorPayload,
      }
    : null;
  const analysis = analyzeOptionChain(
    capture.payload,
    capture.basis,
    undefined,
    anchorData,
    Boolean(anchorData),
    getManualEsrForDate(capture.dateIst)
  );
  const compactStrikes = capture.saveChain
    ? buildCompactStrikesForSheets(capture.payload.strikes, analysis.atmStrike)
    : [];
  const baseAction =
    analysis.scenario.recommendedSide === 'CE'
      ? analysis.scenario.eosLabel
      : analysis.scenario.recommendedSide === 'PE'
        ? analysis.scenario.eorLabel
        : analysis.scenario.recommendedSide === 'BOTH'
          ? 'Buy CE at EOS / Buy PE at EOR'
          : 'No Trade — Wait for Scenario Clarity';
  const actionText = (capture.tagPrefix ? `${capture.tagPrefix} ${baseAction}` : baseAction).slice(0, 140);

  return {
    id: nextId(capture.saveChain ? 'chain' : 'log'),
    symbol: capture.payload.symbol,
    expiryDate: capture.payload.expiryDate || 'Current',
    spotPrice: capture.payload.spotPrice,
    source: capture.payload.source,
    triggerType: capture.triggerType,
    hasChainData: compactStrikes.length > 0,
    scenarioNumber: analysis.scenario.number,
    supportStrike: analysis.support.primaryStrike,
    supportState: analysis.support.state,
    supportStrengthPct: analysis.support.secondaryPct,
    supportTargetStrike:
      analysis.support.state === 'Strong' ? 0 : Number(analysis.support.secondaryStrike) || 0,
    resistanceStrike: analysis.resistance.primaryStrike,
    resistanceState: analysis.resistance.state,
    resistanceStrengthPct: analysis.resistance.secondaryPct,
    resistanceTargetStrike:
      analysis.resistance.state === 'Strong' ? 0 : Number(analysis.resistance.secondaryStrike) || 0,
    eosPrice: analysis.eosPrice,
    eorPrice: analysis.eorPrice,
    recommendedSide: analysis.scenario.recommendedSide,
    recommendedAction: actionText,
    pcr: analysis.pcr,
    strikes: compactStrikes,
    capturedAtMs: capture.capturedAtMs,
    dateIst: capture.dateIst,
    timeIst: capture.timeIst,
    sheetTabName: getLogTabName(capture.dateIst),
  };
}

async function postToAppsScriptBridge(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (!bridgeUrl) throw new Error('Apps Script Bridge URL not configured.');
  const res = await fetch(bridgeUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret: bridgeSecret, ...payload }),
    signal: AbortSignal.timeout(18_000),
  });
  const text = await res.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(`Bridge returned non-JSON (HTTP ${res.status}): ${text.slice(0, 120)}`);
  }
  if (!res.ok || !parsed?.ok) {
    throw new Error(String(parsed?.error || `Apps Script Bridge HTTP ${res.status}`));
  }
  bridgeLastSyncIst = getIstClockDetails().timeLabel;
  bridgeLastError = null;
  bridgeWritesCount += 1;
  if (typeof parsed.spreadsheetUrl === 'string' && parsed.spreadsheetUrl) {
    activeSpreadsheetUrl = parsed.spreadsheetUrl;
  }
  return parsed;
}

function buildCaptureRowsAndPreview(capture: PendingQueuedCapture): {
  joined: SheetSnapshotJoined;
  logTab: string;
  logRow: unknown[] | null;
  chainTab: string;
  chainRows: unknown[][];
} {
  const anchorData = capture.anchorPayload
    ? {
        capturedAtLabel: capture.anchorPayload.timestamp,
        capturedType: 'exact_927' as const,
        payload: capture.anchorPayload,
      }
    : null;
  const analysis = analyzeOptionChain(
    capture.payload,
    capture.basis,
    undefined,
    anchorData,
    Boolean(anchorData),
    getManualEsrForDate(capture.dateIst)
  );
  const batchId = nextId(capture.saveChain ? 'chain' : 'log');
  const compactStrikes = capture.saveChain
    ? buildCompactStrikesForSheets(capture.payload.strikes, analysis.atmStrike)
    : [];
  const baseAction =
    analysis.scenario.recommendedSide === 'CE'
      ? analysis.scenario.eosLabel
      : analysis.scenario.recommendedSide === 'PE'
        ? analysis.scenario.eorLabel
        : analysis.scenario.recommendedSide === 'BOTH'
          ? 'Buy CE at EOS / Buy PE at EOR'
          : 'No Trade — Wait for Scenario Clarity';
  const actionText = (capture.tagPrefix ? `${capture.tagPrefix} ${baseAction}` : baseAction).slice(0, 140);

  const logTab = getLogTabName(capture.dateIst);
  const chainTab = getChainTabName(capture.dateIst);

  const logRow = capture.saveLog
    ? [
        batchId,
        capture.dateIst,
        capture.timeIst,
        capture.capturedAtMs,
        capture.triggerType,
        capture.payload.symbol,
        capture.payload.expiryDate || 'Current',
        Number(capture.payload.spotPrice) || 0,
        analysis.scenario.number,
        analysis.scenario.bias,
        analysis.support.primaryStrike,
        analysis.support.state,
        analysis.support.secondaryPct,
        analysis.support.state === 'Strong' ? 0 : Number(analysis.support.secondaryStrike) || 0,
        analysis.resistance.primaryStrike,
        analysis.resistance.state,
        analysis.resistance.secondaryPct,
        analysis.resistance.state === 'Strong' ? 0 : Number(analysis.resistance.secondaryStrike) || 0,
        analysis.eosPrice,
        analysis.eorPrice,
        analysis.pcr,
        analysis.scenario.recommendedSide,
        actionText,
        capture.payload.source,
        compactStrikes.length > 0 ? 'YES' : 'NO',
      ]
    : null;

  const chainRows =
    capture.saveChain && compactStrikes.length > 0
      ? compactStrikes.map((s) => [
          batchId,
          capture.dateIst,
          capture.timeIst,
          capture.capturedAtMs,
          capture.triggerType,
          capture.payload.symbol,
          capture.payload.expiryDate || 'Current',
          Number(capture.payload.spotPrice) || 0,
          analysis.scenario.number,
          analysis.eosPrice,
          analysis.eorPrice,
          s.strike,
          s.ceOi,
          s.ceChgOi,
          s.ceVol,
          s.ceLtp,
          s.ceChgLtp ?? 0,
          s.ceIv,
          s.peOi,
          s.peChgOi,
          s.peVol,
          s.peLtp,
          s.peChgLtp ?? 0,
          s.peIv,
        ])
      : [];

  const joined: SheetSnapshotJoined = {
    id: batchId,
    symbol: capture.payload.symbol,
    expiryDate: capture.payload.expiryDate || 'Current',
    spotPrice: capture.payload.spotPrice,
    source: capture.payload.source,
    triggerType: capture.triggerType,
    hasChainData: compactStrikes.length > 0,
    scenarioNumber: analysis.scenario.number,
    supportStrike: analysis.support.primaryStrike,
    supportState: analysis.support.state,
    supportStrengthPct: analysis.support.secondaryPct,
    supportTargetStrike:
      analysis.support.state === 'Strong' ? 0 : Number(analysis.support.secondaryStrike) || 0,
    resistanceStrike: analysis.resistance.primaryStrike,
    resistanceState: analysis.resistance.state,
    resistanceStrengthPct: analysis.resistance.secondaryPct,
    resistanceTargetStrike:
      analysis.resistance.state === 'Strong' ? 0 : Number(analysis.resistance.secondaryStrike) || 0,
    eosPrice: analysis.eosPrice,
    eorPrice: analysis.eorPrice,
    recommendedSide: analysis.scenario.recommendedSide,
    recommendedAction: actionText,
    pcr: analysis.pcr,
    strikes: compactStrikes,
    capturedAtMs: capture.capturedAtMs,
    dateIst: capture.dateIst,
    timeIst: capture.timeIst,
    sheetTabName: logTab,
  };

  return { joined, logTab, logRow, chainTab, chainRows };
}

async function appendCaptureViaBridge(capture: PendingQueuedCapture): Promise<SheetSnapshotJoined> {
  const { joined, logTab, logRow, chainTab, chainRows } = buildCaptureRowsAndPreview(capture);
  await postToAppsScriptBridge({
    action: 'appendCapture',
    logTab,
    logRow,
    chainTab,
    chainRows,
  });
  if (logRow) lastLogSavedIst = `${capture.dateIst} ${capture.timeIst}`;
  if (chainRows.length > 0) lastChainSavedIst = `${capture.dateIst} ${capture.timeIst}`;
  cachedSnapshots = [...cachedSnapshots.filter((s) => s.id !== joined.id), joined].slice(-400);
  lastSyncError = null;
  tokenExpired = false;
  persistRuntimeCache();
  return joined;
}

export async function syncSharedAppStateToBridge(): Promise<void> {
  if (!bridgeUrl) return;
  try {
    const entries: Array<[string, string]> = [
      ['manualEsrByDate', JSON.stringify(manualEsrByDate)],
      ['paperBook', JSON.stringify(serverPaperBook)],
    ];
    if (serverRestoredAnchor927) {
      entries.push(['anchor927', JSON.stringify(serverRestoredAnchor927)]);
    }
    await postToAppsScriptBridge({
      action: 'saveAppState',
      entries,
    });
  } catch (err) {
    bridgeLastError = err instanceof Error ? err.message : 'Bridge appState sync failed';
  }
}

export async function hydrateFromAppsScriptBridge(): Promise<boolean> {
  if (!bridgeUrl) return false;
  try {
    const url = new URL(bridgeUrl);
    url.searchParams.set('action', 'hydrate');
    url.searchParams.set('secret', bridgeSecret);

    const res = await fetch(url.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(18_000),
    });
    const text = await res.text();
    const data = JSON.parse(text) as {
      ok?: boolean;
      error?: string;
      spreadsheetId?: string;
      spreadsheetUrl?: string;
      tabs?: string[];
      logRows?: Array<{ tab: string; row: unknown[] }>;
      chainRows?: unknown[][];
      journalRows?: unknown[][];
      appState?: Record<string, string>;
    };

    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || `Bridge hydrate failed (HTTP ${res.status})`);
    }

    if (data.spreadsheetId) activeSpreadsheetId = data.spreadsheetId;
    if (data.spreadsheetUrl) activeSpreadsheetUrl = data.spreadsheetUrl;
    if (Array.isArray(data.tabs)) {
      data.tabs.forEach((t, idx) => {
        if (!knownSheetTabs.has(t)) knownSheetTabs.set(t, idx);
      });
    }

    const strikesByBatch = new Map<string, StrikeRow[]>();
    for (const r of data.chainRows ?? []) {
      const batchId = String(r[0] || '');
      if (!batchId) continue;
      const rawSym = String(r[5] || '').toUpperCase();
      if (rawSym !== 'NIFTY') continue;
      const capturedAtMs = Number(r[3]) || 0;
      const triggerType = (String(r[4] || 'AUTO_15M') as SheetTriggerType);
      const list = strikesByBatch.get(batchId) ?? [];
      list.push({
        strike: Number(r[11]) || 0,
        ceOi: Number(r[12]) || 0,
        ceChgOi: Number(r[13]) || 0,
        ceVol: Number(r[14]) || 0,
        ceLtp: Number(r[15]) || 0,
        ceChgLtp: Number(r[16]) || 0,
        ceIv: Number(r[17]) || 0,
        peOi: Number(r[18]) || 0,
        peChgOi: Number(r[19]) || 0,
        peVol: Number(r[20]) || 0,
        peLtp: Number(r[21]) || 0,
        peChgLtp: Number(r[22]) || 0,
        peIv: Number(r[23]) || 0,
      });
      strikesByBatch.set(batchId, list);
      if (capturedAtMs > 0 && triggerType === 'AUTO_15M') {
        const clk = getIstClockDetails(new Date(capturedAtMs));
        completed15mBuckets.add(
          `NIFTY:${clk.dateKey}:${Math.floor(clk.minutesOfDay / CHAIN_INTERVAL_MINUTES)}`
        );
      }
    }

    const hydratedLogs: SheetSnapshotJoined[] = [];
    for (const item of data.logRows ?? []) {
      const r = item.row;
      const id = String(r[0] || '');
      if (!id) continue;
      const rawSym = String(r[5] || '').toUpperCase();
      if (rawSym !== 'NIFTY') continue;
      const capturedAtMs = Number(r[3]) || 0;
      const triggerType = (String(r[4] || 'AUTO_5M') as SheetTriggerType);
      const strikes = strikesByBatch.get(id) ?? [];

      const normalizedDate = normalizeDateKeyIst(r[1], capturedAtMs, item.tab || '');
      hydratedLogs.push({
        id,
        dateIst: normalizedDate,
        timeIst: String(r[2] || ''),
        capturedAtMs,
        triggerType,
        symbol: 'NIFTY',
        expiryDate: String(r[6] || ''),
        spotPrice: Number(r[7]) || 0,
        scenarioNumber: Number(r[8]) || 1,
        supportStrike: Number(r[10]) || 0,
        supportState: (String(r[11] || 'Strong') as ShiftState),
        supportStrengthPct: Number(r[12]) || 0,
        supportTargetStrike: Number(r[13]) || 0,
        resistanceStrike: Number(r[14]) || 0,
        resistanceState: (String(r[15] || 'Strong') as ShiftState),
        resistanceStrengthPct: Number(r[16]) || 0,
        resistanceTargetStrike: Number(r[17]) || 0,
        eosPrice: Number(r[18]) || 0,
        eorPrice: Number(r[19]) || 0,
        pcr: Number(r[20]) || 1,
        recommendedSide: (String(r[21] || 'NONE') as SheetSnapshotJoined['recommendedSide']),
        recommendedAction: String(r[22] || ''),
        source: (String(r[23] || 'nse_live') as DataSourceType),
        hasChainData: String(r[24] || '').toUpperCase() === 'YES' || strikes.length > 0,
        sheetTabName: item.tab || getLogTabName(normalizedDate),
        strikes,
      });

      if (capturedAtMs > 0) {
        const clk = getIstClockDetails(new Date(capturedAtMs));
        if (triggerType === 'AUTO_5M' || triggerType === 'AUTO_15M') {
          completed5mBuckets.add(`NIFTY:${clk.dateKey}:${Math.floor(clk.minutesOfDay / 5)}`);
        }
        if (triggerType === 'AUTO_924' || triggerType === 'AUTO_927') {
          completed924Keys.add(`NIFTY:${clk.dateKey}`);
        }
      }
    }

    if (hydratedLogs.length > 0) {
      const byId = new Map<string, SheetSnapshotJoined>();
      for (const s of [...cachedSnapshots, ...hydratedLogs]) {
        byId.set(s.id, s);
      }
      cachedSnapshots = Array.from(byId.values())
        .sort((a, b) => a.capturedAtMs - b.capturedAtMs)
        .slice(-400);
      const latest = cachedSnapshots[cachedSnapshots.length - 1];
      if (latest) lastLogSavedIst = `${latest.dateIst} ${latest.timeIst}`;
      const latestChain = [...cachedSnapshots].reverse().find((s) => s.strikes.length > 0);
      if (latestChain) lastChainSavedIst = `${latestChain.dateIst} ${latestChain.timeIst}`;
    }

    if (Array.isArray(data.journalRows) && data.journalRows.length > 0) {
      const plans: SheetTradePlanRecord[] = [];
      for (const r of data.journalRows) {
        const id = String(r[0] || '');
        if (!id || String(r[4] || '').toUpperCase() !== 'NIFTY') continue;
        plans.push({
          id,
          createdIst: String(r[1] || ''),
          createdAtMs: Number(r[2]) || Date.now(),
          updatedAtMs: Number(r[3]) || Date.now(),
          symbol: 'NIFTY',
          scenarioNumber: Number(r[5]) || 1,
          side: String(r[6]) === 'PE' ? 'PE' : 'CE',
          strikePrice: Number(r[7]) || 0,
          entryZoneLabel: String(r[8] || 'EOS'),
          entrySpot: Number(r[9]) || 0,
          optionLtp: Number(r[10]) || 0,
          targetSpot: Number(r[11]) || 0,
          stopLossSpot: Number(r[12]) || 0,
          status: (String(r[13] || 'planned') as TradePlanStatus),
          notes: String(r[14] || ''),
        });
      }
      if (plans.length > 0) {
        cachedTradePlans = plans.sort((a, b) => b.createdAtMs - a.createdAtMs);
      }
    }

    if (data.appState) {
      try {
        if (data.appState.manualEsrByDate) {
          const parsedEsr = JSON.parse(data.appState.manualEsrByDate) as Record<string, number>;
          manualEsrByDate = { ...parsedEsr, ...manualEsrByDate };
        }
      } catch {
        // ignore invalid ESR JSON
      }
      try {
        if (data.appState.paperBook && serverPaperBook.positions.length === 0 && serverPaperBook.orderHistory.length === 0) {
          serverPaperBook = normalizePaperBookState(JSON.parse(data.appState.paperBook));
        }
      } catch {
        // ignore invalid paperBook JSON
      }
      try {
        if (data.appState.anchor927 && !serverRestoredAnchor927) {
          const parsedAnchor = JSON.parse(data.appState.anchor927) as ServerAnchorCacheRecord | null;
          if (parsedAnchor?.payload) {
            serverRestoredAnchor927 = parsedAnchor;
          }
        }
      } catch {
        // ignore invalid anchor JSON
      }
    }

    bridgeLastSyncIst = getIstClockDetails().timeLabel;
    bridgeLastError = null;
    tokenExpired = false;
    lastSyncError = null;
    persistRuntimeCache();
    return true;
  } catch (err) {
    bridgeLastError = err instanceof Error ? err.message : 'Failed hydrating from Apps Script Bridge';
    return false;
  }
}

export async function flushPendingSyncQueueViaBridge(): Promise<number> {
  if (!bridgeUrl || pendingSyncQueue.length === 0) return 0;
  const toFlush = [...pendingSyncQueue];
  pendingSyncQueue = [];
  let flushed = 0;
  for (let i = 0; i < toFlush.length; i++) {
    try {
      await appendCaptureViaBridge(toFlush[i]);
      flushed += 1;
    } catch (err) {
      bridgeLastError = err instanceof Error ? err.message : 'Bridge flush error';
      pendingSyncQueue = [...toFlush.slice(i), ...pendingSyncQueue].slice(-199);
      break;
    }
  }
  persistRuntimeCache();
  return flushed;
}

export async function configureAppsScriptBridge(
  rawUrl: string,
  customSecret?: string | null
): Promise<ReturnType<typeof getBridgeConfigPublic>> {
  const validated = validateAppsScriptBridgeUrl(rawUrl);
  if (!validated) {
    throw new Error(
      'Invalid Bridge URL. Must be an HTTPS Google Apps Script Web App URL starting with https://script.google.com/macros/'
    );
  }
  const candidateSecret =
    customSecret && customSecret.trim().length > 0 ? customSecret.trim() : bridgeSecret;
  if (candidateSecret.length < 12) {
    throw new Error('Bridge secret must be at least 12 characters long.');
  }

  const prevUrl = bridgeUrl;
  const prevSecret = bridgeSecret;

  const pingUrl = new URL(validated);
  pingUrl.searchParams.set('action', 'ping');
  pingUrl.searchParams.set('secret', candidateSecret);

  const res = await fetch(pingUrl.toString(), {
    method: 'GET',
    redirect: 'follow',
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  let parsed: { ok?: boolean; error?: string; spreadsheetId?: string; spreadsheetUrl?: string } | null = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    bridgeUrl = prevUrl;
    bridgeSecret = prevSecret;
    throw new Error(
      'Apps Script URL did not return JSON. Make sure Web App is deployed with "Who has access: Anyone" and save Code.gs + appsscript.json first.'
    );
  }
  if (!res.ok || !parsed?.ok) {
    bridgeUrl = prevUrl;
    bridgeSecret = prevSecret;
    throw new Error(
      parsed?.error === 'Unauthorized bridge secret'
        ? 'Unauthorized bridge secret: Paste the exact BRIDGE_SECRET from your Apps Script Code.gs (or re-copy Code.gs & deploy a new Web App version).'
        : parsed?.error || 'Apps Script Bridge rejected connection (check BRIDGE_SECRET matches).'
    );
  }

  bridgeUrl = validated;
  bridgeSecret = candidateSecret;
  savePersistentBridgeSecret(candidateSecret);
  bridgeLastError = null;
  if (parsed.spreadsheetId) activeSpreadsheetId = parsed.spreadsheetId;
  if (parsed.spreadsheetUrl) activeSpreadsheetUrl = parsed.spreadsheetUrl;
  bridgeLastSyncIst = getIstClockDetails().timeLabel;
  tokenExpired = false;
  lastSyncError = null;

  await hydrateFromAppsScriptBridge();
  await flushPendingSyncQueueViaBridge();
  await syncSharedAppStateToBridge();
  persistRuntimeCache();
  return getBridgeConfigPublic();
}

export function disconnectAppsScriptBridge(): void {
  bridgeUrl = null;
  bridgeLastError = null;
  bridgeLastSyncIst = null;
  persistRuntimeCache();
}

export async function flushPendingSyncQueueWithToken(token: string): Promise<void> {
  if (pendingSyncQueue.length === 0) return;
  const toFlush = [...pendingSyncQueue];
  pendingSyncQueue = [];
  for (let i = 0; i < toFlush.length; i++) {
    const item = toFlush[i];
    try {
      await appendCaptureToGoogleSheetsInternal(token, item);
    } catch (err) {
      if (err instanceof GoogleAuthExpiredError) {
        pendingSyncQueue = [...toFlush.slice(i), ...pendingSyncQueue].slice(-199);
        break;
      }
      console.error('[GoogleSheets] Failed flushing queued capture:', err);
    }
  }
  persistRuntimeCache();
}

export async function connectGoogleSheetsSession(
  token: string,
  enableBackground = true
): Promise<GoogleSheetsStatus> {
  const userInfo = await verifyGoogleToken(token);
  activeAccessToken = token;
  tokenExpired = false;
  connectedUserEmail = userInfo.email;
  backgroundSyncEnabled = enableBackground;
  lastSyncError = null;

  await enqueueSheetWrite(async () => {
    await findOrCreateLiveSpreadsheet(token);
    await syncFromGoogleSheets(token);
    await flushPendingSyncQueueWithToken(token);
  });

  persistRuntimeCache();
  return getGoogleSheetsStatus();
}

export function disconnectGoogleSheetsSession(): void {
  activeAccessToken = null;
  tokenExpired = false;
  connectedUserEmail = null;
  activeSpreadsheetId = null;
  activeSpreadsheetUrl = null;
  bridgeUrl = null;
  bridgeLastError = null;
  bridgeLastSyncIst = null;
  knownSheetTabs.clear();
  cachedSnapshots = [];
  cachedTradePlans = [];
  pendingSyncQueue = [];
  lastLogSavedIst = null;
  lastChainSavedIst = null;
  lastSyncError = null;
  try {
    if (fs.existsSync(RUNTIME_CACHE_FILE)) {
      fs.unlinkSync(RUNTIME_CACHE_FILE);
    }
  } catch {
    // Ignore file cleanup errors
  }
}

export async function recordSnapshotToGoogleSheets(
  payload: OptionChainPayload,
  options: {
    tokenOverride?: string;
    saveLog: boolean;
    saveChain: boolean;
    triggerType: SheetTriggerType;
    basis?: AnalysisBasis;
    tagPrefix?: string;
    anchorPayload?: OptionChainPayload | null;
  }
): Promise<SheetSnapshotJoined | null> {
  if (payload.symbol !== 'NIFTY') {
    return null;
  }
  const clock = getIstClockDetails();
  const capture: PendingQueuedCapture = {
    payload,
    saveLog: options.saveLog,
    saveChain: options.saveChain,
    triggerType: options.triggerType,
    basis: options.basis ?? 'combined',
    tagPrefix: options.tagPrefix,
    anchorPayload: options.anchorPayload ?? null,
    dateIst: clock.dateKey,
    timeIst: clock.timeLabel,
    capturedAtMs: Date.now(),
  };

  const token = options.tokenOverride || activeAccessToken;
  if (!token) {
    if (bridgeUrl) {
      return enqueueSheetWrite(async () => {
        try {
          return await appendCaptureViaBridge(capture);
        } catch (err) {
          bridgeLastError = err instanceof Error ? err.message : 'Apps Script Bridge write error';
          pendingSyncQueue = [...pendingSyncQueue.slice(-199), capture];
          const preview = buildLocalSnapshotPreview(capture);
          cachedSnapshots = [...cachedSnapshots, preview].slice(-400);
          persistRuntimeCache();
          return null;
        }
      });
    }

    // Queue cleanly AND keep live local preview visible in Live Log / Previous Option Chain until OAuth/Bridge flushes it
    if (backgroundSyncEnabled && (clock.inAutoSaveWindow || options.triggerType === 'AUTO_927')) {
      pendingSyncQueue = [...pendingSyncQueue.slice(-199), capture];
      const preview = buildLocalSnapshotPreview(capture);
      cachedSnapshots = [...cachedSnapshots, preview].slice(-400);
      if (capture.saveLog) lastLogSavedIst = `${capture.dateIst} ${capture.timeIst}`;
      if (capture.saveChain && preview.strikes.length > 0) lastChainSavedIst = `${capture.dateIst} ${capture.timeIst}`;
      tokenExpired = true;
      persistRuntimeCache();
    }
    return null;
  }

  return enqueueSheetWrite(async () => {
    try {
      return await appendCaptureToGoogleSheetsInternal(token, capture);
    } catch (err) {
      if (err instanceof GoogleAuthExpiredError) {
        if (bridgeUrl) {
          try {
            return await appendCaptureViaBridge(capture);
          } catch (bridgeErr) {
            bridgeLastError =
              bridgeErr instanceof Error ? bridgeErr.message : 'Apps Script Bridge fallback error';
          }
        }
        pendingSyncQueue = [...pendingSyncQueue.slice(-199), capture];
        const preview = buildLocalSnapshotPreview(capture);
        cachedSnapshots = [...cachedSnapshots, preview].slice(-400);
        persistRuntimeCache();
        return null;
      }
      lastSyncError = err instanceof Error ? err.message : 'Google Sheets write error';
      throw err;
    }
  });
}

export function runServerPaperTradingTick(
  payload: OptionChainPayload,
  anchorPayload: OptionChainPayload | null,
  previousPayload: OptionChainPayload | null = null,
  historyCandidates: HistorySnapshotCandidate[] = [],
  newsResult: MarketNewsResult | null = null
): void {
  const clock = getIstClockDetails();
  const hasActiveWork =
    serverPaperBook.positions.length > 0 ||
    serverPaperBook.pendingOrders.length > 0 ||
    serverPaperBook.customSpotTriggers.some((t) => t.status === 'ARMED') ||
    clock.inAutoSaveWindow;
  if (!hasActiveWork) return;

  const anchorData = anchorPayload
    ? {
        capturedAtLabel: anchorPayload.timestamp,
        capturedType: 'exact_927' as const,
        payload: anchorPayload,
      }
    : null;
  const manualEsr = getManualEsrForDate(clock.dateKey);
  const analysis = analyzeOptionChain(
    payload,
    'combined',
    undefined,
    anchorData,
    Boolean(anchorData),
    manualEsr
  );

  // Verify live scenario against previous option chain snapshot before auto-executing any trade
  let scenarioVerified = false;
  if (previousPayload && previousPayload.strikes.length > 0) {
    const prevAnalysis = analyzeOptionChain(
      previousPayload,
      'combined',
      undefined,
      anchorData,
      Boolean(anchorData),
      manualEsr
    );
    scenarioVerified = prevAnalysis.scenario.number === analysis.scenario.number;
  }

  // Evaluate 4-layer COA Result (COA 1.0 x COA 2.0) — allow FULL_ALIGN OR PARTIAL_ALIGN (Soft Align), never CONFLICT/opposite
  const coaEval = evaluateCoaAlignment({
    chain: payload,
    analysis,
    historyCandidates,
    basis: 'combined',
    anchor924: anchorData,
    manualEsrValue: manualEsr,
  });
  const supportNewsGate = evaluateNewsTradeGate(newsResult, 'SUPPORT');
  const resNewsGate = evaluateNewsTradeGate(newsResult, 'RESISTANCE');
  const generalNewsGate = evaluateNewsTradeGate(newsResult);

  const coaSoftOrFull =
    coaEval.status === 'FULL_ALIGN' || coaEval.status === 'PARTIAL_ALIGN';
  const serverVerified =
    Boolean(coaEval.scenarioVerification?.verified) || scenarioVerified;
  const coaGate: CoaAutoTradeGate = {
    aligned:
      coaSoftOrFull &&
      serverVerified &&
      coaEval.officialScenario.number === analysis.scenario.number &&
      !coaEval.officialScenario.disabled &&
      !coaEval.layer1.contradiction,
    status: coaEval.status,
    directionalBias: coaEval.officialScenario.directionalBias,
    scenarioNumber: coaEval.officialScenario.number,
    reason: coaEval.headline,
    coa1Condition: coaEval.coa1SummaryHindi,
    coa2Condition: coaEval.coa2SummaryHindi,
    historyContext: coaEval.scenarioVerification?.windowsSummary,
    newsCondition: generalNewsGate.note,
    newsBlockedSupport: false,
    newsBlockedResistance: false,
    newsShouldTighten: supportNewsGate.shouldTighten || resNewsGate.shouldTighten,
    newsMajorAlignBias: generalNewsGate.majorAlignBias,
  };

  const setup = buildFinalTradeDeskSetup(payload, analysis, anchorData);
  const prevSpot = lastServerPaperSpot;
  lastServerPaperSpot = payload.spotPrice;

  const { nextBook, events } = evaluatePaperTradingTick(
    serverPaperBook,
    setup,
    payload,
    anchorData,
    prevSpot,
    manualEsr,
    serverVerified,
    coaGate
  );
  serverPaperBook = nextBook;
  if (events.length > 0) {
    persistRuntimeCache();
    void syncSharedAppStateToBridge();
  }
}

/**
 * Background scheduler tick (runs regardless of whether phone/browser is open or restarted).
 * Strictly active during 08:50 AM - 03:45 PM IST:
 *  - Every 5 minutes: saves summary log row to `${YYYY-MM-DD}_Log_5m`
 *  - Every 10 minutes: saves full strike option chain to `${YYYY-MM-DD}_Chain_15m` in the SAME Google Sheet file
 */
export async function runBackgroundGoogleSheetsAutoSaveTick(
  latestPayloads: Map<IndexSymbol, OptionChainPayload>,
  anchor924BySymbol: Map<IndexSymbol, OptionChainPayload>
): Promise<void> {
  const clock = getIstClockDetails();
  if (!clock.inAutoSaveWindow) return;
  if (!backgroundSyncEnabled) return;

  const bucket5m = Math.floor(clock.minutesOfDay / LOG_INTERVAL_MINUTES);
  const bucket15m = Math.floor(clock.minutesOfDay / CHAIN_INTERVAL_MINUTES);

  for (const sym of ['NIFTY'] as IndexSymbol[]) {
    const payload = latestPayloads.get(sym);
    if (!payload || payload.strikes.length === 0) continue;

    const key5m = `${sym}:${clock.dateKey}:${bucket5m}`;
    const key15m = `${sym}:${clock.dateKey}:${bucket15m}`;

    const need5m = !completed5mBuckets.has(key5m);
    const need15m = !completed15mBuckets.has(key15m);

    if (!need5m && !need15m) continue;

    completed5mBuckets.add(key5m);
    if (need15m) completed15mBuckets.add(key15m);

    try {
      await recordSnapshotToGoogleSheets(payload, {
        saveLog: need5m,
        saveChain: need15m,
        triggerType: need15m ? 'AUTO_15M' : 'AUTO_5M',
        tagPrefix: need15m ? '[5m Chain + 5m Log]' : '[5m Log]',
        anchorPayload: anchor924BySymbol.get(sym) ?? null,
      });
      console.log(
        `[GoogleSheetsAutoSave] ${sym} @ ${clock.timeLabel} -> ${getLogTabName(clock.dateKey)} (5mLog=${need5m}, 5mChain=${need15m})`
      );
    } catch (err) {
      if (need5m) completed5mBuckets.delete(key5m);
      if (need15m) completed15mBuckets.delete(key15m);
      console.error(`[GoogleSheetsAutoSave] Error saving ${sym}:`, err);
    }
  }
}

export async function record924AnchorToGoogleSheets(payload: OptionChainPayload): Promise<void> {
  if (payload.symbol !== 'NIFTY') return;
  const clock = getIstClockDetails();
  const key = `${payload.symbol}:${clock.dateKey}`;
  if (completed924Keys.has(key)) return;
  completed924Keys.add(key);

  try {
    await recordSnapshotToGoogleSheets(payload, {
      saveLog: true,
      saveChain: true,
      triggerType: 'AUTO_927',
      tagPrefix: '[9:25 AM IST]',
      anchorPayload: payload,
    });
  } catch (err) {
    console.error('[GoogleSheetsAutoSave] Error saving 9:25 anchor:', err);
  }
}

export function getRestored924AnchorFromSheets(
  symbol: IndexSymbol,
  dateKey: string
): OptionChainPayload | null {
  const match = [...cachedSnapshots]
    .reverse()
    .find(
      (s) =>
        s.symbol === symbol &&
        s.dateIst === dateKey &&
        s.strikes.length > 0 &&
        (s.triggerType === 'AUTO_927' ||
          s.triggerType === 'AUTO_924' ||
          s.recommendedAction.startsWith('[9:25 AM IST]') ||
          s.recommendedAction.startsWith('[9:27 AM IST]') ||
          s.recommendedAction.startsWith('[9:24 AM IST]'))
    );
  if (!match) return null;

  return {
    symbol: match.symbol,
    spotPrice: match.spotPrice,
    expiryDate: match.expiryDate,
    expiryDates: [match.expiryDate],
    lotSize: INDEX_CONFIG[match.symbol].lotSize,
    timestamp: match.timeIst,
    source: match.source,
    feedNote: `Restored 9:25 AM IST snapshot (${match.sheetTabName})`,
    strikes: match.strikes,
  };
}

export function listSheetSnapshots(
  symbolFilter?: IndexSymbol | 'ALL',
  maxCount = 200
): SheetSnapshotJoined[] {
  const filtered = cachedSnapshots.filter(
    (s) => !symbolFilter || symbolFilter === 'ALL' || s.symbol === symbolFilter
  );
  return filtered.slice(-Math.min(350, Math.max(1, maxCount))).reverse();
}

export function listSheetTradePlans(): SheetTradePlanRecord[] {
  return [...cachedTradePlans].sort((a, b) => b.createdAtMs - a.createdAtMs);
}

function tradePlanToRow(p: SheetTradePlanRecord): unknown[] {
  return [
    p.id,
    p.createdIst,
    p.createdAtMs,
    p.updatedAtMs,
    p.symbol,
    p.scenarioNumber,
    p.side,
    p.strikePrice,
    p.entryZoneLabel,
    p.entrySpot,
    p.optionLtp,
    p.targetSpot,
    p.stopLossSpot,
    p.status,
    p.notes,
  ];
}

export async function addSheetTradePlan(
  token: string | null,
  input: Omit<SheetTradePlanRecord, 'id' | 'createdAtMs' | 'updatedAtMs' | 'createdIst' | 'status'>
): Promise<SheetTradePlanRecord> {
  const clock = getIstClockDetails();
  const now = Date.now();
  const record: SheetTradePlanRecord = {
    id: nextId('plan'),
    createdAtMs: now,
    updatedAtMs: now,
    createdIst: `${clock.dateKey} ${clock.timeLabel}`,
    symbol: input.symbol,
    scenarioNumber: Math.round(Math.min(9, Math.max(1, Number(input.scenarioNumber) || 1))),
    side: input.side === 'PE' ? 'PE' : 'CE',
    strikePrice: Math.max(1, Number(input.strikePrice) || 1),
    entryZoneLabel: String(input.entryZoneLabel || 'EOS').slice(0, 40),
    entrySpot: Math.max(1, Number(input.entrySpot) || 1),
    optionLtp: Math.max(0, Number(input.optionLtp) || 0),
    targetSpot: Math.max(1, Number(input.targetSpot) || 1),
    stopLossSpot: Math.max(1, Number(input.stopLossSpot) || 1),
    status: 'planned',
    notes: String(input.notes || '').slice(0, 300),
  };

  await enqueueSheetWrite(async () => {
    if (token) {
      if (!activeSpreadsheetId) await findOrCreateLiveSpreadsheet(token);
      const spreadsheetId = activeSpreadsheetId!;
      await ensureTabsAndHeaders(spreadsheetId, token, [
        {
          title: TRADE_JOURNAL_TAB,
          headers: JOURNAL_HEADERS,
          headerColor: { red: 0.12, green: 0.16, blue: 0.23 },
        },
      ]);

      const res = await googleApiFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
          spreadsheetId
        )}/values/${encodeURIComponent(`'${TRADE_JOURNAL_TAB}'!A1`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
        token,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            values: [tradePlanToRow(record)],
          }),
        }
      );
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(`Failed adding trade plan to Google Sheet (HTTP ${res.status}): ${txt.slice(0, 140)}`);
      }
    } else if (bridgeUrl) {
      await postToAppsScriptBridge({
        action: 'saveTradePlan',
        row: tradePlanToRow(record),
      });
    } else {
      throw new Error('Google sign-in or 24/7 Bridge required to save trade plan.');
    }
    cachedTradePlans = [record, ...cachedTradePlans];
    persistRuntimeCache();
  });

  return record;
}

async function rewriteTradeJournalSheet(token: string | null): Promise<void> {
  const rows = [...cachedTradePlans]
    .sort((a, b) => a.createdAtMs - b.createdAtMs)
    .map(tradePlanToRow);

  if (!token) {
    if (!bridgeUrl) {
      throw new Error('Google sign-in or 24/7 Bridge required to update Trade_Journal.');
    }
    await postToAppsScriptBridge({
      action: 'rewriteTradeJournal',
      rows,
    });
    persistRuntimeCache();
    return;
  }

  if (!activeSpreadsheetId) return;
  const spreadsheetId = activeSpreadsheetId;
  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(`'${TRADE_JOURNAL_TAB}'!A2:O500`)}:clear`,
    token,
    { method: 'POST' }
  );

  if (rows.length === 0) return;

  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(`'${TRADE_JOURNAL_TAB}'!A2`)}?valueInputOption=USER_ENTERED`,
    token,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ values: rows }),
    }
  );
  persistRuntimeCache();
}

export async function updateSheetTradePlanStatus(
  token: string | null,
  tradeId: string,
  status: TradePlanStatus,
  notes: string
): Promise<SheetTradePlanRecord | null> {
  return enqueueSheetWrite(async () => {
    const target = cachedTradePlans.find((p) => p.id === tradeId);
    if (!target) return null;
    target.status = status;
    target.notes = String(notes || target.notes).slice(0, 300);
    target.updatedAtMs = Date.now();
    await rewriteTradeJournalSheet(token);
    return target;
  });
}

export async function deleteSheetTradePlan(token: string | null, tradeId: string): Promise<boolean> {
  return enqueueSheetWrite(async () => {
    const before = cachedTradePlans.length;
    cachedTradePlans = cachedTradePlans.filter((p) => p.id !== tradeId);
    if (cachedTradePlans.length === before) return false;
    await rewriteTradeJournalSheet(token);
    return true;
  });
}

export async function deleteSheetDateData(
  token: string | null,
  rawDateKey: string
): Promise<{
  dateKey: string;
  removedSnapshots: number;
  removedQueued: number;
  deletedTabs: string[];
  remoteWarning?: string;
}> {
  const dateKey = normalizeDateKeyIst(rawDateKey);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    throw new Error('Invalid date format. Expected YYYY-MM-DD.');
  }

  return enqueueSheetWrite(async () => {
    const logTab = getLogTabName(dateKey);
    const chainTab = getChainTabName(dateKey);
    const matchesDate = (snap: SheetSnapshotJoined): boolean => {
      if (snap.dateIst === dateKey) return true;
      if (snap.sheetTabName === logTab || snap.sheetTabName === chainTab) return true;
      return getIstClockDetails(new Date(snap.capturedAtMs)).dateKey === dateKey;
    };

    const beforeSnaps = cachedSnapshots.length;
    cachedSnapshots = cachedSnapshots.filter((s) => !matchesDate(s));
    const removedSnapshots = beforeSnaps - cachedSnapshots.length;

    const beforeQueue = pendingSyncQueue.length;
    pendingSyncQueue = pendingSyncQueue.filter((q) => q.dateIst !== dateKey);
    const removedQueued = beforeQueue - pendingSyncQueue.length;

    const deletedTabs: string[] = [];
    let remoteWarning: string | undefined;

    // Delete ONLY that date's Log & Option Chain tabs — NEVER touch Trade_Journal or App_State
    if (bridgeUrl) {
      try {
        const res = await postToAppsScriptBridge({
          action: 'deleteDateData',
          dateKey,
          logTab,
          chainTab,
        });
        if (Array.isArray(res.deletedTabs)) {
          deletedTabs.push(...res.deletedTabs.map((t) => String(t)));
        }
      } catch (err) {
        remoteWarning =
          err instanceof Error
            ? `Local cache deleted; Apps Script Bridge needs latest Code.gs to drop Sheet tabs (${err.message})`
            : 'Local cache deleted; Apps Script Bridge tab delete failed.';
      }
    } else if (token && activeSpreadsheetId) {
      try {
        const metaRes = await googleApiFetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
            activeSpreadsheetId
          )}?fields=sheets(properties(sheetId,title))`,
          token,
          { method: 'GET' }
        );
        const metaJson = (await metaRes.json()) as {
          sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
        };
        const allSheets = metaJson.sheets ?? [];
        const targets = allSheets.filter((sh) => {
          const title = sh.properties?.title;
          return (
            title === logTab ||
            title === chainTab
          );
        });
        if (targets.length > 0 && targets.length < allSheets.length) {
          const requests = targets
            .map((sh) => sh.properties?.sheetId)
            .filter((id): id is number => typeof id === 'number')
            .map((sheetId) => ({ deleteSheet: { sheetId } }));
          if (requests.length > 0) {
            await googleApiFetch(
              `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
                activeSpreadsheetId
              )}:batchUpdate`,
              token,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ requests }),
              }
            );
            for (const t of targets) {
              if (t.properties?.title) deletedTabs.push(t.properties.title);
            }
          }
        } else if (targets.length > 0 && targets.length >= allSheets.length) {
          // If those are the only tabs left, clear their content below headers instead of deleting the last tab
          for (const t of targets) {
            const title = t.properties?.title;
            if (!title) continue;
            await googleApiFetch(
              `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
                activeSpreadsheetId
              )}/values/${encodeURIComponent(`'${title}'!A2:Z50000`)}:clear`,
              token,
              { method: 'POST' }
            );
            deletedTabs.push(`${title} (cleared)`);
          }
        }
      } catch (err) {
        remoteWarning =
          err instanceof Error
            ? `Local cache deleted; Google Sheet delete failed (${err.message})`
            : 'Local cache deleted; Google Sheet delete failed.';
      }
    }

    persistRuntimeCache();
    return { dateKey, removedSnapshots, removedQueued, deletedTabs, remoteWarning };
  });
}

export function getGoogleSheetsStatus(): GoogleSheetsStatus {
  const clock = getIstClockDetails();
  const uniqueChainBatches = new Set(
    cachedSnapshots.filter((s) => s.hasChainData || s.strikes.length > 0).map((s) => s.id)
  ).size;
  const totalChainRows = cachedSnapshots.reduce((acc, s) => acc + s.strikes.length, 0);
  const autoSyncMode: GoogleSheetsStatus['autoSyncMode'] = bridgeUrl
    ? 'APPS_SCRIPT_24X7'
    : activeAccessToken && !tokenExpired
      ? 'OAUTH_SESSION'
      : 'LOCAL_QUEUE_ONLY';

  return {
    connected: Boolean(activeAccessToken || bridgeUrl),
    tokenExpired: bridgeUrl ? false : tokenExpired,
    userEmail: connectedUserEmail,
    spreadsheetId: activeSpreadsheetId,
    spreadsheetName: SPREADSHEET_TITLE,
    spreadsheetUrl: activeSpreadsheetUrl,
    backgroundSyncEnabled,
    bridgeConnected: Boolean(bridgeUrl),
    bridgeUrlMasked: maskBridgeUrl(bridgeUrl),
    bridgeLastSyncIst,
    bridgeLastError,
    bridgeWritesCount,
    autoSyncMode,
    activeDateTabLog: getLogTabName(clock.dateKey),
    activeDateTabChain: getChainTabName(clock.dateKey),
    availableDateTabs: Array.from(knownSheetTabs.keys()).sort(),
    logRowsCount: cachedSnapshots.length,
    chainRowsCount: totalChainRows,
    chainBatchesCount: uniqueChainBatches,
    tradePlansCount: cachedTradePlans.length,
    pendingBufferCount: pendingSyncQueue.length,
    lastLogSavedIst,
    lastChainSavedIst,
    lastError: lastSyncError,
    logIntervalMinutes: LOG_INTERVAL_MINUTES,
    chainIntervalMinutes: CHAIN_INTERVAL_MINUTES,
    windowLabel: '08:50 AM – 03:45 PM IST',
    windowActive: clock.inAutoSaveWindow,
    istTime: clock.timeLabel,
  };
}

export function getServerRunnerTelemetry(): ServerRunnerTelemetry {
  const clock = getIstClockDetails();
  const next5MinTotal = (Math.floor(clock.minutesOfDay / LOG_INTERVAL_MINUTES) + 1) * LOG_INTERVAL_MINUTES;
  const next15MinTotal = (Math.floor(clock.minutesOfDay / CHAIN_INTERVAL_MINUTES) + 1) * CHAIN_INTERVAL_MINUTES;
  const fmtMins = (m: number) => {
    const wrapped = m % (24 * 60);
    return `${String(Math.floor(wrapped / 60)).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}:00 IST`;
  };
  const autoSyncMode: ServerRunnerTelemetry['autoSyncMode'] = bridgeUrl
    ? 'APPS_SCRIPT_24X7'
    : activeAccessToken && !tokenExpired
      ? 'OAUTH_SESSION'
      : 'LOCAL_QUEUE_ONLY';

  return {
    serverStartedAtMs,
    serverStartedAtIst,
    uptimeSec: Math.max(0, Math.floor((Date.now() - serverStartedAtMs) / 1000)),
    lastTickAtMs,
    lastTickIst,
    lastNseFetchAtMs,
    lastNseFetchIst,
    lastSpotPrice,
    totalBackgroundFetches,
    nextScheduled5mIst: clock.inAutoSaveWindow ? fmtMins(next5MinTotal) : '08:50:00 IST',
    nextScheduled15mIst: clock.inAutoSaveWindow ? fmtMins(next15MinTotal) : '08:50:00 IST',
    bridgeConnected: Boolean(bridgeUrl),
    bridgeUrlMasked: maskBridgeUrl(bridgeUrl),
    bridgeLastSyncIst,
    bridgeLastError,
    bridgeWritesCount,
    autoSyncMode,
    windowActive: clock.inAutoSaveWindow,
    istTime: clock.timeLabel,
    istDate: clock.dateKey,
  };
}

export function hasActiveGoogleSheetsToken(): boolean {
  return Boolean(activeAccessToken || bridgeUrl);
}

export function getConnectedUserEmail(): string | null {
  return connectedUserEmail;
}

export function setConnectedUserEmail(email: string | null): void {
  if (email) {
    connectedUserEmail = email;
    persistRuntimeCache();
  }
}

export function getConnectedGoogleSheetsToken(expectedEmail?: string | null): string | null {
  if (!activeAccessToken || tokenExpired) return null;
  if (
    expectedEmail &&
    connectedUserEmail &&
    expectedEmail.trim().toLowerCase() !== connectedUserEmail.trim().toLowerCase()
  ) {
    return null;
  }
  return activeAccessToken;
}

export function updateGoogleSheetsTokenInMemory(token: string): void {
  const wasInactive = !activeAccessToken || tokenExpired;
  activeAccessToken = token;
  tokenExpired = false;
  lastSyncError = null;
  if (wasInactive && pendingSyncQueue.length > 0) {
    void enqueueSheetWrite(async () => {
      await flushPendingSyncQueueWithToken(token);
    });
  }
}
