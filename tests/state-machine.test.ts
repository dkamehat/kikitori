import { describe, it, expect } from "vitest";
import {
  initialState,
  giveConsent,
  reconcile,
  applySkip,
  parseModeratorOutput,
  buildContext,
  isDone,
} from "@/lib/engine/state-machine";
import type { Guide } from "@/lib/types";

const guide: Guide = {
  purpose: "テスト",
  audience: "テスト対象",
  tone: "neutral",
  locale: "ja",
  sensitive: false,
  closing_question: true,
  questions: [
    { key: "q1", text: "質問1", probe_budget: 1, intent: "i1" },
    { key: "q2", text: "質問2", probe_budget: 0, intent: "i2" },
  ],
};

describe("giveConsent", () => {
  it("consent から最初の質問へ遷移する", () => {
    const s = giveConsent(initialState(), guide);
    expect(s.phase).toBe("question");
    expect(s.questionIndex).toBe(0);
  });
});

describe("reconcile - プローブ予算の強制", () => {
  it("予算内の probe は許可されカウントが増える", () => {
    const s = giveConsent(initialState(), guide); // q1, budget 1
    const r = reconcile(s, guide, "probe");
    expect(r.effectiveAction).toBe("probe");
    expect(r.state.probeCount).toBe(1);
    expect(r.forcedNext).toBe(false);
  });

  it("予算超過の probe は next に強制訂正される", () => {
    let s = giveConsent(initialState(), guide);
    s = reconcile(s, guide, "probe").state; // 予算1を消費
    const r = reconcile(s, guide, "probe"); // 2回目は超過
    expect(r.effectiveAction).toBe("next");
    expect(r.forcedNext).toBe(true);
    expect(r.state.questionIndex).toBe(1); // 次の質問へ
    expect(r.state.probeCount).toBe(0);
  });

  it("next は次の質問へ進み、最終質問後は closing へ", () => {
    let s = giveConsent(initialState(), guide);
    s = reconcile(s, guide, "next").state; // q1 -> q2
    expect(s.questionIndex).toBe(1);
    const r = reconcile(s, guide, "next"); // q2 -> closing
    expect(r.state.phase).toBe("closing");
  });

  it("clarify は予算を消費せず同じ質問に留まる", () => {
    const s = giveConsent(initialState(), guide);
    const r = reconcile(s, guide, "clarify");
    expect(r.state.phase).toBe("question");
    expect(r.state.questionIndex).toBe(0);
    expect(r.state.probeCount).toBe(0);
  });
});

describe("reconcile - distress", () => {
  it("distress で当該質問の probe 予算が 0 に落ちる", () => {
    const s = giveConsent(initialState(), guide);
    const r = reconcile(s, guide, "distress");
    expect(r.effectiveAction).toBe("distress");
    expect(r.state.probeBudgetOverride).toBe(0);
    // 以後 probe は超過扱いで next に強制される
    const r2 = reconcile(r.state, guide, "probe");
    expect(r2.forcedNext).toBe(true);
    expect(r2.effectiveAction).toBe("next");
  });
});

describe("applySkip", () => {
  it("スキップは次の質問へ進める", () => {
    const s = giveConsent(initialState(), guide);
    const s2 = applySkip(s, guide);
    expect(s2.questionIndex).toBe(1);
  });
});

describe("フェーズ遷移: closing -> summary_back -> done", () => {
  it("closing の応答で summary_back、さらに done へ", () => {
    let s = giveConsent(initialState(), guide);
    s = reconcile(s, guide, "close").state; // -> closing
    expect(s.phase).toBe("closing");
    s = reconcile(s, guide, "close").state; // -> summary_back
    expect(s.phase).toBe("summary_back");
    s = reconcile(s, guide, "close").state; // -> done
    expect(s.phase).toBe("done");
    expect(isDone(s)).toBe(true);
  });
});

describe("closing_question=false のガイド", () => {
  it("最終質問後は summary_back へ直行する", () => {
    const g2: Guide = { ...guide, closing_question: false };
    let s = giveConsent(initialState(), g2);
    s = reconcile(s, g2, "next").state; // q1->q2
    s = reconcile(s, g2, "next").state; // q2-> summary_back
    expect(s.phase).toBe("summary_back");
  });
});

describe("parseModeratorOutput", () => {
  it("正しいJSONをパースする", () => {
    const { output, parsed } = parseModeratorOutput('{"say":"なるほど","action":"probe","probe_axis":"why"}');
    expect(parsed).toBe(true);
    expect(output.action).toBe("probe");
    expect(output.probe_axis).toBe("why");
  });

  it("コードフェンス付きでもパースできる", () => {
    const raw = "```json\n{\"say\":\"はい\",\"action\":\"next\"}\n```";
    const { output, parsed } = parseModeratorOutput(raw);
    expect(parsed).toBe(true);
    expect(output.action).toBe("next");
  });

  it("パース不能時は next にフォールバックする", () => {
    const { output, parsed } = parseModeratorOutput("これはJSONではありません");
    expect(parsed).toBe(false);
    expect(output.action).toBe("next");
  });

  it("不正な action は却下されフォールバックする", () => {
    const { parsed, output } = parseModeratorOutput('{"say":"x","action":"invalid"}');
    expect(parsed).toBe(false);
    expect(output.action).toBe("next");
  });
});

describe("buildContext", () => {
  it("残りプローブ予算と残り質問数を正しく計算する", () => {
    const s = giveConsent(initialState(), guide);
    const ctx = buildContext(s, guide);
    expect(ctx.remaining_probe_budget).toBe(1);
    expect(ctx.remaining_questions).toBe(1);
    expect(ctx.question).toBe("質問1");
  });
});
