"use client";

import { useEffect, useState } from "react";
import {
  adminApi,
  ApiError,
  type CostEstimateDTO,
  type SessionDTO,
  type StudyDTO,
  type SynthesisDTO,
} from "../../_lib/adminApi";
import { AdminHeader } from "../../_components/AdminHeader";
import { GuideEditor, ModelConfigEditor } from "../../_components/GuideEditor";
import { ReportView } from "../../_components/ReportView";
import styles from "../../admin.module.css";
import type { Guide, ModelConfig } from "@/lib/types";

type Tab = "settings" | "distribute" | "sessions" | "synthesis";

const STATUS_LABEL: Record<string, string> = { draft: "下書き", live: "配信中", closed: "終了" };

function fmtDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}秒`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}分${r}秒`;
}

function fmtDate(ts: number): string {
  return new Date(ts).toLocaleString("ja-JP");
}

export default function StudyDetail({ studyId }: { studyId: string }) {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [study, setStudy] = useState<StudyDTO | null>(null);
  const [tab, setTab] = useState<Tab>("settings");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi
      .getStudy(studyId)
      .then(({ study }) => {
        setStudy(study);
        setAuthed(true);
      })
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) {
          setAuthed(false);
        } else {
          setAuthed(true);
          setError(e instanceof Error ? e.message : "読み込みに失敗しました。");
        }
      });
  }, [studyId]);

  if (authed === false) {
    if (typeof window !== "undefined") window.location.href = "/admin";
    return null;
  }

  return (
    <div className={styles.shell}>
      <AdminHeader />
      <main className={styles.main}>
        {!study ? (
          <p className="skeleton-note">読み込んでいます…</p>
        ) : (
          <>
            <div className={styles.pageHead}>
              <div>
                <h1>{study.title}</h1>
                <span className={study.status === "live" ? "badge badge-live" : study.status === "closed" ? "badge badge-closed" : "badge badge-draft"}>
                  {STATUS_LABEL[study.status] ?? study.status}
                </span>
              </div>
              <a href="/admin" className="btn btn-ghost">
                一覧へ戻る
              </a>
            </div>

            {error && <div className="alert alert-error" style={{ marginBottom: "1rem" }}>{error}</div>}

            <div className={styles.tabs}>
              <TabButton active={tab === "settings"} onClick={() => setTab("settings")} label="設定" />
              <TabButton active={tab === "distribute"} onClick={() => setTab("distribute")} label="配布" />
              <TabButton active={tab === "sessions"} onClick={() => setTab("sessions")} label="セッション" />
              <TabButton active={tab === "synthesis"} onClick={() => setTab("synthesis")} label="シンセシス" />
            </div>

            {tab === "settings" && <SettingsTab study={study} onSaved={setStudy} />}
            {tab === "distribute" && <DistributeTab study={study} onSaved={setStudy} />}
            {tab === "sessions" && <SessionsTab studyId={study.id} />}
            {tab === "synthesis" && <SynthesisTab studyId={study.id} />}
          </>
        )}
      </main>
    </div>
  );
}

function TabButton({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" className={`${styles.tab} ${active ? styles.active : ""}`} onClick={onClick}>
      {label}
    </button>
  );
}

// ---- 設定タブ ----

function SettingsTab({ study, onSaved }: { study: StudyDTO; onSaved: (s: StudyDTO) => void }) {
  const [title, setTitle] = useState(study.title);
  const [guide, setGuide] = useState<Guide>(study.guide);
  const [modelConfig, setModelConfig] = useState<ModelConfig>(study.model_config);
  const [status, setStatus] = useState(study.status);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const { study: updated } = await adminApi.updateStudy(study.id, {
        title,
        purpose: guide.purpose,
        audience: guide.audience,
        guide,
        model_config: modelConfig,
        status,
        locale: guide.locale,
      });
      onSaved(updated);
      setSavedAt(Date.now());
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存に失敗しました。");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm("この調査を削除します。よろしいですか?(元に戻せません)")) return;
    try {
      await adminApi.deleteStudy(study.id);
      window.location.href = "/admin";
    } catch (e) {
      setError(e instanceof Error ? e.message : "削除に失敗しました。");
    }
  }

  return (
    <div className="card">
      <div className={styles.row2}>
        <div className="field">
          <label htmlFor="title">調査タイトル</label>
          <input id="title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="status">配信状態</label>
          <select id="status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="draft">下書き</option>
            <option value="live">配信中</option>
            <option value="closed">終了</option>
          </select>
        </div>
      </div>

      <hr className="rule" />
      <h2 style={{ fontSize: "1.05rem" }}>質問設計</h2>
      <GuideEditor guide={guide} onChange={setGuide} />

      <hr className="rule" />
      <h2 style={{ fontSize: "1.05rem" }}>モデル設定</h2>
      <ModelConfigEditor config={modelConfig} onChange={setModelConfig} />

      {error && <div className="alert alert-error" style={{ marginTop: "1rem" }}>{error}</div>}

      <div style={{ display: "flex", gap: "0.75rem", marginTop: "1.5rem", alignItems: "center", flexWrap: "wrap" }}>
        <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? "保存中…" : "変更を保存"}
        </button>
        {savedAt && <span className="skeleton-note">保存しました</span>}
        <span style={{ flex: 1 }} />
        <button className="btn btn-danger" onClick={handleDelete}>
          この調査を削除
        </button>
      </div>
    </div>
  );
}

// ---- 配布タブ ----

function DistributeTab({ study, onSaved }: { study: StudyDTO; onSaved: (s: StudyDTO) => void }) {
  const [issuing, setIssuing] = useState(false);
  const [links, setLinks] = useState<{ url: string; generic_url: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setLinks({ url: "", generic_url: `${window.location.origin}/s/study/${study.id}` });
    }
  }, [study.id]);

  async function handleIssue() {
    setIssuing(true);
    setError(null);
    try {
      const res = await adminApi.distribute(study.id);
      setLinks({ url: res.url, generic_url: res.generic_url });
      if (study.status === "draft") {
        const { study: updated } = await adminApi.updateStudy(study.id, { status: "live" });
        onSaved(updated);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "配布リンクの発行に失敗しました。");
    } finally {
      setIssuing(false);
    }
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      // クリップボードAPIが使えない環境では無視(手動コピーを促す)
    }
  }

  return (
    <div className="card">
      <h2 style={{ fontSize: "1.05rem", marginTop: 0 }}>共有リンク</h2>
      <p className="skeleton-note">
        このリンクを開くたびに新しいセッションが1つ作られます。SNS・メール・チャットなど、複数人への配布に使えます。
      </p>
      {links && (
        <div className={styles.linkBox}>
          <code>{links.generic_url}</code>
          <button className="btn btn-secondary btn-sm" onClick={() => copy(links.generic_url, "generic")}>
            {copied === "generic" ? "コピーしました" : "コピー"}
          </button>
        </div>
      )}

      <hr className="rule" />
      <h2 style={{ fontSize: "1.05rem" }}>単発トークンの発行</h2>
      <p className="skeleton-note">
        個別に1人へ送りたい場合は、単発のトークン付きリンクを発行できます。
      </p>
      <button className="btn btn-primary" onClick={handleIssue} disabled={issuing}>
        {issuing ? "発行中…" : "新しいトークンを発行"}
      </button>
      {error && <div className="alert alert-error" style={{ marginTop: "1rem" }}>{error}</div>}
      {links?.url && (
        <div className={styles.linkBox} style={{ marginTop: "1rem" }}>
          <code>{links.url}</code>
          <button className="btn btn-secondary btn-sm" onClick={() => copy(links.url, "token")}>
            {copied === "token" ? "コピーしました" : "コピー"}
          </button>
        </div>
      )}
    </div>
  );
}

// ---- セッションタブ ----

function SessionsTab({ studyId }: { studyId: string }) {
  const [sessions, setSessions] = useState<SessionDTO[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi
      .listSessions(studyId)
      .then(({ sessions }) => {
        setSessions(sessions);
        if (sessions.length > 0) setSelected(sessions[0].id);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "読み込みに失敗しました。"));
  }, [studyId]);

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!sessions) return <p className="skeleton-note">読み込んでいます…</p>;
  if (sessions.length === 0) {
    return (
      <div className="card">
        <p className="skeleton-note">まだ回答がありません。配布リンクを共有してください。</p>
      </div>
    );
  }

  const active = sessions.find((s) => s.id === selected) ?? sessions[0];

  return (
    <div className={styles.transcriptWrap}>
      <div>
        {sessions.map((s) => (
          <button
            key={s.id}
            className={`${styles.sessionListItem} ${s.id === active.id ? styles.active : ""}`}
            onClick={() => setSelected(s.id)}
          >
            <div style={{ fontWeight: 700 }}>
              {s.status === "done" ? "完了" : s.status === "active" ? "進行中" : "離脱"} ・{" "}
              {s.question_index}/{s.total_questions}問
            </div>
            <div style={{ color: "var(--color-text-faint)" }}>{fmtDate(s.started_at)}</div>
            <div style={{ color: "var(--color-text-faint)" }}>所要時間 {fmtDuration(s.duration_ms)}</div>
          </button>
        ))}
      </div>
      <div className="card">
        <h3 style={{ marginTop: 0, fontSize: "0.95rem" }}>トランスクリプト</h3>
        {active.turns.length === 0 && <p className="skeleton-note">発話がありません。</p>}
        {active.turns.map((t) => (
          <div key={t.id} className={styles.turnItem}>
            <div className={`${styles.turnRole} ${styles[t.role] ?? ""}`}>
              {t.role === "moderator" ? "モデレーター(AI)" : t.role === "participant" ? "参加者" : "システム"}
            </div>
            <div>{t.content}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---- シンセシスタブ ----

function SynthesisTab({ studyId }: { studyId: string }) {
  const [estimate, setEstimate] = useState<CostEstimateDTO | null>(null);
  const [synthesis, setSynthesis] = useState<SynthesisDTO | null>(null);
  const [loadingEstimate, setLoadingEstimate] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi
      .costEstimate(studyId)
      .then(({ estimate }) => setEstimate(estimate))
      .catch((e) => setError(e instanceof Error ? e.message : "コスト概算の取得に失敗しました。"))
      .finally(() => setLoadingEstimate(false));

    adminApi
      .getSynthesis(studyId)
      .then(({ synthesis }) => setSynthesis(synthesis))
      .catch(() => {
        /* まだレポートがない場合は404になるため無視 */
      });
  }, [studyId]);

  async function handleRun() {
    setRunning(true);
    setError(null);
    try {
      const res = await adminApi.runSynthesis(studyId);
      const { synthesis } = await adminApi.getSynthesis(studyId);
      setSynthesis(synthesis);
      void res;
    } catch (e) {
      setError(e instanceof Error ? e.message : "シンセシスの実行に失敗しました。");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div>
      <div className="card" style={{ marginBottom: "1.5rem" }}>
        <h2 style={{ fontSize: "1.05rem", marginTop: 0 }}>コスト見積</h2>
        {loadingEstimate ? (
          <p className="skeleton-note">見積もっています…</p>
        ) : estimate ? (
          <div className={styles.costBox}>
            <div className={styles.costStat}>
              <div className="num">{estimate.sessionCount}</div>
              <div className="label">分析対象セッション数</div>
            </div>
            <div className={styles.costStat}>
              <div className="num">¥{Math.round(estimate.jpy).toLocaleString("ja-JP")}</div>
              <div className="label">概算コスト</div>
            </div>
            <div className={styles.costStat}>
              <div className="num">${estimate.usd.toFixed(3)}</div>
              <div className="label">概算コスト(USD)</div>
            </div>
          </div>
        ) : (
          <p className="skeleton-note">見積もりを取得できませんでした。</p>
        )}
        {error && <div className="alert alert-error" style={{ marginBottom: "1rem" }}>{error}</div>}
        <button
          className="btn btn-primary"
          onClick={handleRun}
          disabled={running || (estimate?.sessionCount ?? 0) === 0}
        >
          {running ? "分析しています…" : synthesis ? "再実行する" : "シンセシスを実行"}
        </button>
        {(estimate?.sessionCount ?? 0) === 0 && !loadingEstimate && (
          <p className="hint" style={{ marginTop: "0.5rem" }}>
            分析対象の回答済みセッションがまだありません。
          </p>
        )}
      </div>

      {synthesis && (
        <div className="card">
          <div className={styles.pageHead}>
            <h2 style={{ fontSize: "1.05rem", margin: 0 }}>レポート</h2>
            <span className="skeleton-note">{fmtDate(synthesis.created_at)} 生成</span>
          </div>
          <ReportView markdown={synthesis.report_md} />
        </div>
      )}
    </div>
  );
}
