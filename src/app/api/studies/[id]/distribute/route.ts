// 配布リンク発行(participant_token を発行してセッションを1つ用意する)
import { NextRequest } from "next/server";
import { ensureBooted, ok, notFound, requireAdmin } from "@/lib/api";
import { startSession } from "@/lib/engine/session-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, ctx: Ctx) {
  ensureBooted();
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await ctx.params;

  const started = startSession(id);
  if (!started) return notFound("調査が見つかりません。");

  const origin = new URL(req.url).origin;
  return ok({
    participant_token: started.token,
    // トークン付きの単発リンク。汎用の共有リンクは /s/study/{id} を使う。
    url: `${origin}/s/${started.token}`,
    generic_url: `${origin}/s/study/${id}`,
  });
}
