// ルートレイアウト(最小骨組み。詳細UIは別途実装)
import type { ReactNode } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Kikitori",
  description: "AIモデレート聞き取りツール — 深く・大量に聞いて、読まずに理解する",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja">
      <body
        style={{
          fontFamily:
            "system-ui, -apple-system, 'Segoe UI', 'Hiragino Sans', 'Noto Sans JP', sans-serif",
          margin: 0,
          lineHeight: 1.7,
          color: "#1a1a1a",
          background: "#fafafa",
        }}
      >
        {children}
      </body>
    </html>
  );
}
