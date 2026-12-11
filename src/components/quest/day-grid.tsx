import type { ReactNode } from "react";
import { WEEKDAYS, calendarWeeks } from "@/lib/schedule";
import { cn } from "@/lib/utils";

/** 期間の日付をカレンダーの形（日曜始まり）に並べる。中身は renderDay で描く */
export function DayGrid({
  days,
  renderDay,
  label,
}: {
  days: string[];
  renderDay: (date: string) => ReactNode;
  label: string;
}) {
  const weeks = calendarWeeks(days);
  return (
    <div role="group" aria-label={label} className="grid grid-cols-7 gap-1">
      {WEEKDAYS.map((w, i) => (
        <span
          key={w}
          aria-hidden
          className={cn(
            "pb-0.5 text-center text-[10px] font-medium",
            i === 0 ? "text-ember" : i === 6 ? "text-[#4f7f80]" : "text-muted-foreground",
          )}
        >
          {w}
        </span>
      ))}
      {weeks
        .flat()
        .map((date, i) =>
          date ? <div key={date}>{renderDay(date)}</div> : <span key={`empty-${i}`} aria-hidden />,
        )}
    </div>
  );
}

/** 2027-01-09 → 9（月の初日は 1/1 のように月も出す） */
export function dayLabel(date: string, first: boolean): string {
  const [, m, d] = date.split("-").map(Number);
  return first || d === 1 ? `${m}/${d}` : String(d);
}
