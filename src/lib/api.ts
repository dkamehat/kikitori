// APIルート共通ヘルパ
import { NextResponse } from "next/server";
import { bootstrap } from "./bootstrap";
import { isAdmin } from "./auth";

/** DB初期化・シードを保証する(各ルートの冒頭で呼ぶ) */
export function ensureBooted(): void {
  bootstrap();
}

export function ok(data: unknown, init?: number): NextResponse {
  return NextResponse.json(data, { status: init ?? 200 });
}

export function badRequest(message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: 400 });
}

export function notFound(message = "見つかりません。"): NextResponse {
  return NextResponse.json({ error: message }, { status: 404 });
}

export function unauthorized(): NextResponse {
  return NextResponse.json({ error: "認証が必要です。" }, { status: 401 });
}

/** 管理者認証を確認。未認証なら null 応答用の 401 を返す。 */
export async function requireAdmin(): Promise<NextResponse | null> {
  const okAdmin = await isAdmin();
  return okAdmin ? null : unauthorized();
}
