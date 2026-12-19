export interface ChartOhlcCandle {
  timeMs: number;
  timeIst: string;
  dateIst: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface BollingerPoint {
  upper: number | null;
  middle: number | null;
  lower: number | null;
}

export interface SupertrendPoint {
  value: number | null;
  direction: 1 | -1;
}

export interface MacdPoint {
  macd: number | null;
  signal: number | null;
  histogram: number | null;
}

export interface DailyPivotLevels {
  prevDate: string;
  pp: number;
  r1: number;
  r2: number;
  s1: number;
  s2: number;
  bc: number;
  tc: number;
}

export function computeHeikinAshi(candles: ChartOhlcCandle[]): ChartOhlcCandle[] {
  if (candles.length === 0) return [];
  const result: ChartOhlcCandle[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const haClose = (c.open + c.high + c.low + c.close) / 4;
    const prev = result[i - 1];
    const haOpen = prev ? (prev.open + prev.close) / 2 : (c.open + c.close) / 2;
    const haHigh = Math.max(c.high, haOpen, haClose);
    const haLow = Math.min(c.low, haOpen, haClose);
    result.push({
      ...c,
      open: Math.round(haOpen * 100) / 100,
      high: Math.round(haHigh * 100) / 100,
      low: Math.round(haLow * 100) / 100,
      close: Math.round(haClose * 100) / 100,
    });
  }
  return result;
}

export function computeSma(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) {
      out[i] = sum / period;
    }
  }
  return out;
}

export function computeEma(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += values[i];
  }
  let ema = sum / period;
  out[period - 1] = ema;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

export function computeBollingerBands(
  candles: ChartOhlcCandle[],
  period = 20,
  mult = 2
): BollingerPoint[] {
  const closes = candles.map((c) => c.close);
  const middle = computeSma(closes, period);
  return candles.map((_, idx) => {
    const mid = middle[idx];
    if (mid === null || idx < period - 1) {
      return { upper: null, middle: null, lower: null };
    }
    let sqSum = 0;
    for (let j = idx - period + 1; j <= idx; j++) {
      const diff = closes[j] - mid;
      sqSum += diff * diff;
    }
    const std = Math.sqrt(sqSum / period);
    return {
      upper: mid + mult * std,
      middle: mid,
      lower: mid - mult * std,
    };
  });
}

export function computeSessionTwap(candles: ChartOhlcCandle[]): Array<number | null> {
  const out: Array<number | null> = [];
  let curDate = '';
  let sum = 0;
  let count = 0;
  for (const c of candles) {
    if (c.dateIst !== curDate) {
      curDate = c.dateIst;
      sum = 0;
      count = 0;
    }
    const typical = (c.high + c.low + c.close) / 3;
    sum += typical;
    count += 1;
    out.push(sum / count);
  }
  return out;
}

export function computeAtr(candles: ChartOhlcCandle[], period = 14): Array<number | null> {
  const out: Array<number | null> = new Array(candles.length).fill(null);
  if (candles.length < period + 1) return out;

  const tr: number[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (i === 0) {
      tr.push(c.high - c.low);
    } else {
      const prevClose = candles[i - 1].close;
      tr.push(
        Math.max(
          c.high - c.low,
          Math.abs(c.high - prevClose),
          Math.abs(c.low - prevClose)
        )
      );
    }
  }

  let sum = 0;
  for (let i = 1; i <= period; i++) {
    sum += tr[i];
  }
  let atr = sum / period;
  out[period] = atr;
  for (let i = period + 1; i < candles.length; i++) {
    atr = (atr * (period - 1) + tr[i]) / period;
    out[i] = atr;
  }
  return out;
}

export function computeSupertrend(
  candles: ChartOhlcCandle[],
  period = 10,
  multiplier = 3
): SupertrendPoint[] {
  const atr = computeAtr(candles, period);
  const out: SupertrendPoint[] = candles.map(() => ({ value: null, direction: 1 }));
  if (candles.length <= period) return out;

  let finalUpper = 0;
  let finalLower = 0;
  let dir: 1 | -1 = 1;

  for (let i = period; i < candles.length; i++) {
    const a = atr[i];
    if (a === null) continue;
    const c = candles[i];
    const hl2 = (c.high + c.low) / 2;
    const basicUpper = hl2 + multiplier * a;
    const basicLower = hl2 - multiplier * a;

    if (i === period) {
      finalUpper = basicUpper;
      finalLower = basicLower;
      dir = c.close >= hl2 ? 1 : -1;
    } else {
      const prevClose = candles[i - 1].close;
      finalUpper =
        basicUpper < finalUpper || prevClose > finalUpper ? basicUpper : finalUpper;
      finalLower =
        basicLower > finalLower || prevClose < finalLower ? basicLower : finalLower;

      if (dir === 1 && c.close < finalLower) {
        dir = -1;
      } else if (dir === -1 && c.close > finalUpper) {
        dir = 1;
      }
    }

    out[i] = {
      value: dir === 1 ? finalLower : finalUpper,
      direction: dir,
    };
  }
  return out;
}

export function computeRsi(closes: number[], period = 14): Array<number | null> {
  const out: Array<number | null> = new Array(closes.length).fill(null);
  if (closes.length <= period) return out;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum += Math.abs(diff);
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff >= 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export function computeMacd(
  closes: number[],
  fast = 12,
  slow = 26,
  signalPeriod = 9
): MacdPoint[] {
  const emaFast = computeEma(closes, fast);
  const emaSlow = computeEma(closes, slow);

  const macdRaw: Array<number | null> = closes.map((_, i) => {
    const f = emaFast[i];
    const s = emaSlow[i];
    return f !== null && s !== null ? f - s : null;
  });

  const validStart = macdRaw.findIndex((v) => v !== null);
  const out: MacdPoint[] = closes.map(() => ({ macd: null, signal: null, histogram: null }));
  if (validStart < 0) return out;

  const validMacdVals: number[] = [];
  for (let i = validStart; i < macdRaw.length; i++) {
    validMacdVals.push(macdRaw[i] ?? 0);
  }
  const sigVals = computeEma(validMacdVals, signalPeriod);

  for (let i = validStart; i < closes.length; i++) {
    const m = macdRaw[i];
    const s = sigVals[i - validStart];
    out[i] = {
      macd: m,
      signal: s,
      histogram: m !== null && s !== null ? m - s : null,
    };
  }
  return out;
}

export function computeDailyPivots(candles: ChartOhlcCandle[], currentDateIst: string): DailyPivotLevels | null {
  const byDate = new Map<string, { high: number; low: number; close: number }>();
  for (const c of candles) {
    if (!c.dateIst || c.dateIst >= currentDateIst) continue;
    const prev = byDate.get(c.dateIst);
    if (!prev) {
      byDate.set(c.dateIst, { high: c.high, low: c.low, close: c.close });
    } else {
      prev.high = Math.max(prev.high, c.high);
      prev.low = Math.min(prev.low, c.low);
      prev.close = c.close;
    }
  }
  const dates = Array.from(byDate.keys()).sort();
  if (dates.length === 0) return null;
  const prevDate = dates[dates.length - 1];
  const { high, low, close } = byDate.get(prevDate)!;
  const pp = (high + low + close) / 3;
  const r1 = 2 * pp - low;
  const s1 = 2 * pp - high;
  const r2 = pp + (high - low);
  const s2 = pp - (high - low);
  const rawBc = (high + low) / 2;
  const rawTc = pp - rawBc + pp;
  return {
    prevDate,
    pp,
    r1,
    r2,
    s1,
    s2,
    bc: Math.min(rawBc, rawTc),
    tc: Math.max(rawBc, rawTc),
  };
}
