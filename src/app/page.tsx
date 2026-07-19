// トップページ(最小骨組み)
export default function HomePage() {
  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "3rem 1.25rem" }}>
      <h1 style={{ fontSize: "1.75rem", marginBottom: "0.5rem" }}>Kikitori</h1>
      <p style={{ color: "#555" }}>
        深く・大量に聞いて、読まずに理解する。AIモデレートの聞き取りツール(MVP)。
      </p>
      <ul>
        <li>
          <a href="/admin">管理画面(調査の作成・配布・分析)</a>
        </li>
      </ul>
      <p style={{ color: "#888", fontSize: "0.85rem", marginTop: "2rem" }}>
        UIは今後拡充予定です。現時点ではAPIとエンジンのコアを提供します。
      </p>
    </main>
  );
}
