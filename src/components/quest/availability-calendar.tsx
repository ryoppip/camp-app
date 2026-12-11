import { cn } from "@/lib/utils";
import { formatDay, type DayAvailability } from "@/lib/schedule";
import { DayGrid, dayLabel } from "./day-grid";

/**
 * 期間の中の日ごとに、行ける人数（◎＋△）を並べる。参加者全員が行ける日は緑で強調する。
 * 誰が行けないかは名前で添える。
 */
export function AvailabilityCalendar({
  label,
  days,
  memberCount,
  nameOf,
}: {
  label: string;
  days: DayAvailability[];
  memberCount: number;
  nameOf: (userId: string) => string;
}) {
  if (days.length === 0) return null;
  const byDate = new Map(days.map((d) => [d.date, d]));
  const first = days[0].date;
  const best = Math.max(...days.map((d) => d.yes.length + d.maybe.length));

  return (
    <div className="flex flex-col gap-2">
      <DayGrid
        days={days.map((d) => d.date)}
        label={`${label}の日ごとの集計`}
        renderDay={(date) => {
          const d = byDate.get(date)!;
          const ok = d.yes.length + d.maybe.length;
          const all = memberCount > 0 && ok === memberCount;
          const top = !all && ok > 0 && ok === best;
          const title = [
            formatDay(date),
            `行ける ${ok}人`,
            d.ng.length > 0 ? `行けない：${d.ng.map(nameOf).join("、")}` : "",
          ]
            .filter(Boolean)
            .join(" / ");
          return (
            <div
              title={title}
              aria-label={title}
              className={cn(
                "flex h-11 flex-col items-center justify-center rounded-md border text-[11px] leading-tight",
                all
                  ? "border-forest bg-forest text-paper"
                  : top
                    ? "border-forest/40 bg-forest-soft text-forest"
                    : ok === 0
                      ? "border-border bg-muted/50 text-muted-foreground/60"
                      : "border-border bg-card text-ink",
              )}
            >
              <span>{dayLabel(date, date === first)}</span>
              <span className="font-medium">{ok}人</span>
            </div>
          );
        }}
      />
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        数字は行ける人数（◎△ と答え、行けない日に入れていない人）。
        <span className="text-forest">緑</span>は参加者全員が行ける日です。
      </p>
      {days.some((d) => d.ng.length > 0) && (
        <details className="group text-xs">
          <summary className="cursor-pointer list-none text-forest underline-offset-4 hover:underline">
            <span className="group-open:hidden">行けない日を人ごとに見る</span>
            <span className="hidden group-open:inline">閉じる</span>
          </summary>
          <ul className="mt-2 flex flex-col gap-1 text-ink">
            {days
              .filter((d) => d.ng.length > 0)
              .map((d) => (
                <li key={d.date} className="flex gap-2">
                  <span className="w-16 shrink-0 text-muted-foreground">{formatDay(d.date)}</span>
                  <span>{d.ng.map(nameOf).join("、")}</span>
                </li>
              ))}
          </ul>
        </details>
      )}
    </div>
  );
}
