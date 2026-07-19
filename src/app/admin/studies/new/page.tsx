"use client";

import { useEffect, useState } from "react";
import { adminApi, type TemplateDTO } from "../../_lib/adminApi";
import { AdminHeader } from "../../_components/AdminHeader";
import { GuideEditor, ModelConfigEditor } from "../../_components/GuideEditor";
import styles from "../../admin.module.css";
import type { Guide, ModelConfig } from "@/lib/types";

const BLANK_GUIDE: Guide = {
  purpose: "",
  audience: "",
  tone: "friendly",
  locale: "ja",
  sensitive: false,
  closing_question: true,
  questions: [],
};

const BLANK_MODEL_CONFIG: ModelConfig = { provider: "mock", price_tier: "standard" };

export default function NewStudyPage() {
  const [templates, setTemplates] = useState<TemplateDTO[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [guide, setGuide] = useState<Guide>(BLANK_GUIDE);
  const [modelConfig, setModelConfig] = useState<ModelConfig>(BLANK_MODEL_CONFIG);
  const [step, setStep] = useState<"template" | "edit">("template");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi
      .listTemplates()
      .then(({ templates }) => setTemplates(templates))
      .catch(() => setTemplates([]));
  }, []);

  function pickTemplate(t: TemplateDTO | null) {
    setSelectedTemplateId(t ? t.id : "blank");
    if (t) {
      setTitle(t.title);
      setGuide(t.guide);
    } else {
      setTitle("");
      setGuide(BLANK_GUIDE);
    }
    setStep("edit");
  }

  async function handleCreate() {
    setSaving(true);
    setError(null);
    try {
      const { study } = await adminApi.createStudy({
        title: title || "無題の調査",
        purpose: guide.purpose,
        audience: guide.audience,
        guide,
        model_config: modelConfig,
        locale: guide.locale,
      });
      window.location.href = `/admin/studies/${study.id}`;
    } catch (e) {
      setError(e instanceof Error ? e.message : "作成に失敗しました。");
      setSaving(false);
    }
  }

  return (
    <div className={styles.shell}>
      <AdminHeader />
      <main className={styles.main}>
        <div className={styles.pageHead}>
          <h1>新しい調査を作成</h1>
          <a href="/admin" className="btn btn-ghost">
            一覧へ戻る
          </a>
        </div>

        {step === "template" && (
          <>
            <p style={{ color: "var(--color-text-muted)" }}>
              まずはテンプレートを選んでください。あとから自由に編集できます。
            </p>
            <div className={styles.templateGrid}>
              {templates.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`card ${styles.templateCard}`}
                  onClick={() => pickTemplate(t)}
                >
                  <h3>{t.title}</h3>
                  <p>{t.description}</p>
                  <p style={{ marginTop: "0.5rem", color: "var(--color-text-faint)" }}>
                    質問数 {t.guide.questions.length}
                  </p>
                </button>
              ))}
              <button type="button" className={`card ${styles.templateCard}`} onClick={() => pickTemplate(null)}>
                <h3>白紙から作成</h3>
                <p>テンプレートを使わず、最初から質問を設計します。</p>
              </button>
            </div>
          </>
        )}

        {step === "edit" && (
          <div className="card">
            <div className="field">
              <label htmlFor="title">調査タイトル</label>
              <input id="title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>

            <hr className="rule" />
            <h2 style={{ fontSize: "1.05rem" }}>質問設計</h2>
            <GuideEditor guide={guide} onChange={setGuide} />

            <hr className="rule" />
            <h2 style={{ fontSize: "1.05rem" }}>モデル設定</h2>
            <ModelConfigEditor config={modelConfig} onChange={setModelConfig} />

            {error && <div className="alert alert-error" style={{ marginTop: "1rem" }}>{error}</div>}

            <div style={{ display: "flex", gap: "0.75rem", marginTop: "1.5rem" }}>
              <button className="btn btn-primary" onClick={handleCreate} disabled={saving || guide.questions.length === 0}>
                {saving ? "作成中…" : "この内容で作成する"}
              </button>
              <button className="btn btn-secondary" onClick={() => setStep("template")} disabled={saving}>
                テンプレート選択に戻る
              </button>
            </div>
            {guide.questions.length === 0 && (
              <p className="hint" style={{ marginTop: "0.5rem" }}>
                少なくとも1問は質問を追加してください。
              </p>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
