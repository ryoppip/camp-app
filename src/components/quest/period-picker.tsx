"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  datesFromLabel,
  formatRange,
  MAX_PERIODS,
  type PeriodDraft,
  type YMD,
} from "@/lib/schedule";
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

type Slot = { label: string; start: string; end: string; showDates: boolean };

const EMPTY_SLOT: Slot = { label: "", start: "", end: "", showDates: false };

/** 枠の入力から候補を作る（空欄の枠は除く） */
export function slotsToPeriods(slots: Slot[], today: YMD): PeriodDraft[] {
  return slots
    .filter((s) => s.label.trim())
    .map((s) => {
      const auto = datesFromLabel(s.label, today);
      const dates = auto ?? (s.start ? { start_date: s.start, end_date: s.end || s.start } : null);
      return {
        label: s.label.trim(),
        start_date: dates?.start_date ?? null,
        end_date: dates?.end_date ?? null,
      };
    });
}

/** 日程の候補の 4 つの枠。それぞれ自由に書く（空欄の枠は使わない） */
export function PeriodSlots({
  today,
  onChange,
}: {
  today: YMD;
  onChange: (periods: PeriodDraft[]) => void;
}) {
  const [slots, setSlots] = useState<Slot[]>(() =>
    Array.from({ length: MAX_PERIODS }, () => ({ ...EMPTY_SLOT })),
  );

  const update = (i: number, patch: Partial<Slot>) => {
    const next = slots.map((s, j) => (j === i ? { ...s, ...patch } : s));
    setSlots(next);
    onChange(slotsToPeriods(next, today));
  };

  return (
    <ol className="flex flex-col gap-3">
      {slots.map((s, i) => {
        const auto = datesFromLabel(s.label, today);
        const id = `period-slot-${i + 1}`;
        return (
          <li key={i} className="rounded-xl border border-border bg-card p-3">
            <div className="flex items-center gap-3">
              <Label htmlFor={id} className="w-12 shrink-0 text-xs text-muted-foreground">
                候補{i + 1}
              </Label>
              <Input
                id={id}
                value={s.label}
                onChange={(e) => update(i, { label: e.target.value })}
                placeholder={["例：1月後半", "例：2月", "例：GW", "例：3月の3連休"][i]}
                maxLength={40}
                className={`flex-1 ${inputClass}`}
              />
            </div>
            {s.label.trim() && (
              <div className="mt-2 pl-15">
                {auto ? (
                  <p className="text-xs text-forest">
                    {formatRange(auto.start_date, auto.end_date)}
                  </p>
                ) : s.showDates ? (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex flex-col gap-1">
                      <Label htmlFor={`${id}-start`} className="text-xs text-muted-foreground">
                        初日
                      </Label>
                      <Input
                        id={`${id}-start`}
                        type="date"
                        value={s.start}
                        onChange={(e) =>
                          update(i, {
                            start: e.target.value,
                            end: !s.end || e.target.value > s.end ? e.target.value : s.end,
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor={`${id}-end`} className="text-xs text-muted-foreground">
                        最終日
                      </Label>
                      <Input
                        id={`${id}-end`}
                        type="date"
                        value={s.end}
                        min={s.start || undefined}
                        onChange={(e) => update(i, { end: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => update(i, { showDates: true })}
                    className="text-xs text-forest underline underline-offset-4"
                  >
                    日付も指定する（任意。指定すると行けない日を選んでもらえます）
                  </button>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
