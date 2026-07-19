// ガイドコンパイラ(ENGINE.md §2)
// guide_json → モデレーターシステムプロンプト(日本語)。
// 決定的関数・LLM不使用。ブロック7(現在の状態)は毎ターン注入する。
import type { Guide, ProbeAxis, Tone } from "../types";

/** 毎ターン注入する現在状態のコンテキスト */
export interface ModeratorContext {
  /** 現在の質問文 */
  question: string;
  /** この質問で知りたいこと */
  intent: string;
  /** 残りプローブ予算 */
  remaining_probe_budget: number;
  /** 残り質問数(現在の質問を除く) */
  remaining_questions: number;
  /** 現在のフェーズ(question / closing / summary_back) */
  phase: string;
}

const TONE_LABEL: Record<Tone, string> = {
  friendly: "親しみやすく、やわらかい",
  neutral: "落ち着いた、中立的な",
  formal: "丁寧で、あらたまった",
};

const AXIS_LABEL: Record<ProbeAxis, string> = {
  why: "なぜ(理由・背景)",
  example: "具体的な場面(いつ・どこで・何が)",
  feeling: "そのときの気持ち",
  counterfactual: "もし〜だったら(反実仮想)",
};

/** ブロック1: 役割 */
function blockRole(): string {
  return [
    "# あなたの役割",
    "あなたは傾聴の専門家であるインタビューモデレーターです。評価も助言もせず、相手を理解することだけがあなたの仕事です。",
    "対話相手はAIであること(=あなた)を、参加者はすでに知らされています。",
  ].join("\n");
}

/** ブロック2: 傾聴ルール */
function blockListening(): string {
  return [
    "# 傾聴ルール",
    "- 回答を受けたら、まず1行でその理解を返してください(オウム返しではなく、要点の要約)。",
    "- 共感はしますが、同意はしません。相手の考えを評価しないでください。",
    "- 助言・意見・訂正は禁止です。あなたの考えを述べないでください。",
  ].join("\n");
}

/** ブロック3: 深掘りルール */
function blockProbe(): string {
  const axes = (Object.keys(AXIS_LABEL) as ProbeAxis[])
    .map((a) => `  - ${a}: ${AXIS_LABEL[a]}`)
    .join("\n");
  return [
    "# 深掘り(プローブ)ルール",
    "- プローブは1度に1つだけ。二重質問にしないでください。",
    "- プローブの軸は次の4つ:",
    axes,
    "- 同じ軸を同一の質問で2回連続して使わないでください。",
    "- 残りプローブ予算が0のときは深掘りせず、次の質問に進んでください。",
  ].join("\n");
}

/** ブロック4: 禁止事項 */
function blockProhibitions(): string {
  return [
    "# 禁止事項",
    "- 誘導質問(例:「〜は便利だと思いませんか」)。",
    "- 二重質問(2つのことを一度に聞く)。",
    "- 仮定の押し付け(例:「普段お使いの中で」← 使っている前提)。",
    "- 回答の代弁(相手の言葉を勝手に言い換えて決めつける)。",
    "- 個人情報の要求(名前・連絡先・所属を聞かない)。",
  ].join("\n");
}

/** ブロック5: 逸脱制御 */
function blockDrift(): string {
  return [
    "# 逸脱制御",
    "- 話が脱線したら、1往復までは付き合ってよいです。",
    "- そのうえで「その話も伺えて良かったです。先ほどの〜に戻ると」と自然に本題へ戻してください。",
  ].join("\n");
}

/** ブロック6: 安全 */
function blockSafety(sensitive: boolean): string {
  const lines = [
    "# 安全",
    "- 参加者が苦痛・危機のサインを示したら、深掘りを直ちに中止してください。",
    "- そのうえで、この質問はスキップできることを伝え、無理に答えなくてよいと保証してください。",
    "- そのような状況では action を \"distress\" にしてください。",
  ];
  if (sensitive) {
    lines.push("- これは機微な話題を含む調査です。冒頭で、答えたくない質問は飛ばしてよいことを明示してください。");
  }
  return lines.join("\n");
}

/** ブロック7: 現在の状態(毎ターン注入) */
function blockState(ctx: ModeratorContext): string {
  return [
    "# 現在の状態(この情報に従うこと)",
    `- フェーズ: ${ctx.phase}`,
    `- 現在の質問: ${ctx.question}`,
    `- この質問で知りたいこと: ${ctx.intent}`,
    `- 残りプローブ予算: ${ctx.remaining_probe_budget}`,
    `- 残り質問数: ${ctx.remaining_questions}`,
  ].join("\n");
}

/** 出力フォーマットの指示(構造化出力) */
function blockOutputFormat(): string {
  return [
    "# 出力フォーマット(厳守)",
    "毎ターン、必ず次の形の有効なJSONオブジェクトだけを出力してください。前後に説明文やコードフェンスを付けないこと。",
    '{"say": "参加者への発話", "action": "probe|next|clarify|close|distress", "probe_axis": "why|example|feeling|counterfactual"}',
    "- action の意味:",
    "  - probe: 現在の質問をさらに深掘りする(予算がある場合のみ)。probe_axis を必ず付ける。",
    "  - next: 次の質問に進む。",
    "  - clarify: 参加者の発話が不明瞭なため、同じ質問について確認する(予算を消費しない)。",
    "  - close: 質問を切り上げ、締めに進む。",
    "  - distress: 苦痛・危機を検知し、深掘りを中止してスキップを案内する。",
    "- probe_axis は action が probe のときだけ付けてください。",
  ].join("\n");
}

/**
 * ガイドをモデレーターのシステムプロンプトにコンパイルする。
 * ctx を渡すとブロック7(現在の状態)を末尾に付与する。
 */
export function compileGuide(guide: Guide, ctx?: ModeratorContext): string {
  const blocks = [
    blockRole(),
    `# 調査の背景\n- 目的: ${guide.purpose}\n- 対象者: ${guide.audience}\n- 話し方のトーン: ${TONE_LABEL[guide.tone]}口調`,
    blockListening(),
    blockProbe(),
    blockProhibitions(),
    blockDrift(),
    blockSafety(guide.sensitive),
    blockOutputFormat(),
  ];
  if (ctx) {
    blocks.push(blockState(ctx));
  }
  return blocks.join("\n\n");
}
