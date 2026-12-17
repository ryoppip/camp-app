import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { MemoryNotes } from "@/components/memories/memory-notes";
import { PhotoGallery } from "@/components/memories/photo-gallery";
import { PhotoUploader } from "@/components/memories/photo-uploader";
import { SlideshowButton } from "@/components/memories/slideshow";
import { QuestHeader } from "@/components/quest/quest-header";
import { QuestSkeleton } from "@/components/quest/quest-skeleton";
import { getCurrentUser } from "@/lib/auth";
import { getMemoryNotes, getQuestPhotos } from "@/lib/data/memories";
import { getQuest } from "@/lib/data/quests";
import { formatDecided, formatNights } from "@/lib/schedule";

export const metadata: Metadata = { title: "思い出" };

type Props = PageProps<"/quests/[questId]/memories">;

export default function MemoriesPage({ params }: Props) {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <Suspense fallback={<QuestSkeleton />}>
        <MemoriesContent params={params} />
      </Suspense>
    </div>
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

async function MemoriesContent({ params }: { params: Props["params"] }) {
  const user = await getCurrentUser();
  const { questId } = await params;
  const quest = await getQuest(questId, user.id);
  if (!quest) notFound();
  const [photos, notes] = await Promise.all([getQuestPhotos(quest.id), getMemoryNotes(quest.id)]);

  // 思い出は、クリアした後も参加した人が残せる
  const canWrite = Boolean(quest.me);
  const nameOf = Object.fromEntries(quest.members.map((m) => [m.userId, m.displayName]));
  const dates = quest.startDate
    ? `${formatDecided(quest.startDate, quest.endDate)}・${formatNights(quest.startDate, quest.endDate)}`
    : "日程は調整中";

  return (
    <>
      <QuestHeader quest={quest} subtitle="思い出" />

      <div className="rounded-2xl bg-forest px-5 py-5 text-paper">
        <p className="text-xs tracking-widest text-paper/70">
          {quest.status === "cleared" ? "クリアした冒険" : "冒険の記録"}
        </p>
        <p className="mt-1 font-heading text-xl leading-snug font-bold">{quest.title}</p>
        <p className="mt-1 text-sm text-paper/80">
          {dates}・参加 {quest.members.length}人
        </p>
        <p className="mt-3 text-xs text-paper/70">
          写真 {photos.length}枚・ひとこと {notes.length}件
        </p>
        {photos.length > 0 && (
          <SlideshowButton
            title={quest.title}
            dates={dates}
            members={quest.members.map((m) => m.displayName)}
            photos={photos}
            notes={notes}
            nameOf={nameOf}
          />
        )}
      </div>

      <Section title={`写真　${photos.length}枚`}>
        <div className="flex flex-col gap-4">
          {photos.length === 0 && (
            <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              {canWrite
                ? "キャンプの写真を追加して、みんなで見返しましょう。"
                : "まだ写真はありません。"}
            </p>
          )}
          <PhotoGallery
            questId={quest.id}
            photos={photos}
            nameOf={nameOf}
            userId={user.id}
            isLeader={quest.isLeader || quest.isGuildOwner}
          />
          {canWrite && <PhotoUploader questId={quest.id} />}
        </div>
      </Section>

      <Section title="ひとこと">
        {notes.length === 0 && !canWrite ? (
          <p className="text-sm text-muted-foreground">まだ何も書かれていません。</p>
        ) : (
          <MemoryNotes
            questId={quest.id}
            notes={notes}
            userId={user.id}
            canWrite={canWrite}
            isLeader={quest.isLeader || quest.isGuildOwner}
          />
        )}
      </Section>

      {!quest.me && (
        <p className="mt-6 text-xs text-muted-foreground">
          写真やひとことを残せるのは、このクエストに参加した人です。
        </p>
      )}
    </>
  );
}
