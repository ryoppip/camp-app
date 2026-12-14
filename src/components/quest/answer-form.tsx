"use client";

import { useState, useTransition } from "react";
import { Loader2, MapPin, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { isNapCampUrl } from "@/lib/campsite-link";
import { cn } from "@/lib/utils";
import { ANSWER_LABEL, daysBetween, formatDay, isDayOff, type DateAnswer } from "@/lib/schedule";
import { submitAnswers } from "@/app/(app)/quests/actions";
import { DayGrid, dayLabel } from "./day-grid";

const ANSWERS: DateAnswer[] = ["yes", "maybe", "no"];

const SELECTED_STYLE: Record<DateAnswer, string> = {
  yes: "border-forest bg-forest text-paper",
  maybe: "border-[#c9b994] bg-sand text-[#5b4a2c]",
  no: "border-ink/25 bg-ink/10 text-ink",
};

export type AnswerPeriod = {
  id: string;
  label: string;
  sub?: string;
  startDate: string | null;
  endDate: string | null;
};
export type AnswerCampsite = { id: string; name: string; url: string | null };

/**
 * 自分の回答（日程の ◎△× と行けない日、キャンプ場の 1 票）。
 * 選んだだけでは保存せず、「回答を送信」でまとめて保存する。
 */
export function AnswerForm({
  questId,
  periods,
  initialAnswers,
  initialNgDates,
  campsites,
  initialCampsite,
}: {
  questId: string;
  /** 回答を受け付けている日程の候補（日程が決まっていれば空） */
  periods: AnswerPeriod[];
  initialAnswers: Record<string, DateAnswer>;
  initialNgDates: Record<string, string[]>;
  /** 投票を受け付けているキャンプ場の候補（決まっていれば空） */
  campsites: AnswerCampsite[];
  initialCampsite: string | null;
}) {
  const [answers, setAnswers] = useState(initialAnswers);
  const [ngDates, setNgDates] = useState(initialNgDates);
  const [campsite, setCampsite] = useState(initialCampsite);
  const [saved, setSaved] = useState({
    answers: initialAnswers,
    ngDates: initialNgDates,
    campsite: initialCampsite,
  });
  const [pending, startTransition] = useTransition();

  const snapshot = (a: typeof answers, n: typeof ngDates, c: string | null) =>
    JSON.stringify({
      a: periods.map((p) => a[p.id] ?? null),
      n: periods.map((p) => (a[p.id] === "no" ? [] : [...(n[p.id] ?? [])].sort())),
      c,
    });
  const dirty =
    snapshot(answers, ngDates, campsite) !== snapshot(saved.answers, saved.ngDates, saved.campsite);
  const unanswered = periods.filter((p) => !answers[p.id]).length;

  const toggleNg = (periodId: string, date: string) => {
    setNgDates((prev) => {
      const current = new Set(prev[periodId] ?? []);
      if (current.has(date)) current.delete(date);
      else current.add(date);
      return { ...prev, [periodId]: [...current].sort() };
    });
  };

  /** 平日・土日祝をまとめて「行けない」にする（すでに全部入っていれば戻す） */
  const toggleGroup = (periodId: string, dates: string[]) => {
    setNgDates((prev) => {
      const current = new Set(prev[periodId] ?? []);
      const allOff = dates.every((d) => current.has(d));
      for (const d of dates) {
        if (allOff) current.delete(d);
        else current.add(d);
      }
      return { ...prev, [periodId]: [...current].sort() };
    });
  };

  const submit = () => {
    startTransition(async () => {
      const dates =
        periods.length > 0
          ? periods
              .filter((p) => answers[p.id])
              .map((p) => ({
                candidate_id: p.id,
                answer: answers[p.id],
                ng_dates: answers[p.id] === "no" ? [] : (ngDates[p.id] ?? []),
              }))
          : null;
      const result = await submitAnswers(questId, dates, campsites.length > 0 ? campsite : null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSaved({ answers, ngDates, campsite });
      toast.success("回答を送信しました");
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {periods.length > 0 && (
        <ul className="flex flex-col gap-3">
          {periods.map((p) => {
            const current = answers[p.id];
            const ng = new Set(ngDates[p.id] ?? []);
            const days = p.startDate ? daysBetween(p.startDate, p.endDate) : [];
            return (
              <li key={p.id} className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-ink">{p.label}</p>
                    {p.sub && <p className="mt-0.5 text-xs text-muted-foreground">{p.sub}</p>}
                    {!current && <p className="mt-0.5 text-xs text-ember">未回答</p>}
                  </div>
                  <div role="radiogroup" aria-label={`${p.label}の回答`} className="flex gap-1.5">
                    {ANSWERS.map((a) => (
                      <button
                        key={a}
                        type="button"
                        role="radio"
                        aria-checked={current === a}
                        aria-label={ANSWER_LABEL[a].text}
                        title={ANSWER_LABEL[a].text}
                        onClick={() => setAnswers({ ...answers, [p.id]: a })}
                        className={cn(
                          "flex size-11 items-center justify-center rounded-lg border text-lg transition-colors",
                          current === a
                            ? SELECTED_STYLE[a]
                            : "border-border bg-paper text-muted-foreground/70 hover:text-ink",
                        )}
                      >
                        {ANSWER_LABEL[a].symbol}
                      </button>
                    ))}
                  </div>
                </div>

                {(current === "yes" || current === "maybe") && days.length > 0 && (
                  <div className="mt-4 border-t border-dashed border-border pt-3">
                    <p className="mb-2 text-xs leading-relaxed text-muted-foreground">
                      この中で<strong className="font-medium text-ink">行けない日</strong>
                      があればタップしてください（もう一度タップで取り消し）。
                    </p>
                    <BulkButtons
                      days={days}
                      ng={ng}
                      onToggle={(dates) => toggleGroup(p.id, dates)}
                      onClear={() => setNgDates((prev) => ({ ...prev, [p.id]: [] }))}
                    />
                    <DayGrid
                      days={days}
                      label={`${p.label}の行けない日`}
                      renderDay={(date) => {
                        const off = ng.has(date);
                        return (
                          <button
                            type="button"
                            aria-pressed={off}
                            aria-label={`${formatDay(date)}${off ? "（行けない）" : ""}`}
                            onClick={() => toggleNg(p.id, date)}
                            className={cn(
                              "relative flex h-10 w-full items-center justify-center rounded-md border text-sm transition-colors",
                              off
                                ? "border-ember/50 bg-ember/15 text-ember line-through"
                                : "border-border bg-paper text-ink hover:border-forest/50",
                            )}
                          >
                            {dayLabel(date, date === days[0])}
                          </button>
                        );
                      }}
                    />
                    {ng.size > 0 && (
                      <p className="mt-2 text-xs text-ember">
                        行けない日：{[...ng].sort().map(formatDay).join("、")}
                      </p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {campsites.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 flex items-center gap-1.5 font-medium text-ink">
            <MapPin className="size-4 text-forest" aria-hidden />
            行きたいキャンプ場（1つ）
          </legend>
          <div role="radiogroup" aria-label="行きたいキャンプ場" className="flex flex-col gap-2">
            {campsites.map((c) => {
              const selected = campsite === c.id;
              return (
                <div
                  key={c.id}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border px-4 py-3 transition-colors",
                    selected
                      ? "border-forest bg-forest-soft/60 ring-1 ring-forest/30"
                      : "border-border bg-card",
                  )}
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setCampsite(selected ? null : c.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded-full border-2",
                        selected ? "border-forest" : "border-muted-foreground/40",
                      )}
                    >
                      {selected && <span className="size-2.5 rounded-full bg-forest" />}
                    </span>
                    <span className="truncate text-sm font-medium text-ink">{c.name}</span>
                  </button>
                  {c.url && (
                    <a
                      href={c.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 text-xs text-forest underline underline-offset-4"
                    >
                      {isNapCampUrl(c.url) ? "なっぷ" : "サイト"}
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="flex flex-col gap-2">
        {dirty ? (
          <p className="text-xs text-ember">
            まだ送信していない変更があります。
            {unanswered > 0 && `（日程の未回答 ${unanswered}件）`}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            {Object.keys(saved.answers).length > 0 || saved.campsite
              ? "送信済みです。変えたいときは選び直して、もう一度送信してください。"
              : "選び終わったら送信してください。"}
          </p>
        )}
        <Button
          type="button"
          size="lg"
          className="h-12 text-base"
          disabled={pending || !dirty}
          onClick={submit}
        >
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
          回答を送信
        </Button>
      </div>
    </div>
  );
}

/** 平日・土日祝をまとめて行けない日にするボタン */
function BulkButtons({
  days,
  ng,
  onToggle,
  onClear,
}: {
  days: string[];
  ng: Set<string>;
  onToggle: (dates: string[]) => void;
  onClear: () => void;
}) {
  const weekend = days.filter(isDayOff);
  const weekdays = days.filter((d) => !isDayOff(d));
  const groups = [
    { key: "weekdays", label: "平日", dates: weekdays },
    { key: "weekend", label: "土日祝", dates: weekend },
  ].filter((g) => g.dates.length > 0);

  return (
    <div className="mb-3 flex flex-wrap gap-1.5">
      {groups.map((g) => {
        const on = g.dates.every((d) => ng.has(d));
        return (
          <button
            key={g.key}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(g.dates)}
            className={cn(
              "h-9 rounded-full border px-3 text-xs transition-colors",
              on
                ? "border-ember/50 bg-ember/15 text-ember"
                : "border-border bg-paper text-ink hover:border-forest/50",
            )}
          >
            {on ? `${g.label}を戻す` : `${g.label}は全部行けない`}
          </button>
        );
      })}
      {ng.size > 0 && (
        <button
          type="button"
          onClick={onClear}
          className="h-9 rounded-full px-3 text-xs text-muted-foreground underline underline-offset-4"
        >
          すべて取り消す
        </button>
      )}
    </div>
  );
}
