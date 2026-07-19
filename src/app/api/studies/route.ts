// Study 一覧・作成(管理者のみ)
import { NextRequest } from "next/server";
import { ensureBooted, ok, badRequest, requireAdmin } from "@/lib/api";
import { listStudies, createStudy } from "@/lib/db";
import type { Guide, ModelConfig } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  ensureBooted();
  const denied = await requireAdmin();
  if (denied) return denied;
  return ok({ studies: listStudies() });
}

export async function POST(req: NextRequest) {
  ensureBooted();
  const denied = await requireAdmin();
  if (denied) return denied;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return badRequest("リクエストボディが不正です。");

  const guide = body.guide as Guide | undefined;
  if (!guide || !Array.isArray(guide.questions)) {
    return badRequest("guide(質問リストを含む)が必要です。");
  }
  const modelConfig = (body.model_config as ModelConfig | undefined) ?? { provider: "mock" };

  const study = createStudy({
    title: String(body.title ?? "無題の調査"),
    purpose: String(body.purpose ?? guide.purpose ?? ""),
    audience: String(body.audience ?? guide.audience ?? ""),
    guide,
    model_config: modelConfig,
    status: body.status ? String(body.status) : "draft",
    locale: body.locale ? String(body.locale) : guide.locale ?? "ja",
  });
  return ok({ study }, 201);
}
