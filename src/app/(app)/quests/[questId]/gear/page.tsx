import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormAlert } from "@/components/form/form-parts";
import { GearBoard } from "@/components/gear/gear-board";
import { QuestHeader } from "@/components/quest/quest-header";
import { QuestSkeleton } from "@/components/quest/quest-skeleton";
import { getCurrentUser } from "@/lib/auth";
import { getQuestItemIdeas, getQuestItems, getQuestRecipes } from "@/lib/data/items";
import { getQuest } from "@/lib/data/quests";

export const metadata: Metadata = { title: "準備" };

type Props = PageProps<"/quests/[questId]/gear">;

export default function GearPage({ params, searchParams }: Props) {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <Suspense fallback={<QuestSkeleton />}>
        <GearContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function GearContent({ params, searchParams }: Props) {
  const user = await getCurrentUser();
  const { questId } = await params;
  const { joined, tab } = await searchParams;
  const quest = await getQuest(questId, user.id);
  if (!quest) notFound();
  const [items, recipes, ideas] = await Promise.all([
    getQuestItems(quest.id),
    getQuestRecipes(quest.id),
    getQuestItemIdeas(quest.id),
  ]);
  const canEdit = Boolean(quest.me) && quest.status !== "cleared";

  return (
    <>
      <QuestHeader quest={quest} subtitle="持ち物・買い出し" />
      {joined && (
        <div className="mb-5">
          <FormAlert tone="success">クエストに参加しました。</FormAlert>
        </div>
      )}
      <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
        {canEdit
          ? "持ち物は誰が持っていくかを決めましょう（担当は何人でも）。買い出しはレシピを取り込んで、買ったものにチェックできます。"
          : quest.status === "cleared"
            ? "このクエストはクリア済みです。"
            : "見るだけできます。追加や担当決めは、このクエストを受注した人ができます。"}
      </p>
      <GearBoard
        questId={quest.id}
        items={items}
        ideas={ideas}
        recipes={recipes}
        members={quest.members.map((m) => ({ userId: m.userId, displayName: m.displayName }))}
        userId={user.id}
        canEdit={canEdit}
        isLeader={quest.isLeader}
        questTitle={quest.title}
        initialKind={tab === "shopping" ? "shopping" : "gear"}
        sharePath={`${quest.invitePath}?to=gear`}
      />
    </>
  );
}
