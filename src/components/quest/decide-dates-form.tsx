"use client";

import { useMemo, useState, useTransition } from "react";
import { CalendarCheck, Check, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  addDays,
  formatNights,
  formatRange,
  rangeAvailability,
  suggestRanges,
  type DayResponse,
} from "@/lib/schedule";
import { decideScheduleDates } from "@/app/(app)/quests/actions";

const inputClass = "h-11 bg-card px-3 text-base";
const NIGHT_OPTIONS = [1, 2, 3];

/**
 * 依頼主が日程を決める。集計から「みんなが行ける日程」を良い順に 3 つおすすめし、
 * タップで選べる（自分で日付を選ぶこともできる）。選んだ日程に全日程行ける人を数えて見せる。
 * 日帰りのクエストは 1 日だけ選ぶ。
 */
export function DecideDatesForm({
  questId,
  candidates,
  members,
  responses,
  dayTrip,
  today,
}: {
  questId: string;
  candidates: { id: string; startDate: string | null; endDate: string | null }[];
  members: { userId: string; displayName: string }[];
  responses: DayResponse[];
  dayTrip: boolean;
  today: string;
}) {
  const memberIds = useMemo(() => members.map((m) => m.userId), [members]);
  const [nights, setNights] = useState(dayTrip ? 0 : 1);
  const suggestions = useMemo(
    () => suggestRanges(candidates, memberIds, responses, nights, today),
    [candidates, memberIds, responses, nights, today],
  );
  const [start, setStart] = useState(suggestions[0]?.start ?? "");
  const [end, setEnd] = useState(suggestions[0]?.end ?? "");
  const [pending, startTransition] = useTransition();

  const lastDay = dayTrip ? start : end;
  const valid = Boolean(start && lastDay && start <= lastDay && lastDay <= addDays(start, 13));
  const result = valid ? rangeAvailability(start, lastDay, candidates, memberIds, responses) : null;
  const nameOf = (id: string) => members.find((m) => m.userId === id)?.displayName ?? "メンバー";
  const cannotOf = (r: { yes: string[]; maybe: string[] }) =>
    members.filter((m) => !r.yes.includes(m.userId) && !r.maybe.includes(m.userId));
  const cannot = result ? cannotOf(result) : [];

  const changeNights = (n: number) => {
    setNights(n);
    const next = suggestRanges(candidates, memberIds, responses, n, today);
    if (next[0]) {
      setStart(next[0].start);
      setEnd(next[0].end);
    } else if (start) {
      setEnd(addDays(start, n));
    }
  };

  const decide = () => {
    if (!valid) return;
    if (!window.confirm(`日程を「${formatRange(start, lastDay)}」に決定します。よろしいですか？`))
      return;
    startTransition(async () => {
      const r = await decideScheduleDates(questId, start, lastDay);
      if (r.ok) toast.success("日程を決定しました");
      else toast.error(r.error);
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {!dayTrip && (
        <div>
          <p className="mb-1.5 text-xs text-muted-foreground">何泊する？</p>
          <div role="radiogroup" aria-label="泊数" className="flex gap-1.5">
            {NIGHT_OPTIONS.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={nights === n}
                onClick={() => changeNights(n)}
                className={cn(
                  "h-9 rounded-full border px-4 text-sm transition-colors",
                  nights === n
                    ? "border-forest bg-forest text-paper"
                    : "border-border bg-card text-ink hover:border-forest/50",
                )}
              >
                {n}泊{n + 1}日
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 集計からのおすすめ */}
      <div>
        <p className="mb-1.5 flex items-center gap-1 text-xs font-medium text-ink">
          <Sparkles className="size-3.5 text-ember" aria-hidden />
          みんなの回答からのおすすめ
        </p>
        {suggestions.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {suggestions.map((s, index) => {
              const selected = s.start === start && s.end === lastDay;
              const allOk = s.yes.length + s.maybe.length === members.length;
              const missing = cannotOf(s);
              return (
                <li key={s.start}>
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setStart(s.start);
                      setEnd(s.end);
                    }}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                      selected
                        ? "border-forest bg-forest-soft/60 ring-1 ring-forest/30"
                        : "border-border bg-card hover:border-forest/50",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                        selected ? "bg-forest text-paper" : "bg-sand text-[#5b4a2c]",
                      )}
                      aria-hidden
                    >
                      {selected ? <Check className="size-3" /> : index + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-sm font-medium text-ink">
                          {formatRange(s.start, s.end)}
                        </span>
                        {allOk ? (
                          <span className="rounded-full bg-forest px-2 py-0.5 text-[11px] font-medium text-paper">
                            全員行ける
                          </span>
                        ) : (
                          <span className="rounded-full bg-sand px-2 py-0.5 text-[11px] text-[#5b4a2c]">
                            {s.yes.length + s.maybe.length}/{members.length}人が行ける
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {formatNights(s.start, s.end)}・◎ {s.yes.length}人・△ {s.maybe.length}人
                        {s.offDays > 0 && `・土日祝 ${s.offDays}日`}
                      </span>
                      {missing.length > 0 && (
                        <span className="mt-0.5 block text-xs break-normal text-ember">
                          行けない・未回答：{missing.map((m) => m.displayName).join("、")}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-lg bg-card px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
            {dayTrip ? "" : `${nights}泊${nights + 1}日で`}
            みんなが行ける日がまだ見つかりません。回答が集まるのを待つか、下で日付を選んでください。
          </p>
        )}
      </div>

      {/* 自分で選ぶ */}
      <div>
        <p className="mb-1.5 text-xs text-muted-foreground">日付を自分で選ぶ</p>
        <div className={cn("grid gap-2", dayTrip ? "grid-cols-1" : "grid-cols-2")}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="decide-start" className="text-xs text-muted-foreground">
              {dayTrip ? "日にち" : "初日"}
            </Label>
            <Input
              id="decide-start"
              type="date"
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                if (e.target.value) setEnd(addDays(e.target.value, nights));
              }}
              className={inputClass}
            />
          </div>
          {!dayTrip && (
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
          )}
        </div>
      </div>

      {start && lastDay && !valid && (
        <p className="text-xs text-destructive">最終日は初日から2週間以内で選んでください。</p>
      )}
      {result && (
        <div className="rounded-lg bg-card px-3 py-2.5 text-sm leading-relaxed text-ink">
          <p className="font-medium">
            {formatRange(start, lastDay)}（{formatNights(start, lastDay)}）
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
