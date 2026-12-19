import Link from "next/link";
import { UserAvatar } from "@/components/app/user-avatar";
import { RecruitStamp, StatusBadge } from "@/components/quest/quest-header";
import type { QuestSummary } from "@/lib/data/quests";
import { formatRange } from "@/lib/schedule";
import { cn } from "@/lib/utils";

/** 掲示板に貼られた依頼書（ギルドの掲示板・村＝ホームで使う） */
export function QuestCard({
  quest,
  showGuild = false,
}: {
  quest: QuestSummary;
  showGuild?: boolean;
}) {
  const memberCount = quest.members.length;
  const when = quest.startDate ? formatRange(quest.startDate, quest.endDate) : "参加者で日程調整";

  return (
    <Link
      href={`/quests/${quest.id}`}
      className={cn(
        "relative block rounded-lg border border-[#e2d6bf] bg-[#fffaf0] px-4 pt-3 pb-4 shadow-[0_1px_0_#e2d6bf,0_2px_6px_-2px_rgba(60,45,20,0.12)] transition-transform active:scale-[0.99]",
        quest.status === "cleared" && "opacity-80",
      )}
    >
      {/* 掲示板に留めるピン */}
      <span
        aria-hidden
        className="absolute -top-1.5 left-1/2 size-3 -translate-x-1/2 rounded-full bg-ember shadow-[0_1px_1px_rgba(0,0,0,0.25)]"
      />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[10px] font-bold tracking-[0.3em] text-ember">
            QUEST{showGuild && quest.guildName ? `・${quest.guildName}` : ""}
          </p>
          <p className="mt-1 font-heading text-lg leading-snug font-bold text-ink">{quest.title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            依頼主 {quest.leader?.displayName ?? "—"}
          </p>
        </div>
        <RecruitStamp quest={{ ...quest, memberCount }} className="mt-2" />
      </div>

      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 border-t border-dashed border-[#d9cba9] pt-3 text-sm">
        <dt className="text-xs text-muted-foreground">時期</dt>
        <dd className="text-ink">
          {when}
          <span className="ml-1.5 text-xs text-muted-foreground">
            {quest.isDayTrip ? "日帰り" : "泊まり"}
          </span>
        </dd>
        <dt className="text-xs text-muted-foreground">参加</dt>
        <dd className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-ink">
            {memberCount}
            {quest.capacity ? ` / ${quest.capacity}人` : "人"}
            <span className="flex -space-x-1.5">
              {quest.members.slice(0, 5).map((m) => (
                <UserAvatar
                  key={m.userId}
                  name={m.displayName}
                  src={m.avatarUrl}
                  seed={m.userId}
                  className="size-6 ring-2 ring-[#fffaf0] [&_[data-slot=avatar-fallback]]:text-[10px]"
                />
              ))}
            </span>
          </span>
          <span className="flex items-center gap-1.5">
            {quest.isMine && (
              <span className="rounded-full bg-forest px-2 py-0.5 text-[11px] font-medium text-paper">
                受注中
              </span>
            )}
            {quest.status !== "planning" && quest.status !== "cleared" && (
              <StatusBadge status={quest.status} />
            )}
          </span>
        </dd>
      </dl>
    </Link>
  );
}
