"use client";

// POST /api/participant/start で新規セッション(トークン)を作り、対話画面へ遷移する。
import { useEffect, useState } from "react";

export default function StartSession({ studyId }: { studyId: string }) {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/participant/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ studyId }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (!cancelled) setError(data.error ?? "調査の開始に失敗しました。");
          return;
        }
        if (!cancelled) window.location.replace(`/s/${data.token}`);
      } catch {
        if (!cancelled) setError("通信に失敗しました。もう一度お試しください。");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [studyId]);

  return (
    <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div className="container" style={{ maxWidth: 420, textAlign: "center" }}>
        {error ? (
          <div className="alert alert-error">{error}</div>
        ) : (
          <p className="skeleton-note">聞き取りの準備をしています…</p>
        )}
      </div>
    </main>
  );
}
