import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  ExternalLink,
  Link2,
  Link2Off,
  RefreshCw,
  Server,
  ShieldCheck,
} from 'lucide-react';
import {
  type BridgeConfigResponse,
  connectBridgeUrl,
  disconnectBridge,
  fetchBridgeConfig,
  type GoogleSheetsStatus,
  type SavedSnapshotDoc,
  type SavedTradePlanDoc,
  type ServerRunnerTelemetry,
  syncBridgeNow,
} from '../lib/googleSheetsClient';

interface CloudServerViewProps {
  telemetry: ServerRunnerTelemetry | null;
  sheetsStatus: GoogleSheetsStatus | null;
  accessToken: string | null;
  snapshotsCount: number;
  onSyncApplied: (bundle: {
    sheetsStatus?: GoogleSheetsStatus | null;
    telemetry?: ServerRunnerTelemetry | null;
    snapshots?: SavedSnapshotDoc[];
    plans?: SavedTradePlanDoc[];
  }) => void;
  onRefreshState: () => Promise<void>;
  onToast: (msg: string) => void;
}

function formatUptime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}h ${m}m ${rem}s`;
  if (m > 0) return `${m}m ${rem}s`;
  return `${rem}s`;
}

export const CloudServerView: React.FC<CloudServerViewProps> = ({
  telemetry,
  sheetsStatus,
  accessToken,
  snapshotsCount,
  onSyncApplied,
  onRefreshState,
  onToast,
}) => {
  const [bridgeCfg, setBridgeCfg] = useState<BridgeConfigResponse | null>(null);
  const [loadingCfg, setLoadingCfg] = useState(false);
  const [bridgeInput, setBridgeInput] = useState('');
  const [secretInput, setSecretInput] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [showCodePreview, setShowCodePreview] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadConfig = useCallback(async () => {
    setLoadingCfg(true);
    try {
      const cfg = await fetchBridgeConfig(accessToken);
      setBridgeCfg(cfg);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Cloud Server config.');
    } finally {
      setLoadingCfg(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const handleConnectBridge = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = bridgeInput.trim();
    if (!trimmed) {
      setErrorMsg('Please paste your Google Apps Script Web App URL first.');
      return;
    }
    setConnecting(true);
    setErrorMsg(null);
    try {
      const result = await connectBridgeUrl(trimmed, accessToken, secretInput.trim() || null);
      onSyncApplied({
        sheetsStatus: result.sheetsStatus,
        snapshots: result.snapshots,
        plans: result.plans,
      });
      setBridgeInput('');
      setSecretInput('');
      await loadConfig();
      await onRefreshState();
      onToast('24/7 Google Apps Script Bridge connected! Auto-save runs even when phone is off.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed connecting Apps Script Bridge.';
      setErrorMsg(msg);
      onToast(msg);
    } finally {
      setConnecting(false);
    }
  };

  const handleSyncNow = async () => {
    setSyncingNow(true);
    setErrorMsg(null);
    try {
      const res = await syncBridgeNow(accessToken);
      onSyncApplied({
        sheetsStatus: res.sheetsStatus,
        telemetry: res.telemetry,
        snapshots: res.snapshots,
        plans: res.plans,
      });
      await onRefreshState();
      await loadConfig();
      onToast(
        res.flushed > 0
          ? `Synced ${res.flushed} queued captures with Google Sheet!`
          : 'Server & Google Sheet synchronized.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync failed.';
      setErrorMsg(msg);
      onToast(msg);
    } finally {
      setSyncingNow(false);
    }
  };

  const handleDisconnectBridge = async () => {
    setDisconnecting(true);
    try {
      const nextStatus = await disconnectBridge(accessToken);
      onSyncApplied({ sheetsStatus: nextStatus });
      await loadConfig();
      onToast('Apps Script Bridge disconnected.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed disconnecting bridge.');
    } finally {
      setDisconnecting(false);
    }
  };

  const handleCopyCode = async () => {
    if (!bridgeCfg?.appsScriptCode) return;
    try {
      await navigator.clipboard.writeText(bridgeCfg.appsScriptCode);
      setCopiedCode(true);
      onToast('Code.gs copied! Paste it in Google Apps Script.');
      window.setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      setShowCodePreview(true);
      onToast('Copy failed — expand Code.gs below and copy manually.');
    }
  };

  const handleCopySecret = async () => {
    if (!bridgeCfg?.bridgeSecret) return;
    try {
      await navigator.clipboard.writeText(bridgeCfg.bridgeSecret);
      setCopiedSecret(true);
      onToast('BRIDGE_SECRET copied!');
      window.setTimeout(() => setCopiedSecret(false), 2000);
    } catch {
      onToast('Copy failed — copy secret from Code.gs preview.');
    }
  };

  const syncMode = telemetry?.autoSyncMode ?? sheetsStatus?.autoSyncMode ?? 'LOCAL_QUEUE_ONLY';
  const bridgeConnected = Boolean(
    telemetry?.bridgeConnected ?? sheetsStatus?.bridgeConnected ?? bridgeCfg?.bridgeConnected
  );
  const spreadsheetUrl = sheetsStatus?.spreadsheetUrl ?? bridgeCfg?.spreadsheetUrl ?? null;

  return (
    <div className="space-y-5">
      {/* Section 1: Autonomous Server Runner Telemetry */}
      <section className="bg-[#111722] border border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <Server className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-base font-bold text-white">
                Dedicated Cloud Server Runner (Always-Sync Mirror)
              </h2>
              <p className="text-xs text-slate-400 max-w-2xl">
                This server continuously fetches live NSE NIFTY 50 option chain ticks, runs Paper Trading LIMIT orders, locks the 9:25 AM IST anchor, and auto-saves 5m logs &amp; 10m option chains to your Google Sheet (08:50–15:45 IST). When you reopen the app on your phone, your screen instantly mirrors this running server with zero manual login or sheet re-sync.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSyncNow()}
              disabled={syncingNow}
              className="px-3.5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingNow ? 'animate-spin' : ''}`} />
              {syncingNow ? 'Syncing...' : 'Sync Server ↔ Sheet Now'}
            </button>

            {spreadsheetUrl && (
              <a
                href={spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 text-xs font-semibold bg-[#0B0F17] hover:bg-slate-800 text-emerald-300 border border-slate-700 rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Google Sheet
              </a>
            )}
          </div>
        </div>

        {/* Clean 4-column flat divider grid (zero card sandwich) */}
        <div className="bg-[#0B0F17] border border-slate-800 rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-800/80">
          <div className="p-3.5">
            <div className="text-[11px] text-slate-400">Server Status &amp; Uptime</div>
            <div className="mt-1 text-sm font-bold text-emerald-400 font-mono tabular-nums">
              RUNNING · {telemetry ? formatUptime(telemetry.uptimeSec) : '—'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
              Started: {telemetry?.serverStartedAtIst ?? '—'}
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-[11px] text-slate-400">Last Live NSE Fetch</div>
            <div className="mt-1 text-sm font-bold text-white font-mono tabular-nums">
              {telemetry?.lastSpotPrice ? `NIFTY ${telemetry.lastSpotPrice.toFixed(2)}` : 'Waiting...'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
              {telemetry?.lastNseFetchIst ?? '—'} · {telemetry?.totalBackgroundFetches ?? 0} cycles
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-[11px] text-slate-400">Next Auto-Capture (IST)</div>
            <div className="mt-1 text-sm font-bold text-sky-300 font-mono tabular-nums">
              5m: {telemetry?.nextScheduled5mIst ?? '—'} · 10m: {telemetry?.nextScheduled15mIst ?? '—'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
              {telemetry?.windowActive ? 'Window ACTIVE (08:50–15:45)' : 'Armed for 08:50–15:45 IST'}
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-[11px] text-slate-400">Google Sheet Sync Mode</div>
            <div
              className={`mt-1 text-sm font-bold font-mono ${
                syncMode === 'APPS_SCRIPT_24X7'
                  ? 'text-emerald-400'
                  : syncMode === 'OAUTH_SESSION'
                    ? 'text-sky-300'
                    : 'text-amber-300'
              }`}
            >
              {syncMode === 'APPS_SCRIPT_24X7'
                ? '24/7 Bridge (No Expiry)'
                : syncMode === 'OAUTH_SESSION'
                  ? 'OAuth (~60m Session)'
                  : 'Local Queue Buffer'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
              {snapshotsCount} saved · {sheetsStatus?.pendingBufferCount ?? 0} queued
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: 24/7 Zero-Expiry Google Apps Script Cloud Bridge */}
      <section className="bg-[#111722] border border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Cloud className={`w-5 h-5 ${bridgeConnected ? 'text-emerald-400' : 'text-amber-400'}`} />
            <div>
              <h3 className="text-sm font-bold text-white">
                24/7 Phone-Off Auto-Save Setup (Google Apps Script Bridge + Cloud Wake-Up)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Normal Google OAuth login expires every ~60 mins. Adding this private 1-time script inside your Google Sheet gives your server permanent zero-expiry write access AND pings your Published server every minute strictly Mon–Fri, 08:00 AM – 04:00 PM IST (Sat/Sun skipped) so it never wastes tokens when the market is closed!
              </p>
            </div>
          </div>

          <span
            className={`px-2.5 py-1 rounded text-xs font-mono font-semibold border ${
              bridgeConnected
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
            }`}
          >
            {bridgeConnected ? 'BRIDGE CONNECTED' : 'NOT CONNECTED'}
          </span>
        </div>

        {errorMsg && (
          <div className="bg-rose-950/35 border border-rose-800/70 rounded-md px-3.5 py-2.5 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {bridgeConnected ? (
          <div className="bg-[#0B0F17] border border-emerald-500/30 rounded-md p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 text-xs">
              <div className="font-mono text-emerald-300 flex items-center gap-2">
                <Link2 className="w-4 h-4 shrink-0" />
                <span>{telemetry?.bridgeUrlMasked || bridgeCfg?.bridgeUrlMasked || 'Connected'}</span>
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                Writes completed: {telemetry?.bridgeWritesCount ?? bridgeCfg?.bridgeWritesCount ?? 0}
                {(telemetry?.bridgeLastSyncIst || bridgeCfg?.bridgeLastSyncIst) &&
                  ` · Last sync: ${telemetry?.bridgeLastSyncIst || bridgeCfg?.bridgeLastSyncIst}`}
              </div>
              {(telemetry?.bridgeLastError || bridgeCfg?.bridgeLastError) && (
                <div className="text-[11px] text-rose-300">
                  Last bridge warning: {telemetry?.bridgeLastError || bridgeCfg?.bridgeLastError}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleDisconnectBridge()}
              disabled={disconnecting}
              className="px-3 py-1.5 text-xs font-medium bg-rose-950/40 hover:bg-rose-900/50 text-rose-200 border border-rose-700/50 rounded-md inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Link2Off className="w-3.5 h-3.5" />
              {disconnecting ? 'Disconnecting...' : 'Disconnect Bridge'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleConnectBridge} className="space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={bridgeInput}
                onChange={(e) => setBridgeInput(e.target.value)}
                placeholder="Paste Google Apps Script Web App URL (https://script.google.com/macros/s/.../exec)"
                className="flex-1 bg-[#0B0F17] border border-slate-700 rounded-md px-3 py-2 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                disabled={connecting}
                className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-md inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
                {connecting ? 'Verifying Bridge...' : 'Connect 24/7 Bridge'}
              </button>
            </div>
          </form>
        )}

        {/* 1-Time Setup Guide + Single Copy Code.gs */}
        <div className="bg-[#0B0F17] border border-slate-800 rounded-md p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              1-Time Setup (Only 1 File: Code.gs)
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCodePreview((s) => !s)}
                className="px-2.5 py-1 text-[11px] font-medium bg-[#111722] hover:bg-slate-800 text-slate-300 border border-slate-700 rounded cursor-pointer"
              >
                {showCodePreview ? 'Hide Code.gs' : 'View Code.gs'}
              </button>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                disabled={loadingCfg || !bridgeCfg?.appsScriptCode}
                className="px-3 py-1 text-[11px] font-semibold bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40 rounded inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCode ? 'Copied Code.gs' : 'Copy Code.gs'}
              </button>
            </div>
          </div>

          <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-300 leading-relaxed">
            <li>
              Open your Google Sheet{' '}
              <span className="font-mono text-emerald-300">
                My AI TRADER — Live Option Chain &amp; Logs
              </span>{' '}
              → <strong className="text-white">Extensions → Apps Script</strong>.
            </li>
            <li>
              Click <strong className="text-emerald-300">Copy Code.gs</strong> above, replace everything in <span className="font-mono text-slate-200">Code.gs</span>, rename project title, and press <strong className="text-white">Save</strong>.
            </li>
            <li>
              Select <span className="font-mono text-amber-300">setupAutoMarketTrigger</span> in the dropdown and click <strong className="text-white">Run</strong> once.
            </li>
            <li>
              Click <strong className="text-white">Deploy → New deployment → Web app</strong> (<span className="font-mono">Execute as: Me</span>, <span className="font-mono">Who has access: Anyone</span>), copy the Web App URL, and paste it above.
            </li>
          </ol>

          {showCodePreview && bridgeCfg?.appsScriptCode && (
            <pre className="mt-3 p-3 rounded bg-[#06090F] border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-72">
              {bridgeCfg.appsScriptCode}
            </pre>
          )}
        </div>
      </section>
    </div>
  );
};
