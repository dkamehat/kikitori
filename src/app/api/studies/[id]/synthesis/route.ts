// シンセシス実行(POST)・最新レポート取得(GET)。管理者のみ。
import { NextRequest } from "next/server";
import { ensureBooted, ok, notFound, badRequest, requireAdmin } from "@/lib/api";
import { runStudySynthesis } from "@/lib/engine/synthesis-service";
import { getLatestSynthesis } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  ensureBooted();
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await ctx.params;
  const synth = getLatestSynthesis(id);
  if (!synth) return notFound("この調査のレポートはまだありません。");
  return ok({ synthesis: synth });
}

export async function POST(_req: NextRequest, ctx: Ctx) {
  ensureBooted();
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await ctx.params;
  const result = await runStudySynthesis(id);
  if ("error" in result) return badRequest(result.error);
  return ok(result);
}
