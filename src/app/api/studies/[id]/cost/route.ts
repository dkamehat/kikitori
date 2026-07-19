// シンセシス実行前のコスト概算。管理者のみ。
import { NextRequest } from "next/server";
import { ensureBooted, ok, badRequest, requireAdmin } from "@/lib/api";
import { estimateStudySynthesisCost } from "@/lib/engine/synthesis-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  ensureBooted();
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await ctx.params;
  const est = estimateStudySynthesisCost(id);
  if ("error" in est) return badRequest(est.error);
  return ok({ estimate: est });
}
