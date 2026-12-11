import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeading } from "@/components/app/page-heading";
import { FormSkeleton } from "@/components/form/form-skeleton";
import { getCurrentUser } from "@/lib/auth";
import { getGuild } from "@/lib/data/guilds";
import { halfMonthPeriods, suggestQuestTitle } from "@/lib/schedule";
import { todayInJapan } from "@/lib/today";
import { CreateQuestForm } from "./create-quest-form";

export const metadata: Metadata = { title: "クエストを貼り出す" };

type Props = PageProps<"/guilds/[guildId]/quests/new">;

export default function NewQuestPage({ params }: Props) {
  return (
    <div className="mx-auto w-full max-w-xl">
      <Suspense fallback={<FormSkeleton fields={3} />}>
        <NewQuestContent params={params} />
      </Suspense>
    </div>
  );
}

async function NewQuestContent({ params }: Pick<Props, "params">) {
  const user = await getCurrentUser();
  const { guildId } = await params;
  const guild = await getGuild(guildId, user.id);
  if (!guild) notFound();

  const today = await todayInJapan();
  // クエスト名の例を作るために、いちばん近い期間を使う
  const nearest = halfMonthPeriods(today, 1)[0];

  return (
    <>
      <PageHeading
        title="クエストを貼り出す"
        description={`「${guild.name}」の掲示板にキャンプの募集を貼り出します。行きたい人が受注して参加します。`}
        backHref={`/guilds/${guild.id}`}
        backLabel={`${guild.name}の掲示板`}
      />
      <CreateQuestForm
        guildId={guild.id}
        today={today}
        titlePlaceholder={`例：${suggestQuestTitle(nearest?.start_date ?? null, today.y)}`}
      />
    </>
  );
}
