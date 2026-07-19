// テンプレートシード(日本語)
// 質問文は誘導のない、開いた質問で品質高く記述する。
import type { Guide } from "./types";

export interface SeedTemplate {
  id: string;
  use_case: string;
  title: string;
  description: string;
  guide: Guide;
  tone: string;
  locale: string;
}

/** ① 顧客発見(質問6・深掘り予算2・約10分) */
const customerDiscovery: SeedTemplate = {
  id: "tpl-customer-discovery",
  use_case: "customer_discovery",
  title: "顧客発見インタビュー",
  description: "課題の実在と深刻さを確かめる。ソリューションの話ではなく、現在の行動と過去の経験を聞く(約10分)。",
  tone: "friendly",
  locale: "ja",
  guide: {
    purpose: "対象者が抱える課題の実在・深刻さ・現在の対処方法を理解する(ソリューション検証ではなく課題検証)。",
    audience: "想定顧客セグメントに属する人",
    tone: "friendly",
    locale: "ja",
    sensitive: false,
    closing_question: true,
    questions: [
      {
        key: "q1_context",
        text: "最近、この領域でご自身が取り組んだことについて、どんな場面だったか教えていただけますか。",
        probe_budget: 2,
        intent: "対象者の文脈と、課題が現れる具体的な状況を把握する",
      },
      {
        key: "q2_last_time",
        text: "直近でそれをされたときのことを、はじめから終わりまで順を追って聞かせてください。",
        probe_budget: 2,
        intent: "抽象論ではなく、実際の直近の行動を時系列で具体化する",
      },
      {
        key: "q3_hardest",
        text: "その一連の中で、いちばん大変だったのはどの部分でしたか。",
        probe_budget: 2,
        intent: "痛みの所在と強度を特定する",
      },
      {
        key: "q4_workaround",
        text: "そのとき、どう対処されましたか。今のやり方について聞かせてください。",
        probe_budget: 2,
        intent: "既存の代替手段・回避策と、それへの満足度を知る",
      },
      {
        key: "q5_impact",
        text: "うまくいかなかったことで、その後どんな影響がありましたか。",
        probe_budget: 2,
        intent: "課題が解けないことの帰結(コスト)を把握する",
      },
      {
        key: "q6_ideal",
        text: "もし制約が何もないとしたら、その場面はどうなっているのが理想ですか。",
        probe_budget: 2,
        intent: "理想像から、本人が本当に求めている価値を推し量る(反実仮想)",
      },
    ],
  },
};

/** ② イベントフィードバック(質問3・深掘り予算1・約3分) */
const eventFeedback: SeedTemplate = {
  id: "tpl-event-feedback",
  use_case: "event_feedback",
  title: "イベント・講座フィードバック",
  description: "「よかったです」で終わらせず、体験の具体を短時間で引き出す(約3分)。",
  tone: "friendly",
  locale: "ja",
  guide: {
    purpose: "参加したイベント/講座について、記憶に残った具体的な体験と、改善の手がかりを短時間で引き出す。",
    audience: "イベント・講座の参加者",
    tone: "friendly",
    locale: "ja",
    sensitive: false,
    closing_question: true,
    questions: [
      {
        key: "q1_memorable",
        text: "今回の中で、いちばん記憶に残っている場面はどこでしたか。",
        probe_budget: 1,
        intent: "総評ではなく、具体的な一場面を思い出してもらう",
      },
      {
        key: "q2_expectation",
        text: "参加する前に思い描いていたことと、実際とで、違いはありましたか。",
        probe_budget: 1,
        intent: "期待と実体験のギャップ(良い方向・悪い方向の両方)を知る",
      },
      {
        key: "q3_change",
        text: "次回もし一つだけ変えられるとしたら、どこを変えたいですか。",
        probe_budget: 1,
        intent: "最も優先度の高い改善点を、本人の言葉で特定する",
      },
    ],
  },
};

export const SEED_TEMPLATES: SeedTemplate[] = [customerDiscovery, eventFeedback];
