// プロバイダのファクトリ
import type { ModelConfig } from "../types";
import { AnthropicProvider } from "./anthropic";
import { OpenAICompatProvider } from "./openai";
import { MockProvider } from "./mock";
import type { LLMProvider } from "./types";

export type { LLMProvider, ChatOpts, ChatResult, Msg, Usage, ChatTask } from "./types";
export { AnthropicProvider, OpenAICompatProvider, MockProvider };

/** デモモード判定(環境変数 DEMO_MODE=1 で mock を強制) */
export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "1";
}

/**
 * ModelConfig から指定モデル識別子でプロバイダを生成する。
 * modelId は用途(対話/map/reduce)ごとに呼び出し側が渡す。
 * APIキーは model_config → 環境変数の順に解決する。
 */
export function createProvider(cfg: ModelConfig, modelId: string): LLMProvider {
  // デモモードでは常に mock を返す(APIキー不要)
  if (isDemoMode() || cfg.provider === "mock") {
    return new MockProvider();
  }

  if (cfg.provider === "anthropic") {
    const apiKey = cfg.api_key ?? process.env.ANTHROPIC_API_KEY ?? "";
    if (!apiKey) throw new Error("Anthropic のAPIキーが未設定です(model_config または環境変数 ANTHROPIC_API_KEY)。");
    return new AnthropicProvider({ apiKey, model: modelId, baseUrl: cfg.base_url });
  }

  if (cfg.provider === "openai") {
    const apiKey = cfg.api_key ?? process.env.OPENAI_API_KEY ?? "";
    const baseUrl = cfg.base_url ?? process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";
    if (!apiKey) throw new Error("OpenAI互換エンドポイントのAPIキーが未設定です(model_config または環境変数 OPENAI_API_KEY)。");
    return new OpenAICompatProvider({ apiKey, model: modelId, baseUrl });
  }

  throw new Error(`未知のプロバイダ種別: ${cfg.provider}`);
}
