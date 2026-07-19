// シンセシスパイプ(ENGINE.md §5)
// map(セッション毎要約) → reduce(横断テーマ) → verify(引用機械検証) → report.md
// verify はコードのみ(LLM不使用)で、引用正確性を構造的に保証する。
import type { LLMProvider } from "../providers/types";

/** map/reduce に渡す1ターン */
export interface TurnInput {
  turn_id: number;
  role: "moderator" | "participant" | "system";
  content: string;
}

/** map の入力(1セッション分) */
export interface SessionInput {
  session_id: string;
  turns: TurnInput[];
}

/** map の出力(セッション要約) */
export interface MapResult {
  session_id: string;
  session_summary: string;
  key_points: Array<{ point: string; quote: string; turn_id: number }>;
  sentiment: string;
  surprises: string[];
}

/** reduce の出力(横断テーマ) */
export interface ReduceResult {
  themes: Array<{
    title: string;
    description: string;
    prevalence: string;
    supporting: Array<{ session_id: string; turn_id: number; quote: string }>;
  }>;
  tensions: string[];
  outliers: string[];
  answers_to_purpose: string;
}

/** verify の結果 */
export interface VerifyResult {
  reduce: ReduceResult;
  /** 検証で除外した引用数 */
  droppedQuotes: number;
  /** supporting が空になり除外したテーマ数 */
  droppedThemes: number;
  /** レポート脚注に載せる注記 */
  footnotes: string[];
}

// ---- JSON抽出ユーティリティ ----

function extractJson(raw: string): string | null {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : raw;
  const start = candidate.search(/[{[]/);
  if (start < 0) return null;
  return candidate.slice(start).trim();
}

function safeParse<T>(raw: string): T | null {
  const js = extractJson(raw);
  if (!js) return null;
  try {
    return JSON.parse(js) as T;
  } catch {
    return null;
  }
}

// ---- Stage 1: map ----

const MAP_SYSTEM = [
  "あなたは定性データの分析者です。1セッションの対話ログを読み、要約と要点を抽出します。",
  "次のJSONだけを出力してください(前後に説明やコードフェンスを付けない):",
  '{"session_summary": "...", "key_points": [{"point": "...", "quote": "原文そのまま", "turn_id": 123}], "sentiment": "...", "surprises": ["..."]}',
  "重要: quote は参加者(participant)の発話の原文の連続した部分文字列でなければなりません。要約・言い換え・結合をしないこと。",
].join("\n");

/**
 * 1セッションを map する。quote が原文の部分文字列でない場合は1度だけ再生成する。
 */
export async function mapSession(
  provider: LLMProvider,
  session: SessionInput,
  modelId: string,
): Promise<MapResult> {
  const contentById = new Map(session.turns.map((t) => [t.turn_id, t.content]));

  const run = async (): Promise<MapResult | null> => {
    const res = await provider.chat({
      system: MAP_SYSTEM,
      messages: [{ role: "user", content: JSON.stringify({ session_id: session.session_id, turns: session.turns }) }],
      json: true,
      max_tokens: 1024,
      task: "map",
    });
    const parsed = safeParse<Omit<MapResult, "session_id">>(res.text);
    if (!parsed) return null;
    return { session_id: session.session_id, ...parsed };
  };

  let result = await run();
  // quote の機械検証: 不一致があれば1度だけ再生成
  if (result && !allQuotesValid(result.key_points, contentById)) {
    const retry = await run();
    if (retry) result = retry;
  }

  if (!result) {
    // パース不能時は空の要約を返す(後段の検証で自然に落ちる)
    return {
      session_id: session.session_id,
      session_summary: "",
      key_points: [],
      sentiment: "",
      surprises: [],
    };
  }

  // 最終的にも不一致の引用はここで破棄する(構造的保証)
  result.key_points = result.key_points.filter((kp) => {
    const c = contentById.get(kp.turn_id);
    return typeof c === "string" && c.includes(kp.quote);
  });
  return result;
}

function allQuotesValid(
  keyPoints: MapResult["key_points"],
  contentById: Map<number, string>,
): boolean {
  return keyPoints.every((kp) => {
    const c = contentById.get(kp.turn_id);
    return typeof c === "string" && c.includes(kp.quote);
  });
}

// ---- Stage 2: reduce ----

const REDUCE_SYSTEM = [
  "あなたは定性データの統合分析者です。複数セッションの要約と要点から、横断的なテーマを抽出します。",
  "次のJSONだけを出力してください(前後に説明やコードフェンスを付けない):",
  '{"themes": [{"title": "...", "description": "...", "prevalence": "N/M sessions", "supporting": [{"session_id": "...", "turn_id": 123, "quote": "..."}]}], "tensions": ["..."], "outliers": ["..."], "answers_to_purpose": "..."}',
  "重要: supporting の quote は入力の key_points に現れた原文の引用をそのまま使うこと。新たな引用を創作しないこと。",
].join("\n");

/** map 結果群を reduce して横断テーマを得る。 */
export async function reduceThemes(
  provider: LLMProvider,
  maps: MapResult[],
  modelId: string,
): Promise<ReduceResult> {
  const res = await provider.chat({
    system: REDUCE_SYSTEM,
    messages: [{ role: "user", content: JSON.stringify({ sessions: maps }) }],
    json: true,
    max_tokens: 2048,
    task: "reduce",
  });
  const parsed = safeParse<ReduceResult>(res.text);
  if (!parsed) {
    return { themes: [], tensions: [], outliers: [], answers_to_purpose: "" };
  }
  return {
    themes: parsed.themes ?? [],
    tensions: parsed.tensions ?? [],
    outliers: parsed.outliers ?? [],
    answers_to_purpose: parsed.answers_to_purpose ?? "",
  };
}

// ---- Stage 3: verify(コードのみ・LLM不使用) ----

/**
 * 全 quote を turn 原文と突合する(機械検証)。
 * - 部分文字列一致しない引用は削除
 * - supporting が空になったテーマはレポートから除外し、脚注に記録
 * 引用正確性100%は努力目標ではなく、この関数による構造的保証である。
 */
export function verifySynthesis(
  reduce: ReduceResult,
  turnContent: Map<number, string>,
): VerifyResult {
  let droppedQuotes = 0;
  let droppedThemes = 0;
  const footnotes: string[] = [];
  const verifiedThemes: ReduceResult["themes"] = [];

  for (const theme of reduce.themes) {
    const kept = theme.supporting.filter((s) => {
      const content = turnContent.get(s.turn_id);
      const ok = typeof content === "string" && content.includes(s.quote);
      if (!ok) droppedQuotes++;
      return ok;
    });

    if (kept.length === 0) {
      droppedThemes++;
      footnotes.push(`テーマ「${theme.title}」は裏付けとなる引用が機械検証で確認できなかったため、レポートから除外しました。`);
      continue;
    }
    verifiedThemes.push({ ...theme, supporting: kept });
  }

  if (droppedQuotes > 0) {
    footnotes.push(`合計 ${droppedQuotes} 件の引用が原文と一致せず、検証不能として破棄しました。`);
  }

  return {
    reduce: { ...reduce, themes: verifiedThemes },
    droppedQuotes,
    droppedThemes,
    footnotes,
  };
}

// ---- Stage 4: report ----

/** レポート生成のメタ情報 */
export interface ReportMeta {
  studyTitle: string;
  purpose: string;
  sessionCount: number;
  /** 品質フラグ等で除外したセッション数 */
  excludedSessions?: number;
  model?: string;
  /** コスト実績(円) */
  costJpy?: number;
}

/**
 * report.md を生成する。
 * 「引用直結の事実」と「解釈仮説(要検証)」の2層構造(STRATEGY §3.4-2)。
 */
export function generateReport(verify: VerifyResult, meta: ReportMeta): string {
  const r = verify.reduce;
  const lines: string[] = [];

  lines.push(`# ${meta.studyTitle} — 調査レポート`);
  lines.push("");
  lines.push(`> 目的: ${meta.purpose}`);
  lines.push(`> セッション数: ${meta.sessionCount}`);
  lines.push("");

  // --- 第1層: 引用直結の事実 ---
  lines.push("## 1. 引用直結の事実(機械検証済み)");
  lines.push("");
  lines.push("以下の引用はすべて対話原文との部分文字列一致で検証済みです。");
  lines.push("");

  if (r.answers_to_purpose) {
    lines.push("### 調査目的への回答");
    lines.push("");
    lines.push(r.answers_to_purpose);
    lines.push("");
  }

  lines.push("### テーマ");
  lines.push("");
  if (r.themes.length === 0) {
    lines.push("_検証を通過したテーマはありませんでした。_");
    lines.push("");
  } else {
    r.themes.forEach((theme, i) => {
      lines.push(`#### テーマ${i + 1}: ${theme.title}`);
      lines.push("");
      lines.push(`- 出現度: ${theme.prevalence}`);
      lines.push(`- 概要: ${theme.description}`);
      lines.push("");
      lines.push("代表的な声:");
      for (const s of theme.supporting) {
        // 各引用は該当Turnへのアンカーリンク
        lines.push(`> 「${s.quote}」  \n> — [session:${s.session_id} / turn:${s.turn_id}](#turn-${s.turn_id})`);
      }
      lines.push("");
    });
  }

  // --- 第2層: 解釈仮説 ---
  lines.push("## 2. 解釈仮説(要検証)");
  lines.push("");
  lines.push("以下は引用から導いた解釈であり、事実そのものではありません。人間による検証を前提とします。");
  lines.push("");

  if (r.tensions.length > 0) {
    lines.push("### 意見の分かれ目");
    lines.push("");
    for (const t of r.tensions) lines.push(`- ${t}`);
    lines.push("");
  }

  if (r.outliers.length > 0) {
    lines.push("### 外れ値(少数だが重要な声)");
    lines.push("");
    for (const o of r.outliers) lines.push(`- ${o}`);
    lines.push("");
  }

  // --- 品質注記 ---
  lines.push("## 3. 品質注記");
  lines.push("");
  lines.push(`- 対象セッション数: ${meta.sessionCount}`);
  if (meta.excludedSessions !== undefined) {
    lines.push(`- 品質フラグ等で除外したセッション数: ${meta.excludedSessions}`);
  }
  lines.push(`- 検証で破棄した引用数: ${verify.droppedQuotes}`);
  lines.push(`- 検証で除外したテーマ数: ${verify.droppedThemes}`);
  if (meta.model) lines.push(`- 使用モデル: ${meta.model}`);
  if (meta.costJpy !== undefined) lines.push(`- 概算コスト: 約 ${Math.round(meta.costJpy)} 円`);
  if (verify.footnotes.length > 0) {
    lines.push("");
    lines.push("### 検証脚注");
    lines.push("");
    for (const f of verify.footnotes) lines.push(`- ${f}`);
  }
  lines.push("");

  return lines.join("\n");
}

/** map → reduce → verify → report を一括実行する(オーケストレータ) */
export async function runSynthesis(params: {
  provider: LLMProvider;
  sessions: SessionInput[];
  mapModel: string;
  reduceModel: string;
  meta: ReportMeta;
}): Promise<{ maps: MapResult[]; verify: VerifyResult; report: string }> {
  const { provider, sessions, mapModel, reduceModel, meta } = params;

  const maps: MapResult[] = [];
  for (const s of sessions) {
    maps.push(await mapSession(provider, s, mapModel));
  }

  const reduce = await reduceThemes(provider, maps, reduceModel);

  // 全ターン原文の索引を作る(検証用)
  const turnContent = new Map<number, string>();
  for (const s of sessions) {
    for (const t of s.turns) turnContent.set(t.turn_id, t.content);
  }

  const verify = verifySynthesis(reduce, turnContent);
  const report = generateReport(verify, meta);
  return { maps, verify, report };
}
