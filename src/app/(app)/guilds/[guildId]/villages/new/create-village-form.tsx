"use client";

import { useActionState, useState } from "react";
import { Plus, X } from "lucide-react";
import {
  FormAlert,
  SubmitButton,
  TextAreaField,
  TextField,
} from "@/components/form/form-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatRange, type PeriodDraft } from "@/lib/schedule";
import type { FormState } from "@/lib/validators";
import { createVillage } from "@/app/(app)/villages/actions";

const MAX_PERIODS = 12;

export function CreateVillageForm({
  guildId,
  defaultPeriods,
  namePlaceholder,
}: {
  guildId: string;
  defaultPeriods: PeriodDraft[];
  namePlaceholder: string;
}) {
  const [state, formAction, pending] = useActionState(
    createVillage.bind(null, guildId),
    {} as FormState,
  );
  const [periods, setPeriods] = useState<PeriodDraft[]>(defaultPeriods);
  const [newLabel, setNewLabel] = useState("");

  const addPeriod = () => {
    const label = newLabel.trim();
    if (!label || periods.length >= MAX_PERIODS) return;
    setPeriods([...periods, { label, start_date: null, end_date: null }]);
    setNewLabel("");
  };

  const removePeriod = (index: number) => {
    setPeriods(periods.filter((_, i) => i !== index));
  };

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}

      <TextField
        name="name"
        label="村の名前"
        placeholder={namePlaceholder}
        maxLength={40}
        defaultValue={state.values?.name}
        errors={state.fieldErrors?.name}
        required
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="text-sm font-medium text-ink">日程の候補</legend>
        <p className="-mt-1 text-xs leading-relaxed text-muted-foreground">
          まずは大まかな期間でみんなの都合を聞きます。具体的な日付は、行ける人が多い期間が分かってから決めます。あとから追加・削除もできます。
        </p>

        {periods.length > 0 ? (
          <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
            {periods.map((p, i) => (
              <li key={`${p.label}-${i}`} className="flex items-center gap-3 py-2 pr-2 pl-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{p.label}</p>
                  {p.start_date && (
                    <p className="text-xs text-muted-foreground">
                      {formatRange(p.start_date, p.end_date)}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`${p.label}を候補から外す`}
                  onClick={() => removePeriod(i)}
                >
                  <X aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-border px-4 py-4 text-center text-sm text-muted-foreground">
            候補がありません。下から追加してください。
          </p>
        )}

        {periods.length < MAX_PERIODS && (
          <div className="flex gap-2">
            <Input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  addPeriod();
                }
              }}
              placeholder="例：GW、3連休、2月のどこか"
              maxLength={40}
              aria-label="追加する候補の名前"
              className="h-11 flex-1 bg-card px-3 text-base placeholder:text-muted-foreground/55"
            />
            <Button
              type="button"
              variant="outline"
              className="h-11 bg-card"
              onClick={addPeriod}
              disabled={!newLabel.trim()}
            >
              <Plus aria-hidden />
              追加
            </Button>
          </div>
        )}
        {state.fieldErrors?.periods?.[0] && (
          <p className="text-xs text-destructive">{state.fieldErrors.periods[0]}</p>
        )}
        <input type="hidden" name="periods" value={JSON.stringify(periods)} />
      </fieldset>

      <TextAreaField
        name="description"
        label="メモ"
        optional
        placeholder="例：今回は川の近くのキャンプ場がいいね"
        maxLength={500}
        defaultValue={state.values?.description}
        errors={state.fieldErrors?.description}
      />

      <SubmitButton pending={pending} className="mt-2">
        村を作る
      </SubmitButton>
    </form>
  );
}
