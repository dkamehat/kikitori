import { describe, it, expect } from "vitest";
import { compileGuide, type ModeratorContext } from "@/lib/engine/guide-compiler";
import type { Guide } from "@/lib/types";

const guide: Guide = {
  purpose: "顧客の課題を理解する",
  audience: "個人開発者",
  tone: "friendly",
  locale: "ja",
  sensitive: false,
  closing_question: true,
  questions: [
    { key: "q1", text: "最近の取り組みを教えてください", probe_budget: 2, intent: "文脈把握" },
  ],
};

describe("compileGuide", () => {
  it("7ブロックの主要素をすべて含む", () => {
    const prompt = compileGuide(guide);
    expect(prompt).toContain("あなたの役割");
    expect(prompt).toContain("傾聴ルール");
    expect(prompt).toContain("深掘り");
    expect(prompt).toContain("禁止事項");
    expect(prompt).toContain("逸脱制御");
    expect(prompt).toContain("安全");
    // 出力フォーマット(構造化出力)の指示
    expect(prompt).toContain('"action"');
    // 目的・対象者が反映される
    expect(prompt).toContain("顧客の課題を理解する");
    expect(prompt).toContain("個人開発者");
  });

  it("決定的である(同じ入力で同じ出力)", () => {
    expect(compileGuide(guide)).toBe(compileGuide(guide));
  });

  it("機微な調査では冒頭の明示指示が入る", () => {
    const s = compileGuide({ ...guide, sensitive: true });
    expect(s).toContain("機微な話題");
  });

  it("コンテキストを渡すとブロック7(現在の状態)が付与される", () => {
    const ctx: ModeratorContext = {
      question: "最近の取り組みを教えてください",
      intent: "文脈把握",
      remaining_probe_budget: 2,
      remaining_questions: 3,
      phase: "question",
    };
    const s = compileGuide(guide, ctx);
    expect(s).toContain("現在の状態");
    expect(s).toContain("残りプローブ予算: 2");
    expect(s).toContain("残り質問数: 3");
  });
});
