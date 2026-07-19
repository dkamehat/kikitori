// セッションのステートマシン(ENGINE.md §4)
// consent → intro → Q[i](probe予算) → closing → summary_back → done
// 進行状態はコードが管理する。モデレーターLLMの構造化出力を検証し、
// 予算超過の probe は next に強制訂正、distress で当該質問の probe 予算を 0 にする。
import type { Guide, ModeratorActionKind, ModeratorOutput } from "../types";
import type { ModeratorContext } from "./guide-compiler";

/** フェーズ */
export type Phase = "consent" | "intro" | "question" | "closing" | "summary_back" | "done";

/** エンジンの進行状態(セッションに保存する) */
export interface EngineState {
  phase: Phase;
  /** 現在の質問のインデックス(questions 配列） */
  questionIndex: number;
  /** 現在の質問で使ったプローブ回数 */
  probeCount: number;
  /**
   * プローブ予算の上書き(distress 検知時に 0 を入れる)。
   * null の場合はガイドの probe_budget を使う。
   */
  probeBudgetOverride: number | null;
}

/** 初期状態(同意待ち) */
export function initialState(): EngineState {
  return {
    phase: "consent",
    questionIndex: 0,
    probeCount: 0,
    probeBudgetOverride: null,
  };
}

/** 現在の質問の実効プローブ予算 */
function effectiveBudget(state: EngineState, guide: Guide): number {
  if (state.probeBudgetOverride !== null) return state.probeBudgetOverride;
  const q = guide.questions[state.questionIndex];
  return q ? q.probe_budget : 0;
}

/** モデレーターへ渡す現在状態コンテキストを組み立てる(決定的) */
export function buildContext(state: EngineState, guide: Guide): ModeratorContext {
  const q = guide.questions[state.questionIndex];
  if (state.phase === "closing") {
    return {
      question: "ここまでお話しいただいた中で、言い残したことや、もっと伝えたいことはありますか?",
      intent: "本人が最も伝えたい、まだ出ていない事柄を引き出す",
      remaining_probe_budget: 0,
      remaining_questions: 0,
      phase: state.phase,
    };
  }
  if (state.phase === "summary_back") {
    return {
      question: "ここまでのお話の要約を提示し、認識が合っているか確認する",
      intent: "要約の誤りを本人に訂正してもらい、データ品質を高める",
      remaining_probe_budget: 0,
      remaining_questions: 0,
      phase: state.phase,
    };
  }
  return {
    question: q ? q.text : "",
    intent: q ? q.intent : "",
    remaining_probe_budget: Math.max(0, effectiveBudget(state, guide) - state.probeCount),
    remaining_questions: Math.max(0, guide.questions.length - state.questionIndex - 1),
    phase: state.phase,
  };
}

/** JSON文字列(コードフェンス等の混入も許容)から最初のJSONオブジェクトを取り出す */
function extractJsonObject(raw: string): string | null {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : raw;
  const start = candidate.indexOf("{");
  if (start < 0) return null;
  // 対応する閉じ括弧を探す(文字列内の括弧は無視)
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < candidate.length; i++) {
    const ch = candidate[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return candidate.slice(start, i + 1);
    }
  }
  return null;
}

const VALID_ACTIONS: ModeratorActionKind[] = ["probe", "next", "clarify", "close", "distress"];

/**
 * モデレーターの生出力をパースする。
 * パース不能・action不正のときは、進行を止めないため next にフォールバックする。
 */
export function parseModeratorOutput(raw: string): { output: ModeratorOutput; parsed: boolean } {
  const jsonStr = extractJsonObject(raw);
  if (jsonStr) {
    try {
      const obj = JSON.parse(jsonStr) as Partial<ModeratorOutput>;
      const action = obj.action;
      if (typeof obj.say === "string" && action && VALID_ACTIONS.includes(action)) {
        return {
          output: {
            say: obj.say,
            action,
            probe_axis: obj.probe_axis,
          },
          parsed: true,
        };
      }
    } catch {
      // fallthrough
    }
  }
  // フォールバック: 生テキストを say とし、安全側に next で進める
  return {
    output: { say: raw.trim(), action: "next" },
    parsed: false,
  };
}

/** reconcile の結果 */
export interface ReconcileResult {
  state: EngineState;
  /** コードが確定させた実効アクション */
  effectiveAction: ModeratorActionKind;
  /** 予算超過の probe を next に強制訂正したか */
  forcedNext: boolean;
}

/** 次の質問へ進める(質問がなければ closing / summary_back へ) */
function advanceQuestion(state: EngineState, guide: Guide): EngineState {
  const nextIndex = state.questionIndex + 1;
  if (nextIndex < guide.questions.length) {
    return { phase: "question", questionIndex: nextIndex, probeCount: 0, probeBudgetOverride: null };
  }
  return {
    phase: guide.closing_question ? "closing" : "summary_back",
    questionIndex: guide.questions.length,
    probeCount: 0,
    probeBudgetOverride: null,
  };
}

/**
 * モデレーターのアクションと現在状態から、コードが進行を確定させる。
 * ここがステートマシンの心臓部。LLMの提案は必ずこの関数を通す。
 */
export function reconcile(
  state: EngineState,
  guide: Guide,
  action: ModeratorActionKind,
): ReconcileResult {
  // 質問フェーズ以外は、参加者の1発話で機械的に次のフェーズへ進む
  if (state.phase === "closing") {
    return {
      state: { ...advanceQuestion(state, guide), phase: "summary_back" },
      effectiveAction: "close",
      forcedNext: false,
    };
  }
  if (state.phase === "summary_back") {
    return {
      state: { ...state, phase: "done" },
      effectiveAction: "close",
      forcedNext: false,
    };
  }
  if (state.phase !== "question") {
    // consent / intro / done で呼ばれた場合は状態を変えない
    return { state, effectiveAction: action, forcedNext: false };
  }

  // --- 質問フェーズ ---
  const budget = effectiveBudget(state, guide);

  switch (action) {
    case "distress":
      // 当該質問の probe 予算を 0 に落とす。発話はそのまま(スキップ案内)。
      return {
        state: { ...state, probeBudgetOverride: 0 },
        effectiveAction: "distress",
        forcedNext: false,
      };

    case "clarify":
      // 予算を消費せず同じ質問に留まる
      return { state, effectiveAction: "clarify", forcedNext: false };

    case "probe":
      if (state.probeCount < budget) {
        return {
          state: { ...state, probeCount: state.probeCount + 1 },
          effectiveAction: "probe",
          forcedNext: false,
        };
      }
      // 予算超過 → next に強制訂正
      return {
        state: advanceQuestion(state, guide),
        effectiveAction: "next",
        forcedNext: true,
      };

    case "close":
      return {
        state: {
          phase: guide.closing_question ? "closing" : "summary_back",
          questionIndex: guide.questions.length,
          probeCount: 0,
          probeBudgetOverride: null,
        },
        effectiveAction: "close",
        forcedNext: false,
      };

    case "next":
    default:
      return { state: advanceQuestion(state, guide), effectiveAction: "next", forcedNext: false };
  }
}

/**
 * 同意を受け取り、対話を開始する(consent → 最初の質問)。
 * 質問が無いガイドなら closing / summary_back へ。
 */
export function giveConsent(state: EngineState, guide: Guide): EngineState {
  if (state.phase !== "consent") return state;
  if (guide.questions.length === 0) {
    return {
      phase: guide.closing_question ? "closing" : "summary_back",
      questionIndex: 0,
      probeCount: 0,
      probeBudgetOverride: null,
    };
  }
  return { phase: "question", questionIndex: 0, probeCount: 0, probeBudgetOverride: null };
}

/**
 * 現在の質問をスキップする。Turn への記録は呼び出し側の責務。
 * 咎めずに次の質問(または締め)へ進める。
 */
export function applySkip(state: EngineState, guide: Guide): EngineState {
  if (state.phase !== "question") return state;
  return advanceQuestion(state, guide);
}

/** 対話が完了しているか */
export function isDone(state: EngineState): boolean {
  return state.phase === "done";
}
