// 参加者: 1発話を送信 → モデレーター応答を受け取る
import { NextRequest } from "next/server";
import { ensureBooted, ok, badRequest } from "@/lib/api";
import { processParticipantTurn } from "@/lib/engine/session-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  ensureBooted();
  const body = await req.json().catch(() => ({}));
  const token = typeof body.token === "string" ? body.token : "";
  if (!token) return badRequest("token が必要です。");

  const result = await processParticipantTurn({
    token,
    content: typeof body.content === "string" ? body.content : undefined,
    consent: body.consent === true,
    skip: body.skip === true,
  });

  if ("error" in result) return badRequest(result.error);
  return ok(result);
}
