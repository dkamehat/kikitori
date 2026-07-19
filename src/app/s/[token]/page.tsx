// 参加者画面(トークン指定)。中断・再開もこのURLで行う。
import ParticipantChat from "../_components/ParticipantChat";

export default async function ParticipantPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <ParticipantChat token={token} />;
}
