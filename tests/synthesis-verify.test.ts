import { describe, it, expect } from "vitest";
import { verifySynthesis, generateReport, type ReduceResult } from "@/lib/engine/synthesis";

// ゴールデンケース用の原文
const turnContent = new Map<number, string>([
  [1, "レシートの入力が面倒で三日で挫折しました。"],
  [2, "カテゴリ分けで手が止まりました。"],
]);

describe("verifySynthesis - 引用機械検証(ゴールデンケース)", () => {
  it("正しい引用(原文の部分文字列)は保持される", () => {
    const reduce: ReduceResult = {
      themes: [
        {
          title: "入力負担",
          description: "入力の手間が離脱要因",
          prevalence: "1/1 sessions",
          supporting: [{ session_id: "s1", turn_id: 1, quote: "入力が面倒で三日で挫折" }],
        },
      ],
      tensions: [],
      outliers: [],
      answers_to_purpose: "回答",
    };
    const v = verifySynthesis(reduce, turnContent);
    expect(v.reduce.themes.length).toBe(1);
    expect(v.droppedQuotes).toBe(0);
    expect(v.droppedThemes).toBe(0);
  });

  it("改変された引用は破棄される", () => {
    const reduce: ReduceResult = {
      themes: [
        {
          title: "入力負担",
          description: "…",
          prevalence: "1/1 sessions",
          // 「面倒」を「大変」に改変 → 原文に存在しない
          supporting: [{ session_id: "s1", turn_id: 1, quote: "入力が大変で三日で挫折" }],
        },
      ],
      tensions: [],
      outliers: [],
      answers_to_purpose: "回答",
    };
    const v = verifySynthesis(reduce, turnContent);
    expect(v.droppedQuotes).toBe(1);
    // supporting が空になったのでテーマごと除外
    expect(v.droppedThemes).toBe(1);
    expect(v.reduce.themes.length).toBe(0);
    expect(v.footnotes.length).toBeGreaterThan(0);
  });

  it("存在しない引用(別turn_id・原文にない)は破棄される", () => {
    const reduce: ReduceResult = {
      themes: [
        {
          title: "架空",
          description: "…",
          prevalence: "1/1 sessions",
          supporting: [{ session_id: "s1", turn_id: 99, quote: "まったく言っていないこと" }],
        },
      ],
      tensions: [],
      outliers: [],
      answers_to_purpose: "回答",
    };
    const v = verifySynthesis(reduce, turnContent);
    expect(v.droppedQuotes).toBe(1);
    expect(v.reduce.themes.length).toBe(0);
  });

  it("一部の引用のみ不正な場合、正しい引用だけ残りテーマは保持される", () => {
    const reduce: ReduceResult = {
      themes: [
        {
          title: "混在",
          description: "…",
          prevalence: "1/1 sessions",
          supporting: [
            { session_id: "s1", turn_id: 1, quote: "入力が面倒で三日で挫折" }, // 正
            { session_id: "s1", turn_id: 2, quote: "存在しない引用テキスト" }, // 誤
          ],
        },
      ],
      tensions: [],
      outliers: [],
      answers_to_purpose: "回答",
    };
    const v = verifySynthesis(reduce, turnContent);
    expect(v.droppedQuotes).toBe(1);
    expect(v.droppedThemes).toBe(0);
    expect(v.reduce.themes[0].supporting.length).toBe(1);
  });
});

describe("generateReport - 2層構造", () => {
  it("引用直結の事実と解釈仮説の2層を含む", () => {
    const v = verifySynthesis(
      {
        themes: [
          {
            title: "入力負担",
            description: "入力の手間が離脱要因",
            prevalence: "1/1 sessions",
            supporting: [{ session_id: "s1", turn_id: 1, quote: "入力が面倒で三日で挫折" }],
          },
        ],
        tensions: ["価格 vs 手間"],
        outliers: ["少数の熱心なユーザー"],
        answers_to_purpose: "入力負担が主要因",
      },
      turnContent,
    );
    const md = generateReport(v, {
      studyTitle: "テスト調査",
      purpose: "課題把握",
      sessionCount: 1,
    });
    expect(md).toContain("引用直結の事実");
    expect(md).toContain("解釈仮説");
    expect(md).toContain("入力が面倒で三日で挫折");
    expect(md).toContain("#turn-1"); // アンカーリンク
    expect(md).toContain("品質注記");
  });
});
