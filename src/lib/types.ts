// Kikitori 共通型定義
// ここで定義する型は DB スキーマ(ENGINE.md §2.4)とエンジン設計に対応する。

/** トーン(モデレーターの話し方) */
export type Tone = "friendly" | "neutral" | "formal";

/** ロケール */
export type Locale = "ja" | "en";

/** プローブ(深掘り)の軸 */
export type ProbeAxis = "why" | "example" | "feeling" | "counterfactual";

/** ガイドの1問 */
export interface GuideQuestion {
  /** 質問キー(セッション内で一意。Turn に紐づく) */
  key: string;
  /** 参加者に提示する質問文(開いた質問) */
  text: string;
  /** この質問での深掘り予算(0〜3) */
  probe_budget: number;
  /** この質問で知りたいこと(intent。モデレーターへのコンテキスト) */
  intent: string;
}

/** ガイド(研究者が設計する調査の設計図) */
export interface Guide {
  /** 調査目的(1-2文) */
  purpose: string;
  /** 対象者像 */
  audience: string;
  /** トーン */
  tone: Tone;
  /** ロケール */
  locale: Locale;
  /** 質問リスト */
  questions: GuideQuestion[];
  /** 機微な調査か(true の場合、冒頭で安全性を明示) */
  sensitive: boolean;
  /** 最後に「言い残したことは?」を聞くか */
  closing_question: boolean;
}

/** プロバイダ種別 */
export type ProviderKind = "anthropic" | "openai" | "mock";

/**
 * モデル設定。
 * 注意: api_key を DB に平文保存する運用のため、DBファイルの取り扱いに注意すること
 * (詳細は README を参照)。サーバ環境変数での指定も可能。
 */
export interface ModelConfig {
  /** プロバイダ種別 */
  provider: ProviderKind;
  /** OpenAI 互換エンドポイントの base URL(openai の場合) */
  base_url?: string;
  /** APIキー(平文保存。未指定ならサーバ環境変数を参照) */
  api_key?: string;
  /** 対話に使うモデル識別子(研究者が指定) */
  dialogue_model?: string;
  /** シンセシス map 段のモデル識別子 */
  synthesis_map_model?: string;
  /** シンセシス reduce 段のモデル識別子 */
  synthesis_reduce_model?: string;
  /** コスト概算用の単価ティア("economy" | "standard" | "premium") */
  price_tier?: PriceTier;
}

/** 単価ティア(具体的なモデル名に依存しないコスト概算の区分) */
export type PriceTier = "economy" | "standard" | "premium";

/** モデレーターの構造化アクション */
export type ModeratorActionKind =
  | "probe"
  | "next"
  | "clarify"
  | "close"
  | "distress";

/** モデレーターLLMの構造化出力 */
export interface ModeratorOutput {
  /** 参加者に発話するテキスト */
  say: string;
  /** 制御アクション */
  action: ModeratorActionKind;
  /** probe の場合の軸 */
  probe_axis?: ProbeAxis;
}

/** Turn のロール */
export type TurnRole = "moderator" | "participant" | "system";
