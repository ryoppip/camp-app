import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ExpenseBoard } from "@/components/money/expense-board";
import { QuestHeader } from "@/components/quest/quest-header";
import { QuestSkeleton } from "@/components/quest/quest-skeleton";
import { getCurrentUser } from "@/lib/auth";
import { getQuestExpenses } from "@/lib/data/expenses";
import { getQuest } from "@/lib/data/quests";

export const metadata: Metadata = { title: "割り勘" };

type Props = PageProps<"/quests/[questId]/money">;

export default function MoneyPage({ params }: Props) {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <Suspense fallback={<QuestSkeleton />}>
        <MoneyContent params={params} />
      </Suspense>
    </div>
  );
}

async function MoneyContent({ params }: Pick<Props, "params">) {
  const user = await getCurrentUser();
  const { questId } = await params;
  const quest = await getQuest(questId, user.id);
  if (!quest) notFound();
  const { expenses, names } = await getQuestExpenses(quest.id);
  // クリアした後も精算できるようにする
  const canEdit = Boolean(quest.me);

  return (
    <>
      <QuestHeader quest={quest} subtitle="割り勘" />
      <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
        {canEdit
          ? "キャンプ場代や買い出しなど、立て替えたお金を記録すると、誰が誰にいくら渡せばいいかを計算します。"
          : "見るだけできます。記録は、このクエストに参加した人ができます。"}
      </p>
      <ExpenseBoard
        questId={quest.id}
        questTitle={quest.title}
        sharePath={`${quest.invitePath}?to=money`}
        expenses={expenses}
        names={names}
        members={quest.members.map((m) => ({ userId: m.userId, displayName: m.displayName }))}
        userId={user.id}
        canEdit={canEdit}
        isLeader={quest.isLeader}
      />
    </>
  );
}
