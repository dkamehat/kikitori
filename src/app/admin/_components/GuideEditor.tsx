"use client";

import type { Guide, GuideQuestion, ModelConfig, ProviderKind, Tone } from "@/lib/types";
import styles from "../admin.module.css";

function emptyQuestion(n: number): GuideQuestion {
  return { key: `q${n}_${Date.now().toString(36)}`, text: "", probe_budget: 2, intent: "" };
}

export function GuideEditor({
  guide,
  onChange,
}: {
  guide: Guide;
  onChange: (g: Guide) => void;
}) {
  function set<K extends keyof Guide>(key: K, value: Guide[K]) {
    onChange({ ...guide, [key]: value });
  }

  function setQuestion(idx: number, patch: Partial<GuideQuestion>) {
    const questions = guide.questions.map((q, i) => (i === idx ? { ...q, ...patch } : q));
    set("questions", questions);
  }

  function addQuestion() {
    set("questions", [...guide.questions, emptyQuestion(guide.questions.length + 1)]);
  }

  function removeQuestion(idx: number) {
    set(
      "questions",
      guide.questions.filter((_, i) => i !== idx),
    );
  }

  function moveQuestion(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= guide.questions.length) return;
    const next = [...guide.questions];
    [next[idx], next[target]] = [next[target], next[idx]];
    set("questions", next);
  }

  return (
    <div>
      <div className="field">
        <label htmlFor="purpose">調査目的</label>
        <textarea
          id="purpose"
          value={guide.purpose}
          onChange={(e) => set("purpose", e.target.value)}
          placeholder="この調査で何を明らかにしたいか(1〜2文)"
          rows={2}
        />
      </div>

      <div className="field">
        <label htmlFor="audience">対象者像</label>
        <textarea
          id="audience"
          value={guide.audience}
          onChange={(e) => set("audience", e.target.value)}
          placeholder="誰に聞くか(例: 家計簿アプリを試したことがある20〜40代)"
          rows={2}
        />
      </div>

      <div className={styles.row2}>
        <div className="field">
          <label htmlFor="tone">トーン</label>
          <select id="tone" value={guide.tone} onChange={(e) => set("tone", e.target.value as Tone)}>
            <option value="friendly">フレンドリー</option>
            <option value="neutral">ニュートラル</option>
            <option value="formal">フォーマル</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="locale">言語</label>
          <select id="locale" value={guide.locale} onChange={(e) => set("locale", e.target.value as Guide["locale"])}>
            <option value="ja">日本語</option>
            <option value="en">English</option>
          </select>
        </div>
      </div>

      <div className={styles.row2}>
        <label style={{ display: "flex", gap: "0.5rem", alignItems: "center", fontSize: "0.9rem" }}>
          <input
            type="checkbox"
            checked={guide.sensitive}
            onChange={(e) => set("sensitive", e.target.checked)}
            style={{ width: "auto" }}
          />
          機微な内容を扱う調査(安全性の案内を強める)
        </label>
        <label style={{ display: "flex", gap: "0.5rem", alignItems: "center", fontSize: "0.9rem" }}>
          <input
            type="checkbox"
            checked={guide.closing_question}
            onChange={(e) => set("closing_question", e.target.checked)}
            style={{ width: "auto" }}
          />
          最後に「言い残したことは?」を聞く
        </label>
      </div>

      <hr className="rule" />

      <h3 style={{ fontSize: "1rem", marginBottom: "0.75rem" }}>質問リスト</h3>
      {guide.questions.length === 0 && <p className="skeleton-note">質問がありません。「質問を追加」から作成してください。</p>}
      {guide.questions.map((q, i) => (
        <div className={styles.questionCard} key={q.key || i}>
          <div className={styles.questionCardHead}>
            <strong>質問 {i + 1}</strong>
            <div style={{ display: "flex", gap: "0.35rem" }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveQuestion(i, -1)} disabled={i === 0}>
                ↑
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => moveQuestion(i, 1)}
                disabled={i === guide.questions.length - 1}
              >
                ↓
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={() => removeQuestion(i)}>
                削除
              </button>
            </div>
          </div>
          <div className="field">
            <label>質問文(開いた質問で)</label>
            <textarea
              value={q.text}
              onChange={(e) => setQuestion(i, { text: e.target.value })}
              rows={2}
              placeholder="例: 直近でそれをされたときのことを、順を追って聞かせてください。"
            />
          </div>
          <div className={styles.row3}>
            <div className="field">
              <label>意図(モデレーターへのコンテキスト)</label>
              <input
                type="text"
                value={q.intent}
                onChange={(e) => setQuestion(i, { intent: e.target.value })}
                placeholder="この質問で本当に知りたいこと"
              />
            </div>
            <div className="field">
              <label>深掘り予算</label>
              <input
                type="number"
                min={0}
                max={3}
                value={q.probe_budget}
                onChange={(e) => setQuestion(i, { probe_budget: Math.max(0, Math.min(3, Number(e.target.value) || 0)) })}
              />
            </div>
            <div className="field">
              <label>質問キー</label>
              <input type="text" value={q.key} onChange={(e) => setQuestion(i, { key: e.target.value })} />
            </div>
          </div>
        </div>
      ))}
      <button type="button" className="btn btn-secondary btn-sm" onClick={addQuestion}>
        + 質問を追加
      </button>
    </div>
  );
}

const PROVIDERS: { value: ProviderKind; label: string }[] = [
  { value: "mock", label: "モック(APIキー不要・デモ/テスト用)" },
  { value: "anthropic", label: "Anthropic" },
  { value: "openai", label: "OpenAI互換(OpenRouter / Ollama 等)" },
];

export function ModelConfigEditor({
  config,
  onChange,
}: {
  config: ModelConfig;
  onChange: (c: ModelConfig) => void;
}) {
  function set<K extends keyof ModelConfig>(key: K, value: ModelConfig[K]) {
    onChange({ ...config, [key]: value });
  }

  return (
    <div>
      <div className="field">
        <label htmlFor="provider">プロバイダ</label>
        <select id="provider" value={config.provider} onChange={(e) => set("provider", e.target.value as ProviderKind)}>
          {PROVIDERS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
        <span className="hint">サーバ環境変数(ANTHROPIC_API_KEY / OPENAI_API_KEY)が未設定の場合、下でキーを指定できます。</span>
      </div>

      {config.provider !== "mock" && (
        <>
          <div className={styles.row2}>
            <div className="field">
              <label htmlFor="api_key">APIキー(任意・未入力ならサーバ環境変数を使用)</label>
              <input
                id="api_key"
                type="password"
                value={config.api_key ?? ""}
                onChange={(e) => set("api_key", e.target.value || undefined)}
                placeholder="sk-..."
                autoComplete="off"
              />
            </div>
            {config.provider === "openai" && (
              <div className="field">
                <label htmlFor="base_url">Base URL</label>
                <input
                  id="base_url"
                  type="text"
                  value={config.base_url ?? ""}
                  onChange={(e) => set("base_url", e.target.value || undefined)}
                  placeholder="https://openrouter.ai/api/v1"
                />
              </div>
            )}
          </div>

          <div className={styles.row3}>
            <div className="field">
              <label htmlFor="dialogue_model">対話モデルID</label>
              <input
                id="dialogue_model"
                type="text"
                value={config.dialogue_model ?? ""}
                onChange={(e) => set("dialogue_model", e.target.value)}
                placeholder="使用するモデル識別子を入力"
              />
            </div>
            <div className="field">
              <label htmlFor="map_model">シンセシス(map)モデルID</label>
              <input
                id="map_model"
                type="text"
                value={config.synthesis_map_model ?? ""}
                onChange={(e) => set("synthesis_map_model", e.target.value)}
                placeholder="使用するモデル識別子を入力"
              />
            </div>
            <div className="field">
              <label htmlFor="reduce_model">シンセシス(reduce)モデルID</label>
              <input
                id="reduce_model"
                type="text"
                value={config.synthesis_reduce_model ?? ""}
                onChange={(e) => set("synthesis_reduce_model", e.target.value)}
                placeholder="使用するモデル識別子を入力"
              />
            </div>
          </div>
        </>
      )}

      <div className="field">
        <label htmlFor="price_tier">コスト概算の単価ティア</label>
        <select
          id="price_tier"
          value={config.price_tier ?? "standard"}
          onChange={(e) => set("price_tier", e.target.value as ModelConfig["price_tier"])}
        >
          <option value="economy">エコノミー</option>
          <option value="standard">スタンダード</option>
          <option value="premium">プレミアム</option>
        </select>
        <span className="hint">シンセシス実行前のコスト概算に使う区分です(具体的な単価はモデル名に依存しません)。</span>
      </div>
    </div>
  );
}
