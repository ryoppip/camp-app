import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeading } from "@/components/app/page-heading";
import { FormSkeleton } from "@/components/form/form-skeleton";
import { getCurrentUser } from "@/lib/auth";
import { getGuild } from "@/lib/data/guilds";
import { halfMonthPeriods, suggestVillageName } from "@/lib/schedule";
import { todayInJapan } from "@/lib/today";
import { CreateVillageForm } from "./create-village-form";

export const metadata: Metadata = { title: "村を作る" };

type Props = PageProps<"/guilds/[guildId]/villages/new">;

export default function NewVillagePage({ params }: Props) {
  return (
    <Suspense fallback={<FormSkeleton fields={3} />}>
      <NewVillageContent params={params} />
    </Suspense>
  );
}

async function NewVillageContent({ params }: Pick<Props, "params">) {
  const user = await getCurrentUser();
  const { guildId } = await params;
  const guild = await getGuild(guildId, user.id);
  if (!guild) notFound();

  const today = await todayInJapan();
  const periods = halfMonthPeriods(today, 6);

  return (
    <>
      <PageHeading
        title="村を作る"
        description={`1回のキャンプの企画です。「${guild.name}」のメンバー${guild.members.length}人全員が参加者になり、日程の回答をお願いできます。`}
        backHref={`/guilds/${guild.id}`}
        backLabel={guild.name}
      />
      <CreateVillageForm
        guildId={guild.id}
        defaultPeriods={periods}
        namePlaceholder={`例：${suggestVillageName(periods[0]?.start_date ?? null, today.y)}`}
      />
    </>
  );
}
