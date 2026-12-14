import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GearBoard } from "@/components/gear/gear-board";
import { QuestHeader } from "@/components/quest/quest-header";
import { QuestSkeleton } from "@/components/quest/quest-skeleton";
import { getCurrentUser } from "@/lib/auth";
import { getQuestItems } from "@/lib/data/items";
import { getQuest } from "@/lib/data/quests";

export const metadata: Metadata = { title: "準備" };

type Props = PageProps<"/quests/[questId]/gear">;

export default function GearPage({ params }: Props) {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <Suspense fallback={<QuestSkeleton />}>
        <GearContent params={params} />
      </Suspense>
    </div>
  );
}

async function GearContent({ params }: { params: Props["params"] }) {
  const user = await getCurrentUser();
  const { questId } = await params;
  const quest = await getQuest(questId, user.id);
  if (!quest) notFound();
  const items = await getQuestItems(quest.id);
  const canEdit = Boolean(quest.me) && quest.status !== "cleared";

  return (
    <>
      <QuestHeader quest={quest} subtitle="持ち物・買い出し" />
      <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
        {canEdit
          ? "誰が何を持っていくか、何を買うかを決めましょう。担当を選ぶと全員に見えます。準備できたらチェックを付けてください。"
          : quest.status === "cleared"
            ? "このクエストはクリア済みです。"
            : "見るだけできます。追加や担当決めは、このクエストを受注した人ができます。"}
      </p>
      <GearBoard
        questId={quest.id}
        items={items}
        members={quest.members.map((m) => ({ userId: m.userId, displayName: m.displayName }))}
        userId={user.id}
        canEdit={canEdit}
        isLeader={quest.isLeader}
      />
    </>
  );
}
