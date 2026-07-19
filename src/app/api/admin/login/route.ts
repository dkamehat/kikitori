// 管理者ログイン(ADMIN_PASSWORD と一致すれば Cookie を発行)
import { NextRequest, NextResponse } from "next/server";
import { verifyPassword, adminCookie } from "@/lib/auth";
import { badRequest } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const password = typeof body.password === "string" ? body.password : "";
  if (!verifyPassword(password)) {
    return badRequest("パスワードが違います(または ADMIN_PASSWORD が未設定です)。");
  }
  const cookie = adminCookie();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(cookie.name, cookie.value, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
