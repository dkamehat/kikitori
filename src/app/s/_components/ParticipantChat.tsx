"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./ParticipantChat.module.css";

type Role = "moderator" | "participant" | "system";
type Phase = "loading" | "consent" | "question" | "closing" | "summary_back" | "done" | "error";

interface ChatTurn {
  role: Role;
  content: string;
}

interface SessionResponse {
  token: string;
  phase: string;
  status: string;
  study_title: string;
  consent: string | null;
  total_questions: number;
  question_index: number;
  turns: Array<{ role: string; content: string }>;
}

interface TurnResponse {
  moderator: string[];
  phase: string;
  done: boolean;
  action?: string;
  question_index?: number;
  total_questions?: number;
  error?: string;
}

async function postTurn(body: Record<string, unknown>): Promise<TurnResponse> {
  const res = await fetch("/api/participant/turn", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

export default function ParticipantChat({ token }: { token: string }) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [studyTitle, setStudyTitle] = useState("");
  const [consentBody, setConsentBody] = useState<string | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/participant/session?token=${encodeURIComponent(token)}`);
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          if (!cancelled) {
            setError(body.error ?? "セッションを読み込めませんでした。");
            setPhase("error");
          }
          return;
        }
        const data: SessionResponse = await res.json();
        if (cancelled) return;
        setStudyTitle(data.study_title);
        setQuestionIndex(data.question_index ?? 0);
        setTotalQuestions(data.total_questions ?? 0);
        setTurns(data.turns.map((t) => ({ role: t.role as Role, content: t.content })));
        if (data.phase === "consent") {
          setConsentBody(data.consent);
          setPhase("consent");
        } else if (data.status === "done" || data.phase === "done") {
          setPhase("done");
        } else {
          setPhase((data.phase as Phase) ?? "question");
        }
      } catch {
        if (!cancelled) {
          setError("通信に失敗しました。通信環境をご確認のうえ、もう一度お試しください。");
          setPhase("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, phase, busyLabel]);

  function applyOutcome(outcome: TurnResponse) {
    if (outcome.error) {
      setError(outcome.error);
      return;
    }
    setTurns((prev) => [...prev, ...outcome.moderator.map((c) => ({ role: "moderator" as Role, content: c }))]);
    if (typeof outcome.question_index === "number") setQuestionIndex(outcome.question_index);
    if (typeof outcome.total_questions === "number") setTotalQuestions(outcome.total_questions);
    if (outcome.done || outcome.phase === "done") {
      setPhase("done");
    } else {
      setPhase((outcome.phase as Phase) ?? "question");
    }
  }

  async function handleConsent() {
    setSending(true);
    setBusyLabel("考えています…");
    setError(null);
    try {
      const outcome = await postTurn({ token, consent: true });
      applyOutcome(outcome);
    } catch {
      setError("通信に失敗しました。もう一度お試しください。");
    } finally {
      setSending(false);
      setBusyLabel(null);
    }
  }

  async function handleSend() {
    const content = input.trim();
    if (!content || sending) return;
    setTurns((prev) => [...prev, { role: "participant", content }]);
    setInput("");
    setSending(true);
    setBusyLabel("考えています…");
    setError(null);
    try {
      const outcome = await postTurn({ token, content });
      applyOutcome(outcome);
    } catch {
      setError("送信に失敗しました。もう一度お試しください。");
    } finally {
      setSending(false);
      setBusyLabel(null);
    }
  }

  async function handleSkip() {
    if (sending) return;
    setTurns((prev) => [...prev, { role: "system", content: "この質問をスキップしました" }]);
    setSending(true);
    setBusyLabel("次の質問を準備しています…");
    setError(null);
    try {
      const outcome = await postTurn({ token, skip: true });
      applyOutcome(outcome);
    } catch {
      setError("通信に失敗しました。もう一度お試しください。");
    } finally {
      setSending(false);
      setBusyLabel(null);
    }
  }

  if (phase === "loading") {
    return (
      <div className={styles.page}>
        <div className={styles.consentWrap}>
          <p className="skeleton-note" style={{ margin: "0 auto" }}>
            読み込んでいます…
          </p>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className={styles.page}>
        <div className={styles.consentWrap}>
          <div className={styles.consentCard}>
            <div className="alert alert-error">{error ?? "エラーが発生しました。"}</div>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "consent") {
    return (
      <div className={styles.page}>
        <div className={styles.consentWrap}>
          <div className={`card ${styles.consentCard}`}>
            <div className={styles.aiNotice}>
              <span className={styles.aiNoticeIcon} aria-hidden>
                🤖
              </span>
              <span>この対話の相手は人間ではなく、AIです。</span>
            </div>
            <h1 style={{ fontSize: "1.15rem", margin: "0 0 1rem" }}>
              {studyTitle || "聞き取りにご協力ください"}
            </h1>
            <ConsentBody text={consentBody ?? ""} />
            {error && <div className="alert alert-error" style={{ marginBottom: "1rem" }}>{error}</div>}
            <button className="btn btn-primary btn-block" onClick={handleConsent} disabled={sending}>
              {sending ? "処理中…" : "同意して始める"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "done") {
    return (
      <div className={styles.page}>
        <div className={styles.doneWrap}>
          <div className={`card ${styles.doneCard}`}>
            <div className={styles.doneIcon} aria-hidden>
              🙏
            </div>
            <h1 style={{ fontSize: "1.2rem", margin: "0 0 0.75rem" }}>ご協力ありがとうございました</h1>
            <p style={{ color: "var(--color-text-muted)", margin: 0 }}>
              いただいたお話は、この調査の分析にのみ使わせていただきます。
              <br />
              このページはもう閉じていただいて大丈夫です。
            </p>
          </div>
        </div>
      </div>
    );
  }

  // question / closing / summary_back
  const showProgress = phase === "question" && totalQuestions > 0;
  const progressPct = showProgress
    ? Math.round(((questionIndex + 1) / Math.max(totalQuestions, 1)) * 100)
    : 0;

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.headerInner}>
          <p className={styles.studyTitle}>{studyTitle}</p>
          {showProgress && (
            <>
              <div className={styles.progressTrack}>
                <div className={styles.progressFill} style={{ width: `${progressPct}%` }} />
              </div>
              <p className={styles.progressLabel}>
                質問 {Math.min(questionIndex + 1, totalQuestions)} / {totalQuestions}
              </p>
            </>
          )}
        </div>
      </div>

      <div className={styles.chatArea}>
        <div className={styles.chatInner}>
          {turns.map((t, i) => (
            <div key={i} className={`${styles.bubbleRow} ${styles[t.role]}`}>
              <div className={`${styles.bubble} ${styles[t.role]}`}>{t.content}</div>
            </div>
          ))}
          {busyLabel && (
            <div className={`${styles.bubbleRow} ${styles.moderator}`}>
              <div className={`${styles.bubble} ${styles.moderator}`}>
                <span className={styles.typing} aria-label={busyLabel}>
                  <span />
                  <span />
                  <span />
                </span>
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>
      </div>

      <div className={styles.composer}>
        <div className={styles.composerInner}>
          {error && <div className="alert alert-error" style={{ marginBottom: "0.6rem" }}>{error}</div>}
          <div className={styles.composerRow}>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="思ったことを、そのまま書いてください"
              disabled={sending}
              rows={1}
            />
            <button className="btn btn-primary" onClick={handleSend} disabled={sending || !input.trim()}>
              送信
            </button>
          </div>
          {phase === "question" && (
            <div className={styles.skipRow}>
              <button className="btn btn-ghost btn-sm" onClick={handleSkip} disabled={sending}>
                この質問はスキップ
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ConsentBody({ text }: { text: string }) {
  const lines = text.split("\n").filter((l) => l.trim().length > 0);
  return (
    <ul className={styles.consentList}>
      {lines.map((l, i) => (
        <li key={i}>{l.replace(/^・/, "")}</li>
      ))}
    </ul>
  );
}
