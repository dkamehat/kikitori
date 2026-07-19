// シンセシス実行のDB連携(セッション読み出し → runSynthesis → 保存)
import {
  getStudy,
  listSessionsByStudy,
  listTurns,
  createSynthesis,
} from "../db";
import { createProvider } from "../providers";
import { runSynthesis, type SessionInput } from "./synthesis";
import { compileGuide } from "./guide-compiler";
import { estimateTokens, estimateSynthesisCost, DEFAULT_RATES } from "./cost";
import type { PriceTier } from "../types";

/** 対象 Study のシンセシスを実行し、保存する。 */
export async function runStudySynthesis(studyId: string): Promise<
  { report: string; synthesisId: string } | { error: string }
> {
  const study = getStudy(studyId);
  if (!study) return { error: "調査が見つかりません。" };

  // 完了(または回答のある)セッションを対象にする
  const sessions = listSessionsByStudy(studyId);
  const inputs: SessionInput[] = [];
  for (const s of sessions) {
    const turns = listTurns(s.id);
    const hasAnswer = turns.some((t) => t.role === "participant" && t.content.trim().length > 0);
    if (!hasAnswer) continue;
    inputs.push({
      session_id: s.id,
      turns: turns.map((t) => ({
        turn_id: t.id,
        role: t.role as SessionInput["turns"][number]["role"],
        content: t.content,
      })),
    });
  }

  if (inputs.length === 0) {
    return { error: "分析対象となる回答済みセッションがありません。" };
  }

  const mc = study.model_config;
  const provider = createProvider(mc, mc.synthesis_map_model ?? "");

  const { maps, verify, report } = await runSynthesis({
    provider,
    sessions: inputs,
    mapModel: mc.synthesis_map_model ?? "",
    reduceModel: mc.synthesis_reduce_model ?? "",
    meta: {
      studyTitle: study.title,
      purpose: study.guide.purpose,
      sessionCount: inputs.length,
      model: mc.provider,
    },
  });

  const synthesisId = createSynthesis({
    study_id: studyId,
    themes_json: verify.reduce.themes,
    quotes_json: maps.flatMap((m) => m.key_points),
    report_md: report,
    model: mc.provider,
    token_cost: {},
  });

  return { report, synthesisId };
}

/** シンセシス実行前のコスト概算(トークン概算 × 単価表) */
export function estimateStudySynthesisCost(studyId: string):
  | { sessionCount: number; usd: number; jpy: number }
  | { error: string } {
  const study = getStudy(studyId);
  if (!study) return { error: "調査が見つかりません。" };

  const sessions = listSessionsByStudy(studyId);
  let totalTokens = 0;
  let count = 0;
  for (const s of sessions) {
    const turns = listTurns(s.id);
    const hasAnswer = turns.some((t) => t.role === "participant" && t.content.trim().length > 0);
    if (!hasAnswer) continue;
    count++;
    totalTokens += turns.reduce((a, t) => a + estimateTokens(t.content), 0);
  }
  if (count === 0) return { sessionCount: 0, usd: 0, jpy: 0 };

  const tier: PriceTier = study.model_config.price_tier ?? "standard";
  const avg = Math.ceil(totalTokens / count);
  const est = estimateSynthesisCost({
    sessionCount: count,
    avgSessionTokens: avg,
    mapRate: DEFAULT_RATES.economy,
    reduceRate: DEFAULT_RATES[tier],
  });
  return { sessionCount: count, usd: est.total.usd, jpy: est.total.jpy };
}
