// Anthropic ネイティブAPI実装(SDK非依存・fetch直叩き)
import type { ChatOpts, ChatResult, LLMProvider } from "./types";

interface AnthropicProviderConfig {
  apiKey: string;
  /** モデル識別子(呼び出し側が指定。コードには固定値を持たない) */
  model: string;
  /** base URL(既定はネイティブAPIのエンドポイント) */
  baseUrl?: string;
  /** APIバージョンヘッダ */
  apiVersion?: string;
}

const DEFAULT_BASE_URL = "https://api.anthropic.com";
const DEFAULT_API_VERSION = "2023-06-01";

export class AnthropicProvider implements LLMProvider {
  readonly kind = "anthropic";
  private cfg: AnthropicProviderConfig;

  constructor(cfg: AnthropicProviderConfig) {
    this.cfg = cfg;
  }

  async chat(opts: ChatOpts): Promise<ChatResult> {
    const baseUrl = (this.cfg.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
    // JSON出力を要求する場合はシステムプロンプトに明示指示を足す(ネイティブに強制モードがないため)
    const system = opts.json
      ? `${opts.system}\n\n必ず有効なJSONオブジェクトのみを出力してください。前後に説明文やコードフェンスを付けないこと。`
      : opts.system;

    const res = await fetch(`${baseUrl}/v1/messages`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": this.cfg.apiKey,
        "anthropic-version": this.cfg.apiVersion ?? DEFAULT_API_VERSION,
      },
      body: JSON.stringify({
        model: this.cfg.model,
        max_tokens: opts.max_tokens,
        system,
        messages: opts.messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Anthropic API エラー (${res.status}): ${body}`);
    }

    const data = (await res.json()) as {
      content: Array<{ type: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };

    const text = (data.content ?? [])
      .filter((b) => b.type === "text")
      .map((b) => b.text ?? "")
      .join("");

    return {
      text,
      usage: {
        input_tokens: data.usage?.input_tokens ?? 0,
        output_tokens: data.usage?.output_tokens ?? 0,
      },
    };
  }
}
