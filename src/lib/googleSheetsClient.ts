import {
  type AnalysisBasis,
  type DataSourceType,
  type IndexSymbol,
  type OptionChainPayload,
  type SellTradeRecommendation,
  type ShiftState,
  type StrikeRow,
  type TradeRecommendation,
} from './ltpEngine';
import { type PaperBookState } from './paperTrading';

export type SheetTriggerType = 'AUTO_5M' | 'AUTO_15M' | 'AUTO_924' | 'AUTO_927' | 'MANUAL';

export interface SavedSnapshotDoc {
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
  dateIst?: string;
  timeIst?: string;
  sheetTabName?: string;
}

export type TradePlanStatus = 'planned' | 'active' | 'target_hit' | 'sl_hit' | 'closed';

export interface SavedTradePlanDoc {
  id: string;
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
  createdAtMs: number;
  updatedAtMs: number;
  createdIst?: string;
}

export type AutoSyncMode = 'APPS_SCRIPT_24X7' | 'OAUTH_SESSION' | 'LOCAL_QUEUE_ONLY';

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
  autoSyncMode: AutoSyncMode;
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

export interface GoogleSheetsBundle {
  snapshots: SavedSnapshotDoc[];
  plans: SavedTradePlanDoc[];
  status: GoogleSheetsStatus | null;
}

export interface ServerSessionUser {
  uid: string;
  email: string;
  displayName: string;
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
  autoSyncMode: AutoSyncMode;
  windowActive: boolean;
  istTime: string;
  istDate: string;
}

export interface ServerAnchorRecord {
  symbol: IndexSymbol;
  istDate: string;
  capturedAtMs: number;
  capturedAtLabel: string;
  capturedType: 'exact_927' | 'exact_924' | 'manual_lock';
  payload: OptionChainPayload;
}

export interface ServerHistoryPointDto {
  capturedAtMs: number;
  timestamp: string;
  symbol: IndexSymbol;
  expiryDate: string;
  spotPrice: number;
  strikes: StrikeRow[];
}

export interface ServerStateBundle {
  telemetry: ServerRunnerTelemetry;
  sheetsStatus: GoogleSheetsStatus | null;
  snapshots: SavedSnapshotDoc[];
  plans: SavedTradePlanDoc[];
  anchor927: ServerAnchorRecord | null;
  manualEsrValue: number | null;
  paperBook: PaperBookState;
  liveChain: OptionChainPayload | null;
  serverHistory: ServerHistoryPointDto[];
}

export interface BridgeConfigResponse {
  bridgeConnected: boolean;
  bridgeUrlMasked: string | null;
  bridgeLastSyncIst: string | null;
  bridgeLastError: string | null;
  bridgeWritesCount: number;
  spreadsheetId: string | null;
  spreadsheetUrl: string | null;
  bridgeSecret?: string;
  appsScriptCode: string;
  appsScriptManifestJson: string;
  serverBaseUrl: string;
}

export class GoogleSheetsAuthError extends Error {
  constructor(message = 'Google session expired or unauthorized. Please sign in again.') {
    super(message);
    this.name = 'GoogleSheetsAuthError';
  }
}

export class GoogleSheetsNetworkError extends Error {
  constructor(message = 'Temporary network interruption reaching server.') {
    super(message);
    this.name = 'GoogleSheetsNetworkError';
  }
}

async function resilientFetch(
  input: string,
  init: RequestInit = {},
  retries = 2
): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 20_000);
      try {
        return await fetch(input, {
          credentials: 'include',
          ...init,
          signal: controller.signal,
        });
      } finally {
        window.clearTimeout(timer);
      }
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => window.setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }
  const msg = lastErr instanceof Error ? lastErr.message : 'Network connection failed';
  throw new GoogleSheetsNetworkError(msg);
}

async function parseErrorResponse(res: Response, fallbackMsg: string): Promise<never> {
  const errBody = await res.json().catch(() => null);
  const msg = errBody?.error || fallbackMsg;
  if (res.status === 401 || errBody?.needsAuth) {
    throw new GoogleSheetsAuthError(msg);
  }
  throw new Error(msg);
}

function authHeaders(token?: string | null, json = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (json) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

// --- Persistent 30-day HttpOnly Server Session ---

export async function checkServerSession(): Promise<{
  authenticated: boolean;
  user: ServerSessionUser | null;
}> {
  try {
    const res = await resilientFetch('/api/auth/session', {}, 1);
    if (!res.ok) return { authenticated: false, user: null };
    const body = (await res.json()) as {
      authenticated?: boolean;
      user?: ServerSessionUser | null;
    };
    return {
      authenticated: Boolean(body.authenticated && body.user?.email),
      user: body.user ?? null,
    };
  } catch {
    return { authenticated: false, user: null };
  }
}

export async function establishServerSession(idToken: string): Promise<{
  authenticated: boolean;
  user: ServerSessionUser | null;
}> {
  if (!idToken) return { authenticated: false, user: null };
  try {
    const res = await resilientFetch(
      '/api/auth/session',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer firebase:${idToken}`,
        },
        body: JSON.stringify({ idToken }),
      },
      1
    );
    if (!res.ok) return { authenticated: false, user: null };
    const body = (await res.json()) as {
      authenticated?: boolean;
      user?: ServerSessionUser | null;
    };
    return {
      authenticated: Boolean(body.authenticated && body.user?.email),
      user: body.user ?? null,
    };
  } catch {
    return { authenticated: false, user: null };
  }
}

export async function clearServerSession(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
  }).catch(() => {});
}

// --- Autonomous Server State Mirroring + 24/7 Bridge Endpoints ---

export async function fetchServerState(token?: string | null): Promise<ServerStateBundle | null> {
  const res = await resilientFetch('/api/server/state', {
    headers: authHeaders(token, false),
  });
  if (!res.ok) {
    if (res.status === 401) {
      await parseErrorResponse(res, 'Session required.');
    }
    return null;
  }
  const data = (await res.json()) as ServerStateBundle;
  return {
    ...data,
    snapshots: Array.isArray(data.snapshots) ? data.snapshots.filter((s) => s.symbol === 'NIFTY') : [],
    plans: Array.isArray(data.plans) ? data.plans.filter((p) => p.symbol === 'NIFTY') : [],
    serverHistory: Array.isArray(data.serverHistory) ? data.serverHistory : [],
  };
}

export async function pushServerEsrValue(value: number | null, token?: string | null): Promise<void> {
  await fetch('/api/server/esr-value', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders(token, true),
    body: JSON.stringify({ value }),
  }).catch(() => {});
}

export async function pushServerPaperBook(paperBook: PaperBookState, token?: string | null): Promise<void> {
  await fetch('/api/server/paper-book', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders(token, true),
    body: JSON.stringify({ paperBook }),
  }).catch(() => {});
}

export async function fetchBridgeConfig(token?: string | null): Promise<BridgeConfigResponse> {
  const res = await resilientFetch('/api/server/bridge', {
    headers: authHeaders(token, false),
  });
  if (!res.ok) {
    await parseErrorResponse(res, `Failed loading Cloud Server Bridge config (HTTP ${res.status})`);
  }
  return (await res.json()) as BridgeConfigResponse;
}

export async function connectBridgeUrl(
  bridgeUrl: string,
  token?: string | null,
  bridgeSecret?: string | null
): Promise<{
  sheetsStatus: GoogleSheetsStatus | null;
  snapshots: SavedSnapshotDoc[];
  plans: SavedTradePlanDoc[];
}> {
  const res = await resilientFetch('/api/server/bridge', {
    method: 'POST',
    headers: authHeaders(token, true),
    body: JSON.stringify({
      bridgeUrl,
      ...(bridgeSecret && bridgeSecret.trim() ? { bridgeSecret: bridgeSecret.trim() } : {}),
    }),
  });
  if (!res.ok) {
    await parseErrorResponse(res, `Failed connecting 24/7 Apps Script Bridge (HTTP ${res.status})`);
  }
  const body = (await res.json()) as {
    sheetsStatus?: GoogleSheetsStatus | null;
    snapshots?: SavedSnapshotDoc[];
    plans?: SavedTradePlanDoc[];
  };
  return {
    sheetsStatus: body.sheetsStatus ?? null,
    snapshots: Array.isArray(body.snapshots) ? body.snapshots.filter((s) => s.symbol === 'NIFTY') : [],
    plans: Array.isArray(body.plans) ? body.plans.filter((p) => p.symbol === 'NIFTY') : [],
  };
}

export async function syncBridgeNow(token?: string | null): Promise<{
  ok: boolean;
  flushed: number;
  sheetsStatus: GoogleSheetsStatus | null;
  telemetry: ServerRunnerTelemetry | null;
  snapshots: SavedSnapshotDoc[];
  plans: SavedTradePlanDoc[];
}> {
  const res = await resilientFetch('/api/server/bridge/sync-now', {
    method: 'POST',
    headers: authHeaders(token, false),
  });
  if (!res.ok) {
    await parseErrorResponse(res, `Failed syncing server & Google Sheet (HTTP ${res.status})`);
  }
  const body = (await res.json()) as {
    ok?: boolean;
    flushed?: number;
    sheetsStatus?: GoogleSheetsStatus | null;
    telemetry?: ServerRunnerTelemetry | null;
    snapshots?: SavedSnapshotDoc[];
    plans?: SavedTradePlanDoc[];
  };
  return {
    ok: Boolean(body.ok),
    flushed: Number(body.flushed) || 0,
    sheetsStatus: body.sheetsStatus ?? null,
    telemetry: body.telemetry ?? null,
    snapshots: Array.isArray(body.snapshots) ? body.snapshots.filter((s) => s.symbol === 'NIFTY') : [],
    plans: Array.isArray(body.plans) ? body.plans.filter((p) => p.symbol === 'NIFTY') : [],
  };
}

export async function disconnectBridge(token?: string | null): Promise<GoogleSheetsStatus | null> {
  const res = await resilientFetch('/api/server/bridge', {
    method: 'DELETE',
    headers: authHeaders(token, false),
  });
  if (!res.ok) {
    await parseErrorResponse(res, `Failed disconnecting Bridge (HTTP ${res.status})`);
  }
  const body = (await res.json()) as { sheetsStatus?: GoogleSheetsStatus | null };
  return body.sheetsStatus ?? null;
}

// --- Google Sheets API Helpers ---

export async function connectGoogleSheets(
  token: string,
  enableBackground = true
): Promise<GoogleSheetsBundle> {
  const res = await resilientFetch('/api/sheets/connect', {
    method: 'POST',
    headers: authHeaders(token, true),
    body: JSON.stringify({ enableBackground }),
  });
  if (!res.ok) {
    await parseErrorResponse(res, `Failed connecting Google Sheets (HTTP ${res.status})`);
  }
  const body = (await res.json()) as {
    status?: GoogleSheetsStatus;
    snapshots?: SavedSnapshotDoc[];
    plans?: SavedTradePlanDoc[];
  } & Partial<GoogleSheetsStatus>;

  const status = body.status ?? (body.spreadsheetName ? (body as GoogleSheetsStatus) : null);
  return {
    status,
    snapshots: Array.isArray(body.snapshots) ? body.snapshots.filter((s) => s.symbol === 'NIFTY') : [],
    plans: Array.isArray(body.plans) ? body.plans.filter((p) => p.symbol === 'NIFTY') : [],
  };
}

export async function resumeGoogleSheetsSession(firebaseIdToken?: string | null): Promise<{
  resumed: boolean;
  sheetsConnected: boolean;
  bundle: GoogleSheetsBundle | null;
}> {
  try {
    const res = await resilientFetch('/api/sheets/resume', {
      method: 'POST',
      headers: firebaseIdToken
        ? {
            Authorization: `Bearer firebase:${firebaseIdToken}`,
          }
        : undefined,
    });
    if (!res.ok) {
      return { resumed: false, sheetsConnected: false, bundle: null };
    }
    const body = (await res.json()) as {
      resumed?: boolean;
      sheetsConnected?: boolean;
      status?: GoogleSheetsStatus;
      snapshots?: SavedSnapshotDoc[];
      plans?: SavedTradePlanDoc[];
    };
    if (!body.resumed) {
      return { resumed: false, sheetsConnected: false, bundle: null };
    }
    return {
      resumed: true,
      sheetsConnected: Boolean(body.sheetsConnected),
      bundle: {
        status: body.status ?? null,
        snapshots: Array.isArray(body.snapshots) ? body.snapshots.filter((s) => s.symbol === 'NIFTY') : [],
        plans: Array.isArray(body.plans) ? body.plans.filter((p) => p.symbol === 'NIFTY') : [],
      },
    };
  } catch {
    return { resumed: false, sheetsConnected: false, bundle: null };
  }
}

export async function disconnectGoogleSheets(token?: string | null): Promise<void> {
  await fetch('/api/sheets/disconnect', {
    method: 'POST',
    credentials: 'include',
    headers: token ? authHeaders(token, false) : undefined,
  }).catch(() => {});
}

export async function fetchSheetsSnapshots(
  token: string | null | undefined,
  symbolFilter: IndexSymbol = 'NIFTY',
  maxCount = 150,
  refresh = false
): Promise<GoogleSheetsBundle> {
  const params = new URLSearchParams({
    symbol: symbolFilter,
    limit: String(maxCount),
  });
  if (refresh) params.set('refresh', '1');

  const res = await resilientFetch(`/api/sheets/snapshots?${params.toString()}`, {
    headers: authHeaders(token, false),
  });
  if (!res.ok) {
    await parseErrorResponse(res, `Failed loading Google Sheets snapshots (HTTP ${res.status})`);
  }
  const data = (await res.json()) as {
    snapshots?: SavedSnapshotDoc[];
    plans?: SavedTradePlanDoc[];
    status?: GoogleSheetsStatus;
  };
  return {
    snapshots: Array.isArray(data.snapshots)
      ? data.snapshots.filter((s) => s.symbol === 'NIFTY')
      : [],
    plans: Array.isArray(data.plans) ? data.plans.filter((p) => p.symbol === 'NIFTY') : [],
    status: data.status ?? null,
  };
}

export async function saveSnapshotNowToSheets(
  token: string | null | undefined,
  payload: OptionChainPayload,
  basis: AnalysisBasis = 'combined',
  tagPrefix?: string
): Promise<{ snapshot: SavedSnapshotDoc | null; status: GoogleSheetsStatus | null }> {
  const res = await resilientFetch('/api/sheets/save-now', {
    method: 'POST',
    headers: authHeaders(token, true),
    body: JSON.stringify({
      payload,
      basis,
      tagPrefix,
    }),
  });
  if (!res.ok) {
    await parseErrorResponse(res, `Failed saving to Google Sheet (HTTP ${res.status})`);
  }
  return (await res.json()) as { snapshot: SavedSnapshotDoc | null; status: GoogleSheetsStatus | null };
}

export async function fetchSheetsTradePlans(token?: string | null): Promise<SavedTradePlanDoc[]> {
  const res = await resilientFetch('/api/sheets/trade-plans', {
    headers: authHeaders(token, false),
  });
  if (!res.ok) {
    await parseErrorResponse(res, `Failed loading Trade_Journal from Google Sheet (HTTP ${res.status})`);
  }
  const data = (await res.json()) as { plans?: SavedTradePlanDoc[] };
  return Array.isArray(data.plans) ? data.plans.filter((p) => p.symbol === 'NIFTY') : [];
}

export async function createSheetsTradePlan(
  token: string | null | undefined,
  symbol: IndexSymbol,
  scenarioNumber: number,
  rec: TradeRecommendation,
  notes = ''
): Promise<SavedTradePlanDoc> {
  const res = await resilientFetch('/api/sheets/trade-plans', {
    method: 'POST',
    headers: authHeaders(token, true),
    body: JSON.stringify({
      symbol,
      scenarioNumber,
      side: rec.side,
      strikePrice: rec.recommendedStrike,
      entryZoneLabel: rec.entryZoneLabel,
      entrySpot: rec.eodSpot ?? rec.entrySpot,
      optionLtp: rec.optionLtp,
      targetSpot: rec.targetSpot,
      stopLossSpot: rec.stopLossSpot,
      notes,
    }),
  });
  if (!res.ok) {
    await parseErrorResponse(res, 'Failed saving trade plan to Google Sheet');
  }
  const data = (await res.json()) as { plan: SavedTradePlanDoc };
  return data.plan;
}

export async function createSheetsSellTradePlan(
  token: string | null | undefined,
  symbol: IndexSymbol,
  scenarioNumber: number,
  rec: SellTradeRecommendation,
  notes = ''
): Promise<SavedTradePlanDoc> {
  const rawZone = rec.entryZoneLabel.startsWith('SELL')
    ? rec.entryZoneLabel
    : `SELL @ ${rec.entryZoneLabel}`;
  const summaryNote =
    notes ||
    `Target LTP ₹${rec.estimatedTargetLtp.toFixed(1)} (+${rec.estimatedCapturePts.toFixed(1)} pts / ₹${rec.estimatedProfitPerLot.toLocaleString('en-IN')}/lot). ${rec.oiConfirmation}`;

  const res = await resilientFetch('/api/sheets/trade-plans', {
    method: 'POST',
    headers: authHeaders(token, true),
    body: JSON.stringify({
      symbol,
      scenarioNumber,
      side: rec.side,
      strikePrice: rec.sellStrike,
      entryZoneLabel: rawZone,
      entrySpot: rec.eodSpot ?? rec.entrySpot,
      optionLtp: rec.sellPremiumLtp,
      targetSpot: rec.targetSpot,
      stopLossSpot: rec.stopLossSpot,
      notes: summaryNote,
    }),
  });
  if (!res.ok) {
    await parseErrorResponse(res, 'Failed saving sell trade plan to Google Sheet');
  }
  const data = (await res.json()) as { plan: SavedTradePlanDoc };
  return data.plan;
}

export async function updateSheetsTradePlanStatus(
  token: string | null | undefined,
  tradeId: string,
  status: TradePlanStatus,
  notes: string
): Promise<void> {
  const res = await resilientFetch(`/api/sheets/trade-plans/${encodeURIComponent(tradeId)}`, {
    method: 'PATCH',
    headers: authHeaders(token, true),
    body: JSON.stringify({ status, notes }),
  });
  if (!res.ok) {
    await parseErrorResponse(res, 'Failed updating trade plan status in Google Sheet');
  }
}

export async function deleteSheetsTradePlan(token: string | null | undefined, tradeId: string): Promise<void> {
  const res = await resilientFetch(`/api/sheets/trade-plans/${encodeURIComponent(tradeId)}`, {
    method: 'DELETE',
    headers: authHeaders(token, false),
  });
  if (!res.ok) {
    await parseErrorResponse(res, 'Failed deleting trade plan from Google Sheet');
  }
}

export async function deleteSheetsDateData(
  token: string | null | undefined,
  dateKey: string
): Promise<{
  dateKey: string;
  removedSnapshots: number;
  removedQueued: number;
  deletedTabs: string[];
  remoteWarning?: string;
}> {
  const res = await resilientFetch(`/api/sheets/date-data/${encodeURIComponent(dateKey)}`, {
    method: 'DELETE',
    headers: authHeaders(token, false),
  });
  if (!res.ok) {
    await parseErrorResponse(res, 'Failed deleting selected date data from Google Sheet');
  }
  return (await res.json()) as {
    dateKey: string;
    removedSnapshots: number;
    removedQueued: number;
    deletedTabs: string[];
    remoteWarning?: string;
  };
}
