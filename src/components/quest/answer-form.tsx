"use client";

import { useCallback, useState, useTransition } from "react";
import { Check, ExternalLink, Camera, Loader2, MapPin, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { instagramTagUrl, isNapCampUrl, napSearchUrl } from "@/lib/campsite-link";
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

/**
 * 自分の回答（日程の ◎△× と行けない日、キャンプ場の 1 票）。
 * 候補を一覧で並べ、選んだだけでは保存せず、「回答を送信」でまとめて保存する。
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

  const hasSaved = Object.keys(saved.answers).length > 0 || Boolean(saved.campsite);
  const snapshot = (a: typeof answers, n: typeof ngDates, c: string | null) =>
    JSON.stringify({
      a: periods.map((p) => a[p.id] ?? null),
      n: periods.map((p) => (a[p.id] === "no" ? [] : [...(n[p.id] ?? [])].sort())),
      c,
    });
  const dirty =
    snapshot(answers, ngDates, campsite) !== snapshot(saved.answers, saved.ngDates, saved.campsite);
  const answered = periods.filter((p) => answers[p.id]).length;
  const unanswered = periods.length - answered;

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
      {periods.length > 1 && (
        <div>
          <div className="mb-1.5 flex items-baseline justify-between text-xs text-muted-foreground">
            <span>
              回答 <span className="font-heading text-base font-bold text-ink">{answered}</span> /{" "}
              {periods.length}
            </span>
            {unanswered > 0 && <span className="text-ember">未回答 {unanswered}件</span>}
          </div>
          <div className="flex gap-1" aria-hidden>
            {periods.map((p) => {
              const a = answers[p.id];
              return (
                <span
                  key={p.id}
                  className={cn(
                    "h-1.5 flex-1 rounded-full transition-colors duration-300",
                    a ? SEGMENT_STYLE[a] : "bg-muted",
                  )}
                />
              );
            })}
          </div>
        </div>
      )}

      {periods.map((p, i) => (
        <div
          key={p.id}
          className="qg-rise rounded-2xl border border-[#e2d6bf] bg-[#fffaf0] p-4 shadow-[0_2px_0_#e2d6bf,0_10px_24px_-16px_rgba(60,45,20,0.35)]"
          style={{ animationDelay: `${i * 0.06}s` }}
        >
          <PeriodCard
            period={p}
            number={i + 1}
            current={answers[p.id]}
            ng={new Set(ngDates[p.id] ?? [])}
            onChoose={(a) => setAnswers({ ...answers, [p.id]: a })}
            onToggleNg={(date) => toggleNg(p.id, date)}
            onToggleGroup={(dates) => toggleGroup(p.id, dates)}
            onClearNg={() => setNgDates((prev) => ({ ...prev, [p.id]: [] }))}
          />
        </div>
      ))}

      {campsites.length > 0 && (
        <div
          className="qg-rise rounded-2xl border border-[#e2d6bf] bg-[#fffaf0] p-4 shadow-[0_2px_0_#e2d6bf,0_10px_24px_-16px_rgba(60,45,20,0.35)]"
          style={{ animationDelay: `${periods.length * 0.06}s` }}
        >
          <CampsiteCard campsites={campsites} selected={campsite} onSelect={setCampsite} />
        </div>
      )}

      <div className="flex flex-col gap-2">
        <p className={cn("text-xs", dirty ? "text-ember" : "text-muted-foreground")}>
          {dirty
            ? `まだ送信していない変更があります。${unanswered > 0 ? `（日程の未回答 ${unanswered}件）` : ""}`
            : hasSaved
              ? "送信済みです。変えたいときは選び直して、もう一度送信してください。"
              : "選び終わったら送信してください。"}
        </p>
        <Button
          type="button"
          size="lg"
          className={cn("h-12 text-base", dirty && !pending && "qg-pop")}
          disabled={pending || !dirty}
          onClick={submit}
        >
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
          回答を送信
        </Button>
      </div>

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
                "flex h-16 flex-col items-center justify-center gap-0.5 rounded-xl border-2 transition-colors",
                selected
                  ? cn(SELECTED_STYLE[a], "qg-pop")
                  : "border-border bg-card text-ink hover:border-forest/40",
              )}
            >
              <span className="text-2xl leading-none">{ANSWER_LABEL[a].symbol}</span>
              <span className="text-xs">{ANSWER_LABEL[a].text}</span>
            </button>
          );
        })}
      </div>

      {(current === "yes" || current === "maybe") && days.length > 0 && (
        <div className="qg-rise mt-5 border-t border-dashed border-[#d9cba9] pt-4">
          <p className="mb-2 text-xs leading-relaxed text-muted-foreground">
            この中で<strong className="font-medium text-ink">行けない日</strong>
            があればタップしてください（もう一度タップで取り消し）。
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
              "overflow-hidden rounded-xl border-2 transition-all",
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
              className="flex w-full min-w-0 items-center gap-3 px-3 py-3 text-left"
            >
              <span
                key={String(on)}
                aria-hidden
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-full",
                  on ? "qg-pop bg-forest text-paper" : "bg-muted text-muted-foreground",
                )}
              >
                {on ? <Check className="size-4" /> : <MapPin className="size-4" />}
              </span>
              <span className="min-w-0 flex-1 text-sm font-medium break-normal text-ink">
                {c.name}
              </span>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 text-[11px]",
                  on ? "bg-forest text-paper" : "text-muted-foreground",
                )}
              >
                {on ? "選択中" : "選ぶ"}
              </span>
            </button>
            {/* 詳細はなっぷ（またはキャンプ場のサイト）で見る。URL がなければ名前でなっぷを検索する。インスタでは名前のハッシュタグを開く */}
            <div className="flex border-t border-dashed border-border/80 bg-paper/50 text-xs font-medium text-forest">
              <a
                href={c.url ?? napSearchUrl(c.name)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-w-0 flex-1 items-center justify-between gap-2 px-3 py-2 hover:bg-forest-soft/50"
              >
                <span>
                  {c.url
                    ? isNapCampUrl(c.url)
                      ? "なっぷで詳細・写真・空きを見る"
                      : "キャンプ場のサイトで詳細を見る"
                    : "なっぷで探して詳細を見る"}
                </span>
                <ExternalLink className="size-3.5 shrink-0" aria-hidden />
              </a>
              <a
                href={instagramTagUrl(c.name)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${c.name}をインスタで見る`}
                className="flex shrink-0 items-center gap-1 border-l border-dashed border-border/80 px-3 py-2 hover:bg-forest-soft/50"
              >
                <Camera className="size-3.5" aria-hidden />
                インスタ
              </a>
            </div>
          </div>
        );
      })}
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
