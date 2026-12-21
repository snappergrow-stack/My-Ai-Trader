import { type IndexSymbol, type LtpAnalysisResult } from './ltpEngine';

export interface MarketAutoSaveWindowStatus {
  active: boolean;
  istTimeLabel: string;
  minutesOfDay: number;
}

// Strict IST auto-save window: 08:50 AM (530 min) to 03:45 PM (945 min)
export const AUTO_SAVE_START_MIN = 8 * 60 + 50; // 08:50 IST
export const AUTO_SAVE_END_MIN = 15 * 60 + 45; // 15:45 IST
export const AUTO_SAVE_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes (Log)
export const AUTO_CHAIN_SAVE_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes (Full Option Chain)

export function getAutoSaveWindowStatusIst(now: Date = new Date()): MarketAutoSaveWindowStatus {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const isWeekday = weekday !== 'Sat' && weekday !== 'Sun';
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const second = parts.find((p) => p.type === 'second')?.value ?? '00';
  const minutesOfDay = hour * 60 + minute;

  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');

  return {
    active: isWeekday && minutesOfDay >= AUTO_SAVE_START_MIN && minutesOfDay <= AUTO_SAVE_END_MIN,
    istTimeLabel: `${hh}:${mm}:${second} IST`,
    minutesOfDay,
  };
}

export interface CustomLtpWatch {
  symbol: IndexSymbol;
  strike: number;
  side: 'CE' | 'PE';
  targetLtp: number;
  condition: 'lte' | 'gte'; // <= for buying dip / >= for breakout or selling spike
}

export interface TradeAlertEvent {
  id: string;
  dedupeKey: string;
  kind: 'BUY' | 'SELL' | 'CUSTOM_LTP';
  symbol: IndexSymbol;
  strike: number;
  side: 'CE' | 'PE';
  headline: string;
  detail: string;
  optionLtp: number;
  spotPrice: number;
  triggerLabel: string;
  triggeredAt: string;
  isTest?: boolean;
}

function formatIstShortTime(): string {
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date()) + ' IST'
  );
}

/**
 * Evaluates live LTP Calculator setups & optional custom LTP watch
 * to decide if the entry price has arrived ("LTP price aa gaya, ab trade lo").
 */
export function evaluateTradeAlerts(
  analysis: LtpAnalysisResult,
  customWatch: CustomLtpWatch | null
): TradeAlertEvent[] {
  const alerts: TradeAlertEvent[] = [];
  const timeStr = formatIstShortTime();

  // 1. Automatic Option Buying Entry Zone Triggers (Spot reached EOS / EOR / EOD)
  for (const rec of analysis.recommendations) {
    if (rec.proximity === 'AT_ZONE') {
      const entrySpot = rec.eodSpot ?? rec.entrySpot;
      alerts.push({
        id: `buy_${analysis.symbol}_${rec.recommendedStrike}_${rec.side}_${Date.now()}`,
        dedupeKey: `BUY:${analysis.symbol}:${rec.recommendedStrike}:${rec.side}:${rec.entryZoneLabel}`,
        kind: 'BUY',
        symbol: analysis.symbol,
        strike: rec.recommendedStrike,
        side: rec.side,
        headline: `LTP Price Aa Gaya — Ab Buy ${analysis.symbol} ${rec.recommendedStrike} ${rec.side} Lo!`,
        detail: `Live LTP ₹${rec.optionLtp.toFixed(2)} · Spot ${analysis.spotPrice.toFixed(1)} reached ${rec.entryZoneLabel} (${entrySpot.toFixed(1)}) · Target ${rec.targetSpot.toFixed(1)} · SL ${rec.stopLossSpot.toFixed(1)}`,
        optionLtp: rec.optionLtp,
        spotPrice: analysis.spotPrice,
        triggerLabel: rec.entryZoneLabel,
        triggeredAt: timeStr,
      });
    }
  }

  // 2. Automatic Max-Points Option Selling Entry Zone Triggers
  for (const sell of analysis.sellRecommendations) {
    if (sell.proximity === 'AT_ZONE') {
      const entrySpot = sell.eodSpot ?? sell.entrySpot;
      alerts.push({
        id: `sell_${analysis.symbol}_${sell.sellStrike}_${sell.side}_${Date.now()}`,
        dedupeKey: `SELL:${analysis.symbol}:${sell.sellStrike}:${sell.side}:${sell.entryZoneLabel}`,
        kind: 'SELL',
        symbol: analysis.symbol,
        strike: sell.sellStrike,
        side: sell.side,
        headline: `LTP Price Aa Gaya — Ab Sell ${analysis.symbol} ${sell.sellStrike} ${sell.side} Lo!`,
        detail: `Sell @ LTP ₹${sell.sellPremiumLtp.toFixed(2)} -> Target ₹${sell.estimatedTargetLtp.toFixed(1)} (+${sell.estimatedCapturePts.toFixed(1)} pts / ₹${sell.estimatedProfitPerLot.toLocaleString('en-IN')}/lot) · Spot ${entrySpot.toFixed(1)}`,
        optionLtp: sell.sellPremiumLtp,
        spotPrice: analysis.spotPrice,
        triggerLabel: sell.entryZoneLabel,
        triggeredAt: timeStr,
      });
    }
  }

  // 3. Optional User-Defined Exact Option LTP Price Watch
  if (customWatch && customWatch.symbol === analysis.symbol && customWatch.targetLtp > 0) {
    const row = analysis.enrichedStrikes.find((s) => s.strike === customWatch.strike);
    if (row) {
      const liveLtp = customWatch.side === 'CE' ? row.ceLtp : row.peLtp;
      const hit =
        liveLtp > 0 &&
        (customWatch.condition === 'lte'
          ? liveLtp <= customWatch.targetLtp
          : liveLtp >= customWatch.targetLtp);

      if (hit) {
        const condText = customWatch.condition === 'lte' ? '<=' : '>=';
        alerts.push({
          id: `custom_${customWatch.symbol}_${customWatch.strike}_${customWatch.side}_${Date.now()}`,
          dedupeKey: `CUSTOM:${customWatch.symbol}:${customWatch.strike}:${customWatch.side}:${customWatch.condition}:${customWatch.targetLtp}`,
          kind: 'CUSTOM_LTP',
          symbol: customWatch.symbol,
          strike: customWatch.strike,
          side: customWatch.side,
          headline: `Target LTP Aa Gaya — ${customWatch.symbol} ${customWatch.strike} ${customWatch.side} @ ₹${liveLtp.toFixed(2)}!`,
          detail: `Live option LTP ₹${liveLtp.toFixed(2)} matched your alert (${condText} ₹${customWatch.targetLtp.toFixed(2)}) · Spot ${analysis.spotPrice.toFixed(1)}`,
          optionLtp: liveLtp,
          spotPrice: analysis.spotPrice,
          triggerLabel: `LTP ${condText} ₹${customWatch.targetLtp.toFixed(1)}`,
          triggeredAt: timeStr,
        });
      }
    }
  }

  return alerts;
}

/**
 * Plays a clear, pleasant 3-note ascending trade alert chime via Web Audio API.
 */
export function playTradeAlertSound(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const notes = [659.25, 880, 1174.66]; // E5 -> A5 -> D6
    const now = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);

      gain.gain.setValueAtTime(0.001, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.24);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore autoplay / AudioContext restrictions gracefully
  }
}

export function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function sendBrowserTradeNotification(alert: TradeAlertEvent): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(alert.headline, {
      body: alert.detail,
      tag: alert.dedupeKey,
    });
  } catch {
    // Ignore iframe Notification constructor blocks; in-app banner + sound still deliver alert
  }
}
