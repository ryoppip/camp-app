import { CalendarClock } from "lucide-react";
import { cn } from "@/lib/utils";
import { deadlineText } from "@/lib/schedule";

/** 日程調整の回答の期限（「12/28(月)までに回答してね（あと4日）」） */
export function DeadlineNote({
  deadline,
  today,
  className,
}: {
  deadline: string;
  today: string;
  className?: string;
}) {
  const { text, past } = deadlineText(deadline, today);
  return (
    <p
      className={cn(
        "flex items-start gap-2 rounded-xl border px-4 py-3 text-sm leading-relaxed",
        past
          ? "border-border bg-sand/50 text-muted-foreground"
          : "border-ember/40 bg-[#fbf1e8] text-ink",
        className,
      )}
    >
      <CalendarClock className={cn("mt-0.5 size-4 shrink-0", !past && "text-ember")} aria-hidden />
      <span>{text}</span>
    </p>
  );
}
