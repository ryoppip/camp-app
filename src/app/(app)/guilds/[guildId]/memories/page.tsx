import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeading } from "@/components/app/page-heading";
import { AlbumCard } from "@/components/memories/album-card";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth";
import { getGuild } from "@/lib/data/guilds";
import { getGuildMemoryAlbums } from "@/lib/data/memories";

export const metadata: Metadata = { title: "ギルドの思い出" };

type Props = PageProps<"/guilds/[guildId]/memories">;

export default function GuildMemoriesPage({ params }: Props) {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full rounded-2xl" />}>
      <GuildMemoriesContent params={params} />
    </Suspense>
  );
}

async function GuildMemoriesContent({ params }: Pick<Props, "params">) {
  const user = await getCurrentUser();
  const { guildId } = await params;
  const guild = await getGuild(guildId, user.id);
  if (!guild) notFound();
  const albums = await getGuildMemoryAlbums(guild.id);
  const photoCount = albums.reduce((sum, a) => sum + a.photoCount, 0);

  return (
    <>
      <PageHeading
        title="ギルドの思い出"
        description={
          albums.length > 0
            ? `${guild.name}で行ったキャンプの思い出です（${albums.length}回・写真 ${photoCount}枚）。クエストを削除しても、思い出はここに残ります。`
            : "クエストで写真やひとことを残すと、ここにたまっていきます。クエストを削除しても、思い出は残ります。"
        }
        backHref={`/guilds/${guild.id}`}
        backLabel={guild.name}
      />
      {albums.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2">
          {albums.map((album) => (
            <li key={album.questId}>
              <AlbumCard guildId={guild.id} album={album} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
