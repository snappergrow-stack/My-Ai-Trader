import type { IndexSymbol } from './ltpEngine';

export interface AiBrainOrderInput {
  orderId: string;
  symbol: IndexSymbol;
  optionContract: string; // e.g. "25800 PE"
  transactionType: 'SELL' | 'BUY_TO_CLOSE';
  orderType: 'LIMIT';
  lots: number;
  limitPrice: number;
  liveOptionLtp: number;
  targetOptionLtp: number;
  stopLossSpot: number;
  pendingAgeSec: number;
  retryCount: number;
  status: string;
  detectedFailureReason?: string;
}

export interface AiBrainPositionInput {
  positionId: string;
  symbol: IndexSymbol;
  optionContract: string;
  ruleLabel: string;
  lots: number;
  avgSellLtp: number;
  liveOptionLtp: number;
  targetOptionLtp: number;
  stopLossOptionLtp: number;
  spotAtEntry: number;
  liveSpot: number;
  targetSpot: number;
  stopLossSpot: number;
  trailingSlSpot: number | null;
  unrealizedPnl: number;
}

export interface AiBrainRequestPayload {
  symbol: IndexSymbol;
  expiryDate: string;
  istTime: string;
  scenarioNumber: number;
  scenarioBias: string;
  spotPrice: number;
  anchorSupportStrike: number;
  anchorSupportEos: number;
  anchorResistanceStrike: number;
  anchorResistanceEor: number;
  supportState: string;
  resistanceState: string;
  indiaVix: number | null;
  marketRukhDirection: string;
  pendingOrders: AiBrainOrderInput[];
  openPositions: AiBrainPositionInput[];
}

export interface AiOrderDecision {
  orderId: string;
  action: 'KEEP_LIMIT' | 'DELETE_AND_REPLACE_LIMIT' | 'CANCEL_INVALID';
  rootCause: string;
  suggestedLimitPrice: number;
  explanation: string;
}

export interface AiPositionDecision {
  positionId: string;
  action: 'HOLD' | 'TRAIL_SL' | 'BOOK_PROFIT_LIMIT' | 'EXIT_SL_LIMIT';
  newTrailingSlSpot: number;
  newTargetOptionLtp: number;
  explanation: string;
}

export interface AiBrainResponse {
  headline: string;
  intradayBias: string;
  nextWatchInstruction: string;
  orderDecisions: AiOrderDecision[];
  positionDecisions: AiPositionDecision[];
  reviewedAtIst: string;
  model: string;
}

export function roundToNseTick(price: number): number {
  if (!Number.isFinite(price) || price <= 0) return 0.05;
  return Math.max(0.05, Math.round(price * 20) / 20);
}
