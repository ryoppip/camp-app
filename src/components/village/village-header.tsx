import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { VILLAGE_STATUS_LABEL } from "@/lib/village";
import type { VillageDetail } from "@/lib/data/villages";

/** 村の各画面の見出し（所属ギルドへの戻りリンク・村名・状態） */
export function VillageHeader({
  village,
  subtitle,
}: {
  village: Pick<VillageDetail, "guildId" | "guildName" | "name" | "status">;
  subtitle?: string;
}) {
  return (
    <div className="mb-6">
      <Link
        href={`/guilds/${village.guildId}`}
        className="-ml-1 mb-3 inline-flex items-center gap-0.5 text-sm text-muted-foreground hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden />
        {village.guildName}
      </Link>
      <div className="flex items-start justify-between gap-3">
        <h1 className="font-heading text-2xl leading-snug font-bold text-ink">
          {subtitle ? (
            <>
              <span className="block text-sm font-medium text-muted-foreground">
                {village.name}
              </span>
              {subtitle}
            </>
          ) : (
            village.name
          )}
        </h1>
        <StatusBadge status={village.status} />
      </div>
    </div>
  );
}

export function StatusBadge({ status }: { status: VillageDetail["status"] }) {
  return (
    <span
      className={cn(
        "mt-1 shrink-0 rounded-full px-2.5 py-1 text-xs font-medium",
        status === "planning" && "bg-[#f4e6da] text-[#8a4f24]",
        status === "scheduled" && "bg-forest-soft text-forest",
        status === "preparing" && "bg-forest text-paper",
        status === "finished" && "bg-sand text-[#5b4a2c]",
      )}
    >
      {VILLAGE_STATUS_LABEL[status]}
    </span>
  );
}
