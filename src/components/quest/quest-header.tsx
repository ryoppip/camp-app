import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { QUEST_STATUS_LABEL, recruitLabel, type QuestStatus } from "@/lib/quest";
import type { QuestDetail } from "@/lib/data/quests";

/** クエストの各画面の見出し（ギルドへの戻りリンク・クエスト名・状態） */
export function QuestHeader({
  quest,
  subtitle,
}: {
  quest: Pick<QuestDetail, "guildId" | "guildName" | "title" | "status">;
  subtitle?: string;
}) {
  return (
    <div className="mb-6">
      <Link
        href={`/guilds/${quest.guildId}`}
        className="-ml-1 mb-3 inline-flex items-center gap-0.5 text-sm text-muted-foreground hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden />
        {quest.guildName}の掲示板
      </Link>
      <div className="flex items-start justify-between gap-3">
        <h1 className="font-heading text-2xl leading-snug font-bold text-ink">
          {subtitle ? (
            <>
              <span className="block text-sm font-medium text-muted-foreground">{quest.title}</span>
              {subtitle}
            </>
          ) : (
            quest.title
          )}
        </h1>
        <StatusBadge status={quest.status} />
      </div>
    </div>
  );
}

export function StatusBadge({ status }: { status: QuestStatus }) {
  return (
    <span
      className={cn(
        "mt-1 shrink-0 rounded-full px-2.5 py-1 text-xs font-medium",
        status === "planning" && "bg-[#f4e6da] text-[#8a4f24]",
        status === "scheduled" && "bg-forest-soft text-forest",
        status === "preparing" && "bg-forest text-paper",
        status === "cleared" && "bg-sand text-[#5b4a2c]",
      )}
    >
      {QUEST_STATUS_LABEL[status]}
    </span>
  );
}

/** 依頼書に押す「受付中 / 締切 / 満員 / クリア」の印 */
export function RecruitStamp({
  quest,
  className,
}: {
  quest: Parameters<typeof recruitLabel>[0];
  className?: string;
}) {
  const { label, open } = recruitLabel(quest);
  const cleared = quest.status === "cleared";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 -rotate-6 items-center rounded-md border-2 px-2 py-0.5 font-heading text-sm font-bold tracking-widest",
        open && "border-ember text-ember",
        !open && !cleared && "border-muted-foreground/50 text-muted-foreground",
        cleared && "border-forest text-forest",
        className,
      )}
    >
      {label}
    </span>
  );
}
