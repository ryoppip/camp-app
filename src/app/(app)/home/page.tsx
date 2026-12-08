import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, KeyRound, Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth";
import { listMyGuilds } from "@/lib/data/guilds";
import { listMyActiveQuests } from "@/lib/data/quests";
import { QuestCard } from "@/components/quest/quest-card";

export const metadata: Metadata = { title: "村" };

export default function HomePage() {
  return (
    <>
      <Suspense fallback={<Skeleton className="h-8 w-48" />}>
        <Greeting />
      </Suspense>

      <Suspense fallback={<Skeleton className="mt-8 h-36 w-full rounded-lg" />}>
        <ActiveQuests />
      </Suspense>

      <section className="mt-8" aria-labelledby="guilds-heading">
        <h2
          id="guilds-heading"
          className="text-xs font-medium tracking-widest text-muted-foreground"
        >
          所属しているギルド
        </h2>
        <div className="mt-3">
          <Suspense fallback={<GuildListSkeleton />}>
            <GuildList />
          </Suspense>
        </div>
      </section>

      <div className="mt-8 grid grid-cols-2 gap-3">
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
    </>
  );
}

async function Greeting() {
  const user = await getCurrentUser();
  return (
    <div>
      <p className="text-[10px] font-bold tracking-[0.3em] text-ember">VILLAGE｜村</p>
      <h1 className="mt-1 font-heading text-2xl font-bold text-ink">
        おかえりなさい、{user.displayName}さん
      </h1>
    </div>
  );
}

async function ActiveQuests() {
  const user = await getCurrentUser();
  const quests = await listMyActiveQuests(user.id);

  return (
    <section className="mt-8" aria-labelledby="quests-heading">
      <h2
        id="quests-heading"
        className="text-xs font-medium tracking-widest text-muted-foreground"
      >
        受注中のクエスト
      </h2>
      {quests.length > 0 ? (
        <ul className="mt-4 flex flex-col gap-4">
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

async function GuildList() {
  const user = await getCurrentUser();
  const guilds = await listMyGuilds(user.id);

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
      {guilds.map((guild) => (
        <li key={guild.id}>
          <Link
            href={`/guilds/${guild.id}`}
            className="flex items-center gap-4 rounded-xl border border-border bg-card px-4 py-4 transition-colors hover:bg-forest-soft/50 active:bg-forest-soft"
          >
            <span
              aria-hidden
              className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-forest font-heading text-lg font-bold text-paper"
            >
              {Array.from(guild.name)[0]}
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

function GuildListSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      {[0, 1].map((i) => (
        <Skeleton key={i} className="h-[78px] w-full rounded-xl" />
      ))}
    </div>
  );
}
