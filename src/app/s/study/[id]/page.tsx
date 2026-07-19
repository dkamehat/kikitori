// 参加者画面(汎用共有リンク・最小骨組み)
// このページでは POST /api/participant/start で新規セッションを作ってから対話に入る。
export default async function ParticipantStudyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <main style={{ maxWidth: 640, margin: "0 auto", padding: "3rem 1.25rem" }}>
      <h1 style={{ fontSize: "1.3rem" }}>聞き取りに参加する</h1>
      <p style={{ color: "#555" }}>
        「始める」と、新しいセッションが作成されます。チャットUIは今後実装されます。
      </p>
      <p style={{ color: "#888", fontSize: "0.8rem" }}>調査ID: {id}</p>
      <p style={{ color: "#444", fontSize: "0.9rem" }}>
        API: POST /api/participant/start(studyId)でトークンを取得してください。
      </p>
    </main>
  );
}
