"use client";

import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { setMyAttendance } from "@/app/(app)/villages/actions";
import type { Enums } from "@/types/database";

type Attendance = Enums<"attendance_status">;

const OPTIONS: { value: Attendance; label: string }[] = [
  { value: "going", label: "参加する" },
  { value: "undecided", label: "まだ未定" },
  { value: "not_going", label: "今回は不参加" },
];

/** 自分の参加状況を切り替える */
export function AttendancePicker({
  villageId,
  attendance,
}: {
  villageId: string;
  attendance: Attendance;
}) {
  const [optimistic, setOptimistic] = useOptimistic(attendance);
  const [, startTransition] = useTransition();

  const choose = (value: Attendance) => {
    if (value === optimistic) return;
    startTransition(async () => {
      setOptimistic(value);
      const result = await setMyAttendance(villageId, value);
      if (!result.ok) toast.error(result.error);
    });
  };

  return (
    <div role="radiogroup" aria-label="あなたの参加状況" className="grid grid-cols-3 gap-2">
      {OPTIONS.map(({ value, label }) => {
        const selected = optimistic === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => choose(value)}
            className={cn(
              "h-11 rounded-lg border text-sm font-medium transition-colors",
              selected
                ? value === "going"
                  ? "border-forest bg-forest text-paper"
                  : value === "not_going"
                    ? "border-ink/30 bg-ink/10 text-ink"
                    : "border-[#c9b994] bg-sand text-[#5b4a2c]"
                : "border-border bg-card text-muted-foreground hover:text-ink",
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
