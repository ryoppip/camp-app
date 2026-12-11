"use client";

import { useTransition } from "react";
import { Check, Plus } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatRange, MAX_PERIODS, type PeriodDraft } from "@/lib/schedule";
import { addPeriodCandidate } from "@/app/(app)/quests/actions";

type DatedPeriod = PeriodDraft & { start_date: string; end_date: string };

const key = (p: PeriodDraft) => `${p.start_date}_${p.end_date}`;

/** 「1月」「1月前半」「1月後半」のチップ。選んだものが日程の候補になる（最大 4 つ） */
export function PeriodChips({
  options,
  selected,
  onToggle,
  disabled,
}: {
  options: DatedPeriod[];
  selected: PeriodDraft[];
  onToggle: (p: DatedPeriod) => void;
  disabled?: boolean;
}) {
  const selectedKeys = new Set(selected.map(key));
  const full = selected.length >= MAX_PERIODS;

  // 月ごとに 1 行にまとめる
  const rows: DatedPeriod[][] = [];
  for (const o of options) {
    const month = o.start_date.slice(0, 7);
    const row = rows.find((r) => r[0].start_date.slice(0, 7) === month);
    if (row) row.push(o);
    else rows.push([o]);
  }

  return (
    <div className="flex flex-col gap-2">
      {rows.map((row) => (
        <div key={row[0].start_date} className="flex flex-wrap gap-2">
          {row.map((o) => {
            const on = selectedKeys.has(key(o));
            return (
              <button
                key={key(o)}
                type="button"
                aria-pressed={on}
                disabled={disabled || (!on && full)}
                onClick={() => onToggle(o)}
                title={formatRange(o.start_date, o.end_date)}
                className={cn(
                  "inline-flex h-9 items-center gap-1 rounded-full border px-3 text-sm transition-colors disabled:opacity-40",
                  on
                    ? "border-forest bg-forest text-paper"
                    : "border-border bg-card text-ink hover:border-forest hover:text-forest",
                )}
              >
                {on ? (
                  <Check className="size-3.5" aria-hidden />
                ) : (
                  <Plus className="size-3.5" aria-hidden />
                )}
                {o.label}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** 依頼主：貼り出した後に期間の候補を追加する */
export function AddPeriodPicker({
  questId,
  options,
  existing,
}: {
  questId: string;
  options: DatedPeriod[];
  existing: PeriodDraft[];
}) {
  const [pending, startTransition] = useTransition();
  const existingKeys = new Set(existing.map(key));
  const available = options.filter((o) => !existingKeys.has(key(o)));

  if (existing.length >= MAX_PERIODS) {
    return (
      <p className="text-xs text-muted-foreground">
        候補は{MAX_PERIODS}つまでです。追加するには、どれかを削除してください。
      </p>
    );
  }
  return (
    <PeriodChips
      options={available}
      selected={[]}
      disabled={pending}
      onToggle={(p) =>
        startTransition(async () => {
          const r = await addPeriodCandidate(questId, p);
          if (r.ok) toast.success(`「${p.label}」を候補に追加しました`);
          else toast.error(r.error);
        })
      }
    />
  );
}
