# Kikitori — 聞き取りのインフラ

> 深く・大量に聞いて、読まずに理解する。AIモデレートの聞き取り(インタビュー)ツール。

Kikitori は、AIモデレーターが1対1でユーザー/顧客に非同期インタビューを行い、
その対話ログを **引用付きで機械検証されたレポート** に統合する OSS ツールです。
セルフホスト + BYO(自分の)APIキーで、回答データが第三者を経由しません。

このリポジトリは MVP コア(エンジン + API + 最小限のページ骨組み)です。
設計の正典は [`docs/ENGINE.md`](docs/ENGINE.md) と [`docs/STRATEGY.md`](docs/STRATEGY.md) です。

## 特徴(設計の要)

- **制御はコードで、言葉はLLMで**: 質問順序・プローブ(深掘り)予算・終了判定はアプリ側の
  ステートマシンが管理し、LLM の逸脱(無限ループ・質問飛ばし)を構造的に防ぎます。
- **引用の機械検証**: シンセシスの全引用は原文の部分文字列一致でコード検証され、
  一致しない引用は破棄されます。引用正確性は努力目標ではなくパイプラインの保証です。
- **2層レポート**: 「引用直結の事実」と「解釈仮説(要検証)」を分けて出力します。
- **プロバイダ抽象化**: Anthropic ネイティブ / OpenAI 互換(OpenRouter・Ollama・ローカル)/
  モック(デモ用)の3実装。

## セットアップ

必要環境: Node.js 20 以降。

```bash
npm install
npm run dev       # 開発サーバ(http://localhost:3000)
npm test          # ユニットテスト
```

### 環境変数

| 変数 | 説明 | 既定 |
|---|---|---|
| `DATA_DIR` | SQLite DBファイルの格納ディレクトリ | `./data` |
| `ADMIN_PASSWORD` | 管理画面のログインパスワード(未設定だとログイン不可) | (なし) |
| `DEMO_MODE` | `1` でモックプロバイダを強制し、サンプルStudyを自動シード | (なし) |
| `ANTHROPIC_API_KEY` | Anthropic のAPIキー(Study 側で未指定時に参照) | (なし) |
| `OPENAI_API_KEY` | OpenAI 互換エンドポイントのAPIキー | (なし) |
| `OPENAI_BASE_URL` | OpenAI 互換エンドポイントの base URL | `https://api.openai.com/v1` |

### デモモード(APIキー不要)

```bash
DEMO_MODE=1 ADMIN_PASSWORD=demo npm run dev
```

モックプロバイダが決め打ちの深掘り応答とシンセシスを返すため、APIキーなしで
対話 → シンセシス → レポートの一連の流れを試せます。

## セキュリティ上の注意(重要)

- **APIキーは平文で SQLite に保存されます**(MVP の割り切り)。Study 作成時にキーを
  入力した場合、そのキーは `model_config` として **暗号化されず** DBファイルに書き込まれます。
  DBファイル(`DATA_DIR` 配下)の取り扱い・アクセス権限に十分注意してください。
  可能ならキーはサーバ環境変数(`ANTHROPIC_API_KEY` 等)で渡す運用を推奨します。
- 管理画面は `ADMIN_PASSWORD` による簡易 Cookie 認証のみです。参加者側はトークンのみで、
  ログインや個人情報の収集は行いません。
- 回答データはセルフホスト環境と、あなたが選んだ LLM プロバイダの外へは出ません。

## 主なAPI

管理者(要 Cookie 認証):

- `POST /api/admin/login` — ログイン(`{ password }`)
- `POST /api/admin/logout` — ログアウト
- `GET /api/studies` / `POST /api/studies` — 調査の一覧・作成
- `GET|PUT|DELETE /api/studies/[id]` — 調査の取得・更新・削除
- `POST /api/studies/[id]/distribute` — 配布リンク(participant_token)発行
- `GET /api/studies/[id]/cost` — シンセシスのコスト概算
- `GET|POST /api/studies/[id]/synthesis` — レポート取得・シンセシス実行

参加者(トークンのみ):

- `POST /api/participant/start` — セッション開始(`{ studyId }`)
- `POST /api/participant/turn` — 発話送信(`{ token, content, consent, skip }`)
- `GET /api/participant/session?token=` — 状態取得(中断再開)

その他:

- `GET /api/templates` — テンプレート一覧(顧客発見 / イベントフィードバック)

## ディレクトリ構成

```
src/lib/
  types.ts                共通型
  db.ts                   SQLite スキーマ + 薄いリポジトリ層
  auth.ts                 管理者の簡易 Cookie 認証
  bootstrap.ts            テンプレシード + デモシード
  providers/              LLMProvider 抽象(anthropic / openai / mock)
  engine/
    guide-compiler.ts     ガイド → システムプロンプト(決定的)
    state-machine.ts      セッションのステートマシン(進行制御)
    session-service.ts    状態機械 + LLM + DB のオーケストレータ
    synthesis.ts          map → reduce → verify → report
    synthesis-service.ts  シンセシスのDB連携
    cost.ts               コスト概算
src/app/                  Next.js App Router(API + 最小ページ)
tests/                    vitest ユニットテスト
```

## ライセンス

[MIT](LICENSE) © 2026 Daiki Kamehata
