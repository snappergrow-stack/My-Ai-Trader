import { type User } from 'firebase/auth';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  BellOff,
  BellRing,
  Clock,
  FileSpreadsheet,
  Lock,
  LogOut,
  Menu,
  Moon,
  Play,
  RefreshCw,
  ShieldCheck,
  Sun,
  Table2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AiTradeBrainView } from './components/AiTradeBrainView';
import { AppSidebar, type SidebarNavTab } from './components/AppSidebar';
import { CloudServerView } from './components/CloudServerView';
import { CoaMatrix } from './components/CoaMatrix';
import { CoaResultView } from './components/CoaResultView';
import { ConfirmActionModal } from './components/ConfirmActionModal';
import { EorEos927View } from './components/EorEos927View';
import { FinalTradeDeskView, type IndiaVixQuote } from './components/FinalTradeDeskView';
import { HistoryView } from './components/HistoryView';
import { LiveAndPreviousOptionChain } from './components/LiveAndPreviousOptionChain';
import { MarketRukhPanel } from './components/MarketRukhPanel';
import { NiftyLiveChart } from './components/NiftyLiveChart';
import { PaperTradingView } from './components/PaperTradingView';
import { NewsResultView } from './components/NewsResultView';
import { SavedChainLogTable } from './components/SavedChainLogTable';
import { TradeJournalView } from './components/TradeJournalView';
import { type AiBrainResponse } from './lib/aiTradeBrain';
import {
  evaluateCoaAlignment,
  type ShiftMemorySide,
  type TouchGateOverride,
} from './lib/coaAlignmentEngine';
import {
  evaluateNewsTradeGate,
  formatNewsShortTag,
  type MarketNewsResult,
} from './lib/marketNews';
import { predictMarketOpen } from './lib/marketOpenPredictor';
import { clearAccessToken, getAccessToken, googleSignIn, initAuth, logout } from './lib/firebase';
import {
  checkServerSession,
  clearServerSession,
  connectGoogleSheets,
  deleteSheetsDateData,
  deleteSheetsTradePlan,
  disconnectGoogleSheets,
  establishServerSession,
  fetchServerState,
  fetchSheetsSnapshots,
  GoogleSheetsAuthError,
  GoogleSheetsNetworkError,
  type GoogleSheetsStatus,
  pushServerEsrValue,
  pushServerPaperBook,
  resumeGoogleSheetsSession,
  saveSnapshotNowToSheets,
  type SavedSnapshotDoc,
  type SavedTradePlanDoc,
  type ServerRunnerTelemetry,
  type ServerSessionUser,
  type TradePlanStatus,
  updateSheetsTradePlanStatus,
} from './lib/googleSheetsClient';
import {
  analyzeOptionChain,
  buildFinalTradeDeskSetup,
  compareMarketRukh,
  INDEX_CONFIG,
  pickSnapshotForWindow,
  type AnalysisBasis,
  type Anchor924Data,
  type HistorySnapshotCandidate,
  type IndexSymbol,
  type LookbackMinutes,
  type OptionChainPayload,
  type ShiftState,
} from './lib/ltpEngine';
import {
  evaluateTradeAlerts,
  getAutoSaveWindowStatusIst,
  getNotificationPermissionState,
  playTradeAlertSound,
  requestBrowserNotificationPermission,
  sendBrowserTradeNotification,
  type CustomLtpWatch,
  type MarketAutoSaveWindowStatus,
  type TradeAlertEvent,
} from './lib/tradeAlerts';
import {
  applyAiBrainResponseToBook,
  buildAiBrainPayload,
  buildPaperTradeCandidates,
  closePaperPositionManually,
  deleteAndReplaceLimitOrder,
  evaluatePaperTradingTick,
  loadPaperBookState,
  savePaperBookState,
  type CoaAutoTradeGate,
  type PaperBookState,
} from './lib/paperTrading';

type NavTab = SidebarNavTab;

function getTodayIstDateKey(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

function formatIstDateKey(ms: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(ms));
  const y = parts.find((p) => p.type === 'year')?.value ?? '';
  const m = parts.find((p) => p.type === 'month')?.value ?? '';
  const d = parts.find((p) => p.type === 'day')?.value ?? '';
  return `${y}-${m}-${d}`;
}

function mergeUniqueSnapshots(
  incoming: SavedSnapshotDoc[],
  existing: SavedSnapshotDoc[] = []
): SavedSnapshotDoc[] {
  const seen = new Set<string>();
  const merged: SavedSnapshotDoc[] = [];
  for (const item of [...incoming, ...existing]) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
    if (merged.length >= 250) break;
  }
  return merged;
}

function ShiftInline({
  state,
  pct,
  targetStrike,
  shiftMemory,
}: {
  state: ShiftState;
  pct: number;
  targetStrike?: number | null;
  shiftMemory?: ShiftMemorySide;
}) {
  if (state === 'Strong') {
    return <span className="text-slate-200 font-medium">Strong</span>;
  }
  const isBull = state === 'WTT';
  const isResidue = Boolean(shiftMemory?.isPostShiftResidue && shiftMemory.originStrike !== null);
  const strikeShown = isResidue ? shiftMemory!.originStrike : targetStrike;
  const pctShown = isResidue ? shiftMemory!.liveSecondaryPct : pct;
  return (
    <span
      className={`inline-flex items-center gap-0.5 font-medium font-mono tabular-nums ${
        isBull ? 'text-emerald-300' : 'text-rose-300'
      }`}
      title={shiftMemory?.noteHindi || undefined}
    >
      {isBull ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />}
      {state}
      {strikeShown ? (isResidue ? ` ← ${strikeShown}` : ` → ${strikeShown}`) : ''} ({pctShown.toFixed(1)}%
      {isResidue ? ' fade' : ''})
    </span>
  );
}

function LiveCountdownPill() {
  const [sec, setSec] = useState(3);
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setSec((prev) => (prev <= 1 ? 3 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <span
      title="3-second live NSE feed polling is permanently enabled"
      className="px-3 py-1.5 text-xs font-medium rounded-md border inline-flex items-center gap-1.5 whitespace-nowrap select-none bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
    >
      <Play className="w-3.5 h-3.5" />
      <span className="font-mono tabular-nums">Live 3s ({sec}s)</span>
    </span>
  );
}

export default function App() {
  const SHOW_COA_10_RULES = false;
  const [themeMode, setThemeMode] = useState<'night' | 'day'>(() => {
    try {
      return window.localStorage.getItem('nifty_theme_mode_v1') === 'day' ? 'day' : 'night';
    } catch {
      return 'night';
    }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = themeMode;
    try {
      window.localStorage.setItem('nifty_theme_mode_v1', themeMode);
    } catch {
      // ignore storage quota errors
    }
  }, [themeMode]);
  const toggleThemeMode = useCallback(() => {
    setThemeMode((prev) => (prev === 'night' ? 'day' : 'night'));
  }, []);

  const [activeTab, setActiveTab] = useState<NavTab>('live');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [symbol, setSymbol] = useState<IndexSymbol>('NIFTY');
  const [selectedExpiry, setSelectedExpiry] = useState<string>('');
  const [basis, setBasis] = useState<AnalysisBasis>('combined');
  const [lookbackMinutes, setLookbackMinutes] = useState<LookbackMinutes>(5);
  const [coaTouchOverride, setCoaTouchOverride] = useState<TouchGateOverride>('AUTO');
  const [manualEsrValue, setManualEsrValue] = useState<number | null>(() => {
    try {
      const raw = window.localStorage.getItem(`nifty_esr_manual_v1_${getTodayIstDateKey()}`);
      if (raw === null || raw === '') return null;
      const n = Number(raw);
      return Number.isFinite(n) ? n : null;
    } catch {
      return null;
    }
  });
  // Strict background auto-save (5m Log + 15m Option Chain) during 08:50 AM – 03:45 PM IST
  const [autoSaveWindow, setAutoSaveWindow] = useState<MarketAutoSaveWindowStatus>(() =>
    getAutoSaveWindowStatusIst()
  );

  // Paper Trading Desk state (persisted locally & driven by Final Trade Desk rules on every 3s live tick)
  const [paperBook, setPaperBook] = useState<PaperBookState>(() => loadPaperBookState());
  const lastPaperEventToastRef = useRef<string>('');

  // Trade Entry Notification state (EOS/EOR/EOD arrival + optional exact option LTP alert)
  const [alertsEnabled, setAlertsEnabled] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermissionState()
  );
  const [customLtpWatch, setCustomLtpWatch] = useState<CustomLtpWatch | null>(null);
  const [activeAlert, setActiveAlert] = useState<TradeAlertEvent | null>(null);

  // AI Trade Brain supervision state (All-day 3s local watchdog + Gemini AI Brain reviews)
  const [aiReviewing, setAiReviewing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [lastBrainRunIst, setLastBrainRunIst] = useState<string | null>(null);
  const aiLastConsultAtRef = useRef<number>(0);
  const aiRateLimitedUntilRef = useRef<number>(0);
  const aiReviewPendingTriggerRef = useRef<boolean>(false);
  const aiReviewingRef = useRef<boolean>(false);

  // Live chain & server-side rolling history state
  const [chain, setChain] = useState<OptionChainPayload | null>(null);
  const [serverHistory, setServerHistory] = useState<HistorySnapshotCandidate[]>([]);
  const [loadingChain, setLoadingChain] = useState(true);
  const [chainError, setChainError] = useState<string | null>(null);
  const [inspectedRuleNum, setInspectedRuleNum] = useState<number | undefined>(undefined);

  // Previous tick LTP map & request throttle refs for lag-free 3s polling
  const prevStrikesRef = useRef<Map<number, { ceLtp: number; peLtp: number }>>(new Map());
  const inFlightChainRef = useRef<boolean>(false);
  const lastHistoryFetchRef = useRef<number>(0);
  const lastAnchorFetchRef = useRef<number>(0);
  const lastVixFetchRef = useRef<number>(0);
  const anchorLockedTodayRef = useRef<boolean>(false);
  const inFlightSnapshotSaveRef = useRef<boolean>(false);
  const alertCooldownRef = useRef<Map<string, number>>(new Map());

  // 9:25 AM IST silent internal anchor & India VIX state
  const [serverAnchor924, setServerAnchor924] = useState<Anchor924Data | null>(null);
  const [anchorIstDate, setAnchorIstDate] = useState<string>(() => getTodayIstDateKey());
  const [use924Anchor, setUse924Anchor] = useState<boolean>(true);
  const [locking924, setLocking924] = useState<boolean>(false);
  const [indiaVix, setIndiaVix] = useState<IndiaVixQuote | null>(null);

  // Google Workspace OAuth & Persistent 30-day Server Session State
  const [authUser, setAuthUser] = useState<User | null>(null);
  const authUserRef = useRef<User | null>(null);
  authUserRef.current = authUser;
  const [serverSessionUser, setServerSessionUser] = useState<ServerSessionUser | null>(null);
  const serverSessionUserRef = useRef<ServerSessionUser | null>(null);
  serverSessionUserRef.current = serverSessionUser;
  const [accessToken, setAccessToken] = useState<string | null>(() => getAccessToken());
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [signingIn, setSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [serverTelemetry, setServerTelemetry] = useState<ServerRunnerTelemetry | null>(null);
  const [sheetsStatus, setSheetsStatus] = useState<GoogleSheetsStatus | null>(null);
  const [snapshots, setSnapshots] = useState<SavedSnapshotDoc[]>([]);
  const [loadingSnapshots, setLoadingSnapshots] = useState(false);
  const [savingSheetsNow, setSavingSheetsNow] = useState(false);
  const [tradePlans, setTradePlans] = useState<SavedTradePlanDoc[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<'save_now' | 'lock_924' | 'sign_out' | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const lastUserPaperMutationAtRef = useRef<number>(0);
  const lastUserEsrMutationAtRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  const hydrateFromRunningServer = useCallback(
    async (
      overrideToken?: string | null,
      options: { syncPaperBook?: boolean } = {}
    ): Promise<boolean> => {
      try {
        const state = await fetchServerState(overrideToken ?? accessToken);
        if (!state) return false;

        if (state.telemetry) setServerTelemetry(state.telemetry);
        if (state.sheetsStatus) setSheetsStatus(state.sheetsStatus);
        if (state.snapshots.length > 0) {
          setSnapshots((prev) => mergeUniqueSnapshots(state.snapshots, prev));
        }
        setTradePlans(state.plans);

        if (state.anchor927?.payload) {
          setServerAnchor924({
            capturedAtLabel: String(state.anchor927.capturedAtLabel || '09:27:00 IST'),
            capturedType: state.anchor927.capturedType,
            payload: state.anchor927.payload,
          });
          setAnchorIstDate(state.anchor927.istDate || getTodayIstDateKey());
        }

        if (
          typeof state.manualEsrValue === 'number' &&
          Date.now() - lastUserEsrMutationAtRef.current > 3000
        ) {
          setManualEsrValue(state.manualEsrValue);
        }

        if (
          state.paperBook &&
          (options.syncPaperBook ||
            (Date.now() - lastUserPaperMutationAtRef.current > 3000 &&
              (state.paperBook.positions.length > 0 ||
                state.paperBook.pendingOrders.length > 0 ||
                state.paperBook.orderHistory.length > 0)))
        ) {
          setPaperBook(state.paperBook);
        }

        if (state.liveChain) {
          setChain((prev) => prev ?? state.liveChain);
          setLoadingChain(false);
        }

        if (Array.isArray(state.serverHistory) && state.serverHistory.length > 0) {
          setServerHistory((prev) =>
            prev.length >= state.serverHistory.length
              ? prev
              : state.serverHistory.map((p) => ({
                  capturedAtMs: p.capturedAtMs,
                  timestamp: p.timestamp,
                  symbol: p.symbol,
                  expiryDate: p.expiryDate,
                  spotPrice: p.spotPrice,
                  sourceLabel: 'Live Buffer' as const,
                  strikes: p.strikes,
                }))
          );
        }

        return true;
      } catch {
        return false;
      }
    },
    [accessToken]
  );

  const handleAuthExpired = useCallback(
    (msg?: string) => {
      clearAccessToken();
      const hasSession = Boolean(authUserRef.current || serverSessionUserRef.current);
      if (!hasSession) {
        setAccessToken(null);
        setNeedsAuth(true);
        setAuthError(
          msg || 'Google session expired (~60m security limit). Sign in with Google to resume and flush queued logs.'
        );
      } else {
        if (authUserRef.current) {
          authUserRef.current
            .getIdToken()
            .then((idTok) => {
              if (idTok) setAccessToken(`firebase:${idTok}`);
            })
            .catch(() => {});
        }
        setSheetsStatus((prev) => (prev ? { ...prev, tokenExpired: !prev.bridgeConnected } : prev));
        if (!sheetsStatus?.bridgeConnected) {
          showToast('Server capture stays ON. Connect 24/7 Bridge in Cloud Server for zero-expiry Sheet sync.');
        }
      }
    },
    [showToast, sheetsStatus?.bridgeConnected]
  );

  // Initialize 30-day HttpOnly Server Cookie + Persistent Firebase Auth listener & instant server state hydration
  useEffect(() => {
    let active = true;

    void checkServerSession().then((sess) => {
      if (!active) return;
      if (sess.authenticated && sess.user) {
        setServerSessionUser(sess.user);
        serverSessionUserRef.current = sess.user;
        setNeedsAuth(false);
        setIsCheckingAuth(false);
        void hydrateFromRunningServer(null, { syncPaperBook: true });
      }
    });

    const unsub = initAuth(
      async (user, idToken, cachedOAuthToken) => {
        if (!active) return;
        setAuthUser(user);
        authUserRef.current = user;
        setNeedsAuth(false);
        setAuthError(null);

        if (idToken) {
          void establishServerSession(idToken).then((sess) => {
            if (active && sess.authenticated && sess.user) {
              setServerSessionUser(sess.user);
              serverSessionUserRef.current = sess.user;
            }
          });
        }

        const effectiveTok = cachedOAuthToken || (idToken ? `firebase:${idToken}` : null);
        if (cachedOAuthToken) {
          setAccessToken(cachedOAuthToken);
        } else if (idToken) {
          setAccessToken(`firebase:${idToken}`);
        }

        await hydrateFromRunningServer(effectiveTok, { syncPaperBook: true });

        if (!cachedOAuthToken && idToken) {
          const resumed = await resumeGoogleSheetsSession(idToken);
          if (!active) return;
          if (resumed.resumed && resumed.bundle) {
            if (resumed.bundle.status) setSheetsStatus(resumed.bundle.status);
            if (resumed.bundle.snapshots.length > 0) {
              setSnapshots((prev) => mergeUniqueSnapshots(resumed.bundle!.snapshots, prev));
            }
            if (resumed.bundle.plans.length > 0) {
              setTradePlans(resumed.bundle.plans);
            }
          }
        }

        if (active) setIsCheckingAuth(false);
      },
      async () => {
        if (!active) return;
        setAuthUser(null);
        authUserRef.current = null;

        // If mobile Chrome / iframe blocked IndexedDB, fall back to our 30-day HttpOnly cookie session
        const sess = await checkServerSession();
        if (!active) return;
        if (sess.authenticated && sess.user) {
          setServerSessionUser(sess.user);
          serverSessionUserRef.current = sess.user;
          setNeedsAuth(false);
          setIsCheckingAuth(false);
          await hydrateFromRunningServer(null, { syncPaperBook: true });
          return;
        }

        setServerSessionUser(null);
        serverSessionUserRef.current = null;
        setAccessToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return () => {
      active = false;
      unsub();
    };
  }, [hydrateFromRunningServer]);

  const hasActiveAccount = Boolean(authUser || serverSessionUser || accessToken) && !needsAuth;

  // Load live Google Sheet snapshots & Trade_Journal (works via OAuth OR 24/7 Bridge + Session Cookie)
  const refreshGoogleSheetsData = useCallback(
    async (syncRemote = false) => {
      if (!hasActiveAccount) return;
      setLoadingSnapshots(true);
      setLoadingPlans(true);
      try {
        const { snapshots: snaps, plans, status } = await fetchSheetsSnapshots(
          accessToken,
          'NIFTY',
          250,
          syncRemote
        );
        setSnapshots((prev) => (syncRemote ? snaps : mergeUniqueSnapshots(snaps, prev)));
        if (status) setSheetsStatus(status);
        setTradePlans(plans);
        await hydrateFromRunningServer(accessToken, { syncPaperBook: syncRemote });
      } catch (err) {
        if (err instanceof GoogleSheetsAuthError) {
          handleAuthExpired(err.message);
          return;
        }
        if (err instanceof GoogleSheetsNetworkError) {
          console.warn('Transient Google Sheet refresh interruption:', err.message);
          if (syncRemote) {
            showToast('Temporary connection drop syncing Google Sheet. Retrying automatically.');
          }
          return;
        }
        console.warn('Google Sheet refresh warning:', err);
        if (syncRemote) {
          showToast(err instanceof Error ? err.message : 'Unable to sync Google Sheet right now');
        }
      } finally {
        setLoadingSnapshots(false);
        setLoadingPlans(false);
      }
    },
    [hasActiveAccount, accessToken, handleAuthExpired, hydrateFromRunningServer, showToast]
  );

  // Connect Google Sheets session whenever a fresh OAuth access token becomes active
  useEffect(() => {
    if (!accessToken || needsAuth || accessToken.startsWith('firebase:')) return;
    let cancelled = false;
    (async () => {
      setLoadingSnapshots(true);
      setLoadingPlans(true);
      try {
        const { status, snapshots: snaps, plans } = await connectGoogleSheets(accessToken, true);
        if (cancelled) return;
        if (status) setSheetsStatus(status);
        setSnapshots((prev) => mergeUniqueSnapshots(snaps, prev));
        setTradePlans(plans);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof GoogleSheetsAuthError) {
          handleAuthExpired(err.message);
        } else if (err instanceof GoogleSheetsNetworkError) {
          console.warn('Transient Google Sheet connect interruption:', err.message);
          showToast('Connection interrupted while linking Google Sheet. Retrying...');
        } else {
          showToast(err instanceof Error ? err.message : 'Unable to connect Google Sheets');
        }
      } finally {
        if (!cancelled) {
          setLoadingSnapshots(false);
          setLoadingPlans(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [accessToken, needsAuth, handleAuthExpired, showToast]);

  // Continuously mirror running server telemetry & snapshots every 30s and immediately on phone/tab reopen
  useEffect(() => {
    if (!hasActiveAccount) return;
    const timer = window.setInterval(() => {
      void hydrateFromRunningServer(accessToken, { syncPaperBook: false });
    }, 30_000);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void hydrateFromRunningServer(accessToken, { syncPaperBook: true });
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [hasActiveAccount, accessToken, hydrateFromRunningServer]);

  const handleGoogleSignIn = async (loginHintEmail?: string | null) => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const result = await googleSignIn(loginHintEmail);
      if (result) {
        setAuthUser(result.user);
        authUserRef.current = result.user;
        setAccessToken(result.accessToken);
        setNeedsAuth(false);
        const idTok = await result.user.getIdToken().catch(() => null);
        if (idTok) {
          const sess = await establishServerSession(idTok);
          if (sess.authenticated && sess.user) {
            setServerSessionUser(sess.user);
            serverSessionUserRef.current = sess.user;
          }
        }
        await hydrateFromRunningServer(result.accessToken, { syncPaperBook: true });
        showToast('Google Account & 30-day Server Session connected');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      setAuthError(msg);
      if (authUserRef.current || serverSessionUserRef.current) {
        showToast(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleConfirmSignOut = async () => {
    setConfirmDialog(null);
    await clearServerSession();
    await disconnectGoogleSheets(accessToken);
    await logout();
    setAuthUser(null);
    authUserRef.current = null;
    setServerSessionUser(null);
    serverSessionUserRef.current = null;
    setAccessToken(null);
    setSheetsStatus(null);
    setServerTelemetry(null);
    setSnapshots([]);
    setTradePlans([]);
    setNeedsAuth(true);
    showToast('Signed out');
  };

  // Fetch live NSE Option Chain & throttled secondary endpoints (zero overlapping request pile-up)
  const fetchLiveChain = useCallback(
    async (targetSymbol: IndexSymbol, targetExpiry?: string, manual = false) => {
      if (inFlightChainRef.current && !manual) return;
      inFlightChainRef.current = true;
      try {
        const params = new URLSearchParams({ symbol: targetSymbol });
        if (targetExpiry) params.set('expiry', targetExpiry);
        const res = await fetch(`/api/nse/option-chain?${params.toString()}`);
        if (!res.ok) {
          const errBody = await res.json().catch(() => null);
          throw new Error(errBody?.error || `Feed returned HTTP ${res.status}`);
        }
        const data = (await res.json()) as OptionChainPayload;

        setChain((prev) => {
          if (prev && prev.symbol === data.symbol) {
            const nextMap = new Map<number, { ceLtp: number; peLtp: number }>();
            for (const s of prev.strikes) {
              nextMap.set(s.strike, { ceLtp: s.ceLtp, peLtp: s.peLtp });
            }
            prevStrikesRef.current = nextMap;
          } else {
            prevStrikesRef.current = new Map();
          }
          return data;
        });
        setChainError(null);

        const nowMs = Date.now();

        // Sync server rolling real-NSE history at most every 10s (saves CPU + bandwidth)
        if (manual || nowMs - lastHistoryFetchRef.current >= 10_000) {
          lastHistoryFetchRef.current = nowMs;
          const histParams = new URLSearchParams({
            symbol: data.symbol,
            expiry: data.expiryDate,
          });
          fetch(`/api/nse/history?${histParams.toString()}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((hData) => {
              if (hData && Array.isArray(hData.points)) {
                const pts: HistorySnapshotCandidate[] = hData.points.map(
                  (p: Record<string, unknown>) => ({
                    capturedAtMs: Number(p.capturedAtMs) || 0,
                    timestamp: String(p.timestamp || ''),
                    symbol: data.symbol,
                    expiryDate: String(p.expiryDate || data.expiryDate),
                    spotPrice: Number(p.spotPrice) || 0,
                    sourceLabel: 'Live Buffer' as const,
                    strikes: Array.isArray(p.strikes) ? p.strikes : [],
                  })
                );
                setServerHistory(pts);
              }
            })
            .catch(() => {
              // Non-blocking
            });
        }

        // Sync silent 9:25 AM IST anchor status at most every 30s (stop once locked for today)
        if (
          manual ||
          (!anchorLockedTodayRef.current && nowMs - lastAnchorFetchRef.current >= 30_000)
        ) {
          lastAnchorFetchRef.current = nowMs;
          fetch(`/api/nse/anchor-927?symbol=${data.symbol}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((aData) => {
              if (!aData) return;
              if (typeof aData.istDate === 'string') setAnchorIstDate(aData.istDate);
              if (aData.anchor && aData.anchor.payload) {
                anchorLockedTodayRef.current = true;
                setServerAnchor924({
                  capturedAtLabel: String(aData.anchor.capturedAtLabel || '09:25:00 IST'),
                  capturedType:
                    aData.anchor.capturedType === 'exact_927'
                      ? 'exact_927'
                      : aData.anchor.capturedType === 'exact_924'
                        ? 'exact_924'
                        : 'manual_lock',
                  payload: aData.anchor.payload as OptionChainPayload,
                });
              } else {
                anchorLockedTodayRef.current = false;
                setServerAnchor924(null);
              }
            })
            .catch(() => {
              // Non-blocking
            });
        }

        // Sync live India VIX at most every 15s
        if (manual || nowMs - lastVixFetchRef.current >= 15_000) {
          lastVixFetchRef.current = nowMs;
          fetch('/api/nse/vix')
            .then((r) => (r.ok ? r.json() : null))
            .then((vData) => {
              if (vData && typeof vData.value === 'number' && vData.value > 0) {
                setIndiaVix((prev) =>
                  prev && prev.value === vData.value && prev.change === (Number(vData.change) || 0)
                    ? prev
                    : {
                        value: vData.value,
                        change: Number(vData.change) || 0,
                        changePct: Number(vData.changePct) || 0,
                      }
                );
              }
            })
            .catch(() => {
              // Non-blocking
            });
        }
      } catch (err) {
        setChainError(err instanceof Error ? err.message : 'Unable to fetch live NSE option chain.');
      } finally {
        inFlightChainRef.current = false;
        setLoadingChain(false);
      }
    },
    []
  );

  // Initial & symbol/expiry change fetch
  useEffect(() => {
    setLoadingChain(true);
    setServerAnchor924(null);
    anchorLockedTodayRef.current = false;
    lastHistoryFetchRef.current = 0;
    lastAnchorFetchRef.current = 0;
    lastVixFetchRef.current = 0;
    fetchLiveChain(symbol, selectedExpiry || undefined, true);
  }, [symbol, selectedExpiry, fetchLiveChain]);

  // Strict 3-second live polling (always ON, zero 1s root re-renders)
  useEffect(() => {
    const pollTimer = window.setInterval(() => {
      if (document.hidden) return;
      void fetchLiveChain(symbol, selectedExpiry || undefined);
    }, 3000);

    return () => {
      window.clearInterval(pollTimer);
    };
  }, [symbol, selectedExpiry, fetchLiveChain]);

  // Resolve active 9:27 AM IST Anchor: prefer live server 9:27 record, else restore today's [9:27 AM IST] snapshot from Google Sheets
  const effectiveAnchor924 = useMemo<Anchor924Data | null>(() => {
    if (serverAnchor924 && serverAnchor924.payload.symbol === symbol) {
      return serverAnchor924;
    }
    const todaySaved = snapshots.find(
      (s) =>
        s.symbol === symbol &&
        s.strikes.length > 0 &&
        (s.triggerType === 'AUTO_927' ||
          s.triggerType === 'AUTO_924' ||
          s.recommendedAction.startsWith('[9:25 AM IST]') ||
          s.recommendedAction.startsWith('[9:27 AM IST]') ||
          s.recommendedAction.startsWith('[9:24 AM IST]')) &&
        formatIstDateKey(s.capturedAtMs) === anchorIstDate
    );
    if (!todaySaved) return null;

    const timeLabel =
      new Date(todaySaved.capturedAtMs).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
        timeZone: 'Asia/Kolkata',
      }) + ' IST';

    return {
      capturedAtLabel: timeLabel,
      capturedType: 'sheets_saved',
      payload: {
        symbol: todaySaved.symbol,
        spotPrice: todaySaved.spotPrice,
        expiryDate: todaySaved.expiryDate,
        expiryDates: [todaySaved.expiryDate],
        timestamp: timeLabel,
        source: todaySaved.source,
        feedNote: 'Restored 9:27 AM IST snapshot from Google Sheet',
        strikes: todaySaved.strikes,
      },
    };
  }, [serverAnchor924, snapshots, symbol, anchorIstDate]);

  // Compute LTP Calculator COA 1.0 analysis (with 9:27 AM IST EOS/EOR anchor + ESR VALUE override)
  const analysis = useMemo(() => {
    if (!chain) return null;
    return analyzeOptionChain(
      chain,
      basis,
      prevStrikesRef.current,
      effectiveAnchor924,
      use924Anchor,
      manualEsrValue
    );
  }, [chain, basis, effectiveAnchor924, use924Anchor, manualEsrValue]);

  // finalTradeSetup is computed right below coaAlignmentResult so it strictly follows COA Result truth.

  // Persist manual ESR VALUE for today's IST session
  useEffect(() => {
    try {
      const key = `nifty_esr_manual_v1_${getTodayIstDateKey()}`;
      if (manualEsrValue === null) {
        window.localStorage.removeItem(key);
      } else {
        window.localStorage.setItem(key, String(manualEsrValue));
      }
    } catch {
      // ignore storage quota errors
    }
  }, [manualEsrValue]);

  // Persist Paper Trading book in localStorage
  useEffect(() => {
    savePaperBookState(paperBook);
  }, [paperBook]);

  const prevSpotBySymbolRef = useRef<Partial<Record<IndexSymbol, number>>>({});
  const inFlightNewsRef = useRef<boolean>(false);
  const [marketNews, setMarketNews] = useState<MarketNewsResult | null>(null);
  const [loadingNews, setLoadingNews] = useState(false);
  const [newsError, setNewsError] = useState<string | null>(null);
  const marketNewsRef = useRef<MarketNewsResult | null>(null);
  marketNewsRef.current = marketNews;

  const fetchMarketNewsClient = useCallback(async (forceRefresh = false, silent = false) => {
    if (inFlightNewsRef.current && !forceRefresh) return;
    inFlightNewsRef.current = true;
    if (!silent) setLoadingNews(true);
    try {
      const res = await fetch(forceRefresh ? '/api/news-result/refresh' : '/api/news-result', {
        method: forceRefresh ? 'POST' : 'GET',
      });
      const json = (await res.json()) as MarketNewsResult;
      setMarketNews((prev) => {
        if (
          prev &&
          prev.updatedAtMs === json.updatedAtMs &&
          prev.overallBias === json.overallBias &&
          prev.riskLevel === json.riskLevel &&
          prev.intradayEventAlert === json.intradayEventAlert &&
          prev.serverTickIst === json.serverTickIst &&
          prev.error === json.error
        ) {
          return prev;
        }
        return json;
      });
      setNewsError(json.error || null);
    } catch (err) {
      if (!silent) {
        setNewsError(err instanceof Error ? err.message : 'Failed loading market news');
      }
    } finally {
      inFlightNewsRef.current = false;
      if (!silent) setLoadingNews(false);
    }
  }, []);

  // Auto-sync News Result every 3 seconds (silent background clock alignment + 60s upstream feed refresh)
  useEffect(() => {
    void fetchMarketNewsClient(false, false);
    const id = window.setInterval(() => {
      if (document.hidden) return;
      void fetchMarketNewsClient(false, true);
    }, 3_000);
    return () => window.clearInterval(id);
  }, [fetchMarketNewsClient]);

  // Merge server 3.5-hour rolling history + saved Google Sheet 10m option chains ONCE
  const mergedHistoryCandidates = useMemo<HistorySnapshotCandidate[]>(() => {
    if (!chain) return [];
    const sheetCandidates: HistorySnapshotCandidate[] = snapshots
      .filter((s) => s.symbol === chain.symbol && s.expiryDate === chain.expiryDate && s.strikes.length > 0)
      .map((s) => ({
        capturedAtMs: s.capturedAtMs,
        timestamp:
          new Date(s.capturedAtMs).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
            timeZone: 'Asia/Kolkata',
          }) + ' IST',
        symbol: s.symbol,
        expiryDate: s.expiryDate,
        spotPrice: s.spotPrice,
        sourceLabel: 'Google Sheets',
        strikes: s.strikes,
      }));

    const liveCandidates = serverHistory.filter(
      (h) => h.symbol === chain.symbol && h.expiryDate === chain.expiryDate && h.strikes.length > 0
    );

    return [...sheetCandidates, ...liveCandidates].sort((a, b) => a.capturedAtMs - b.capturedAtMs);
  }, [chain, snapshots, serverHistory]);

  const marketRukhComparison = useMemo(() => {
    if (!chain || !analysis) return null;
    const { snapshot, isExactWindow } = pickSnapshotForWindow(
      mergedHistoryCandidates,
      Date.now(),
      lookbackMinutes
    );
    return compareMarketRukh(snapshot, chain, analysis, lookbackMinutes, isExactWindow, basis);
  }, [chain, analysis, mergedHistoryCandidates, lookbackMinutes, basis]);

  // 4-layer COA 1.0 x COA 2.0 alignment computed ONCE and reused by Paper Trading + UI (50% less CPU)
  const coaAlignmentResult = useMemo(() => {
    if (!chain || !analysis) return null;
    return evaluateCoaAlignment({
      chain,
      analysis,
      historyCandidates: mergedHistoryCandidates,
      basis,
      anchor924: effectiveAnchor924,
      manualEsrValue,
      touchOverride: coaTouchOverride,
    });
  }, [
    chain,
    analysis,
    mergedHistoryCandidates,
    basis,
    effectiveAnchor924,
    manualEsrValue,
    coaTouchOverride,
  ]);

  // Build Final Trade Desk strictly from COA Result scenario & Support/Resistance WTT/WTB truth
  const finalTradeSetup = useMemo(() => {
    if (!chain || !analysis) return null;
    const officialOverride = coaAlignmentResult
      ? {
          scenarioNumber: coaAlignmentResult.officialScenario.number,
          scenarioCode: coaAlignmentResult.officialScenario.code,
          scenarioBias: coaAlignmentResult.officialScenario.structureBias,
          supportState: coaAlignmentResult.officialSupportState,
          resistanceState: coaAlignmentResult.officialResistanceState,
          supportSecondaryStrike:
            coaAlignmentResult.shiftMemory?.support?.isPostShiftResidue
              ? coaAlignmentResult.shiftMemory.support.originStrike
              : analysis.support.secondaryStrike,
          supportSecondaryPct:
            coaAlignmentResult.shiftMemory?.support?.isPostShiftResidue
              ? coaAlignmentResult.shiftMemory.support.liveSecondaryPct
              : analysis.support.secondaryPct,
          supportIsPostShiftResidue: Boolean(
            coaAlignmentResult.shiftMemory?.support?.isPostShiftResidue
          ),
          resistanceSecondaryStrike:
            coaAlignmentResult.shiftMemory?.resistance?.isPostShiftResidue
              ? coaAlignmentResult.shiftMemory.resistance.originStrike
              : analysis.resistance.secondaryStrike,
          resistanceSecondaryPct:
            coaAlignmentResult.shiftMemory?.resistance?.isPostShiftResidue
              ? coaAlignmentResult.shiftMemory.resistance.liveSecondaryPct
              : analysis.resistance.secondaryPct,
          resistanceIsPostShiftResidue: Boolean(
            coaAlignmentResult.shiftMemory?.resistance?.isPostShiftResidue
          ),
        }
      : null;
    return buildFinalTradeDeskSetup(chain, analysis, effectiveAnchor924, officialOverride);
  }, [chain, analysis, effectiveAnchor924, coaAlignmentResult]);

  // Show Market Open Est. strictly before 09:20 IST and from 15:10 IST onwards (plus weekends)
  const [showMarketOpenEst, setShowMarketOpenEst] = useState<boolean>(() => {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const wd = parts.find((p) => p.type === 'weekday')?.value ?? '';
    if (wd === 'Sat' || wd === 'Sun') return true;
    const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
    const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    const mins = hh * 60 + mm;
    return mins < 9 * 60 + 20 || mins >= 15 * 60 + 10;
  });

  useEffect(() => {
    const check = () => {
      if (document.hidden) return;
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(new Date());
      const wd = parts.find((p) => p.type === 'weekday')?.value ?? '';
      const visible =
        wd === 'Sat' ||
        wd === 'Sun' ||
        (() => {
          const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
          const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
          const mins = hh * 60 + mm;
          return mins < 9 * 60 + 20 || mins >= 15 * 60 + 10;
        })();
      setShowMarketOpenEst((prev) => (prev === visible ? prev : visible));
    };
    const id = window.setInterval(check, 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Deterministic Expected Market Open Prediction for Live Feed
  const marketOpenPrediction = useMemo(() => {
    if (!chain || !analysis || !showMarketOpenEst) return null;
    return predictMarketOpen({
      chain,
      analysis,
      coa: coaAlignmentResult,
      news: marketNews,
      indiaVix,
    });
  }, [chain, analysis, coaAlignmentResult, marketNews, indiaVix, showMarketOpenEst]);

  // Live 3-second Paper Trading + AI LIMIT Order Watchdog tick (reuses cached coaAlignmentResult!)
  useEffect(() => {
    if (!chain || !finalTradeSetup || !analysis || !coaAlignmentResult) return;
    const prevSpot = prevSpotBySymbolRef.current[chain.symbol];
    prevSpotBySymbolRef.current[chain.symbol] = chain.spotPrice;

    const supportNewsGate = evaluateNewsTradeGate(marketNewsRef.current, 'SUPPORT');
    const resNewsGate = evaluateNewsTradeGate(marketNewsRef.current, 'RESISTANCE');
    const generalNewsGate = evaluateNewsTradeGate(marketNewsRef.current);
    const coaSoftOrFull =
      coaAlignmentResult.status === 'FULL_ALIGN' || coaAlignmentResult.status === 'PARTIAL_ALIGN';
    const effectiveVerified = Boolean(coaAlignmentResult.scenarioVerification?.verified);
    const coaGate: CoaAutoTradeGate = {
      aligned:
        coaSoftOrFull &&
        effectiveVerified &&
        !coaAlignmentResult.officialScenario.disabled &&
        !coaAlignmentResult.layer1.contradiction,
      status: coaAlignmentResult.status,
      directionalBias: coaAlignmentResult.officialScenario.directionalBias,
      scenarioNumber: coaAlignmentResult.officialScenario.number,
      reason: coaAlignmentResult.headline,
      coa1Condition: coaAlignmentResult.coa1SummaryHindi,
      coa2Condition: coaAlignmentResult.coa2SummaryHindi,
      historyContext: coaAlignmentResult.scenarioVerification?.windowsSummary,
      newsCondition: generalNewsGate.note,
      newsBlockedSupport: false,
      newsBlockedResistance: false,
      newsShouldTighten: supportNewsGate.shouldTighten || resNewsGate.shouldTighten,
      newsMajorAlignBias: generalNewsGate.majorAlignBias,
    };

    setPaperBook((prevBook) => {
      const { nextBook, events, needsAiConsultation } = evaluatePaperTradingTick(
        prevBook,
        finalTradeSetup,
        chain,
        effectiveAnchor924,
        prevSpot,
        manualEsrValue,
        effectiveVerified,
        coaGate
      );
      if (needsAiConsultation) {
        aiReviewPendingTriggerRef.current = true;
      }
      if (events.length > 0) {
        const msg = events[0];
        if (lastPaperEventToastRef.current !== msg) {
          lastPaperEventToastRef.current = msg;
          window.setTimeout(() => showToast(msg), 0);
        }
      }
      return nextBook;
    });
  }, [
    chain,
    finalTradeSetup,
    analysis,
    coaAlignmentResult,
    effectiveAnchor924,
    manualEsrValue,
    showToast,
  ]);

  const paperCandidates = useMemo(() => {
    if (!chain || !finalTradeSetup) return [];
    return buildPaperTradeCandidates(finalTradeSetup, chain, effectiveAnchor924, paperBook);
  }, [chain, finalTradeSetup, effectiveAnchor924, paperBook]);

  const paperOpenCount = useMemo(
    () => paperBook.positions.filter((p) => p.status === 'OPEN').length,
    [paperBook.positions]
  );

  const pendingLimitCount = useMemo(
    () => paperBook.pendingOrders.filter((o) => o.status === 'PENDING_LIMIT').length,
    [paperBook.pendingOrders]
  );

  const recoveredOrdersCount = useMemo(
    () =>
      paperBook.orderHistory.filter(
        (o) => o.status === 'DELETED_REPLACED' || o.status === 'CANCELLED_INVALID'
      ).length,
    [paperBook.orderHistory]
  );

  // Manual immediate save of Log + full Option Chain into the live Google Sheet (date-wise tab)
  const handleSaveSnapshot = useCallback(
    async (silent = false) => {
      if (!chain || !analysis || !hasActiveAccount) return;
      if (inFlightSnapshotSaveRef.current) return;
      inFlightSnapshotSaveRef.current = true;
      setSavingSheetsNow(true);
      try {
        const { snapshot: saved, status } = await saveSnapshotNowToSheets(accessToken, chain, basis);
        if (saved) {
          setSnapshots((prev) => mergeUniqueSnapshots([saved], prev));
        }
        if (status) {
          setSheetsStatus(status);
        }
        if (!silent) {
          showToast(`Saved ${chain.symbol} Log + Option Chain to today's Google Sheet tabs`);
        }
      } catch (err) {
        if (err instanceof GoogleSheetsAuthError) {
          handleAuthExpired(err.message);
          return;
        }
        console.warn('Google Sheet save warning:', err);
        if (!silent) showToast(err instanceof Error ? err.message : 'Failed to save snapshot to Google Sheet');
      } finally {
        inFlightSnapshotSaveRef.current = false;
        setSavingSheetsNow(false);
        setConfirmDialog((cur) => (cur === 'save_now' ? null : cur));
      }
    },
    [chain, analysis, hasActiveAccount, accessToken, basis, showToast, handleAuthExpired]
  );

  // Keep IST 08:50 AM – 03:45 PM auto-save window status fresh every 15s
  useEffect(() => {
    const id = window.setInterval(() => {
      setAutoSaveWindow(getAutoSaveWindowStatusIst());
    }, 15_000);
    return () => window.clearInterval(id);
  }, []);

  // Real-time Trade Entry Notification Engine (alerts when Spot reaches EOS/EOR/EOD or custom LTP hits)
  useEffect(() => {
    if (!alertsEnabled || !analysis) return;

    const triggered = evaluateTradeAlerts(analysis, customLtpWatch);
    const activeKeys = new Set(triggered.map((t) => t.dedupeKey));
    const now = Date.now();

    // Clear cooldown for triggers whose price left the zone so re-entry notifies freshly
    for (const key of Array.from(alertCooldownRef.current.keys())) {
      if (!activeKeys.has(key)) {
        alertCooldownRef.current.delete(key);
      }
    }

    const COOLDOWN_MS = 3 * 60 * 1000; // 3-minute cooldown while staying inside the same zone
    for (const ev of triggered) {
      const lastFired = alertCooldownRef.current.get(ev.dedupeKey) ?? 0;
      if (now - lastFired >= COOLDOWN_MS) {
        alertCooldownRef.current.set(ev.dedupeKey, now);
        setActiveAlert(ev);
        if (soundEnabled) {
          playTradeAlertSound();
        }
        sendBrowserTradeNotification(ev);
        break;
      }
    }
  }, [alertsEnabled, soundEnabled, analysis, customLtpWatch]);

  const handleToggleAlerts = async () => {
    if (!alertsEnabled) {
      setAlertsEnabled(true);
      if (notifPermission === 'default') {
        const perm = await requestBrowserNotificationPermission();
        setNotifPermission(perm);
      }
      showToast('Trade Entry Alerts enabled — notifies when LTP price arrives');
    } else {
      setAlertsEnabled(false);
      setActiveAlert(null);
      showToast('Trade Entry Alerts paused');
    }
  };

  const handleLock924Anchor = async () => {
    if (!hasActiveAccount) return;
    setLocking924(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }
      const res = await fetch('/api/nse/anchor-927', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          symbol,
          expiry: selectedExpiry || chain?.expiryDate || undefined,
        }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.error || 'Could not lock 9:25 anchor.');
      }
      const aData = await res.json();
      if (aData?.anchor?.payload) {
        const locked: Anchor924Data = {
          capturedAtLabel: String(aData.anchor.capturedAtLabel || '09:25:00 IST'),
          capturedType:
            aData.anchor.capturedType === 'exact_927'
              ? 'exact_927'
              : aData.anchor.capturedType === 'exact_924'
                ? 'exact_924'
                : 'manual_lock',
          payload: aData.anchor.payload as OptionChainPayload,
        };
        setServerAnchor924(locked);
        setUse924Anchor(true);
        void refreshGoogleSheetsData(false);
        showToast(`Locked & saved ${symbol} 9:25 EOS/EOR anchor to Google Sheet`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to lock 9:25 anchor');
    } finally {
      setLocking924(false);
      setConfirmDialog((cur) => (cur === 'lock_924' ? null : cur));
    }
  };

  const handleUpdateTradeStatus = async (id: string, status: TradePlanStatus, notes: string) => {
    if (!hasActiveAccount) return;
    try {
      await updateSheetsTradePlanStatus(accessToken, id, status, notes);
      setTradePlans((prev) =>
        prev.map((p) => (p.id === id ? { ...p, status, notes, updatedAtMs: Date.now() } : p))
      );
      showToast(`Trade marked as ${status.replace('_', ' ')} in Google Sheet`);
    } catch (err) {
      if (err instanceof GoogleSheetsAuthError) {
        handleAuthExpired(err.message);
        return;
      }
      showToast(err instanceof Error ? err.message : 'Failed updating Trade_Journal row');
    }
  };

  const handleDeleteTrade = async (id: string) => {
    if (!hasActiveAccount) return;
    try {
      await deleteSheetsTradePlan(accessToken, id);
      setTradePlans((prev) => prev.filter((p) => p.id !== id));
      showToast('Trade plan deleted from Google Sheet');
    } catch (err) {
      if (err instanceof GoogleSheetsAuthError) {
        handleAuthExpired(err.message);
        return;
      }
      showToast(err instanceof Error ? err.message : 'Failed deleting Trade_Journal row');
    }
  };

  const handleDeleteDateData = async (dateKey: string) => {
    try {
      const result = await deleteSheetsDateData(accessToken, dateKey);
      setSnapshots((prev) =>
        prev.filter((s) => {
          const dk =
            s.dateIst ||
            new Intl.DateTimeFormat('en-CA', {
              timeZone: 'Asia/Kolkata',
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
            }).format(new Date(s.capturedAtMs));
          return dk !== dateKey;
        })
      );
      void refreshGoogleSheetsData(false);
      const tabNote =
        result.deletedTabs.length > 0 ? ` · Tabs: ${result.deletedTabs.join(', ')}` : '';
      showToast(
        result.remoteWarning
          ? `${dateKey}: ${result.removedSnapshots} rows cleared locally. ${result.remoteWarning}`
          : `${dateKey} deleted (${result.removedSnapshots} rows${tabNote}) — Trades safe!`
      );
    } catch (err) {
      if (err instanceof GoogleSheetsAuthError) {
        handleAuthExpired(err.message);
        return;
      }
      showToast(err instanceof Error ? err.message : 'Failed deleting selected date data');
    }
  };

  // --- Autonomous AI Trade Brain Supervision (Gemini API + Strict LIMIT Order Watchdog) ---
  const paperBookRef = useRef<PaperBookState>(paperBook);
  paperBookRef.current = paperBook;
  const indiaVixRef = useRef<IndiaVixQuote | null>(indiaVix);
  indiaVixRef.current = indiaVix;
  const marketRukhRef = useRef<string | undefined>(marketRukhComparison?.rukh);
  marketRukhRef.current = marketRukhComparison?.rukh;

  const AUTO_AI_ROUTINE_MS = 15 * 60_000;
  const AUTO_AI_RECOVERY_MS = 3 * 60_000;

  const runAiBrainReview = useCallback(
    async (manual = false) => {
      if (!chain || !finalTradeSetup) return;
      if (aiReviewingRef.current) return;

      const now = Date.now();
      if (!manual) {
        if (now < aiRateLimitedUntilRef.current) {
          return;
        }
        const minGap = aiReviewPendingTriggerRef.current ? AUTO_AI_RECOVERY_MS : AUTO_AI_ROUTINE_MS;
        if (now - aiLastConsultAtRef.current < minGap) {
          return;
        }
      }

      aiLastConsultAtRef.current = now;
      aiReviewPendingTriggerRef.current = false;
      aiReviewingRef.current = true;
      setAiReviewing(true);

      try {
        const payload = buildAiBrainPayload(
          paperBookRef.current,
          finalTradeSetup,
          chain,
          indiaVixRef.current?.value ?? null,
          marketRukhRef.current ?? finalTradeSetup.scenarioBias
        );

        const resp = await fetch('/api/ai/trade-brain', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const data = (await resp.json().catch(() => null)) as
          | (AiBrainResponse & { error?: string; retryAfterSec?: number })
          | null;

        if (!resp.ok || !data || data.error) {
          const msg = data?.error || `AI Brain endpoint returned HTTP ${resp.status}`;
          if (resp.status === 429 || /\b429\b|rate limit|resource_exhausted/i.test(msg)) {
            const cooldownMs = Math.max(
              5 * 60_000,
              typeof data?.retryAfterSec === 'number' && data.retryAfterSec > 0
                ? data.retryAfterSec * 1000
                : 15 * 60_000
            );
            aiRateLimitedUntilRef.current = Date.now() + cooldownMs;
          }
          throw new Error(msg);
        }

        aiRateLimitedUntilRef.current = 0;
        setAiError(null);
        setLastBrainRunIst(data.reviewedAtIst);
        setPaperBook((prev) => {
          const applied = applyAiBrainResponseToBook(prev, data, chain.spotPrice);
          lastUserPaperMutationAtRef.current = Date.now();
          void pushServerPaperBook(applied.nextBook, accessToken);
          if (manual || applied.actionsTaken.length > 0) {
            const toastMsg = applied.actionsTaken[0] || `AI Brain: ${data.headline}`;
            window.setTimeout(() => showToast(toastMsg), 0);
          }
          return applied.nextBook;
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'AI Brain consultation failed.';
        setAiError(msg);
        if (manual) {
          showToast(msg);
        }
      } finally {
        aiReviewingRef.current = false;
        setAiReviewing(false);
      }
    },
    [chain, finalTradeSetup, showToast]
  );

  // Trigger AI Brain review on order recovery (3m gap) or calmly every 15m during active positions, respecting 429 cooldown
  useEffect(() => {
    if (!chain || !finalTradeSetup) return;
    const now = Date.now();
    if (now < aiRateLimitedUntilRef.current) return;

    if (aiReviewPendingTriggerRef.current) {
      if (now - aiLastConsultAtRef.current >= AUTO_AI_RECOVERY_MS) {
        void runAiBrainReview(false);
      }
      return;
    }
    if ((paperOpenCount > 0 || pendingLimitCount > 0) && now - aiLastConsultAtRef.current >= AUTO_AI_ROUTINE_MS) {
      void runAiBrainReview(false);
    }
  }, [chain, finalTradeSetup, paperOpenCount, pendingLimitCount, runAiBrainReview]);

  const tabTitles: Record<NavTab, string> = {
    live: 'Live Desk',
    'option-chain': 'Live Option Chain',
    'eor-eos': 'EOR / EOS',
    'coa-result': 'COA Result',
    final: 'Final Trade Desk',
    paper: 'Paper Trading Desk',
    'ai-brain': 'AI Trade Brain',
    news: 'News Result',
    rules: 'COA 1.0 Rules',
    history: 'Sheets DB',
    journal: 'Trade Journal',
    server: 'Cloud Server',
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[#0B0F17] text-slate-200 flex items-center justify-center p-6">
        <div className="bg-[#111722] border border-slate-800 rounded-lg px-6 py-5 text-sm text-slate-300 flex items-center gap-3">
          <RefreshCw className="w-4 h-4 text-emerald-400 animate-spin" />
          <span>Restoring live server session...</span>
        </div>
      </div>
    );
  }

  if (needsAuth || (!authUser && !serverSessionUser && !accessToken)) {
    return (
      <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-lg bg-[#111722] border border-slate-800 rounded-xl shadow-2xl overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">My AI TRADER</h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Live NSE Option Chain &amp; Google Sheets Auto-Logger
              </p>
            </div>
            <FileSpreadsheet className="w-6 h-6 text-emerald-400 shrink-0" />
          </div>

          <div className="p-6 space-y-5">
            <div className="space-y-2.5 text-xs text-slate-300 leading-relaxed">
              <p className="text-sm font-semibold text-white">
                Connect your Google Account to enable Live Google Sheets Storage
              </p>
              <p className="text-slate-400">
                Signing in with Google lets <strong className="text-slate-200">My AI TRADER</strong> create and sync
                directly to your private Google Sheet without any Firebase or local Excel dependency:
              </p>
              <ul className="space-y-1.5 text-slate-300 pl-1">
                <li className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    Single live file <span className="font-mono text-emerald-300">My AI TRADER — Live Option Chain &amp; Logs</span> in your Google Drive.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Clock className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                  <span>
                    Separate date tabs every day: <span className="font-mono text-slate-200">YYYY-MM-DD_Log_5m</span> (every 5 min) &amp; <span className="font-mono text-slate-200">YYYY-MM-DD_Chain_15m</span> (every 10 min), plus <span className="font-mono text-slate-200">Trade_Journal</span>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    Background auto-save stays active from <span className="font-mono text-slate-200">08:50 AM – 03:45 PM IST</span> even if your phone browser is closed (buffering queued captures if your ~60m Google token expires until reconnect).
                  </span>
                </li>
              </ul>
            </div>

            {authError && (
              <div className="bg-rose-950/35 border border-rose-800/70 rounded-md px-3.5 py-2.5 text-xs text-rose-200">
                {authError}
              </div>
            )}

            <div className="pt-1 flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={signingIn}
                className="gsi-material-button"
              >
                <div className="gsi-material-button-state" />
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {signingIn ? 'Connecting Google Sheets...' : 'Sign in with Google'}
                  </span>
                </div>
              </button>
              <span className="text-[11px] text-slate-500 text-center">
                OAuth tokens stay in memory only and are never saved to browser storage.
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex">
      {/* Persistent Left Sidebar for Workspace, Indices & Live Trade List */}
      <AppSidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        symbol={symbol}
        onSelectSymbol={(sym) => {
          setSelectedExpiry('');
          setSymbol(sym);
        }}
        analysis={analysis}
        spotChange={chain?.spotChange}
        snapshotsCount={snapshots.length}
        tradePlansCount={tradePlans.length}
        paperOpenCount={paperOpenCount}
        pendingLimitCount={pendingLimitCount}
        recoveredOrdersCount={recoveredOrdersCount}
        aiReviewing={aiReviewing}
        coaResultStatus={coaAlignmentResult?.status}
        officialScenarioNumber={coaAlignmentResult?.officialScenario.number}
        newsBias={marketNews?.overallBias}
        bridgeConnected={Boolean(sheetsStatus?.bridgeConnected || serverTelemetry?.bridgeConnected)}
        mobileOpen={mobileSidebarOpen}
        themeMode={themeMode}
        onToggleTheme={toggleThemeMode}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Right Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Top Bar (Mobile Drawer Toggle + Active Section Title + Live Google Sheets Controls) */}
        <header className="sticky top-0 z-30 bg-[#0B0F17]/95 backdrop-blur border-b border-slate-800/90">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                className="lg:hidden p-1.5 rounded-md bg-[#111722] border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Open sidebar list"
              >
                <Menu className="w-4 h-4" />
              </button>
              <span className="text-sm font-semibold text-white whitespace-nowrap">
                {tabTitles[activeTab]}
              </span>
              <span className="hidden sm:inline text-slate-600" aria-hidden="true">·</span>
              <span className="hidden sm:inline text-xs font-mono text-slate-400 whitespace-nowrap">
                {INDEX_CONFIG[symbol].label}
              </span>
              {(authUser?.email || serverSessionUser?.email) && (
                <>
                  <span className="hidden md:inline text-slate-600" aria-hidden="true">·</span>
                  <span className="hidden md:inline text-[11px] font-mono text-emerald-300/90 truncate max-w-[190px]">
                    {authUser?.email || serverSessionUser?.email}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {activeTab === 'option-chain' ? (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('live');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-3 py-1.5 text-xs font-medium bg-[#111722] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Table2 className="w-3.5 h-3.5 text-emerald-400" />
                  Live Desk
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('option-chain');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-3 py-1.5 text-xs font-medium bg-[#111722] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Table2 className="w-3.5 h-3.5 text-emerald-400" />
                  Option Chain
                </button>
              )}
              <button
                type="button"
                onClick={toggleThemeMode}
                className="px-2.5 py-1.5 rounded-md bg-[#111722] hover:bg-slate-800 text-slate-200 border border-slate-700 inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title={themeMode === 'night' ? 'Switch to Day (Light) Mode' : 'Switch to Night (Dark) Mode'}
                aria-label={themeMode === 'night' ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              >
                {themeMode === 'night' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-300" />
                    <span className="hidden sm:inline">Day</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-indigo-500" />
                    <span className="hidden sm:inline">Night</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDialog('sign_out')}
                className="p-1.5 rounded-md bg-[#111722] hover:bg-slate-800 text-slate-400 hover:text-rose-300 border border-slate-800 transition-colors cursor-pointer"
                title="Disconnect & Sign Out"
                aria-label="Disconnect Google Sheets and Sign Out"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </header>

      {/* Main Workspace Container */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5">

        {chainError && (
          <div className="bg-rose-950/30 border border-rose-900/70 rounded-lg px-4 py-3 text-xs text-rose-200 flex items-center justify-between">
            <span>{chainError}</span>
            <button
              type="button"
              onClick={() => fetchLiveChain(symbol, selectedExpiry || undefined)}
              className="underline font-medium hover:text-white"
            >
              Retry
            </button>
          </div>
        )}

        {/* TAB 1: LIVE DESK */}
        {activeTab === 'live' && (
          <>
            {/* Live Desk Toolbar (Index Switcher + 3s Live Controls + DB Auto-Save + Alerts) */}
            <section className="bg-[#111722] border border-slate-800/90 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                {/* Strict NIFTY 50 Only */}
                <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-md">
                  {(['NIFTY'] as IndexSymbol[]).map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => {
                        setSelectedExpiry('');
                        setSymbol(sym);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer bg-emerald-600 text-white"
                    >
                      {INDEX_CONFIG[sym].label}
                    </button>
                  ))}
                </div>

                {/* Expiry Dropdown */}
                {chain && chain.expiryDates.length > 0 && (
                  <select
                    value={selectedExpiry || chain.expiryDate}
                    onChange={(e) => {
                      setSelectedExpiry(e.target.value);
                    }}
                    aria-label="Option expiry date"
                    className="bg-[#0B0F17] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-emerald-500"
                  >
                    {chain.expiryDates.map((exp) => (
                      <option key={exp} value={exp}>
                        {exp}
                      </option>
                    ))}
                  </select>
                )}

                {/* Rule Basis Selector */}
                <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-md">
                  {(
                    [
                      { id: 'combined', label: 'Vol + OI' },
                      { id: 'oi', label: 'OI Only' },
                      { id: 'volume', label: 'Vol Only' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBasis(opt.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                        basis === opt.id ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Right Controls: Locked Live 3s, Manual Refresh, Background Excel Auto-Save (5m Log + 15m Chain) & Alerts */}
              <div className="flex flex-wrap items-center gap-2">
                <LiveCountdownPill />

                <button
                  type="button"
                  onClick={() => fetchLiveChain(symbol, selectedExpiry || undefined, true)}
                  className="p-1.5 rounded-md bg-[#0B0F17] border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
                  title="Fetch fresh option chain now"
                  aria-label="Refresh option chain"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingChain ? 'animate-spin' : ''}`} />
                </button>

                {/* Background Google Sheets Auto-Save: 5m Log + 5m Option Chain (08:50 AM – 03:45 PM IST, separate tab per date) */}
                <span
                  title="Server background scheduler auto-saves 5-min Logs & 5-min Option Chains into date-wise Google Sheet tabs strictly between 08:50 AM and 03:45 PM IST even when your phone app is closed"
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md border inline-flex items-center gap-1.5 whitespace-nowrap select-none ${
                    autoSaveWindow.active
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span className="font-mono tabular-nums">
                    {autoSaveWindow.active
                      ? 'G-Sheet 5m Log / 5m Chain (ON)'
                      : 'G-Sheet 5m/5m (Wait 8:50–3:45)'}
                  </span>
                </span>

                {/* Trade Entry Notification Toggle + Sound */}
                <button
                  type="button"
                  onClick={handleToggleAlerts}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    alertsEnabled
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#0B0F17] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                  title="Notify when Spot or Option LTP reaches your trade entry level"
                >
                  {alertsEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
                  <span>{alertsEnabled ? 'Alerts On' : 'Alerts Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSoundEnabled((s) => !s)}
                  className="p-1.5 rounded-md bg-[#0B0F17] border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
                  title={soundEnabled ? 'Mute alert chime' : 'Unmute alert chime'}
                  aria-label={soundEnabled ? 'Mute alert chime' : 'Unmute alert chime'}
                >
                  {soundEnabled ? (
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-slate-500" />
                  )}
                </button>
              </div>
            </section>

            {!analysis ? (
              <div className="bg-[#111722] border border-slate-800 rounded-lg p-12 text-center text-sm text-slate-400">
                Loading {INDEX_CONFIG[symbol].label} option chain and computing LTP Calculator levels...
              </div>
            ) : (
              <div className="space-y-5">
                {/* Active Trade Entry Notification Banner ("LTP Price Aa Gaya — Ab Trade Lo!") */}
                {activeAlert && (
                  <section
                    role="alert"
                    className={`rounded-lg px-4 py-3 border flex flex-wrap items-center justify-between gap-3 ${
                      activeAlert.kind === 'SELL'
                        ? 'bg-amber-950/45 border-amber-500/60 text-amber-100'
                        : activeAlert.side === 'PE'
                          ? 'bg-rose-950/45 border-rose-500/60 text-rose-100'
                          : 'bg-emerald-950/45 border-emerald-500/60 text-emerald-100'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <BellRing
                        className={`w-5 h-5 mt-0.5 shrink-0 ${
                          activeAlert.kind === 'SELL'
                            ? 'text-amber-400'
                            : activeAlert.side === 'PE'
                              ? 'text-rose-400'
                              : 'text-emerald-400'
                        }`}
                      />
                      <div>
                        <div className="text-sm font-bold text-white flex flex-wrap items-center gap-2">
                          <span>{activeAlert.headline}</span>
                          <span className="text-[11px] font-mono font-normal text-slate-300">
                            {activeAlert.triggeredAt}
                          </span>
                        </div>
                        <div className="text-xs text-slate-200 mt-0.5 font-mono tabular-nums">
                          {activeAlert.detail}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveAlert(null)}
                        className="px-2.5 py-1.5 text-xs font-medium bg-[#0B0F17]/70 hover:bg-[#0B0F17] text-slate-200 border border-slate-700 rounded-md inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        Dismiss
                      </button>
                    </div>
                  </section>
                )}

                {/* Expected Market Open Predictor (Live Desk) — visible before 09:20 IST and after 15:10 IST */}
                {showMarketOpenEst && marketOpenPrediction && (
                  <section className="bg-[#111722] border border-slate-800/90 rounded-lg px-4 py-3 space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        Market Open Est.
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-mono font-bold rounded border ${
                          marketOpenPrediction.call === 'GAP UP'
                            ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300'
                            : marketOpenPrediction.call === 'GAP DOWN'
                              ? 'bg-rose-500/15 border-rose-500/45 text-rose-300'
                              : 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                        }`}
                      >
                        {marketOpenPrediction.call}
                      </span>
                      <span className="font-mono tabular-nums font-bold text-white">
                        {marketOpenPrediction.expectedOpenLow.toLocaleString('en-IN')} –{' '}
                        {marketOpenPrediction.expectedOpenHigh.toLocaleString('en-IN')}
                      </span>
                      <span className="font-mono tabular-nums text-slate-300">
                        ({marketOpenPrediction.expectedPointsLabel})
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="font-mono text-amber-300">
                        {marketOpenPrediction.confidencePct}% conf.
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {marketOpenPrediction.factors.map((f, idx) => (
                        <span
                          key={`${f.label}-${idx}`}
                          className={`px-2 py-0.5 text-[10px] font-mono rounded border ${
                            f.signal === 'BULLISH'
                              ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                              : f.signal === 'BEARISH'
                                ? 'bg-rose-500/10 border-rose-500/35 text-rose-300'
                                : 'bg-[#0B0F17] border-slate-700/80 text-slate-300'
                          }`}
                        >
                          {f.label}
                        </span>
                      ))}
                    </div>

                    <div className="text-[11px] text-slate-400">
                      Base Spot <span className="font-mono text-slate-200">{marketOpenPrediction.baseSpot.toLocaleString('en-IN', { maximumFractionDigits: 1 })}</span> se net score{' '}
                      <span className="font-mono text-slate-200">{marketOpenPrediction.score > 0 ? `+${marketOpenPrediction.score}` : marketOpenPrediction.score}</span>{' '}
                      ({marketOpenPrediction.call === 'GAP UP'
                        ? 'Bullish signals zyada hain — upar open ki sambhavna'
                        : marketOpenPrediction.call === 'GAP DOWN'
                          ? 'Bearish signals zyada hain — neeche open ki sambhavna'
                          : 'Signals balanced hain — flat / range open ki sambhavna'}).
                    </div>
                  </section>
                )}

                {/* Key Market & LTP Reversal Strip (flat hairline dividers, zero card sandwich) */}
                <section className="bg-[#111722] border border-slate-800/90 rounded-lg grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-slate-800/80">
                  <div className="p-4">
                    <div className="text-xs text-slate-400">{INDEX_CONFIG[symbol].label} Spot</div>
                    <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
                      <span className="text-xl font-bold text-white">
                        {analysis.spotPrice.toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                      {typeof chain?.spotChange === 'number' && chain.spotChange !== 0 && (
                        <span
                          className={`text-xs font-medium ${
                            chain.spotChange >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {chain.spotChange >= 0 ? '+' : ''}
                          {chain.spotChange.toFixed(1)}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                      ATM {analysis.atmStrike} · PCR {analysis.pcr.toFixed(2)}
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="text-xs text-slate-400">
                      {coaAlignmentResult ? `COA Result (${coaAlignmentResult.officialScenario.code})` : 'Active COA Rule'}
                    </div>
                    <div
                      className={`mt-1 text-lg font-bold ${
                        coaAlignmentResult
                          ? coaAlignmentResult.officialScenario.directionalBias === 'BULLISH'
                            ? 'text-emerald-400'
                            : coaAlignmentResult.officialScenario.directionalBias === 'BEARISH'
                              ? 'text-rose-400'
                              : coaAlignmentResult.officialScenario.directionalBias === 'CONFUSION'
                                ? 'text-amber-300'
                                : 'text-sky-300'
                          : 'text-emerald-400'
                      }`}
                    >
                      Scenario {coaAlignmentResult ? coaAlignmentResult.officialScenario.number : analysis.scenario.number}
                    </div>
                    <div className="text-[11px] text-slate-300 mt-0.5">
                      {coaAlignmentResult
                        ? `${coaAlignmentResult.officialScenario.structureBias} · ${coaAlignmentResult.officialScenario.directionalBias}`
                        : `${analysis.scenario.bias} · ${analysis.marketDirection}`}
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="text-xs text-slate-400">
                      Support (Put Side){analysis.using924Anchor ? ' · 9:25 EOS' : ''}
                    </div>
                    <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-lg font-bold font-mono tabular-nums text-emerald-300">
                        {analysis.support.primaryStrike}
                      </span>
                      <span className="text-xs">
                        <ShiftInline
                          state={coaAlignmentResult?.officialSupportState ?? analysis.support.state}
                          pct={analysis.support.secondaryPct}
                          targetStrike={analysis.support.secondaryStrike}
                          shiftMemory={coaAlignmentResult?.shiftMemory?.support}
                        />
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                      {analysis.using924Anchor ? (
                        <>
                          <span className="text-sky-300">9:25 EOS {analysis.eosPrice.toFixed(1)}</span>
                          {' · '}Live {analysis.liveEosPrice.toFixed(1)}
                        </>
                      ) : (
                        <>
                          EOS {analysis.eosPrice.toFixed(2)} · {analysis.support.buildup}
                        </>
                      )}
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="text-xs text-slate-400">
                      Resistance (Call Side){analysis.using924Anchor ? ' · 9:25 EOR' : ''}
                    </div>
                    <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-lg font-bold font-mono tabular-nums text-rose-300">
                        {analysis.resistance.primaryStrike}
                      </span>
                      <span className="text-xs">
                        <ShiftInline
                          state={coaAlignmentResult?.officialResistanceState ?? analysis.resistance.state}
                          pct={analysis.resistance.secondaryPct}
                          targetStrike={analysis.resistance.secondaryStrike}
                          shiftMemory={coaAlignmentResult?.shiftMemory?.resistance}
                        />
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                      {analysis.using924Anchor ? (
                        <>
                          <span className="text-amber-300">9:25 EOR {analysis.eorPrice.toFixed(1)}</span>
                          {' · '}Live {analysis.liveEorPrice.toFixed(1)}
                        </>
                      ) : (
                        <>
                          EOR {analysis.eorPrice.toFixed(2)} · {analysis.resistance.buildup}
                        </>
                      )}
                    </div>
                  </div>

                  <div className="p-4 col-span-2 lg:col-span-1">
                    <div className="text-xs text-slate-400">Net Intraday OI Shift</div>
                    <div
                      className={`mt-1 text-lg font-bold font-mono tabular-nums ${
                        analysis.netOiDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {analysis.netOiDelta >= 0 ? '+' : ''}
                      {(analysis.netOiDelta / 1000).toFixed(1)}K
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                      CE ΔLTP {analysis.avgCeLtpChg >= 0 ? '+' : ''}
                      {analysis.avgCeLtpChg.toFixed(1)} · PE ΔLTP {analysis.avgPeLtpChg >= 0 ? '+' : ''}
                      {analysis.avgPeLtpChg.toFixed(1)}
                    </div>
                  </div>
                </section>

                {/* Live NIFTY 50 5-Min Candlestick Chart with 9:25 AM IST + Live COA Result Lines */}
                <NiftyLiveChart
                  analysis={analysis}
                  coaResult={coaAlignmentResult}
                  spotChange={chain?.spotChange ?? 0}
                  locking924={locking924}
                  onLock924={() => setConfirmDialog('lock_924')}
                />

                {/* 5 Min / 15 Min / 30 Min Historical vs Live Market Rukh Comparison */}
                {marketRukhComparison && (
                  <MarketRukhPanel
                    lookback={lookbackMinutes}
                    onSelectLookback={setLookbackMinutes}
                    comparison={marketRukhComparison}
                    availablePointsCount={mergedHistoryCandidates.length}
                  />
                )}

                {/* Live Log (every 5-min auto-saved interval on Live Desk) */}
                <SavedChainLogTable
                  title="Live Log"
                  snapshots={[...snapshots].sort((a, b) => b.capturedAtMs - a.capturedAtMs)}
                  basis={basis}
                  loading={loadingSnapshots}
                  maxHeightClass="max-h-96"
                  only5mLog
                  hideHeaderNote
                  showOpenSheetButton={false}
                  onSelectSnapshot={() => setActiveTab('history')}
                />

                {/* COA 1.0 Rules Matrix (hidden from UI while keeping code intact) */}
                {SHOW_COA_10_RULES && (
                  <CoaMatrix
                    activeScenarioNumber={coaAlignmentResult?.officialScenario.number ?? analysis.scenario.number}
                    selectedScenario={inspectedRuleNum}
                    onSelectScenario={(n) => setInspectedRuleNum(n === inspectedRuleNum ? undefined : n)}
                    compact
                  />
                )}
              </div>
            )}
          </>
        )}

        {/* TAB: DIRECT LIVE & PREVIOUS OPTION CHAIN VIEW */}
        {activeTab === 'option-chain' && (
          <>
            {!analysis ? (
              <div className="bg-[#111722] border border-slate-800 rounded-lg p-12 text-center text-sm text-slate-400">
                Loading {INDEX_CONFIG[symbol].label} Live Option Chain...
              </div>
            ) : (
              <LiveAndPreviousOptionChain
                analysis={analysis}
                expiryDate={chain?.expiryDate || ''}
                basis={basis}
                historyCandidates={mergedHistoryCandidates}
                savedSheetSnapshots={snapshots}
                anchor924={effectiveAnchor924}
                use924Anchor={use924Anchor}
                manualEsrValue={manualEsrValue}
                onGoLiveDesk={() => {
                  setActiveTab('live');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            )}
          </>
        )}

        {/* TAB 1C: EOR / EOS UNIVERSAL ESR VALUE CALCULATOR */}
        {activeTab === 'eor-eos' && (
          <EorEos927View
            symbol={symbol}
            analysis={analysis}
            manualEsrValue={manualEsrValue}
            onSaveManualEsr={(val) => {
              lastUserEsrMutationAtRef.current = Date.now();
              setManualEsrValue(val);
              void pushServerEsrValue(val, accessToken);
              showToast(`ESR VALUE updated to ${val >= 0 ? '+' : ''}${val.toFixed(2)} across all strikes`);
            }}
            onResetManualEsr={() => {
              lastUserEsrMutationAtRef.current = Date.now();
              setManualEsrValue(null);
              void pushServerEsrValue(null, accessToken);
              showToast('ESR VALUE reset to auto-calculated ATM offset');
            }}
          />
        )}

        {/* TAB: COA RESULT (Read-Only 4-Layer COA 1.0 x COA 2.0 Alignment — NOT auto-executed) */}
        {activeTab === 'coa-result' && (
          <CoaResultView
            result={coaAlignmentResult}
            spotPrice={analysis?.spotPrice ?? chain?.spotPrice ?? 0}
            eosPrice={
              analysis
                ? (() => {
                    const off = analysis.offsetPts927 ?? analysis.anchor924?.offsetPts927 ?? null;
                    const step = INDEX_CONFIG[analysis.symbol].strikeStep;
                    return off !== null
                      ? Math.round((analysis.support.primaryStrike - step + off) * 100) / 100
                      : analysis.liveEosPrice;
                  })()
                : 0
            }
            eorPrice={
              analysis
                ? (() => {
                    const off = analysis.offsetPts927 ?? analysis.anchor924?.offsetPts927 ?? null;
                    return off !== null
                      ? Math.round((analysis.resistance.primaryStrike + off) * 100) / 100
                      : analysis.liveEorPrice;
                  })()
                : 0
            }
            touchOverride={coaTouchOverride}
            onChangeTouchOverride={setCoaTouchOverride}
          />
        )}

        {/* TAB 2: FINAL TRADE DESK (15-Min Scenario Rules on 9:27 AM IST EOS/EOR + Market Rukh + COA 1.0) */}
        {activeTab === 'final' && (
          <>
            {!finalTradeSetup ? (
              <div className="bg-[#111722] border border-slate-800 rounded-lg p-12 text-center text-sm text-slate-400">
                Loading {INDEX_CONFIG[symbol].label} Final Trade Desk levels...
              </div>
            ) : (
              <div className="space-y-5">
                <FinalTradeDeskView
                  setup={finalTradeSetup}
                  expiryDate={chain?.expiryDate || ''}
                  vix={indiaVix}
                  locking924={locking924}
                  onLock924Once={() => setConfirmDialog('lock_924')}
                  coaStatus={coaAlignmentResult?.status}
                  coaSummary={
                    coaAlignmentResult
                      ? {
                          anchorStrike: coaAlignmentResult.layer1.anchor.strike,
                          stateLabel: coaAlignmentResult.layer1.anchor.shortLabel,
                          bias: coaAlignmentResult.layer1.anchor.bias,
                          status: coaAlignmentResult.status,
                          windowsSummary: coaAlignmentResult.scenarioVerification?.windowsSummary,
                          newsShortTag: formatNewsShortTag(marketNews),
                          newsRiskHigh:
                            marketNews?.riskLevel === 'HIGH' || marketNews?.riskLevel === 'EXTREME',
                          briefReason: coaAlignmentResult.headline,
                        }
                      : null
                  }
                  onSetSpotLtpAlert={(tier, side) => {
                    const targetLtp = side === 'CE' ? tier.buyOptionLtp : tier.buyOptionLtp;
                    if (targetLtp > 0) {
                      setCustomLtpWatch({
                        symbol,
                        strike: tier.buyOptionStrike,
                        side,
                        condition: 'lte',
                        targetLtp,
                      });
                      showToast(
                        `LTP Alert set for ${tier.tier} (${symbol} ${tier.buyOptionStrike} ${side} <= ₹${targetLtp.toFixed(1)})`
                      );
                    }
                  }}
                />

                {analysis && (
                  <NiftyLiveChart
                    analysis={analysis}
                    coaResult={coaAlignmentResult}
                    spotChange={chain?.spotChange ?? 0}
                    locking924={locking924}
                    onLock924={() => setConfirmDialog('lock_924')}
                  />
                )}

                {marketRukhComparison && (
                  <MarketRukhPanel
                    lookback={lookbackMinutes}
                    onSelectLookback={setLookbackMinutes}
                    comparison={marketRukhComparison}
                    availablePointsCount={mergedHistoryCandidates.length}
                  />
                )}

                {SHOW_COA_10_RULES && analysis && (
                  <CoaMatrix
                    activeScenarioNumber={coaAlignmentResult?.officialScenario.number ?? analysis.scenario.number}
                    selectedScenario={inspectedRuleNum}
                    onSelectScenario={(n) => setInspectedRuleNum(n === inspectedRuleNum ? undefined : n)}
                    compact
                  />
                )}
              </div>
            )}
          </>
        )}

        {/* TAB 3: PAPER TRADING DESK */}
        {activeTab === 'paper' && (
          <PaperTradingView
            setup={finalTradeSetup}
            expiryDate={chain?.expiryDate || ''}
            book={paperBook}
            candidates={paperCandidates}
            onClosePosition={(positionId) => {
              const res = closePaperPositionManually(paperBook, positionId);
              lastUserPaperMutationAtRef.current = Date.now();
              setPaperBook(res.nextBook);
              void pushServerPaperBook(res.nextBook, accessToken);
              showToast(res.message);
            }}
          />
        )}

        {/* TAB 4: AI TRADE BRAIN — AUTONOMOUS ALL-DAY SUPERVISION & LIMIT ORDER RECOVERY */}
        {activeTab === 'ai-brain' && (
          <AiTradeBrainView
            setup={finalTradeSetup}
            book={paperBook}
            aiReviewing={aiReviewing}
            aiError={aiError}
            lastBrainRunIst={lastBrainRunIst}
            onRunAiReviewNow={() => void runAiBrainReview(true)}
            onForceRecoverOrder={(orderId) => {
              const ord = paperBook.pendingOrders.find((o) => o.id === orderId);
              if (!ord) return;
              const recovered = deleteAndReplaceLimitOrder(paperBook, orderId, {
                errorCode: 'MANUAL_OR_STALE_LIMIT',
                failureCause: `User/AI triggered instant cancel & replace for stuck LIMIT ₹${ord.limitPrice.toFixed(2)}.`,
                newLimitPrice: ord.liveOptionLtp,
                source: 'AUTO_WATCHDOG',
              });
              lastUserPaperMutationAtRef.current = Date.now();
              setPaperBook(recovered.nextBook);
              void pushServerPaperBook(recovered.nextBook, accessToken);
              showToast(recovered.message);
            }}
            onQueueLimitExit={(positionId) => {
              const res = closePaperPositionManually(paperBook, positionId);
              lastUserPaperMutationAtRef.current = Date.now();
              setPaperBook(res.nextBook);
              void pushServerPaperBook(res.nextBook, accessToken);
              showToast(res.message);
            }}
          />
        )}

        {/* TAB 3: COA 1.0 RULES & ORIGINAL PHOTO REFERENCE (hidden while keeping code intact) */}
        {activeTab === 'rules' && SHOW_COA_10_RULES && (
          <div className="space-y-5">
            <CoaMatrix
              activeScenarioNumber={analysis?.scenario.number ?? 1}
              selectedScenario={inspectedRuleNum ?? analysis?.scenario.number ?? 1}
              onSelectScenario={(n) => setInspectedRuleNum(n)}
              showOriginalPhoto
            />
          </div>
        )}

        {/* TAB: LIVE MARKET NEWS RESULT & TRADE GUARD */}
        {activeTab === 'news' && (
          <NewsResultView
            news={marketNews}
            loading={loadingNews}
            error={newsError}
            onRefresh={() => void fetchMarketNewsClient(true)}
          />
        )}

        {/* TAB 4: LIVE GOOGLE SHEETS OPTION CHAIN DATABASE */}
        {activeTab === 'history' && (
          <HistoryView
            snapshots={snapshots}
            sheetsStatus={sheetsStatus}
            loading={loadingSnapshots}
            basis={basis}
            onRefresh={() => void refreshGoogleSheetsData(true)}
            onSaveCurrentNow={() => setConfirmDialog('save_now')}
            onReconnectSheets={() => void handleGoogleSignIn(authUser?.email || serverSessionUser?.email)}
            onOpenCloudServer={() => setActiveTab('server')}
            onDeleteDateData={handleDeleteDateData}
          />
        )}

        {/* TAB 5: TRADE PLAN JOURNAL (GOOGLE SHEETS BACKED) */}
        {activeTab === 'journal' && (
          <TradeJournalView
            plans={tradePlans}
            loading={loadingPlans}
            spreadsheetUrl={sheetsStatus?.spreadsheetUrl ?? null}
            onUpdateStatus={handleUpdateTradeStatus}
            onDelete={handleDeleteTrade}
          />
        )}

        {/* TAB 6: DEDICATED CLOUD SERVER RUNNER & 24/7 APPS SCRIPT BRIDGE */}
        {activeTab === 'server' && (
          <CloudServerView
            telemetry={serverTelemetry}
            sheetsStatus={sheetsStatus}
            accessToken={accessToken}
            snapshotsCount={snapshots.length}
            onSyncApplied={(bundle) => {
              if (bundle.sheetsStatus) setSheetsStatus(bundle.sheetsStatus);
              if (bundle.telemetry) setServerTelemetry(bundle.telemetry);
              if (bundle.snapshots && bundle.snapshots.length > 0) {
                setSnapshots((prev) => mergeUniqueSnapshots(bundle.snapshots!, prev));
              }
              if (bundle.plans) setTradePlans(bundle.plans);
            }}
            onRefreshState={async () => {
              await hydrateFromRunningServer(accessToken, { syncPaperBook: true });
            }}
            onToast={showToast}
          />
        )}
      </main>
      </div>

      {/* Explicit Confirmation Modal for Google Sheets Mutating Actions */}
      <ConfirmActionModal
        open={confirmDialog === 'save_now'}
        title="Save Live Snapshot to Google Sheet?"
        description={`Write ${INDEX_CONFIG[symbol].label} summary log and full strike option chain to today's date tabs (${sheetsStatus?.activeDateTabLog || 'Today_Log_5m'} & ${sheetsStatus?.activeDateTabChain || 'Today_Chain_15m'}) inside "${sheetsStatus?.spreadsheetName || 'My AI TRADER — Live Option Chain & Logs'}"?`}
        confirmLabel="Save to Google Sheet"
        tone="emerald"
        busy={savingSheetsNow}
        onConfirm={() => handleSaveSnapshot(false)}
        onCancel={() => setConfirmDialog(null)}
      />

      <ConfirmActionModal
        open={confirmDialog === 'lock_924'}
        title="Lock & Save 9:25 Anchor to Google Sheet?"
        description={`Lock today's ${INDEX_CONFIG[symbol].label} 9:25 EOS/EOR anchor from the live option chain and calibrate all strike EOR/EOS values with its spot-strike offset?`}
        confirmLabel="Lock & Save Anchor"
        tone="amber"
        busy={locking924}
        onConfirm={handleLock924Anchor}
        onCancel={() => setConfirmDialog(null)}
      />

      <ConfirmActionModal
        open={confirmDialog === 'sign_out'}
        title="Sign Out & Disconnect Google Sheets?"
        description="This clears your active Google Workspace OAuth session from memory and pauses background auto-saves until you sign in again. Existing rows in your Google Sheet remain untouched."
        confirmLabel="Sign Out"
        tone="rose"
        onConfirm={handleConfirmSignOut}
        onCancel={() => setConfirmDialog(null)}
      />

      {/* Subtle Toast Feedback */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#161F30] border border-slate-700 text-slate-100 text-xs font-medium px-4 py-2.5 rounded-md shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
