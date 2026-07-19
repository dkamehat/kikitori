// 管理画面(最小骨組み。UIは別エージェントが実装する)
export default function AdminPage() {
  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "3rem 1.25rem" }}>
      <h1 style={{ fontSize: "1.5rem" }}>管理画面</h1>
      <p style={{ color: "#555" }}>
        調査(Study)の作成・配布・シンセシスはAPI経由で操作できます。UIは今後実装します。
      </p>
      <h2 style={{ fontSize: "1.1rem" }}>主なAPI</h2>
      <ul style={{ color: "#444", fontSize: "0.9rem" }}>
        <li>POST /api/admin/login — 管理者ログイン(ADMIN_PASSWORD)</li>
        <li>GET/POST /api/studies — 調査の一覧・作成</li>
        <li>GET/PUT/DELETE /api/studies/[id] — 調査の取得・更新・削除</li>
        <li>POST /api/studies/[id]/distribute — 配布リンク発行</li>
        <li>GET /api/studies/[id]/cost — シンセシスのコスト概算</li>
        <li>GET/POST /api/studies/[id]/synthesis — レポート取得・実行</li>
        <li>GET /api/templates — テンプレート一覧</li>
      </ul>
    </main>
  );
}
