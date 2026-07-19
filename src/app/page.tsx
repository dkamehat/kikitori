// トップページ(プロダクト紹介LP)
import { ensureBooted } from "@/lib/api";
import { listStudies } from "@/lib/db";

const GITHUB_URL = "https://github.com/dkamehat/kikitori";

function findDemoStudyId(): string | null {
  if (process.env.DEMO_MODE !== "1") return null;
  try {
    ensureBooted();
    const demo = listStudies().find((s) => s.title.startsWith("【デモ】"));
    return demo ? demo.id : null;
  } catch {
    return null;
  }
}

const FEATURES = [
  {
    title: "AIが「なぜ?」と深掘りする",
    body:
      "予算つきのプローブ(深掘り)で、単なるアンケートでは出てこない「なぜ」「具体的には」を、相手のペースで引き出します。質問順序と終了判定はコードが管理し、LLMの暴走を防ぎます。",
  },
  {
    title: "引用は機械検証つき",
    body:
      "レポートに載る引用はすべて対話原文との部分文字列一致で検証され、一致しない引用は自動的に破棄されます。「事実」と「解釈仮説」を分けて提示するので、読み手が過信しません。",
  },
  {
    title: "セルフホストで、データは手元に",
    body:
      "あなたのサーバと、あなたが選んだLLMプロバイダの外にデータは出ません。APIキーはご自身のもの(BYOキー)。第三者のSaaSに回答データを預けません。",
  },
];

export default function HomePage() {
  const demoStudyId = findDemoStudyId();

  return (
    <main>
      <section className="hero">
        <div className="container hero-inner">
          <p className="eyebrow">AI聞き取りツール</p>
          <h1>
            100人に聞いて、<br />
            1行も読まずに、わかる。
          </h1>
          <p className="lead">
            Kikitori は、AIモデレーターが1対1で非同期インタビューを行い、対話ログを
            <strong>引用付きで機械検証されたレポート</strong>に統合するセルフホストのOSSツールです。
          </p>
          <div className="hero-actions">
            <a href="/admin" className="btn btn-primary">
              管理画面をひらく
            </a>
            {demoStudyId ? (
              <a href={`/s/study/${demoStudyId}`} className="btn btn-secondary">
                デモの聞き取りを体験する
              </a>
            ) : (
              <a href={GITHUB_URL} className="btn btn-secondary" target="_blank" rel="noreferrer">
                GitHubで見る
              </a>
            )}
          </div>
        </div>
      </section>

      <section className="container features">
        {FEATURES.map((f) => (
          <div className="card feature-card" key={f.title}>
            <h2>{f.title}</h2>
            <p>{f.body}</p>
          </div>
        ))}
      </section>

      <section className="container ethics">
        <div className="card">
          <h2>倫理を設計に埋め込む</h2>
          <ul>
            <li>参加者には対話開始前に「相手はAIです」と必ず明示します(省略不可)。</li>
            <li>すべての質問に「スキップ」ボタンを常設し、答えたくないことは答えなくてよい設計です。</li>
            <li>個人を特定する情報は収集せず、回答は匿名で扱うのが既定です。</li>
          </ul>
        </div>
      </section>

      <footer className="container footer">
        <p>
          <a href={GITHUB_URL} target="_blank" rel="noreferrer">
            GitHub: {GITHUB_URL.replace("https://github.com/", "")}
          </a>
        </p>
        <p className="skeleton-note">MIT License. セルフホストでご利用ください。</p>
      </footer>

      <style>{`
        .hero {
          background: linear-gradient(180deg, var(--color-primary-bg), var(--color-bg) 70%);
          padding: 4.5rem 0 3rem;
        }
        .hero-inner { text-align: center; }
        .eyebrow {
          text-transform: uppercase;
          letter-spacing: 0.08em;
          font-size: 0.78rem;
          font-weight: 700;
          color: var(--color-primary-dark);
          margin: 0 0 0.75rem;
        }
        .hero h1 {
          font-size: clamp(1.8rem, 5vw, 2.75rem);
          line-height: 1.35;
          margin: 0 0 1.25rem;
        }
        .lead {
          max-width: 620px;
          margin: 0 auto 2rem;
          color: var(--color-text-muted);
          font-size: 1.05rem;
        }
        .hero-actions {
          display: flex;
          gap: 0.75rem;
          justify-content: center;
          flex-wrap: wrap;
        }
        .features {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
          gap: 1.25rem;
          margin: 2.5rem auto;
        }
        .feature-card h2 { font-size: 1.05rem; margin: 0 0 0.6rem; }
        .feature-card p { color: var(--color-text-muted); font-size: 0.92rem; margin: 0; }
        .ethics { margin: 2.5rem auto; }
        .ethics h2 { font-size: 1.05rem; margin: 0 0 0.75rem; }
        .ethics ul { margin: 0; padding-left: 1.2rem; color: var(--color-text-muted); font-size: 0.92rem; }
        .ethics li { margin-bottom: 0.4rem; }
        .footer { text-align: center; padding: 2.5rem 0 4rem; color: var(--color-text-muted); font-size: 0.85rem; }
      `}</style>
    </main>
  );
}
