# インタビューエンジン設計仕様(心臓部)
設計: Claude Fable 5 / v1.0 / 2026-07-19

このドキュメントは実装の正典。実装エージェントはここから逸脱しない。

---

## 1. 全体像

```
[ガイド(研究者入力)]
   │ compileGuide()          ← 決定的関数(LLM不使用)。guide_json → システムプロンプト
   ▼
[モデレーターLLM] ⇄ [参加者]   ← 1セッション = 1会話。ターンごとに制御メタデータをJSONで返す
   │ セッション終了
   ▼
[シンセシスパイプ]  map(セッション要約) → reduce(横断テーマ) → verify(引用機械検証) → report.md
```

原則:
- **制御はコードで、言葉はLLMで。** 質問順序・プローブ予算・終了判定はアプリ側のステートマシンが持つ。LLMには「今この質問について、残りプローブ予算n回」というコンテキストだけを渡す。LLM任せの進行管理はしない(無限ループ・質問飛ばしの根絶)
- **すべてのモデレーター応答は構造化出力**: `{say: string, action: "probe"|"next"|"clarify"|"close", probe_axis?: "why"|"example"|"feeling"|"counterfactual"}`。`action`をコードが検証し、予算超過の`probe`は`next`に強制訂正

## 2. ガイドコンパイラ

入力(guide_json):
```json
{
  "purpose": "調査目的(1-2文)",
  "audience": "対象者像",
  "tone": "friendly | neutral | formal",
  "locale": "ja | en",
  "questions": [
    {"key": "q1", "text": "質問文", "probe_budget": 2, "intent": "この質問で知りたいこと"}
  ],
  "sensitive": false,
  "closing_question": true
}
```

出力: システムプロンプト。含めるブロック:
1. **役割**: 「あなたは傾聴の専門家であるインタビューモデレーター。評価も助言もせず、理解することだけが仕事」
2. **傾聴ルール**: 回答を受けたらまず1行で理解を返す(オウム返しではなく要約)。共感はするが同意はしない。助言・意見・訂正は禁止
3. **深掘りルール**: プローブは1度に1つ。軸は why(なぜ) / example(具体的な場面) / feeling(そのときの気持ち) / counterfactual(もし〜なら)。同じ軸を同一質問で2連続使わない
4. **禁止事項**: 誘導質問、二重質問、仮定の押し付け、回答の代弁、個人情報の要求(名前・連絡先・所属を聞かない)
5. **逸脱制御**: 脱線は1往復まで付き合い、「その話も伺えて良かったです。先ほどの〜に戻ると」で戻す
6. **安全**: 参加者が苦痛・危機を示したら深掘りを中止し、スキップ可能と伝える(sensitive=trueの調査は冒頭でも明示)
7. **現在の状態**(毎ターン注入): 現在の質問 / intent / 残りプローブ予算 / 残り質問数

## 3. 誘導質問リンター(ガイド保存時)

LLM 1回呼び出しで質問リストを検査し、警告を返す(ブロックはしない):
- 誘導(「〜は便利だと思いませんか」)
- 二重質問(「価格と使いやすさはどうですか」)
- 仮定の押し付け(「普段お使いの中で」← 使っている前提)
- はい/いいえで終わる閉質問(開き方を提案)
出力: `{warnings: [{key, type, suggestion}]}`

## 4. セッションのステートマシン

```
consent → intro → Q[i] (probe loop: budget回まで) → … → closing("言い残したことは?") → summary_back → done
```
- consent画面は「対話相手はAIです」の明示+データ用途+撤回方法を含む(省略不可)
- 全質問に「この質問はスキップ」操作を常設。スキップはTurnに記録し、モデレーターは咎めず次へ。モデレーター応答の`action`に`"distress"`を追加: 苦痛・危機シグナルを検知したらプローブを中止しスキップ可能である旨を伝える(コード側はこの質問のprobe予算を0に落とす)
- 中断再開: participant_tokenで任意ターンから復帰
- summary_back: セッション全体の要約を参加者に提示し「違っていたら教えてください」→ 訂正は追加Turnとして保存(データ品質向上+Job B「聞いてもらえた」の完成)
- 品質フラグ(コードで判定): 平均回答文字数<10 / 同一文連投 / 完了までの実時間<2分 / (LLM判定)生成文らしさ。`quality_score 0-100`をセッションに付与

## 5. シンセシスパイプ(map-reduce + 機械検証)

**Stage 1 — map(セッション毎、安価モデル可)**
入力: 1セッションの全Turn。出力JSON:
```json
{"session_summary": "...", "key_points": [{"point": "...", "quote": "原文そのまま", "turn_id": 123}], "sentiment": "...", "surprises": ["..."]}
```
制約: `quote`は原文の連続部分文字列であること(コードで `turn.content.includes(quote)` を検証。不一致は破棄し1回だけ再生成)。

**Stage 2 — reduce(横断、高品質モデル)**
入力: 全session_summaryとkey_points。出力JSON:
```json
{"themes": [{"title": "...", "description": "...", "prevalence": "N/M sessions",
  "supporting": [{"session_id": "...", "turn_id": 123, "quote": "..."}]}],
 "tensions": ["意見が割れた点"], "outliers": ["少数だが重要な声"], "answers_to_purpose": "調査目的への直接回答"}
```

**Stage 3 — verify(コード、LLM不使用)**
全quoteをturn_idの原文と突合。部分文字列一致しない引用は削除し、supportingが空になったthemeはレポートから落とす(脚注に「検証不能のため除外」と記録)。**引用正確性100%はLLMの努力目標ではなく、パイプラインの構造的保証。**

**Stage 4 — report**
report.md生成: 目的への回答 → テーマ(引用付き、各引用は該当Turnへのアンカーリンク) → 意見の分かれ目 → 外れ値 → 品質注記(除外セッション、検証除外数、モデル、コスト)。

## 6. コスト設計

- 対話: システムプロンプト≦1200tok、履歴は直近12Turn+それ以前の要約で制御。Haiku級で1セッション(15Turn)≒¥5-10
- シンセシス: map=Haiku級、reduce=Sonnet級。50セッションで≒¥200-300
- 実行前にトークン概算×単価表でコスト見積を表示(BYOキーの不安対策)

## 7. プロバイダ抽象化

```ts
interface LLMProvider {
  chat(opts: {system: string, messages: Msg[], json_schema?: object, max_tokens: number}): Promise<{text: string, usage: Usage}>
}
```
実装はMVPでは2系統のみ: anthropic(ネイティブ)/ openai互換(base URL設定でOpenAI・OpenRouter・Ollama・ローカルをカバー)。structured outputはネイティブ対応があれば使い、なければ「JSONのみ出力」プロンプト+パース+1回リトライで統一。
