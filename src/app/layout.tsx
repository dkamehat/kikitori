// ルートレイアウト
import type { ReactNode } from "react";
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kikitori — 100人に聞いて、1行も読まずに、わかる。",
  description:
    "AIモデレーターが1対1でインタビューし、引用付きで機械検証されたレポートに統合するセルフホストの聞き取りツール。",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
