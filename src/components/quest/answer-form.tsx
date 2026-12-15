"use client";

import { useCallback, useState, useTransition } from "react";
import { ChevronLeft, ChevronRight, Loader2, MapPin, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { isNapCampUrl } from "@/lib/campsite-link";
import { cn } from "@/lib/utils";
import { ANSWER_LABEL, daysBetween, formatDay, isDayOff, type DateAnswer } from "@/lib/schedule";
import { submitAnswers } from "@/app/(app)/quests/actions";
import { Celebration } from "./celebration";
import { DayGrid, dayLabel } from "./day-grid";

const ANSWERS: DateAnswer[] = ["yes", "maybe", "no"];

const SELECTED_STYLE: Record<DateAnswer, string> = {
  yes: "border-forest bg-forest text-paper shadow-[0_6px_16px_-6px_rgba(47,74,58,0.7)]",
  maybe: "border-[#c9b994] bg-sand text-[#5b4a2c] shadow-[0_6px_16px_-6px_rgba(150,120,60,0.6)]",
  no: "border-ink/40 bg-ink/80 text-paper shadow-[0_6px_16px_-6px_rgba(0,0,0,0.5)]",
};

/** 進み具合のバーの色（答えごと） */
const SEGMENT_STYLE: Record<DateAnswer, string> = {
  yes: "bg-forest",
  maybe: "bg-[#c9b994]",
  no: "bg-ink/50",
};

export type AnswerPeriod = {
  id: string;
  label: string;
  sub?: string;
  startDate: string | null;
  endDate: string | null;
};
export type AnswerCampsite = { id: string; name: string; url: string | null };

type Step = { type: "period"; period: AnswerPeriod } | { type: "campsite" } | { type: "summary" };

/**
 * 自分の回答（日程の ◎△× と行けない日、キャンプ場の 1 票）。
 * 候補を 1 枚ずつカードで答え、最後の確認で「回答を送信」を押してまとめて保存する。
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
  const [celebrate, setCelebrate] = useState<{ title: string; message: string } | null>(null);
  const closeCelebration = useCallback(() => setCelebrate(null), []);

  const steps: Step[] = [
    ...periods.map((period) => ({ type: "period" as const, period })),
    ...(campsites.length > 0 ? [{ type: "campsite" as const }] : []),
    { type: "summary" },
  ];
  const hasSaved = Object.keys(saved.answers).length > 0 || Boolean(saved.campsite);
  // 一度送った人は確認の画面から。まだの人は最初の未回答の候補から
  const [index, setIndex] = useState(() => {
    if (hasSaved && periods.every((p) => initialAnswers[p.id])) return steps.length - 1;
    const first = periods.findIndex((p) => !initialAnswers[p.id]);
    return first >= 0 ? first : 0;
  });
  const [direction, setDirection] = useState<"next" | "prev">("next");
  const step = steps[Math.min(index, steps.length - 1)];

  const go = (to: number) => {
    const next = Math.max(0, Math.min(steps.length - 1, to));
    setDirection(next >= index ? "next" : "prev");
    setIndex(next);
  };

  const snapshot = (a: typeof answers, n: typeof ngDates, c: string | null) =>
    JSON.stringify({
      a: periods.map((p) => a[p.id] ?? null),
      n: periods.map((p) => (a[p.id] === "no" ? [] : [...(n[p.id] ?? [])].sort())),
      c,
    });
  const dirty =
    snapshot(answers, ngDates, campsite) !== snapshot(saved.answers, saved.ngDates, saved.campsite);
  const unanswered = periods.filter((p) => !answers[p.id]).length;

  const choose = (period: AnswerPeriod, a: DateAnswer) => {
    setAnswers({ ...answers, [period.id]: a });
    // 日付を選ぶことがなければ、少し待って次のカードへ
    const hasDays = Boolean(period.startDate);
    if (a === "no" || !hasDays) window.setTimeout(() => go(index + 1), 380);
  };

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
      const first = !hasSaved;
      setSaved({ answers, ngDates, campsite });
      setCelebrate(
        first
          ? {
              title: "受注完了",
              message: "回答を送りました。みんなの答えがそろうのを待ちましょう。",
            }
          : { title: "更新完了", message: "回答を送り直しました。" },
      );
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {/* 進み具合 */}
      <div>
        <div className="mb-1.5 flex items-baseline justify-between text-xs text-muted-foreground">
          <span>
            {step.type === "summary" ? (
              "確認して送信"
            ) : (
              <>
                <span className="font-heading text-base font-bold text-ink">{index + 1}</span> /{" "}
                {steps.length - 1}
              </>
            )}
          </span>
          {unanswered > 0 && <span className="text-ember">日程の未回答 {unanswered}件</span>}
        </div>
        <ol className="flex gap-1">
          {steps.map((s, i) => {
            const a = s.type === "period" ? answers[s.period.id] : undefined;
            const filled =
              s.type === "period" ? Boolean(a) : s.type === "campsite" ? Boolean(campsite) : false;
            return (
              <li key={i} className="flex-1">
                <button
                  type="button"
                  onClick={() => go(i)}
                  aria-label={
                    s.type === "period"
                      ? `${s.period.label}へ`
                      : s.type === "campsite"
                        ? "キャンプ場へ"
                        : "確認へ"
                  }
                  aria-current={i === index ? "step" : undefined}
                  className="flex h-5 w-full items-center"
                >
                  <span
                    className={cn(
                      "h-1.5 w-full rounded-full transition-all duration-300",
                      a
                        ? SEGMENT_STYLE[a]
                        : filled
                          ? "bg-forest"
                          : s.type === "summary"
                            ? "bg-ember/25"
                            : "bg-muted",
                      i === index && "h-2.5 ring-2 ring-ember/50 ring-offset-1 ring-offset-paper",
                    )}
                  />
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      {/* カード（切り替えるたびにスライドして入る） */}
      <div
        key={index}
        className={cn(
          "rounded-2xl border border-[#e2d6bf] bg-[#fffaf0] p-5 shadow-[0_2px_0_#e2d6bf,0_10px_24px_-14px_rgba(60,45,20,0.35)]",
          direction === "next" ? "qg-card-next" : "qg-card-prev",
        )}
      >
        {step.type === "period" && (
          <PeriodCard
            period={step.period}
            number={index + 1}
            current={answers[step.period.id]}
            ng={new Set(ngDates[step.period.id] ?? [])}
            onChoose={(a) => choose(step.period, a)}
            onToggleNg={(date) => toggleNg(step.period.id, date)}
            onToggleGroup={(dates) => toggleGroup(step.period.id, dates)}
            onClearNg={() => setNgDates((prev) => ({ ...prev, [step.period.id]: [] }))}
          />
        )}
        {step.type === "campsite" && (
          <CampsiteCard
            campsites={campsites}
            selected={campsite}
            onSelect={(id) => {
              setCampsite(id);
              if (id) window.setTimeout(() => go(index + 1), 380);
            }}
          />
        )}
        {step.type === "summary" && (
          <Summary
            periods={periods}
            answers={answers}
            ngDates={ngDates}
            campsites={campsites}
            campsite={campsite}
            onJump={go}
            campsiteIndex={periods.length}
          />
        )}
      </div>

      {/* 前へ・次へ・送信 */}
      {step.type === "summary" ? (
        <div className="flex flex-col gap-2">
          <p className={cn("text-xs", dirty ? "text-ember" : "text-muted-foreground")}>
            {dirty
              ? "まだ送信していません。よければ送信してください。"
              : hasSaved
                ? "送信済みです。変えたいときは上の行を押して選び直し、もう一度送信してください。"
                : "答えを選んでから送信してください。"}
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-12 bg-card"
              onClick={() => go(index - 1)}
              aria-label="前へ"
            >
              <ChevronLeft aria-hidden />
            </Button>
            <Button
              type="button"
              size="lg"
              className={cn("h-12 flex-1 text-base", dirty && !pending && "qg-pop")}
              disabled={pending || !dirty}
              onClick={submit}
            >
              {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
              回答を送信
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-12 flex-1 bg-card"
            disabled={index === 0}
            onClick={() => go(index - 1)}
          >
            <ChevronLeft aria-hidden />
            前へ
          </Button>
          <Button type="button" size="lg" className="h-12 flex-1" onClick={() => go(index + 1)}>
            {index === steps.length - 2 ? "確認へ" : "次へ"}
            <ChevronRight aria-hidden />
          </Button>
        </div>
      )}

      {celebrate && (
        <Celebration
          title={celebrate.title}
          message={celebrate.message}
          onClose={closeCelebration}
        />
      )}
    </div>
  );
}

/** 日程の候補 1 枚分 */
function PeriodCard({
  period,
  number,
  current,
  ng,
  onChoose,
  onToggleNg,
  onToggleGroup,
  onClearNg,
}: {
  period: AnswerPeriod;
  number: number;
  current: DateAnswer | undefined;
  ng: Set<string>;
  onChoose: (a: DateAnswer) => void;
  onToggleNg: (date: string) => void;
  onToggleGroup: (dates: string[]) => void;
  onClearNg: () => void;
}) {
  const days = period.startDate ? daysBetween(period.startDate, period.endDate) : [];
  return (
    <div>
      <p className="text-[10px] font-bold tracking-[0.3em] text-ember">候補 {number}</p>
      <h3 className="mt-1 font-heading text-2xl leading-snug font-bold text-ink">{period.label}</h3>
      {period.sub && <p className="mt-0.5 text-sm text-muted-foreground">{period.sub}</p>}

      <p className="mt-4 text-sm text-ink">この時期は行けそう？</p>
      <div
        role="radiogroup"
        aria-label={`${period.label}の回答`}
        className="mt-2 grid grid-cols-3 gap-2"
      >
        {ANSWERS.map((a) => {
          const selected = current === a;
          return (
            <button
              key={`${a}-${selected}`}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={ANSWER_LABEL[a].text}
              onClick={() => onChoose(a)}
              className={cn(
                "flex h-20 flex-col items-center justify-center gap-0.5 rounded-xl border-2 transition-colors",
                selected
                  ? cn(SELECTED_STYLE[a], "qg-pop")
                  : "border-border bg-card text-ink hover:border-forest/40",
              )}
            >
              <span className="text-3xl leading-none">{ANSWER_LABEL[a].symbol}</span>
              <span className="text-xs">{ANSWER_LABEL[a].text}</span>
            </button>
          );
        })}
      </div>

      {(current === "yes" || current === "maybe") && days.length > 0 && (
        <div className="qg-rise mt-5 border-t border-dashed border-[#d9cba9] pt-4">
          <p className="mb-2 text-xs leading-relaxed text-muted-foreground">
            この中で<strong className="font-medium text-ink">行けない日</strong>
            があればタップしてください（なければそのまま次へ）。
          </p>
          <BulkButtons days={days} ng={ng} onToggle={onToggleGroup} onClear={onClearNg} />
          <DayGrid
            days={days}
            label={`${period.label}の行けない日`}
            renderDay={(date) => {
              const off = ng.has(date);
              return (
                <button
                  type="button"
                  aria-pressed={off}
                  aria-label={`${formatDay(date)}${off ? "（行けない）" : ""}`}
                  onClick={() => onToggleNg(date)}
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
    </div>
  );
}

/** キャンプ場の投票（1 つ。選ばなくてもよい） */
function CampsiteCard({
  campsites,
  selected,
  onSelect,
}: {
  campsites: AnswerCampsite[];
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  return (
    <div>
      <p className="flex items-center gap-1 text-[10px] font-bold tracking-[0.3em] text-ember">
        <MapPin className="size-3" aria-hidden />
        キャンプ場
      </p>
      <h3 className="mt-1 font-heading text-2xl leading-snug font-bold text-ink">
        どこに行きたい？
      </h3>
      <p className="mt-0.5 text-sm text-muted-foreground">
        1つ選んでください（選ばなくても大丈夫です）。
      </p>
      <CampsiteChoices campsites={campsites} selected={selected} onSelect={onSelect} />
    </div>
  );
}

/** キャンプ場の候補を選ぶ（招待画面でも使う） */
export function CampsiteChoices({
  campsites,
  selected,
  onSelect,
}: {
  campsites: AnswerCampsite[];
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  return (
    <div role="radiogroup" aria-label="行きたいキャンプ場" className="mt-3 flex flex-col gap-2">
      {campsites.map((c) => {
        const on = selected === c.id;
        return (
          <div
            key={c.id}
            className={cn(
              "flex items-center gap-3 rounded-xl border-2 px-3 py-3 transition-all",
              on
                ? "border-forest bg-forest-soft/70 shadow-[0_6px_16px_-10px_rgba(47,74,58,0.8)]"
                : "border-border bg-card",
            )}
          >
            <button
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onSelect(on ? null : c.id)}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
            >
              <span
                key={String(on)}
                aria-hidden
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-full",
                  on ? "qg-pop bg-forest text-paper" : "bg-muted text-muted-foreground",
                )}
              >
                <MapPin className="size-4" />
              </span>
              <span className="min-w-0 flex-1 text-sm font-medium break-normal text-ink">
                {c.name}
              </span>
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
  );
}

/** 確認：答えの一覧。押すとその候補へ戻る */
function Summary({
  periods,
  answers,
  ngDates,
  campsites,
  campsite,
  onJump,
  campsiteIndex,
}: {
  periods: AnswerPeriod[];
  answers: Record<string, DateAnswer>;
  ngDates: Record<string, string[]>;
  campsites: AnswerCampsite[];
  campsite: string | null;
  onJump: (index: number) => void;
  campsiteIndex: number;
}) {
  const chosen = campsites.find((c) => c.id === campsite);
  return (
    <div>
      <p className="text-[10px] font-bold tracking-[0.3em] text-ember">CHECK</p>
      <h3 className="mt-1 font-heading text-2xl leading-snug font-bold text-ink">あなたの回答</h3>
      <ul className="mt-3 flex flex-col divide-y divide-dashed divide-[#d9cba9]">
        {periods.map((p, i) => {
          const a = answers[p.id];
          const ng = a && a !== "no" ? (ngDates[p.id] ?? []) : [];
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onJump(i)}
                className="flex w-full items-center gap-3 py-2.5 text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-ink">{p.label}</span>
                  {ng.length > 0 && (
                    <span className="block text-xs text-ember">
                      行けない日：{ng.map(formatDay).join("、")}
                    </span>
                  )}
                </span>
                {a ? (
                  <span
                    className={cn(
                      "flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-base",
                      SELECTED_STYLE[a],
                    )}
                  >
                    {ANSWER_LABEL[a].symbol}
                  </span>
                ) : (
                  <span className="text-xs text-ember">未回答</span>
                )}
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
              </button>
            </li>
          );
        })}
        {campsites.length > 0 && (
          <li>
            <button
              type="button"
              onClick={() => onJump(campsiteIndex)}
              className="flex w-full items-center gap-3 py-2.5 text-left"
            >
              <MapPin className="size-4 shrink-0 text-forest" aria-hidden />
              <span className="min-w-0 flex-1 text-sm text-ink">
                {chosen ? chosen.name : <span className="text-muted-foreground">選んでいない</span>}
              </span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
            </button>
          </li>
        )}
      </ul>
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
