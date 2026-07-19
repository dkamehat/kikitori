// LLMプロバイダ抽象化(ENGINE.md §7)
// MVPでは anthropic(ネイティブ)/ openai互換 / mock(デモ用)の3実装。

/** 1メッセージ */
export interface Msg {
  role: "user" | "assistant";
  content: string;
}

/** トークン使用量 */
export interface Usage {
  input_tokens: number;
  output_tokens: number;
}

/**
 * chat の呼び出し用途。
 * mock プロバイダはこの値で決め打ち応答を切り替える。
 * 実プロバイダは json フラグの判定にのみ使う。
 */
export type ChatTask = "moderator" | "map" | "reduce" | "generic";

/** chat 呼び出しオプション */
export interface ChatOpts {
  /** システムプロンプト */
  system: string;
  /** 会話履歴 */
  messages: Msg[];
  /** JSONのみ出力を要求するか */
  json?: boolean;
  /** 最大出力トークン */
  max_tokens: number;
  /** 呼び出し用途 */
  task?: ChatTask;
}

/** chat の返り値 */
export interface ChatResult {
  text: string;
  usage: Usage;
}

/** LLMプロバイダのインターフェース */
export interface LLMProvider {
  /** プロバイダ種別(ログ・コスト表示用) */
  readonly kind: string;
  chat(opts: ChatOpts): Promise<ChatResult>;
}
