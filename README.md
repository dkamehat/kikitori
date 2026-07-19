# Kikitori — 聞き取りのインフラ

[![License: MIT](https://img.shields.io/badge/license-MIT-c1652f.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%E2%89%A520-2f6f6b.svg)](https://nodejs.org/)
[![Next.js](https://img.shields.io/badge/Next.js-14-000000.svg)](https://nextjs.org/)
[![Self-hosted](https://img.shields.io/badge/self--hosted-your%20data%20stays%20yours-c1652f.svg)](#セキュリティ上の注意重要)
[![Docker](https://img.shields.io/badge/docker-supported-2496ED.svg)](#docker-で動かす)

> **100人に聞いて、1行も読まずに、わかる。**
> AIモデレーターが1対1で非同期インタビューを行い、対話ログを引用付きで機械検証されたレポートに統合する、セルフホストのAI聞き取り(インタビュー)ツール。

Kikitori は、AIモデレーターが1対1でユーザー/顧客に非同期インタビューを行い、
その対話ログを **引用付きで機械検証されたレポート** に統合する OSS ツールです。
セルフホスト + BYO(自分の)APIキーで、回答データが第三者を経由しません。

設計の正典は [`docs/ENGINE.md`](docs/ENGINE.md) と [`docs/STRATEGY.md`](docs/STRATEGY.md) です。

## スクリーンショット

> 以下は開発時点(DEMO_MODE)のキャプチャです。実際の見た目は今後のリリースで更新されます。

| トップページ | 参加者チャット | シンセシスレポート(2層表示) |
|---|---|---|
| ![トップページ](docs/screenshots/home.png) | ![参加者チャット](docs/screenshots/participant-chat.png) | ![シンセシスレポート](docs/screenshots/admin-synthesis.png) |

## 特徴(設計の要)

- **制御はコードで、言葉はLLMで**: 質問順序・プローブ(深掘り)予算・終了判定はアプリ側の
  ステートマシンが管理し、LLM の逸脱(無限ループ・質問飛ばし)を構造的に防ぎます。
- **引用の機械検証**: シンセシスの全引用は原文の部分文字列一致でコード検証され、
  一致しない引用は破棄されます。引用正確性は努力目標ではなくパイプラインの保証です。
- **2層レポート**: 「引用直結の事実(機械検証済み)」と「解釈仮説(要検証)」を視覚的に
  分けて出力します。レポートを読む人が、検証済みの事実と人間の解釈を混同しません。
- **プロバイダ抽象化**: Anthropic ネイティブ / OpenAI 互換(OpenRouter・Ollama・ローカル)/
  モック(デモ用)の3実装。モデルIDは研究者が Study ごとに自由に指定します。

## 30分セルフホスト手順

### npm で動かす

必要環境: Node.js 20 以降。

```bash
git clone https://github.com/dkamehat/kikitori.git
cd kikitori
npm install
ADMIN_PASSWORD=your-password npm run build
ADMIN_PASSWORD=your-password npm start   # http://localhost:3000
```

開発中は `npm run dev` を使ってください(ホットリロード)。

```bash
ADMIN_PASSWORD=your-password npm run dev
```

初回起動時に `data/kikitori.sqlite` が自動作成され、テンプレート(顧客発見・
イベントフィードバック)がシードされます。`/admin` に `ADMIN_PASSWORD` でログインし、
テンプレートから調査(Study)を作成 → 配布リンクを発行 → 回答を集める、という流れです。
LLM連携には Study の「モデル設定」で APIキー(BYO)を入力するか、後述の環境変数で
サーバ側にキーを設定してください。

### Docker で動かす

```bash
docker build -t kikitori .
docker run -d \
  --name kikitori \
  -p 3000:3000 \
  -e ADMIN_PASSWORD=your-password \
  -e ANTHROPIC_API_KEY=sk-ant-... \
  -v kikitori-data:/app/data \
  kikitori
```

`Dockerfile` は `node:20-slim` をベースに、`better-sqlite3` のネイティブビルドに
必要な `python3` / `make` / `g++` をビルドステージにのみ含めます(ランタイムイメージは
ビルド済みバイナリのみをコピーするため軽量です)。DBファイルは `/app/data` に
永続化されるので、必ずボリュームをマウントしてください。

### デモモード(APIキー不要)

```bash
DEMO_MODE=1 ADMIN_PASSWORD=demo npm run dev
```

`DEMO_MODE=1` を設定すると:

- すべての LLM 呼び出しが**モックプロバイダ**に強制され、外部APIキーなしで動作します。
- 決め打ちの深掘り応答・シンセシス結果を返すサンプルStudy(「【デモ】…」)が自動シードされ、
  トップページから体験用の対話リンクが表示されます。
- 対話 → スキップ → 要約返し → 完了、管理画面でのシンセシス実行 → レポート閲覧までを
  一気通貫で確認できます(検収・CI・デモ環境向け)。

### BYOキー(自分のAPIキー)の設定

APIキーは2通りの方法で渡せます。優先順位は「Study の `model_config`」→「サーバ環境変数」です。

1. **Study ごとに指定**(管理画面の「設定」タブ → モデル設定 → APIキー欄)。
   複数の研究者・複数の調査で異なるキーやモデルを使い分けたい場合に向いています。
2. **サーバ環境変数で一括指定**(`ANTHROPIC_API_KEY` / `OPENAI_API_KEY` / `OPENAI_BASE_URL`)。
   自分のサーバにだけキーを置き、DBにはキーを保存しない運用にしたい場合に向いています。

いずれの場合も、モデル識別子(モデルID)は研究者がフォームに自由入力します。
このリポジトリのコードは特定のモデルIDをハードコードしません。

### 環境変数

| 変数 | 説明 | 既定 |
|---|---|---|
| `DATA_DIR` | SQLite DBファイルの格納ディレクトリ | `./data` |
| `ADMIN_PASSWORD` | 管理画面のログインパスワード(未設定だとログイン不可) | (なし) |
| `DEMO_MODE` | `1` でモックプロバイダを強制し、サンプルStudyを自動シード | (なし) |
| `ANTHROPIC_API_KEY` | Anthropic のAPIキー(Study 側で未指定時に参照) | (なし) |
| `OPENAI_API_KEY` | OpenAI 互換エンドポイントのAPIキー | (なし) |
| `OPENAI_BASE_URL` | OpenAI 互換エンドポイントの base URL | `https://api.openai.com/v1` |

## 倫理設計(プロダクトに埋め込まれた前提)

- **AI開示は省略不可**: 参加者は対話を始める前に、必ず「対話相手はAIです」という
  同意画面を通過します(`src/lib/engine/session-service.ts` の `consentText`)。
  同意しない限り質問には進めません。
- **いつでもスキップ可能**: すべての質問に「この質問はスキップ」ボタンが常設されています。
  スキップは咎められず、次の質問へ進みます。
- **匿名がデフォルト**: 氏名・連絡先などの個人特定情報は設計上収集しません。
  回答はこの調査の分析にのみ使われる旨を同意画面で明示します。
- **引用の機械検証**: レポートに載る引用は、対話原文との部分文字列一致で
  コード検証されたものだけです(LLMの「創作」引用が紛れ込む余地を構造的に排除)。
- **事実と解釈を分離**: シンセシスレポートは「引用直結の事実」と「解釈仮説(要検証)」を
  視覚的に区別して提示し、読み手が仮説を事実であるかのように受け取らないよう設計しています。

## セキュリティ上の注意(重要)

- **APIキーは平文で SQLite に保存されます**(MVP の割り切り)。Study 作成時にキーを
  入力した場合、そのキーは `model_config` として **暗号化されず** DBファイルに書き込まれます。
  DBファイル(`DATA_DIR` 配下)の取り扱い・アクセス権限に十分注意してください。
  可能ならキーはサーバ環境変数(`ANTHROPIC_API_KEY` 等)で渡す運用を推奨します。
- 管理画面は `ADMIN_PASSWORD` による簡易 Cookie 認証のみです。参加者側はトークンのみで、
  ログインや個人情報の収集は行いません。
- 回答データはセルフホスト環境と、あなたが選んだ LLM プロバイダの外へは出ません。

## サポートポリシー

このプロジェクトは個人が公開する OSS であり、商用サポートやSLAは提供していません。

- サポート窓口は **GitHub Issue のみ**です。返信のタイミング・可否は保証されません。
- 対応の**SLAはありません**。バグ修正・機能追加は作者の裁量とコミュニティの貢献に依存します。
- Docker イメージ(`Dockerfile`)は動作確認済みのビルド定義を提供しますが、
  **公式サポート対象は Dockerfile 自体のみ**で、ホスティング環境・運用・可用性は
  利用者の責任範囲です。
- セキュリティ上の懸念(APIキーの取り扱い等)は「セキュリティ上の注意」を必ず確認のうえ、
  自己責任でご利用ください。

## 主なAPI

管理者(要 Cookie 認証):

- `POST /api/admin/login` — ログイン(`{ password }`)
- `POST /api/admin/logout` — ログアウト
- `GET /api/studies` / `POST /api/studies` — 調査の一覧・作成
- `GET|PUT|DELETE /api/studies/[id]` — 調査の取得・更新・削除
- `POST /api/studies/[id]/distribute` — 配布リンク(participant_token)発行
- `GET /api/studies/[id]/sessions` — セッション一覧(状態・所要時間・トランスクリプト)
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
src/app/
  page.tsx                トップページ(プロダクト紹介LP)
  admin/                  管理画面(ログイン・Study管理・配布・セッション・シンセシス)
  s/[token]/               参加者チャットUI(同意 → 対話 → 要約返し → 完了)
  s/study/[id]/             汎用共有リンク(新規セッションを発行して s/[token] へ)
  api/                    API ルート
tests/                    vitest ユニットテスト
Dockerfile                node:20-slim ベースのセルフホスト用ビルド定義
```

## ライセンス

[MIT](LICENSE) © 2026 Daiki Kamehata
