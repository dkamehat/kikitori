// 参加者: セッション状態の取得(中断再開用)
import { NextRequest } from "next/server";
import { ensureBooted, ok, badRequest, notFound } from "@/lib/api";
import { getSessionByToken, getStudy, listTurns } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  ensureBooted();
  const token = new URL(req.url).searchParams.get("token") ?? "";
  if (!token) return badRequest("token が必要です。");
  const session = getSessionByToken(token);
  if (!session) return notFound("セッションが見つかりません。");
  const study = getStudy(session.study_id);

  // 参加者に見せてよい範囲(system 行は除外)の履歴を返す
  const turns = listTurns(session.id)
    .filter((t) => t.role === "moderator" || t.role === "participant")
    .map((t) => ({ role: t.role, content: t.content }));

  return ok({
    token,
    phase: session.state.phase,
    status: session.status,
    study_title: study?.title ?? "",
    turns,
  });
}
