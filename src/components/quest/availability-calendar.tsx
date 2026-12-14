import { cn } from "@/lib/utils";
import { formatDay, type DayAvailability } from "@/lib/schedule";
import { DayGrid, dayLabel } from "./day-grid";

/**
 * 期間の中の日ごとに、行けない人の数を並べる。
 * - 参加者全員が行ける日：緑で「全員」
 * - 行けない人がいる日：「×2」のように行けない人数
 * - 行けない人はいないが、まだ答えていない人がいる日：「○」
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
  const cantOf = (d: DayAvailability) => [...d.no, ...d.ng];

  return (
    <div className="flex flex-col gap-2">
      <DayGrid
        days={days.map((d) => d.date)}
        label={`${label}の日ごとの集計`}
        renderDay={(date) => {
          const d = byDate.get(date)!;
          const cant = cantOf(d);
          const ok = d.yes.length + d.maybe.length;
          const all = memberCount > 0 && ok === memberCount;
          const title = [
            formatDay(date),
            all ? "全員行ける" : cant.length > 0 ? `行けない：${cant.map(nameOf).join("、")}` : "",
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
                  : cant.length > 0
                    ? "border-ember/30 bg-ember/10 text-ember"
                    : "border-border bg-card text-ink",
              )}
            >
              <span>{dayLabel(date, date === first)}</span>
              <span className="font-medium">
                {all ? "全員" : cant.length > 0 ? `×${cant.length}` : "○"}
              </span>
            </div>
          );
        }}
      />
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        <span className="font-medium text-forest">全員</span>＝参加者全員が行ける日、
        <span className="font-medium text-ember">×2</span>＝2人が行けない日、
        ○＝行けない人はいないが、まだ答えていない人がいる日です。
      </p>
      {days.some((d) => cantOf(d).length > 0) && (
        <details className="group text-xs">
          <summary className="cursor-pointer list-none text-forest underline-offset-4 hover:underline">
            <span className="group-open:hidden">誰が行けないかを見る</span>
            <span className="hidden group-open:inline">閉じる</span>
          </summary>
          <ul className="mt-2 flex flex-col gap-1 text-ink">
            {days[0].no.length > 0 && (
              <li className="flex gap-2">
                <span className="w-16 shrink-0 text-muted-foreground">全日程</span>
                <span>{days[0].no.map(nameOf).join("、")}</span>
              </li>
            )}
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
