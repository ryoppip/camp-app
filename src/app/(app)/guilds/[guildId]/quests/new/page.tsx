import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeading } from "@/components/app/page-heading";
import { FormSkeleton } from "@/components/form/form-skeleton";
import { getCurrentUser } from "@/lib/auth";
import { getGuild } from "@/lib/data/guilds";
import { halfMonthPeriods, MAX_PERIODS, suggestQuestTitle } from "@/lib/schedule";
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
  const periods = halfMonthPeriods(today, MAX_PERIODS);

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
        defaultPeriods={periods}
        titlePlaceholder={`例：${suggestQuestTitle(periods[0]?.start_date ?? null, today.y)}`}
      />
    </>
  );
}
