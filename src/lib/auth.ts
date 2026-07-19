// 管理画面の簡易認証(MVP)
// ADMIN_PASSWORD 環境変数と一致すれば Cookie を発行する。参加者側はトークンのみ。
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "kikitori_admin";

/** 認証に使う秘密鍵(署名用)。ADMIN_PASSWORD から導出する。 */
function secret(): string {
  return process.env.ADMIN_PASSWORD ?? "";
}

/** Cookie に入れる署名済みトークンを生成 */
function makeToken(): string {
  const s = secret();
  return createHmac("sha256", s).update("admin").digest("hex");
}

/** パスワードが正しいか */
export function verifyPassword(password: string): boolean {
  const expected = secret();
  if (!expected) return false; // 未設定時はログイン不可(安全側)
  const a = Buffer.from(password);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** 管理者Cookieの値(ログイン成功時にセットする文字列) */
export function adminCookie(): { name: string; value: string } {
  return { name: COOKIE_NAME, value: makeToken() };
}

/** リクエストが管理者として認証済みか(App Router のサーバ側で使う) */
export async function isAdmin(): Promise<boolean> {
  if (!secret()) return false;
  const store = await cookies();
  const c = store.get(COOKIE_NAME);
  if (!c) return false;
  const expected = makeToken();
  const a = Buffer.from(c.value);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export const ADMIN_COOKIE_NAME = COOKIE_NAME;
