"use client";

import { useState, useTransition } from "react";
import { CalendarCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  addDays,
  formatNights,
  formatRange,
  rangeAvailability,
  type DayResponse,
} from "@/lib/schedule";
import { decideScheduleDates } from "@/app/(app)/quests/actions";

const inputClass = "h-11 bg-card px-3 text-base";

/** 依頼主が初日・最終日を選んで日程を決める。選んだ日程に全日程行ける人を数えて見せる */
export function DecideDatesForm({
  questId,
  candidates,
  members,
  responses,
  defaultStart,
}: {
  questId: string;
  candidates: { id: string; startDate: string | null; endDate: string | null }[];
  members: { userId: string; displayName: string }[];
  responses: DayResponse[];
  defaultStart?: string;
}) {
  const [start, setStart] = useState(defaultStart ?? "");
  const [end, setEnd] = useState(defaultStart ? addDays(defaultStart, 1) : "");
  const [pending, startTransition] = useTransition();

  const valid = Boolean(start && end && start <= end && end <= addDays(start, 13));
  const result = valid
    ? rangeAvailability(
        start,
        end,
        candidates,
        members.map((m) => m.userId),
        responses,
      )
    : null;
  const nameOf = (id: string) => members.find((m) => m.userId === id)?.displayName ?? "メンバー";
  const cannot = result
    ? members.filter((m) => !result.yes.includes(m.userId) && !result.maybe.includes(m.userId))
    : [];

  const decide = () => {
    if (!valid) return;
    if (!window.confirm(`日程を「${formatRange(start, end)}」に決定します。よろしいですか？`))
      return;
    startTransition(async () => {
      const r = await decideScheduleDates(questId, start, end);
      if (r.ok) toast.success("日程を決定しました");
      else toast.error(r.error);
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="decide-start" className="text-xs text-muted-foreground">
            初日
          </Label>
          <Input
            id="decide-start"
            type="date"
            value={start}
            onChange={(e) => {
              setStart(e.target.value);
              if (!end || e.target.value > end) setEnd(addDays(e.target.value, 1));
            }}
            className={inputClass}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="decide-end" className="text-xs text-muted-foreground">
            最終日
          </Label>
          <Input
            id="decide-end"
            type="date"
            value={end}
            min={start || undefined}
            onChange={(e) => setEnd(e.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      {start && end && !valid && (
        <p className="text-xs text-destructive">最終日は初日から2週間以内で選んでください。</p>
      )}
      {result && (
        <div className="rounded-lg bg-card px-3 py-2.5 text-sm leading-relaxed text-ink">
          <p className="font-medium">
            {formatRange(start, end)}（{formatNights(start, end)}）
          </p>
          <p className="mt-1">
            全日程行ける：◎ {result.yes.length}人・△ {result.maybe.length}人 / 参加 {members.length}
            人
          </p>
          {cannot.length > 0 && (
            <p className="mt-1 text-xs text-ember">
              行けない日がある・未回答：{cannot.map((m) => nameOf(m.userId)).join("、")}
            </p>
          )}
        </div>
      )}

      <Button type="button" className="h-11" disabled={!valid || pending} onClick={decide}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <CalendarCheck aria-hidden />}
        この日程に決定
      </Button>
    </div>
  );
}
