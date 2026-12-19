import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, Crown, Plus, ScrollText } from "lucide-react";
import { PageHeading } from "@/components/app/page-heading";
import { UserAvatar } from "@/components/app/user-avatar";
import { FormAlert } from "@/components/form/form-parts";
import { EditTextsPanel } from "@/components/form/edit-texts-panel";
import { AlbumCard } from "@/components/memories/album-card";
import { QuestCard } from "@/components/quest/quest-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth";
import { getGuild } from "@/lib/data/guilds";
import { getGuildMemoryAlbums } from "@/lib/data/memories";
import { listGuildQuests } from "@/lib/data/quests";
import { DeleteGuildPanel } from "./delete-guild-panel";
import { GuestNotice } from "@/components/quest/guest-notice";
import { InvitePanel } from "./invite-panel";
import { LeaveGuildButton, RemoveMemberButton } from "./member-actions";
import { updateGuild } from "../actions";

export const metadata: Metadata = { title: "ギルド" };

type Props = PageProps<"/guilds/[guildId]">;

export default function GuildPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<GuildSkeleton />}>
      <GuildContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function GuildContent({ params, searchParams }: Props) {
  const user = await getCurrentUser();
  const { guildId } = await params;
  const query = await searchParams;
  const guild = await getGuild(guildId, user.id);
  if (!guild) notFound();

  const isOwner = guild.myRole === "owner";
  const [quests, albums] = await Promise.all([
    listGuildQuests(guild.id, user.id),
    getGuildMemoryAlbums(guild.id),
  ]);
  const active = quests.filter((q) => q.status !== "cleared");
  const cleared = quests.filter((q) => q.status === "cleared");

  return (
    <>
      <PageHeading
        title={guild.name}
        description={guild.description}
        backHref="/home"
        backLabel="村"
      />

      {query.created && (
        <div className="-mt-4 mb-6">
          <FormAlert tone="success">
            ギルドを作りました。招待キーを送って、仲間を呼びましょう。
          </FormAlert>
        </div>
      )}
      {query.deleted && (
        <div className="-mt-4 mb-6">
          <FormAlert tone="success">クエストを削除しました。</FormAlert>
        </div>
      )}
      {query.joined && (
        <div className="-mt-4 mb-6">
          <FormAlert tone="success">ギルドに参加しました。</FormAlert>
        </div>
      )}

      {/* パソコンでは 左：クエスト掲示板 / 右：メンバー・招待・削除 */}
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-10">
        <section aria-labelledby="board-heading">
          <SectionTitle id="board-heading">クエスト掲示板</SectionTitle>
          {/* 掲示板（コルクボード風の下地） */}
          <div className="mt-3 rounded-2xl border border-[#d9c9a6] bg-[#efe4cc] p-3 pt-4 shadow-[inset_0_1px_3px_rgba(60,45,20,0.12)]">
            {active.length > 0 ? (
              <ul className="grid gap-4 md:grid-cols-2">
                {active.map((q) => (
                  <li key={q.id}>
                    <QuestCard quest={q} />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-4 py-6 text-center">
                <ScrollText className="mx-auto size-6 text-[#8a7445]" aria-hidden />
                <p className="mt-3 font-medium text-ink">
                  {cleared.length > 0
                    ? "いま募集中のクエストはありません"
                    : "まだクエストがありません"}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#6b5a3a]">
                  行きたいキャンプをクエストとして貼り出すと、行きたい仲間が受注して集まります。
                </p>
              </div>
            )}
          </div>
          {user.isGuest ? (
            <div className="mt-3">
              <GuestNotice>ゲストはクエストを貼り出せません。</GuestNotice>
            </div>
          ) : (
            <Button asChild size="lg" className="mt-3 h-12 w-full md:w-auto md:px-8">
              <Link href={`/guilds/${guild.id}/quests/new`}>
                <Plus aria-hidden />
                クエストを貼り出す
              </Link>
            </Button>
          )}

          {cleared.length > 0 && (
            <div className="mt-6">
              <h3 className="text-xs font-medium tracking-widest text-muted-foreground">
                クリアしたクエスト
              </h3>
              <ul className="mt-3 grid gap-3 md:grid-cols-2">
                {cleared.map((q) => (
                  <li key={q.id}>
                    <QuestCard quest={q} />
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* ギルドの思い出（クエストを削除しても残る） */}
          {albums.length > 0 && (
            <div className="mt-8">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-xs font-medium tracking-widest text-muted-foreground">
                  ギルドの思い出
                </h3>
                <Link
                  href={`/guilds/${guild.id}/memories`}
                  className="inline-flex items-center text-xs text-forest hover:underline"
                >
                  すべて見る（{albums.length}回）
                  <ChevronRight className="size-3.5" aria-hidden />
                </Link>
              </div>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {albums.slice(0, 2).map((album) => (
                  <li key={album.questId}>
                    <AlbumCard guildId={guild.id} album={album} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <aside className="mt-10 lg:mt-0">
          <section aria-labelledby="members-heading">
            <SectionTitle id="members-heading">
              メンバー <span className="ml-1 text-ink">{guild.members.length}</span>
            </SectionTitle>
            <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-card">
              {guild.members.map((member) => (
                <li key={member.userId} className="flex items-center gap-3 px-4 py-3">
                  <UserAvatar
                    name={member.displayName}
                    src={member.avatarUrl}
                    seed={member.userId}
                  />
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">
                    {member.displayName}
                    {member.userId === user.id && (
                      <span className="ml-1 text-xs text-muted-foreground">（あなた）</span>
                    )}
                  </span>
                  {member.role === "owner" && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sand px-2 py-0.5 text-xs text-[#5b4a2c]">
                      <Crown className="size-3" aria-hidden />
                      オーナー
                    </span>
                  )}
                  {isOwner && member.role !== "owner" && member.userId !== user.id && (
                    <RemoveMemberButton
                      guildId={guild.id}
                      userId={member.userId}
                      displayName={member.displayName}
                    />
                  )}
                </li>
              ))}
            </ul>
          </section>

          {!user.isGuest && (
            <section aria-labelledby="invite-heading" className="mt-10">
              <SectionTitle id="invite-heading">仲間を招待する</SectionTitle>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                招待リンクを LINE で送るか、招待キーを伝えてください。
              </p>
              <div className="mt-3">
                <InvitePanel
                  guildId={guild.id}
                  guildName={guild.name}
                  initialCode={guild.inviteCode}
                  canRegenerate={isOwner}
                />
              </div>
            </section>
          )}

          {isOwner && (
            <section aria-labelledby="edit-heading" className="mt-10">
              <SectionTitle id="edit-heading">ギルドの設定</SectionTitle>
              <div className="mt-3">
                <EditTextsPanel
                  action={updateGuild.bind(null, guild.id)}
                  openLabel="ギルド名と説明を変える"
                  nameField={{
                    name: "name",
                    label: "ギルド名",
                    defaultValue: guild.name,
                    maxLength: 40,
                  }}
                  textField={{
                    name: "description",
                    label: "説明",
                    defaultValue: guild.description ?? "",
                    maxLength: 300,
                  }}
                />
              </div>
            </section>
          )}

          {!isOwner && (
            <section aria-labelledby="leave-heading" className="mt-10">
              <SectionTitle id="leave-heading">ギルドを抜ける</SectionTitle>
              <div className="mt-3">
                <LeaveGuildButton guildId={guild.id} guildName={guild.name} />
              </div>
            </section>
          )}

          {isOwner && (
            <section aria-labelledby="danger-heading" className="mt-10">
              <SectionTitle id="danger-heading">ギルドの削除</SectionTitle>
              <div className="mt-3">
                <DeleteGuildPanel
                  guildId={guild.id}
                  guildName={guild.name}
                  questCount={quests.length}
                />
              </div>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

function SectionTitle({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="text-xs font-medium tracking-widest text-muted-foreground">
      {children}
    </h2>
  );
}

function GuildSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden>
      <Skeleton className="h-4 w-16" />
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-32 w-full rounded-xl" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  );
}
