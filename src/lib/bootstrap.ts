// 起動時の初期化(テンプレシード + デモモードのサンプルStudy自動シード)
import {
  countTemplates,
  upsertTemplate,
  listStudies,
  createStudy,
  createSession,
  addTurn,
  updateSessionState,
  type StudyRow,
} from "./db";
import { SEED_TEMPLATES } from "./templates";
import { isDemoMode } from "./providers";
import type { ModelConfig } from "./types";
import { initialState, giveConsent, type EngineState } from "./engine/state-machine";
import { randomUUID } from "node:crypto";

let _booted = false;

/** テンプレシード + デモシードを冪等に実行する */
export function bootstrap(): void {
  if (_booted) return;
  _booted = true;

  // テンプレートが空ならシード
  if (countTemplates() === 0) {
    for (const t of SEED_TEMPLATES) upsertTemplate(t);
  }

  if (isDemoMode()) {
    seedDemoStudy();
  }
}

/** デモ用のサンプルStudy(+ 完了済みサンプルセッション)を1つだけ作る */
function seedDemoStudy(): void {
  const existing = listStudies();
  if (existing.some((s) => s.title.startsWith("【デモ】"))) return;

  const template = SEED_TEMPLATES[0];
  const modelConfig: ModelConfig = { provider: "mock", price_tier: "economy" };

  const study = createStudy({
    title: "【デモ】新しい家計管理ツールの顧客発見",
    purpose: template.guide.purpose,
    audience: "家計管理に悩む20〜40代",
    guide: { ...template.guide, audience: "家計管理に悩む20〜40代" },
    model_config: modelConfig,
    status: "live",
    locale: "ja",
  });

  // サンプル参加者の会話を1本、完了状態で流し込む
  seedDemoSession(study);
}

/** デモ用の完成済みセッションを1本投入する */
function seedDemoSession(study: StudyRow): void {
  const token = `demo-${randomUUID().slice(0, 8)}`;
  let state: EngineState = initialState();
  const session = createSession(study.id, token, state);

  // 同意 → 質問開始
  state = giveConsent(state, study.guide);
  updateSessionState(session.id, state);

  // 決め打ちの一問一答(引用検証を通すため participant の原文を保持)
  const scripted: Array<{ q: string; a: string }> = [
    {
      q: study.guide.questions[0].text,
      a: "先月、家計簿アプリを使い始めたのですが、レシートの入力が面倒で三日で挫折しました。結局また使わなくなってしまいました。",
    },
    {
      q: study.guide.questions[1].text,
      a: "夜に一週間分のレシートをまとめて入力しようとして、量が多すぎて嫌になった、という流れでした。",
    },
    {
      q: study.guide.questions[2].text,
      a: "いちばん大変だったのは、カテゴリ分けです。この支出はどっちだろうと迷って手が止まりました。",
    },
  ];

  for (const step of scripted) {
    addTurn({ session_id: session.id, role: "moderator", content: step.q, meta: { demo: true } });
    addTurn({ session_id: session.id, role: "participant", content: step.a, meta: { demo: true } });
  }

  // 完了状態にする
  updateSessionState(session.id, { ...state, phase: "done" }, "done");
}
