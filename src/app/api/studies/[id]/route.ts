// Study 取得・更新・削除(管理者のみ)
import { NextRequest } from "next/server";
import { ensureBooted, ok, notFound, requireAdmin } from "@/lib/api";
import { getStudy, updateStudy, deleteStudy } from "@/lib/db";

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
  return ok({ study });
}

export async function PUT(req: NextRequest, ctx: Ctx) {
  ensureBooted();
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const updated = updateStudy(id, {
    title: body.title,
    purpose: body.purpose,
    audience: body.audience,
    guide: body.guide,
    model_config: body.model_config,
    status: body.status,
    locale: body.locale,
  });
  if (!updated) return notFound("調査が見つかりません。");
  return ok({ study: updated });
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  ensureBooted();
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await ctx.params;
  const done = deleteStudy(id);
  if (!done) return notFound("調査が見つかりません。");
  return ok({ ok: true });
}
