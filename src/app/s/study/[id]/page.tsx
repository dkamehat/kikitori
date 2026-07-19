// 汎用共有リンク: 新規セッションを作ってからトークン付きURLへ遷移する。
import StartSession from "./StartSession";

export default async function ParticipantStudyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <StartSession studyId={id} />;
}
