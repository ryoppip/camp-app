"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PeriodDraft } from "@/lib/schedule";
import { addDateCandidate, addPeriodCandidate } from "@/app/(app)/villages/actions";

const inputClass = "h-11 bg-card px-3 text-base placeholder:text-muted-foreground/55";

/** STEP 1: 期間の候補を名前で追加する */
export function AddPeriodForm({ villageId }: { villageId: string }) {
  const [label, setLabel] = useState("");
  const [pending, startTransition] = useTransition();

  const submit = () => {
    const value = label.trim();
    if (!value) return;
    startTransition(async () => {
      const result = await addPeriodCandidate(villageId, value);
      if (result.ok) setLabel("");
      else toast.error(result.error);
    });
  };

  return (
    <div className="flex gap-2">
      <Input
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder="例：GW、3月の3連休"
        maxLength={40}
        aria-label="追加する期間の候補"
        className={`flex-1 ${inputClass}`}
      />
      <Button
        type="button"
        variant="outline"
        className="h-11 bg-card"
        disabled={pending || !label.trim()}
        onClick={submit}
      >
        <Plus aria-hidden />
        追加
      </Button>
    </div>
  );
}

/** STEP 2: 具体的な日付の候補を追加する（週末の提案 + 日付を選んで追加） */
export function AddDateForm({
  villageId,
  parentId,
  suggestions,
  min,
  max,
}: {
  villageId: string;
  parentId: string | null;
  /** まだ候補にしていない週末 */
  suggestions: PeriodDraft[];
  min?: string;
  max?: string;
}) {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [pending, startTransition] = useTransition();

  const add = (startDate: string, endDate: string | null, after?: () => void) => {
    startTransition(async () => {
      const result = await addDateCandidate(villageId, parentId, startDate, endDate);
      if (result.ok) after?.();
      else toast.error(result.error);
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {suggestions.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-muted-foreground">この期間の週末（1泊2日）をタップで追加</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button
                key={s.start_date}
                type="button"
                disabled={pending}
                onClick={() => s.start_date && add(s.start_date, s.end_date)}
                className="inline-flex h-9 items-center gap-1 rounded-full border border-border bg-card px-3 text-sm text-ink transition-colors hover:border-forest hover:text-forest disabled:opacity-50"
              >
                <Plus className="size-3.5" aria-hidden />
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <p className="text-xs text-muted-foreground">日付を選んで追加</p>
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="candidate-start" className="text-xs text-muted-foreground">
              初日
            </Label>
            <Input
              id="candidate-start"
              type="date"
              value={start}
              min={min}
              max={max}
              onChange={(e) => {
                setStart(e.target.value);
                if (!end || e.target.value > end) setEnd(e.target.value);
              }}
              className={inputClass}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="candidate-end" className="text-xs text-muted-foreground">
              最終日
            </Label>
            <Input
              id="candidate-end"
              type="date"
              value={end}
              min={start || min}
              onChange={(e) => setEnd(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-11 bg-card"
          disabled={pending || !start}
          onClick={() =>
            add(start, end || null, () => {
              setStart("");
              setEnd("");
            })
          }
        >
          <Plus aria-hidden />
          この日程を候補に追加
        </Button>
      </div>
    </div>
  );
}
