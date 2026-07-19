// テンプレート一覧
import { ensureBooted, ok } from "@/lib/api";
import { listTemplates } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  ensureBooted();
  return ok({ templates: listTemplates() });
}
