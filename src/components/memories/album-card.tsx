import Link from "next/link";
import { Images } from "lucide-react";
import type { MemoryAlbum } from "@/lib/data/memories";
import { formatDecided } from "@/lib/schedule";

/** ギルドの思い出のアルバム（クエストごと）。押すと思い出のページへ */
export function AlbumCard({ guildId, album }: { guildId: string; album: MemoryAlbum }) {
  const href = album.questExists
    ? `/quests/${album.questId}/memories`
    : `/guilds/${guildId}/memories/${album.questId}`;
  return (
    <Link
      href={href}
      className="group block overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-forest/40"
    >
      <div className="grid aspect-[2/1] grid-cols-4 grid-rows-2 gap-0.5 bg-muted">
        {album.covers.length === 0 ? (
          <div className="col-span-4 row-span-2 flex items-center justify-center bg-sand/50">
            <Images className="size-7 text-forest/60" aria-hidden />
          </div>
        ) : (
          album.covers.map((url, i) => (
            // 署名付き URL なので next/image の最適化は使わない
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={url}
              src={url}
              alt=""
              loading="lazy"
              className={`size-full object-cover ${coverClass(album.covers.length, i)}`}
            />
          ))
        )}
      </div>
      <div className="px-3 py-2.5">
        <p className="truncate text-sm font-medium text-ink group-hover:text-forest">
          {album.title}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {album.startDate ? formatDecided(album.startDate, album.endDate) : "日程なし"}
          ・写真 {album.photoCount}枚・ひとこと {album.noteCount}件
          {!album.questExists && "・クエストは削除済み"}
        </p>
      </div>
    </Link>
  );
}

/** 表紙の並べ方：1 枚は全面、2 枚は左右、3・4 枚は左に大きく 1 枚と右に残り */
function coverClass(count: number, index: number) {
  if (count === 1) return "col-span-4 row-span-2";
  if (count === 2) return "col-span-2 row-span-2";
  if (index === 0) return "col-span-2 row-span-2";
  if (count === 3) return "col-span-2";
  return index === 1 ? "col-span-2" : "";
}
