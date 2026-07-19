// Study に紐づくセッション一覧(状態・所要時間・トランスクリプト)。管理者のみ。
import { NextRequest } from "next/server";
import { ensureBooted, ok, notFound, requireAdmin } from "@/lib/api";
import { getStudy, listSessionsByStudy, listTurns } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  ensureBooted();
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await ctx.params;
  const study = getStudy(id);
  if (!study) return notFound("調査が見つかりません。");

  const sessions = listSessionsByStudy(id).map((s) => {
    const turns = listTurns(s.id);
    const answered = turns.some((t) => t.role === "participant" && t.content.trim().length > 0);
    return {
      id: s.id,
      status: s.status,
      phase: s.state.phase,
      question_index: s.state.questionIndex,
      total_questions: study.guide.questions.length,
      started_at: s.started_at,
      updated_at: s.updated_at,
      duration_ms: Math.max(0, s.updated_at - s.started_at),
      has_answer: answered,
      turns: turns.map((t) => ({
        id: t.id,
        role: t.role,
        content: t.content,
        question_key: t.question_key,
        meta: t.meta,
        ts: t.ts,
      })),
    };
  });

  return ok({ sessions });
}
