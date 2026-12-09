import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ChevronRight, Flame, KeyRound, Plus, Tent, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth";
import { listMyGuilds, type GuildSummary } from "@/lib/data/guilds";
import { listMyActiveQuests } from "@/lib/data/quests";
import { QuestCard } from "@/components/quest/quest-card";
import {
  PALETTES,
  tentColor,
  VillageBackdrop,
  VillageFrame,
  VillageStage,
} from "@/components/village/village-scene";
import { timeOfDayInJapan, type TimeOfDay } from "@/lib/today";

export const metadata: Metadata = { title: "村" };

export default function HomePage({ searchParams }: PageProps<"/home">) {
  return (
    <Suspense fallback={<VillageSkeleton />}>
      <Village searchParams={searchParams} />
    </Suspense>
  );
}

const TIMES: readonly TimeOfDay[] = ["morning", "day", "evening", "night"];

async function Village({ searchParams }: Pick<PageProps<"/home">, "searchParams">) {
  const user = await getCurrentUser();
  const [guilds, now, query] = await Promise.all([
    listMyGuilds(user.id),
    timeOfDayInJapan(),
    searchParams,
  ]);
  // 開発中だけ ?time=night などで時間帯の見た目を確かめられる
  const preview = TIMES.find((t) => t === query.time);
  const timeOfDay = process.env.NODE_ENV === "development" && preview ? preview : now;

  return (
    <VillageFrame timeOfDay={timeOfDay}>
      <VillageBackdrop timeOfDay={timeOfDay} />
      <VillageStage timeOfDay={timeOfDay} tents={guilds.map((g) => ({ id: g.id, name: g.name }))} />

      {/* 草地の上に置くパネル（relative で、固定の景色より手前に出す） */}
      <div className="relative flex-1" style={{ backgroundColor: PALETTES[timeOfDay].ground }}>
        <div className="mx-auto w-full max-w-6xl px-3 pb-16 lg:px-8">
          <div className="-mt-2 rounded-3xl border-t-4 border-[#8a5a44] bg-paper/95 px-5 py-6 shadow-[0_10px_40px_-12px_rgba(0,0,0,0.35)] backdrop-blur lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-10 lg:p-8">
            <Suspense fallback={<Skeleton className="h-36 w-full rounded-lg" />}>
              <ActiveQuests />
            </Suspense>

            <section className="mt-8 lg:mt-0" aria-labelledby="guilds-heading">
              <SectionHeading id="guilds-heading" icon={<Tent aria-hidden />}>
                所属しているギルド
              </SectionHeading>
              <div className="mt-3">
                <GuildList guilds={guilds} />
              </div>
              <div className="mt-6 grid grid-cols-2 gap-3">
                <Button asChild size="lg" className="h-12">
                  <Link href="/guilds/new">
                    <Plus aria-hidden />
                    ギルドを作る
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="h-12 bg-card">
                  <Link href="/guilds/join">
                    <KeyRound aria-hidden />
                    招待キーで参加
                  </Link>
                </Button>
              </div>
            </section>
          </div>
        </div>
      </div>
    </VillageFrame>
  );
}

function VillageSkeleton() {
  return (
    <div
      aria-hidden
      className="-mt-6 -mb-16 mx-[calc(50%-50vw)] h-[clamp(500px,74svh,760px)] animate-pulse bg-gradient-to-b from-[#cfe0e4] to-[#e9e3d3]"
    />
  );
}

function SectionHeading({
  id,
  icon,
  children,
}: {
  id: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <h2
      id={id}
      className="flex items-center gap-2 font-heading text-lg font-bold text-ink [&_svg]:size-5 [&_svg]:text-ember"
    >
      {icon}
      {children}
    </h2>
  );
}

async function ActiveQuests() {
  const user = await getCurrentUser();
  const quests = await listMyActiveQuests(user.id);

  return (
    <section aria-labelledby="quests-heading">
      <SectionHeading id="quests-heading" icon={<Flame aria-hidden />}>
        受注中のクエスト
      </SectionHeading>
      {quests.length > 0 ? (
        <ul className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          {quests.map((q) => (
            <li key={q.id}>
              <QuestCard quest={q} showGuild />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 rounded-xl border border-dashed border-border bg-card px-4 py-5 text-center text-sm leading-relaxed text-muted-foreground">
          受注中のクエストはありません。ギルドの掲示板から、行きたいキャンプを探しましょう。
        </p>
      )}
    </section>
  );
}

function GuildList({ guilds }: { guilds: GuildSummary[] }) {
  if (guilds.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card px-5 py-8 text-center">
        <p className="font-medium text-ink">まだギルドがありません</p>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          仲間のグループ（ギルド）を作るか、友達から届いた招待キーで参加しましょう。
        </p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {guilds.map((guild, i) => (
        <li key={guild.id}>
          <Link
            href={`/guilds/${guild.id}`}
            className="flex items-center gap-4 rounded-xl border border-border bg-card px-4 py-4 transition-colors hover:bg-forest-soft/50 active:bg-forest-soft"
          >
            {/* 村に立っているテントと同じ色 */}
            <span
              aria-hidden
              className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-forest-soft/60"
            >
              <svg viewBox="0 0 80 60" className="w-8">
                <path d="M5 56 L40 10 L75 56 Z" fill={tentColor(i)} />
                <path d="M40 10 L75 56 L40 56 Z" fill="#000000" opacity="0.16" />
                <path d="M29 56 L40 30 L51 56 Z" fill="#1d2a22" />
              </svg>
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-ink">{guild.name}</p>
              <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                <Users className="size-3.5" aria-hidden />
                {guild.memberCount}人
                {guild.role === "owner" && <span className="ml-2">・オーナー</span>}
              </p>
            </div>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
