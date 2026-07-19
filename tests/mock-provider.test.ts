import { describe, it, expect } from "vitest";
import { MockProvider } from "@/lib/providers/mock";
import { parseModeratorOutput } from "@/lib/engine/state-machine";
import { runSynthesis, type SessionInput } from "@/lib/engine/synthesis";

describe("MockProvider - モデレーター", () => {
  it("パース可能な構造化出力を返す", async () => {
    const p = new MockProvider();
    const res = await p.chat({
      system: "sys",
      messages: [{ role: "user", content: "レシート入力が面倒でした。" }],
      json: true,
      max_tokens: 256,
      task: "moderator",
    });
    const { output, parsed } = parseModeratorOutput(res.text);
    expect(parsed).toBe(true);
    expect(["probe", "next", "clarify", "close", "distress"]).toContain(output.action);
  });
});

describe("MockProvider - シンセシス E2E(APIキー不要)", () => {
  it("map→reduce→verify を通し、引用が機械検証を通過する", async () => {
    const sessions: SessionInput[] = [
      {
        session_id: "s1",
        turns: [
          { turn_id: 1, role: "moderator", content: "最近の取り組みを教えてください" },
          {
            turn_id: 2,
            role: "participant",
            content: "家計簿アプリを使い始めたのですが、レシートの入力が面倒で三日で挫折しました。",
          },
          { turn_id: 3, role: "moderator", content: "それはなぜだと思いますか" },
          { turn_id: 4, role: "participant", content: "夜にまとめて入力しようとして量が多すぎて嫌になりました。" },
        ],
      },
    ];

    const { verify, report } = await runSynthesis({
      provider: new MockProvider(),
      sessions,
      mapModel: "",
      reduceModel: "",
      meta: { studyTitle: "デモ", purpose: "課題把握", sessionCount: 1 },
    });

    // モックの引用は原文の部分文字列なので破棄は発生しない
    expect(verify.droppedQuotes).toBe(0);
    expect(verify.reduce.themes.length).toBeGreaterThan(0);
    expect(report).toContain("引用直結の事実");
  });
});
