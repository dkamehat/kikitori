import { describe, it, expect } from "vitest";
import {
  estimateTokens,
  estimateSessionCost,
  estimateSynthesisCost,
  DEFAULT_RATES,
} from "@/lib/engine/cost";

describe("estimateTokens", () => {
  it("空文字は0", () => {
    expect(estimateTokens("")).toBe(0);
  });
  it("日本語はおおむね文字数に比例する", () => {
    const t = estimateTokens("これはテストです");
    expect(t).toBeGreaterThanOrEqual(7);
    expect(t).toBeLessThanOrEqual(9);
  });
  it("英字は文字数より少なめに見積もる", () => {
    expect(estimateTokens("hello world foo")).toBeLessThan("hello world foo".length);
  });
});

describe("estimateSessionCost", () => {
  it("正のコストを返す", () => {
    const est = estimateSessionCost({
      systemPromptTokens: 1000,
      expectedTurns: 15,
      rate: DEFAULT_RATES.economy,
    });
    expect(est.usd).toBeGreaterThan(0);
    expect(est.jpy).toBeGreaterThan(0);
    expect(est.input_tokens).toBeGreaterThan(0);
  });
});

describe("estimateSynthesisCost", () => {
  it("map と reduce の合計を返す", () => {
    const est = estimateSynthesisCost({
      sessionCount: 50,
      avgSessionTokens: 1500,
      mapRate: DEFAULT_RATES.economy,
      reduceRate: DEFAULT_RATES.standard,
    });
    expect(est.total.usd).toBeCloseTo(est.map.usd + est.reduce.usd, 8);
    expect(est.total.jpy).toBeGreaterThan(0);
  });
});
