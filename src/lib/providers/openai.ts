// OpenAI 互換API実装(base URL 設定で OpenAI / OpenRouter / Ollama / ローカルをカバー)
import type { ChatOpts, ChatResult, LLMProvider } from "./types";

interface OpenAICompatProviderConfig {
  apiKey: string;
  /** モデル識別子(呼び出し側が指定) */
  model: string;
  /** base URL(例: https://api.openai.com/v1 やローカルの互換エンドポイント) */
  baseUrl: string;
}

export class OpenAICompatProvider implements LLMProvider {
  readonly kind = "openai";
  private cfg: OpenAICompatProviderConfig;

  constructor(cfg: OpenAICompatProviderConfig) {
    this.cfg = cfg;
  }

  async chat(opts: ChatOpts): Promise<ChatResult> {
    const baseUrl = this.cfg.baseUrl.replace(/\/$/, "");

    const body: Record<string, unknown> = {
      model: this.cfg.model,
      max_tokens: opts.max_tokens,
      messages: [
        { role: "system", content: opts.system },
        ...opts.messages.map((m) => ({ role: m.role, content: m.content })),
      ],
    };
    // 互換エンドポイントがJSONモードに対応していれば利用する
    if (opts.json) {
      body.response_format = { type: "json_object" };
    }

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.cfg.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI互換API エラー (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as {
      choices: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };

    const text = data.choices?.[0]?.message?.content ?? "";

    return {
      text,
      usage: {
        input_tokens: data.usage?.prompt_tokens ?? 0,
        output_tokens: data.usage?.completion_tokens ?? 0,
      },
    };
  }
}
