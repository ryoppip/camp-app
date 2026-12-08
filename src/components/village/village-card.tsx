import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { StatusBadge } from "@/components/village/village-header";
import type { VillageSummary } from "@/lib/data/villages";
import { formatRange } from "@/lib/schedule";

/** 村の一覧の1行（ギルド詳細・ホームで使う） */
export function VillageCard({
  village,
  showGuild = false,
}: {
  village: VillageSummary;
  showGuild?: boolean;
}) {
  return (
    <Link
      href={`/villages/${village.id}`}
      className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-4 transition-colors hover:bg-forest-soft/50 active:bg-forest-soft"
    >
      <div className="min-w-0 flex-1">
        {showGuild && village.guildName && (
          <p className="truncate text-xs text-muted-foreground">{village.guildName}</p>
        )}
        <p className="truncate font-heading font-bold text-ink">{village.name}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {village.startDate ? formatRange(village.startDate, village.endDate) : "日程はこれから"}
        </p>
      </div>
      <StatusBadge status={village.status} />
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
