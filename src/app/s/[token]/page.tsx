// 参加者画面(トークン指定・最小骨組み。チャットUIは別エージェントが実装する)
export default async function ParticipantPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return (
    <main style={{ maxWidth: 640, margin: "0 auto", padding: "3rem 1.25rem" }}>
      <h1 style={{ fontSize: "1.3rem" }}>聞き取り</h1>
      <p style={{ color: "#555" }}>
        対話の準備ができています。チャットUIは今後実装されます。
      </p>
      <p style={{ color: "#888", fontSize: "0.8rem" }}>参加トークン: {token}</p>
      <p style={{ color: "#444", fontSize: "0.9rem" }}>
        API: POST /api/participant/turn(token, content, consent, skip)を利用してください。
      </p>
    </main>
  );
}
