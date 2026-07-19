// 参加者: セッション開始(studyId から participant_token を発行)
import { NextRequest } from "next/server";
import { ensureBooted, ok, badRequest, notFound } from "@/lib/api";
import { startSession } from "@/lib/engine/session-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  ensureBooted();
  const body = await req.json().catch(() => ({}));
  const studyId = typeof body.studyId === "string" ? body.studyId : "";
  if (!studyId) return badRequest("studyId が必要です。");
  const started = startSession(studyId);
  if (!started) return notFound("調査が見つかりません。");
  return ok({ token: started.token, consent: started.consent, phase: "consent" });
}
