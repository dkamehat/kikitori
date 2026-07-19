// モックプロバイダ(デモモード用)
// APIキーなしで E2E 動作・テストを可能にするため、決め打ちの深掘り応答と
// シンセシスを返す。引用は必ず入力の原文の部分文字列を使い、機械検証を通す。
import type { ChatOpts, ChatResult, LLMProvider, Msg } from "./types";

/** 決め打ちの深掘り応答(軸: なぜ / 具体例 / 気持ち) */
const PROBE_REPLIES = [
  { say: "なるほど、そう感じられたのですね。差し支えなければ、そのときの状況をもう少し具体的に教えていただけますか。", axis: "example" as const },
  { say: "ありがとうございます。それはどうしてだと思われますか。", axis: "why" as const },
  { say: "そのとき、どんなお気持ちでしたか。", axis: "feeling" as const },
];

const NEXT_REPLY = "よく分かりました。ありがとうございます。";

/** 参加者の最新発話の長さから、決め打ちの引用長を決める */
function pickQuote(content: string): string {
  const trimmed = content.trim();
  if (trimmed.length <= 24) return trimmed;
  // 文の区切りがあればそこまで、なければ先頭24文字
  const period = trimmed.search(/[。.!?！?]/);
  if (period > 0 && period <= 40) return trimmed.slice(0, period + 1);
  return trimmed.slice(0, 24);
}

function lastUserContent(messages: Msg[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "user") return messages[i].content;
  }
  return "";
}

function tryParse<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export class MockProvider implements LLMProvider {
  readonly kind = "mock";

  async chat(opts: ChatOpts): Promise<ChatResult> {
    const task = opts.task ?? "generic";
    let text: string;
    if (task === "moderator") {
      text = this.moderator(opts);
    } else if (task === "map") {
      text = this.map(opts);
    } else if (task === "reduce") {
      text = this.reduce(opts);
    } else {
      text = "(モックプロバイダ)";
    }
    // トークン使用量は概算(文字数ベース)で返す
    const inputChars = opts.system.length + opts.messages.reduce((a, m) => a + m.content.length, 0);
    return {
      text,
      usage: {
        input_tokens: Math.ceil(inputChars / 2),
        output_tokens: Math.ceil(text.length / 2),
      },
    };
  }

  private moderator(opts: ChatOpts): string {
    const userTurns = opts.messages.filter((m) => m.role === "user").length;
    // 最初の参加者発話に対しては1度だけ深掘りし、以降は次へ進む(決め打ち)。
    if (userTurns <= 1) {
      const p = PROBE_REPLIES[0];
      return JSON.stringify({ say: p.say, action: "probe", probe_axis: p.axis });
    }
    return JSON.stringify({ say: NEXT_REPLY, action: "next" });
  }

  private map(opts: ChatOpts): string {
    const raw = lastUserContent(opts.messages);
    const parsed = tryParse<{ turns: Array<{ turn_id: number; role: string; content: string }> }>(raw);
    const turns = parsed?.turns ?? [];
    const participantTurns = turns.filter((t) => t.role === "participant" && t.content.trim().length > 0);
    const keyPoints = participantTurns.slice(0, 2).map((t) => ({
      point: "参加者が具体的な体験を語った",
      quote: pickQuote(t.content),
      turn_id: t.turn_id,
    }));
    return JSON.stringify({
      session_summary: "参加者は自身の体験と、その背景にある動機を具体的に語った。",
      key_points: keyPoints,
      sentiment: "中立〜前向き",
      surprises: participantTurns.length > 0 ? ["想定していなかった利用場面が語られた"] : [],
    });
  }

  private reduce(opts: ChatOpts): string {
    const raw = lastUserContent(opts.messages);
    const parsed = tryParse<{
      sessions: Array<{
        session_id: string;
        key_points: Array<{ point: string; quote: string; turn_id: number }>;
      }>;
    }>(raw);
    const sessions = parsed?.sessions ?? [];
    const supporting: Array<{ session_id: string; turn_id: number; quote: string }> = [];
    for (const s of sessions) {
      for (const kp of s.key_points) {
        supporting.push({ session_id: s.session_id, turn_id: kp.turn_id, quote: kp.quote });
      }
    }
    const total = sessions.length;
    return JSON.stringify({
      themes: [
        {
          title: "具体的な利用体験に根ざした動機",
          description: "参加者は抽象的な評価ではなく、実際の場面に基づいて語る傾向があった。",
          prevalence: `${total}/${total} sessions`,
          supporting,
        },
      ],
      tensions: [],
      outliers: [],
      answers_to_purpose: "調査目的に対し、参加者の動機は具体的な体験に強く結びついていることが示された。",
    });
  }
}
