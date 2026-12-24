"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { DEADLINE_PRESETS, addDays, formatDay } from "@/lib/schedule";
import { setAnswerDeadline } from "@/app/(app)/quests/actions";

/**
 * 回答の期限を選ぶ（「3日後」などの早見と、日付の入力）。
 * value は 'YYYY-MM-DD'、期限なしは空文字。
 */
export function DeadlineChoices({
  today,
  value,
  onChange,
  id,
}: {
  today: string;
  value: string;
  onChange: (value: string) => void;
  id?: string;
}) {
  const chip = (active: boolean) =>
    cn(
      "h-9 rounded-full border px-3 text-sm transition-colors",
      active
        ? "border-forest bg-forest text-paper"
        : "border-border bg-card text-ink hover:bg-forest-soft/40",
    );
  const presetValues: string[] = DEADLINE_PRESETS.map((p) => addDays(today, p.days));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={chip(value === "")} onClick={() => onChange("")}>
          決めない
        </button>
        {DEADLINE_PRESETS.map((p) => {
          const date = addDays(today, p.days);
          return (
            <button
              key={p.days}
              type="button"
              className={chip(value === date)}
              onClick={() => onChange(date)}
            >
              {p.label}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type="date"
          value={value}
          min={today}
          max={addDays(today, 365)}
          onChange={(e) => onChange(e.target.value)}
          aria-label="回答の期限の日付"
          className={cn(
            "h-11 w-44 bg-card px-3 text-base",
            value && !presetValues.includes(value) && "border-forest",
          )}
        />
        {value && <span className="text-sm text-ink">{formatDay(value)}まで</span>}
      </div>
    </div>
  );
}

/** 依頼主が、貼り出した後に期限を決める・変える */
export function AnswerDeadlineForm({
  questId,
  initial,
  today,
}: {
  questId: string;
  initial: string | null;
  today: string;
}) {
  const [value, setValue] = useState(initial ?? "");
  const [pending, startTransition] = useTransition();
  const changed = value !== (initial ?? "");

  return (
    <div className="flex flex-col gap-3">
      <DeadlineChoices today={today} value={value} onChange={setValue} />
      <Button
        type="button"
        className="h-11 self-start"
        disabled={!changed || pending}
        onClick={() =>
          startTransition(async () => {
            const result = await setAnswerDeadline(questId, value || null);
            if (!result.ok) toast.error(result.error);
            else
              toast.success(value ? `期限を${formatDay(value)}にしました` : "期限をなくしました");
          })
        }
      >
        {pending && <Loader2 className="animate-spin" aria-hidden />}
        期限を保存
      </Button>
    </div>
  );
}
