"use client";

import { useEffect, useState } from "react";
import { adminApi, ApiError, type StudyDTO } from "./_lib/adminApi";
import { AdminHeader } from "./_components/AdminHeader";
import styles from "./admin.module.css";

const STATUS_LABEL: Record<string, string> = {
  draft: "下書き",
  live: "配信中",
  closed: "終了",
};

function statusBadgeClass(status: string): string {
  if (status === "live") return "badge badge-live";
  if (status === "closed") return "badge badge-closed";
  return "badge badge-draft";
}

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);
  const [studies, setStudies] = useState<StudyDTO[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  async function loadStudies() {
    try {
      const { studies } = await adminApi.listStudies();
      setStudies(studies);
      setAuthed(true);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setAuthed(false);
      } else {
        setLoadError(e instanceof Error ? e.message : "読み込みに失敗しました。");
        setAuthed(false);
      }
    }
  }

  useEffect(() => {
    loadStudies();
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError(null);
    try {
      await adminApi.login(password);
      setPassword("");
      await loadStudies();
    } catch (e) {
      setLoginError(e instanceof Error ? e.message : "ログインに失敗しました。");
    } finally {
      setLoggingIn(false);
    }
  }

  if (authed === null) {
    return (
      <div className={styles.shell}>
        <p className="skeleton-note" style={{ padding: "2rem" }}>
          読み込んでいます…
        </p>
      </div>
    );
  }

  if (!authed) {
    return (
      <div className={styles.shell}>
        <div className={styles.loginWrap}>
          <form className={`card ${styles.loginCard}`} onSubmit={handleLogin}>
            <h1 style={{ fontSize: "1.2rem", marginTop: 0 }}>管理画面ログイン</h1>
            <p className="skeleton-note" style={{ marginTop: 0 }}>
              サーバに設定した ADMIN_PASSWORD を入力してください。
            </p>
            {loadError && <div className="alert alert-error">{loadError}</div>}
            <div className="field">
              <label htmlFor="password">パスワード</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
              />
            </div>
            {loginError && <div className="alert alert-error">{loginError}</div>}
            <button className="btn btn-primary btn-block" disabled={loggingIn || !password}>
              {loggingIn ? "確認中…" : "ログイン"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.shell}>
      <AdminHeader />
      <main className={styles.main}>
        <div className={styles.pageHead}>
          <h1>調査(Study)一覧</h1>
          <a href="/admin/studies/new" className="btn btn-primary">
            + 新しい調査を作成
          </a>
        </div>

        {studies.length === 0 ? (
          <div className="card">
            <div className={styles.emptyState}>
              <p>まだ調査がありません。テンプレートから作成しましょう。</p>
              <a href="/admin/studies/new" className="btn btn-primary">
                最初の調査を作成する
              </a>
            </div>
          </div>
        ) : (
          <div className={styles.studyList}>
            {studies.map((s) => (
              <a key={s.id} className={`card ${styles.studyRow}`} href={`/admin/studies/${s.id}`} style={{ textDecoration: "none" }}>
                <div className={styles.studyRowMain}>
                  <span>{s.title}</span>
                  <span className={styles.studyRowMeta}>
                    {s.audience || "対象者未設定"} ・ 質問数 {s.guide.questions.length}
                  </span>
                </div>
                <span className={statusBadgeClass(s.status)}>{STATUS_LABEL[s.status] ?? s.status}</span>
              </a>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
