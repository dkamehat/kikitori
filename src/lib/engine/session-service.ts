// セッションのオーケストレータ(状態機械 + LLM + DB を束ねる)
// 参加者の1発話を受けて、モデレーター応答を生成し、進行状態を確定・保存する。
import { randomUUID } from "node:crypto";
import type { Guide, ModeratorActionKind } from "../types";
import {
  createSession,
  getSessionByToken,
  getStudy,
  addTurn,
  listTurns,
  updateSessionState,
  type SessionRow,
  type StudyRow,
  type TurnRow,
} from "../db";
import { createProvider } from "../providers";
import type { Msg } from "../providers/types";
import { compileGuide } from "./guide-compiler";
import {
  initialState,
  giveConsent,
  buildContext,
  parseModeratorOutput,
  reconcile,
  applySkip,
  isDone,
  type EngineState,
} from "./state-machine";

/** 参加者に見せる同意文(AI開示・データ用途・撤回方法を含む。省略不可) */
export function consentText(study: StudyRow): string {
  const g = study.guide;
  return [
    "はじめる前に、いくつか大切なお知らせです。",
    "",
    "・この対話の相手は人間ではなく、AIです。",
    `・目的: ${g.purpose}`,
    "・いただいた回答は、この調査の分析にのみ使われます。個人を特定する情報(氏名・連絡先など)はお聞きしません。",
    "・答えたくない質問は、いつでも「スキップ」できます。",
    "・回答の撤回・削除をご希望の場合は、調査の実施者にお申し付けください。",
    "",
    "以上にご同意いただけましたら、「同意して始める」を押してください。",
  ].join("\n");
}

/** モデレーターの最初の挨拶 + 第1問 */
function introText(guide: Guide): string {
  const first = guide.questions[0];
  const opener = "ご協力ありがとうございます。あなたのペースで、思ったことをそのままお聞かせください。";
  const safety = guide.sensitive
    ? "\n\n答えづらい質問は、遠慮なく飛ばしてくださって大丈夫です。"
    : "";
  return `${opener}${safety}\n\n${first ? first.text : ""}`;
}

/** セッションを開始する(participant_token を発行) */
export function startSession(studyId: string): { token: string; consent: string } | null {
  const study = getStudy(studyId);
  if (!study) return null;
  const token = randomUUID();
  createSession(studyId, token, initialState());
  return { token, consent: consentText(study) };
}

/** LLMに渡す会話履歴を組み立てる(直近 maxTurns 件、system 行は除外) */
function buildMessages(turns: TurnRow[], maxTurns = 12): Msg[] {
  const dialog = turns.filter((t) => t.role === "moderator" || t.role === "participant");
  const recent = dialog.slice(-maxTurns);
  return recent.map((t) => ({
    role: t.role === "participant" ? "user" : "assistant",
    content: t.content,
  }));
}

/** ここまでの参加者発話から要約を組み立てる(summary_back 用・要検証層) */
function buildSummaryBack(turns: TurnRow[]): string {
  const answers = turns
    .filter((t) => t.role === "participant")
    .map((t) => t.content.trim())
    .filter((c) => c.length > 0);
  const bullets = answers.map((a) => `・${a.length > 60 ? a.slice(0, 60) + "…" : a}`).join("\n");
  return [
    "ここまでのお話を、私はこう理解しました。もし違っていたら教えてください。",
    "",
    bullets,
    "",
    "認識に誤りがあれば、遠慮なく訂正してください。",
  ].join("\n");
}

/** 参加者ターン処理の結果 */
export interface TurnOutcome {
  /** モデレーターの発話(複数になり得る) */
  moderator: string[];
  /** 現在のフェーズ */
  phase: EngineState["phase"];
  /** 完了したか */
  done: boolean;
  /** コードが確定したアクション(デバッグ・監査用) */
  action?: ModeratorActionKind;
  /** 進捗表示用: 現在の質問インデックス(0始まり) */
  question_index?: number;
  /** 進捗表示用: 総質問数 */
  total_questions?: number;
}

/** 進捗表示用のフィールドを組み立てる */
function progressFields(guide: Guide, state: EngineState): { question_index: number; total_questions: number } {
  return {
    question_index: Math.min(state.questionIndex, guide.questions.length),
    total_questions: guide.questions.length,
  };
}

/** 現在の質問キー */
function currentQuestionKey(state: EngineState, guide: Guide): string | null {
  if (state.phase === "question") {
    const q = guide.questions[state.questionIndex];
    return q ? q.key : null;
  }
  if (state.phase === "closing") return "__closing__";
  if (state.phase === "summary_back") return "__summary__";
  return null;
}

/**
 * 参加者の1発話(または同意・スキップ)を処理し、モデレーター応答を返す。
 */
export async function processParticipantTurn(input: {
  token: string;
  content?: string;
  /** 同意フラグ(consent フェーズで必須) */
  consent?: boolean;
  /** スキップ操作 */
  skip?: boolean;
}): Promise<TurnOutcome | { error: string }> {
  const session = getSessionByToken(input.token);
  if (!session) return { error: "セッションが見つかりません。" };
  const study = getStudy(session.study_id);
  if (!study) return { error: "調査が見つかりません。" };

  let state = session.state;

  if (isDone(state)) {
    return { moderator: [], phase: "done", done: true, ...progressFields(study.guide, state) };
  }

  // --- 同意フェーズ ---
  if (state.phase === "consent") {
    if (!input.consent) {
      return { moderator: [consentText(study)], phase: "consent", done: false, ...progressFields(study.guide, state) };
    }
    state = giveConsent(state, study.guide);
    const intro = state.phase === "question" ? introText(study.guide) : buildSummaryBack([]);
    addTurn({
      session_id: session.id,
      role: "moderator",
      content: intro,
      question_key: currentQuestionKey(state, study.guide),
      meta: { intro: true },
    });
    updateSessionState(session.id, state);
    return { moderator: [intro], phase: state.phase, done: false, ...progressFields(study.guide, state) };
  }

  // --- スキップ操作 ---
  if (input.skip && state.phase === "question") {
    const qKey = currentQuestionKey(state, study.guide);
    addTurn({
      session_id: session.id,
      role: "system",
      content: "(参加者がこの質問をスキップしました)",
      question_key: qKey,
      meta: { skipped: true },
    });
    state = applySkip(state, study.guide);
    const outcome = await presentNextPrompt(session, study, state, "この質問はとばしますね。ご無理のない範囲で大丈夫です。");
    return outcome;
  }

  // --- 通常の発話 ---
  const content = (input.content ?? "").trim();
  if (!content) return { error: "発話内容が空です。" };

  // 参加者ターンを記録
  const qKey = currentQuestionKey(state, study.guide);
  addTurn({
    session_id: session.id,
    role: "participant",
    content,
    question_key: qKey,
    probe_depth: state.probeCount,
  });

  // closing / summary_back フェーズは機械的に進める(LLM不要)
  if (state.phase === "closing") {
    state = reconcile(state, study.guide, "close").state; // → summary_back
    const turns = listTurns(session.id);
    const summary = buildSummaryBack(turns);
    addTurn({
      session_id: session.id,
      role: "moderator",
      content: summary,
      question_key: "__summary__",
      meta: { action: "close" },
    });
    updateSessionState(session.id, state);
    return { moderator: [summary], phase: state.phase, done: false, action: "close", ...progressFields(study.guide, state) };
  }
  if (state.phase === "summary_back") {
    state = reconcile(state, study.guide, "close").state; // → done
    const closing = "貴重なお話を、最後までお聞かせいただきありがとうございました。";
    addTurn({ session_id: session.id, role: "moderator", content: closing, meta: { action: "close" } });
    updateSessionState(session.id, state, "done");
    return { moderator: [closing], phase: state.phase, done: true, action: "close", ...progressFields(study.guide, state) };
  }

  // --- 質問フェーズ: モデレーターLLMを呼ぶ ---
  const ctx = buildContext(state, study.guide);
  const system = compileGuide(study.guide, ctx);
  const turns = listTurns(session.id);
  const messages = buildMessages(turns);

  const provider = createProvider(study.model_config, study.model_config.dialogue_model ?? "");
  const res = await provider.chat({
    system,
    messages,
    json: true,
    max_tokens: 512,
    task: "moderator",
  });

  const { output } = parseModeratorOutput(res.text);
  const result = reconcile(state, study.guide, output.action);
  state = result.state;

  // 表示するモデレーター発話を確定する
  const moderatorTexts: string[] = [];
  const effective = result.effectiveAction;

  if (effective === "probe" || effective === "clarify" || effective === "distress") {
    // 現在の質問に留まる: LLM の発話をそのまま使う
    moderatorTexts.push(output.say);
    addTurn({
      session_id: session.id,
      role: "moderator",
      content: output.say,
      question_key: qKey,
      probe_depth: state.probeCount,
      meta: { action: effective, probe_axis: output.probe_axis, forced: result.forcedNext },
    });
    updateSessionState(session.id, state);
    return { moderator: moderatorTexts, phase: state.phase, done: false, action: effective, ...progressFields(study.guide, state) };
  }

  // next / close: LLM の相槌 + 次のプロンプトを提示
  const bridge = output.say && output.say.length <= 200 ? output.say : "ありがとうございます。";
  moderatorTexts.push(bridge);
  addTurn({
    session_id: session.id,
    role: "moderator",
    content: bridge,
    meta: { action: effective, forced: result.forcedNext },
  });

  const outcome = await presentNextPrompt(session, study, state, null);
  return {
    moderator: [...moderatorTexts, ...outcome.moderator],
    phase: outcome.phase,
    done: outcome.done,
    action: effective,
    question_index: outcome.question_index,
    total_questions: outcome.total_questions,
  };
}

/**
 * 次に提示すべきプロンプト(次の質問 / 締めの質問 / 要約返し)を出力する。
 * bridge があれば先頭に付ける。
 */
async function presentNextPrompt(
  session: SessionRow,
  study: StudyRow,
  state: EngineState,
  bridge: string | null,
): Promise<TurnOutcome> {
  const texts: string[] = [];
  if (bridge) {
    texts.push(bridge);
    addTurn({ session_id: session.id, role: "moderator", content: bridge, meta: { bridge: true } });
  }

  if (state.phase === "question") {
    const q = study.guide.questions[state.questionIndex];
    const prompt = q ? q.text : "";
    texts.push(prompt);
    addTurn({
      session_id: session.id,
      role: "moderator",
      content: prompt,
      question_key: q ? q.key : null,
      meta: { prompt: true },
    });
    updateSessionState(session.id, state);
    return { moderator: texts, phase: state.phase, done: false, ...progressFields(study.guide, state) };
  }

  if (state.phase === "closing") {
    const ctx = buildContext(state, study.guide);
    texts.push(ctx.question);
    addTurn({
      session_id: session.id,
      role: "moderator",
      content: ctx.question,
      question_key: "__closing__",
      meta: { prompt: true },
    });
    updateSessionState(session.id, state);
    return { moderator: texts, phase: state.phase, done: false, ...progressFields(study.guide, state) };
  }

  if (state.phase === "summary_back") {
    const turns = listTurns(session.id);
    const summary = buildSummaryBack(turns);
    texts.push(summary);
    addTurn({
      session_id: session.id,
      role: "moderator",
      content: summary,
      question_key: "__summary__",
      meta: { prompt: true },
    });
    updateSessionState(session.id, state);
    return { moderator: texts, phase: state.phase, done: false, ...progressFields(study.guide, state) };
  }

  // done
  updateSessionState(session.id, state, "done");
  return { moderator: texts, phase: state.phase, done: true, ...progressFields(study.guide, state) };
}
