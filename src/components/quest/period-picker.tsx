"use client";

import { useState, useTransition } from "react";
import { ChevronDown, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  datesFromLabel,
  formatRange,
  MAX_PERIODS,
  PRESET_PERIODS,
  toYmdString,
  type PeriodDraft,
  type YMD,
} from "@/lib/schedule";
import { cn } from "@/lib/utils";
import { addPeriodCandidate } from "@/app/(app)/quests/actions";

const inputClass = "h-11 bg-card px-3 text-base placeholder:text-muted-foreground/55";

/**
 * 日程の候補を 1 つ入力する欄。「2月後半」のように書けば日付は自動で付く。
 * それ以外（GW など）は、日付を任意で指定できる（指定すると「行けない日」を選べる）。
 */
export function PeriodInput({
  today,
  onAdd,
  disabled,
}: {
  today: YMD;
  onAdd: (p: PeriodDraft) => boolean | Promise<boolean>;
  disabled?: boolean;
}) {
  const [label, setLabel] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [showDates, setShowDates] = useState(false);
  const auto = datesFromLabel(label, today);

  const add = async () => {
    const value = label.trim();
    if (!value) return;
    const dates = auto ?? (start ? { start_date: start, end_date: end || start } : null);
    const ok = await onAdd({
      label: value,
      start_date: dates?.start_date ?? null,
      end_date: dates?.end_date ?? null,
    });
    if (ok) {
      setLabel("");
      setStart("");
      setEnd("");
      setShowDates(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void add();
            }
          }}
          placeholder="例：2月後半、GW、3月の3連休"
          maxLength={40}
          aria-label="追加する日程の候補"
          className={`flex-1 ${inputClass}`}
        />
        <Button
          type="button"
          variant="outline"
          className="h-11 bg-card"
          onClick={() => void add()}
          disabled={disabled || !label.trim()}
        >
          <Plus aria-hidden />
          追加
        </Button>
      </div>
      {auto ? (
        <p className="text-xs text-forest">
          {formatRange(auto.start_date, auto.end_date)} として追加します
        </p>
      ) : (
        label.trim() &&
        (showDates ? (
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="period-start" className="text-xs text-muted-foreground">
                初日（任意）
              </Label>
              <Input
                id="period-start"
                type="date"
                value={start}
                onChange={(e) => {
                  setStart(e.target.value);
                  if (!end || e.target.value > end) setEnd(e.target.value);
                }}
                className={inputClass}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="period-end" className="text-xs text-muted-foreground">
                最終日（任意）
              </Label>
              <Input
                id="period-end"
                type="date"
                value={end}
                min={start || undefined}
                onChange={(e) => setEnd(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowDates(true)}
            className="self-start text-xs text-forest underline underline-offset-4"
          >
            日付も指定する（任意。指定すると行けない日を選んでもらえます）
          </button>
        ))
      )}
    </div>
  );
}

/** 依頼主：貼り出した後に日程の候補を追加する */
export function AddPeriodForm({
  questId,
  today,
  count,
}: {
  questId: string;
  today: YMD;
  count: number;
}) {
  const [pending, startTransition] = useTransition();
  if (count >= MAX_PERIODS) {
    return (
      <p className="text-xs text-muted-foreground">
        候補は{MAX_PERIODS}つまでです。追加するには、どれかを削除してください。
      </p>
    );
  }
  return (
    <PeriodInput
      today={today}
      disabled={pending}
      onAdd={(p) =>
        new Promise((resolve) =>
          startTransition(async () => {
            const r = await addPeriodCandidate(questId, p);
            if (r.ok) toast.success(`「${p.label}」を候補に追加しました`);
            else toast.error(r.error);
            resolve(r.ok);
          }),
        )
      }
    />
  );
}

/** 月ごとの選択肢（今月から 12 か月）。label は datesFromLabel で日付になる形 */
type MonthOption = { label: string; part: string; start: string; end: string };
type MonthRow = { y: number; m: number; options: MonthOption[] };

function monthRows(today: YMD): MonthRow[] {
  const todayStr = toYmdString(today);
  return Array.from({ length: 12 }, (_, i) => {
    const m = ((today.m - 1 + i) % 12) + 1;
    const options = (
      [
        [`${m}月`, "まるごと"],
        [`${m}月前半`, "前半"],
        [`${m}月後半`, "後半"],
      ] as const
    ).flatMap(([label, part]) => {
      const dates = datesFromLabel(label, today);
      if (!dates) return [];
      return [{ label, part, start: dates.start_date, end: dates.end_date }];
    });
    const y = Number(options[0].start.slice(0, 4));
    // 終わってしまった期間（今月の前半など）は選べない
    return { y, m, options: options.filter((o) => o.end >= todayStr) };
  });
}

type FreeSlot = { label: string; start: string; end: string; showDates: boolean };

const EMPTY_FREE: FreeSlot = { label: "", start: "", end: "", showDates: false };

function freeToPeriod(s: FreeSlot, today: YMD): PeriodDraft | null {
  const label = s.label.trim();
  if (!label) return null;
  const auto = datesFromLabel(label, today);
  const dates = auto ?? (s.start ? { start_date: s.start, end_date: s.end || s.start } : null);
  return { label, start_date: dates?.start_date ?? null, end_date: dates?.end_date ?? null };
}

/**
 * 日程の候補：4 つの枠。枠を押すと月のボタンが出て、月 →「まるごと・前半・後半」と選ぶ。
 * 5 つ目は任意で、自由に書ける（GW など）。
 */
export function PeriodSlots({
  today,
  onChange,
}: {
  today: YMD;
  onChange: (periods: PeriodDraft[]) => void;
}) {
  const rows = monthRows(today);
  const [slots, setSlots] = useState<(MonthOption | null)[]>(() =>
    Array.from({ length: PRESET_PERIODS }, () => null),
  );
  const [free, setFree] = useState<FreeSlot | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [month, setMonth] = useState<MonthRow | null>(null);

  const emit = (nextSlots: (MonthOption | null)[], nextFree: FreeSlot | null) => {
    const periods: PeriodDraft[] = nextSlots
      .filter((o): o is MonthOption => o !== null)
      .map((o) => ({ label: o.label, start_date: o.start, end_date: o.end }));
    const extra = nextFree ? freeToPeriod(nextFree, today) : null;
    onChange(extra ? [...periods, extra] : periods);
  };

  const setSlot = (i: number, o: MonthOption | null) => {
    const next = slots.map((s, j) => (j === i ? o : s));
    setSlots(next);
    emit(next, free);
  };

  const open = (i: number) => {
    if (editing === i) {
      setEditing(null);
      return;
    }
    setEditing(i);
    const current = slots[i];
    setMonth(current ? (rows.find((r) => r.options.includes(current)) ?? null) : null);
  };

  const choose = (i: number, o: MonthOption) => {
    setSlot(i, o);
    setEditing(null);
    setMonth(null);
  };

  const updateFree = (next: FreeSlot | null) => {
    setFree(next);
    emit(slots, next);
  };

  const usedElsewhere = (i: number, o: MonthOption) =>
    slots.some((s, j) => j !== i && s?.label === o.label);

  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
        {slots.map((o, i) => (
          <li key={i}>
            <div className="flex min-h-12 items-center gap-1 pr-1.5">
              <button
                type="button"
                onClick={() => open(i)}
                aria-expanded={editing === i}
                className="flex min-h-12 min-w-0 flex-1 items-center gap-3 py-1.5 pl-4 text-left"
              >
                <span className="w-11 shrink-0 text-xs text-muted-foreground">候補{i + 1}</span>
                {o ? (
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-ink">{o.label}</span>
                    <span className="block text-xs text-forest">{formatRange(o.start, o.end)}</span>
                  </span>
                ) : (
                  <span className="flex-1 text-sm text-muted-foreground/60">
                    {editing === i ? "月を選んでください" : "押して選ぶ"}
                  </span>
                )}
                <ChevronDown
                  className={cn(
                    "size-4 shrink-0 text-muted-foreground transition-transform",
                    editing === i && "rotate-180",
                  )}
                  aria-hidden
                />
              </button>
              {o && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`${o.label}を候補から外す`}
                  onClick={() => {
                    setSlot(i, null);
                    if (editing === i) setEditing(null);
                  }}
                >
                  <X aria-hidden />
                </Button>
              )}
            </div>

            {editing === i && (
              <div className="flex flex-col gap-2 border-t border-border bg-paper/60 p-3">
                <div className="grid grid-cols-4 gap-1.5">
                  {rows.map((row, k) => (
                    <button
                      key={`${row.y}-${row.m}`}
                      type="button"
                      aria-pressed={month === row}
                      onClick={() => setMonth(row)}
                      className={cn(
                        "flex h-11 flex-col items-center justify-center rounded-lg border text-sm leading-tight transition-colors",
                        month?.y === row.y && month?.m === row.m
                          ? "border-forest bg-forest font-medium text-white"
                          : "border-border bg-card text-ink hover:bg-forest-soft",
                      )}
                    >
                      {row.m}月
                      {(k === 0 || row.m === 1) && (
                        <span className="text-[10px] opacity-70">{row.y}</span>
                      )}
                    </button>
                  ))}
                </div>
                {month && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {(["まるごと", "前半", "後半"] as const).map((part) => {
                      const opt = month.options.find((x) => x.part === part);
                      if (!opt) return <span key={part} aria-hidden />;
                      const used = usedElsewhere(i, opt);
                      const selected = o?.label === opt.label;
                      return (
                        <button
                          key={part}
                          type="button"
                          disabled={used}
                          onClick={() => choose(i, opt)}
                          className={cn(
                            "flex h-12 flex-col items-center justify-center rounded-lg border text-sm leading-tight transition-colors",
                            selected
                              ? "border-forest bg-forest font-medium text-white"
                              : "border-forest/40 bg-card text-ink hover:bg-forest-soft",
                            used && "opacity-40",
                          )}
                        >
                          {month.m}月{part === "まるごと" ? "" : part}
                          <span className="text-[10px] opacity-70">
                            {used ? "選択済み" : formatRange(opt.start, opt.end)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ol>

      {/* 5 つ目：自由に書く（任意） */}
      {free ? (
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="flex items-center gap-2">
            <Label htmlFor="period-free" className="w-11 shrink-0 text-xs text-muted-foreground">
              候補{PRESET_PERIODS + 1}
            </Label>
            <Input
              id="period-free"
              value={free.label}
              onChange={(e) => updateFree({ ...free, label: e.target.value })}
              placeholder="例：GW、3月の3連休"
              maxLength={40}
              className={`flex-1 ${inputClass}`}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="5つ目の候補をやめる"
              onClick={() => updateFree(null)}
            >
              <X aria-hidden />
            </Button>
          </div>
          {free.label.trim() && (
            <FreeDates
              slot={free}
              today={today}
              onChange={(patch) => updateFree({ ...free, ...patch })}
            />
          )}
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="h-11 self-start bg-card"
          onClick={() => updateFree({ ...EMPTY_FREE })}
        >
          <Plus aria-hidden />
          5つ目の候補を自由に書く（任意）
        </Button>
      )}
    </div>
  );
}

function FreeDates({
  slot,
  today,
  onChange,
}: {
  slot: FreeSlot;
  today: YMD;
  onChange: (patch: Partial<FreeSlot>) => void;
}) {
  const auto = datesFromLabel(slot.label, today);
  return (
    <div className="mt-2 pl-13">
      {auto ? (
        <p className="text-xs text-forest">{formatRange(auto.start_date, auto.end_date)}</p>
      ) : slot.showDates ? (
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor="period-free-start" className="text-xs text-muted-foreground">
              初日
            </Label>
            <Input
              id="period-free-start"
              type="date"
              value={slot.start}
              onChange={(e) =>
                onChange({
                  start: e.target.value,
                  end: !slot.end || e.target.value > slot.end ? e.target.value : slot.end,
                })
              }
              className={inputClass}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="period-free-end" className="text-xs text-muted-foreground">
              最終日
            </Label>
            <Input
              id="period-free-end"
              type="date"
              value={slot.end}
              min={slot.start || undefined}
              onChange={(e) => onChange({ end: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => onChange({ showDates: true })}
          className="text-left text-xs text-forest underline underline-offset-4"
        >
          日付も指定する（任意。指定すると行けない日を選んでもらえます）
        </button>
      )}
    </div>
  );
}
