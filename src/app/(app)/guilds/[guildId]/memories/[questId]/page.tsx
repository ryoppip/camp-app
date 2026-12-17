import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { PageHeading } from "@/components/app/page-heading";
import { MemoryNotes } from "@/components/memories/memory-notes";
import { PhotoGallery } from "@/components/memories/photo-gallery";
import { SlideshowButton } from "@/components/memories/slideshow";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth";
import { getGuild } from "@/lib/data/guilds";
import { getMemoryAlbum, getMemoryNotes, getQuestPhotos } from "@/lib/data/memories";
import { getQuest } from "@/lib/data/quests";
import { formatDecided, formatNights } from "@/lib/schedule";
import { uuidSchema } from "@/lib/validators";

export const metadata: Metadata = { title: "思い出" };

type Props = PageProps<"/guilds/[guildId]/memories/[questId]">;

export default function AlbumPage({ params }: Props) {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full rounded-2xl" />}>
      <AlbumContent params={params} />
    </Suspense>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-xs font-medium tracking-widest text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

/** 削除したクエストの思い出（見るだけ。削除は投稿した人とギルドのオーナー） */
async function AlbumContent({ params }: { params: Props["params"] }) {
  const user = await getCurrentUser();
  const { guildId, questId } = await params;
  if (!uuidSchema.safeParse(questId).success) notFound();
  const guild = await getGuild(guildId, user.id);
  if (!guild) notFound();

  // クエストが残っていれば、クエストの思い出のページへ
  if (await getQuest(questId, user.id)) redirect(`/quests/${questId}/memories`);

  const album = await getMemoryAlbum(guild.id, questId);
  if (!album) notFound();
  const [photos, notes] = await Promise.all([getQuestPhotos(questId), getMemoryNotes(questId)]);
  const nameOf = Object.fromEntries(guild.members.map((m) => [m.userId, m.displayName])) as Record<
    string,
    string
  >;
  for (const n of notes) if (n.userId) nameOf[n.userId] = n.displayName;
  const dates = album.start_date
    ? `${formatDecided(album.start_date, album.end_date)}・${formatNights(album.start_date, album.end_date)}`
    : "日程なし";
  const isOwner = guild.myRole === "owner";
  // 写真やひとことを残した人（スライドショーの参加者として出す）
  const people = [
    ...new Set(
      [...photos.map((p) => p.uploadedBy), ...notes.map((n) => n.userId)]
        .map((id) => (id ? nameOf[id] : undefined))
        .filter((name): name is string => Boolean(name)),
    ),
  ];

  return (
    <>
      <PageHeading
        title="思い出"
        backHref={`/guilds/${guild.id}/memories`}
        backLabel="ギルドの思い出"
      />

      <div className="rounded-2xl bg-forest px-5 py-5 text-paper">
        <p className="text-xs tracking-widest text-paper/70">冒険の記録</p>
        <p className="mt-1 font-heading text-xl leading-snug font-bold">{album.title}</p>
        <p className="mt-1 text-sm text-paper/80">{dates}</p>
        <p className="mt-3 text-xs text-paper/70">
          写真 {photos.length}枚・ひとこと {notes.length}件・クエストは削除済み
        </p>
        {photos.length > 0 && (
          <SlideshowButton
            title={album.title}
            dates={dates}
            members={people}
            photos={photos}
            notes={notes}
            nameOf={nameOf}
          />
        )}
      </div>

      {photos.length > 0 && (
        <Section title={`写真　${photos.length}枚`}>
          <PhotoGallery
            questId={questId}
            photos={photos}
            nameOf={nameOf}
            userId={user.id}
            isLeader={isOwner}
          />
        </Section>
      )}

      {notes.length > 0 && (
        <Section title="ひとこと">
          <MemoryNotes
            questId={questId}
            notes={notes}
            userId={user.id}
            canWrite={false}
            isLeader={isOwner}
          />
        </Section>
      )}
    </>
  );
}
