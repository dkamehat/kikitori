// コスト概算(ENGINE.md §6)
// 実行前にトークン概算 × 単価表でコストを見積もる(BYOキーの不安対策)。
// 具体的なモデル名には依存せず、単価ティアで区分する。
import type { PriceTier } from "../types";

/** 100万トークンあたりの単価(USD)。ティアごとの概算値。 */
export interface TokenRate {
  /** 入力 100万トークンあたり USD */
  input_per_mtok: number;
  /** 出力 100万トークンあたり USD */
  output_per_mtok: number;
}

/**
 * 既定の単価表(概算・目安)。
 * 実際の単価はプロバイダ・モデルにより変動するため、あくまで見積り用。
 */
export const DEFAULT_RATES: Record<PriceTier, TokenRate> = {
  economy: { input_per_mtok: 0.8, output_per_mtok: 4.0 },
  standard: { input_per_mtok: 3.0, output_per_mtok: 15.0 },
  premium: { input_per_mtok: 15.0, output_per_mtok: 75.0 },
};

/** 為替の概算(USD→JPY)。見積り表示用。 */
export const DEFAULT_USD_JPY = 155;

/**
 * テキストのトークン数を概算する。
 * 日本語は1文字≒1トークンに近く、英字は約4文字で1トークン。
 * 混在テキストを安全側(やや多め)に見積もる簡易ヒューリスティック。
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  let cjk = 0;
  let other = 0;
  for (const ch of text) {
    // CJK統合漢字・かな・記号のおおまかな範囲
    if (/[　-ヿ㐀-䶿一-鿿＀-￯]/.test(ch)) {
      cjk++;
    } else {
      other++;
    }
  }
  return Math.ceil(cjk + other / 4);
}

/** 1回のLLM呼び出しコスト概算(USD) */
export function estimateCallCostUsd(
  inputTokens: number,
  outputTokens: number,
  rate: TokenRate,
): number {
  return (
    (inputTokens / 1_000_000) * rate.input_per_mtok +
    (outputTokens / 1_000_000) * rate.output_per_mtok
  );
}

/** コスト見積の内訳 */
export interface CostEstimate {
  input_tokens: number;
  output_tokens: number;
  usd: number;
  jpy: number;
}

function toEstimate(
  inputTokens: number,
  outputTokens: number,
  rate: TokenRate,
  usdJpy = DEFAULT_USD_JPY,
): CostEstimate {
  const usd = estimateCallCostUsd(inputTokens, outputTokens, rate);
  return {
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    usd,
    jpy: usd * usdJpy,
  };
}

/**
 * 1セッションの対話コストを概算する。
 * システムプロンプト長 + 想定ターン数 × 平均入出力トークンで見積もる。
 */
export function estimateSessionCost(params: {
  systemPromptTokens: number;
  expectedTurns: number;
  avgParticipantTokens?: number;
  avgModeratorTokens?: number;
  rate: TokenRate;
  usdJpy?: number;
}): CostEstimate {
  const {
    systemPromptTokens,
    expectedTurns,
    avgParticipantTokens = 60,
    avgModeratorTokens = 60,
    rate,
    usdJpy = DEFAULT_USD_JPY,
  } = params;
  // 各ターンで system + 直近履歴を送るため、履歴分を近似加算する
  let inputTokens = 0;
  let outputTokens = 0;
  for (let t = 0; t < expectedTurns; t++) {
    const historyTokens = Math.min(t, 12) * (avgParticipantTokens + avgModeratorTokens);
    inputTokens += systemPromptTokens + historyTokens + avgParticipantTokens;
    outputTokens += avgModeratorTokens;
  }
  return toEstimate(inputTokens, outputTokens, rate, usdJpy);
}

/**
 * シンセシス(map-reduce)のコストを概算する。
 * map はセッションごと、reduce は1回。
 */
export function estimateSynthesisCost(params: {
  sessionCount: number;
  avgSessionTokens: number;
  mapRate: TokenRate;
  reduceRate: TokenRate;
  usdJpy?: number;
}): { map: CostEstimate; reduce: CostEstimate; total: CostEstimate } {
  const { sessionCount, avgSessionTokens, mapRate, reduceRate, usdJpy = DEFAULT_USD_JPY } = params;

  // map: 各セッションの全文を入力、要約を出力
  const mapInput = sessionCount * avgSessionTokens;
  const mapOutput = sessionCount * 300;
  const map = toEstimate(mapInput, mapOutput, mapRate, usdJpy);

  // reduce: 全 map 要約を入力、横断テーマを出力
  const reduceInput = sessionCount * 300;
  const reduceOutput = 800;
  const reduce = toEstimate(reduceInput, reduceOutput, reduceRate, usdJpy);

  const total: CostEstimate = {
    input_tokens: map.input_tokens + reduce.input_tokens,
    output_tokens: map.output_tokens + reduce.output_tokens,
    usd: map.usd + reduce.usd,
    jpy: map.jpy + reduce.jpy,
  };
  return { map, reduce, total };
}
