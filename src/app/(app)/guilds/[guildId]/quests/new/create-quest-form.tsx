"use client";

import { useActionState, useState } from "react";
import { CalendarCheck, CalendarSearch, Plus, X } from "lucide-react";
import {
  FormAlert,
  SubmitButton,
  TextAreaField,
  TextField,
} from "@/components/form/form-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { ScheduleMode } from "@/lib/quest";
import { formatRange, type PeriodDraft } from "@/lib/schedule";
import type { FormState } from "@/lib/validators";
import { createQuest } from "@/app/(app)/quests/actions";

const MAX_PERIODS = 12;
const CAPACITY_OPTIONS = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20];
const inputClass = "h-11 bg-card px-3 text-base placeholder:text-muted-foreground/55";

const MODES: { value: ScheduleMode; title: string; body: string; icon: typeof CalendarCheck }[] = [
  {
    value: "poll",
    title: "参加者で日程調整",
    body: "受注した人で、大まかな期間 → 具体的な日付の順に決めます",
    icon: CalendarSearch,
  },
  {
    value: "fixed",
    title: "日程を決めて募集",
    body: "日程はもう決まっていて、行ける人を募ります",
    icon: CalendarCheck,
  },
];

export function CreateQuestForm({
  guildId,
  defaultPeriods,
  titlePlaceholder,
}: {
  guildId: string;
  defaultPeriods: PeriodDraft[];
  titlePlaceholder: string;
}) {
  const [state, formAction, pending] = useActionState(
    createQuest.bind(null, guildId),
    {} as FormState,
  );
  const [mode, setMode] = useState<ScheduleMode>(
    (state.values?.scheduleMode as ScheduleMode | undefined) ?? "poll",
  );
  const [periods, setPeriods] = useState<PeriodDraft[]>(defaultPeriods);
  const [newLabel, setNewLabel] = useState("");
  const [startDate, setStartDate] = useState(state.values?.startDate ?? "");
  const [endDate, setEndDate] = useState(state.values?.endDate ?? "");

  const addPeriod = () => {
    const label = newLabel.trim();
    if (!label || periods.length >= MAX_PERIODS) return;
    setPeriods([...periods, { label, start_date: null, end_date: null }]);
    setNewLabel("");
  };

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}

      <TextField
        name="title"
        label="クエスト名"
        placeholder={titlePlaceholder}
        maxLength={40}
        defaultValue={state.values?.title}
        errors={state.fieldErrors?.title}
        required
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-medium text-ink">日程の決め方</legend>
        <div role="radiogroup" aria-label="日程の決め方" className="grid gap-2">
          {MODES.map(({ value, title, body, icon: Icon }) => {
            const selected = mode === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setMode(value)}
                className={cn(
                  "flex items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
                  selected
                    ? "border-forest bg-forest-soft/60 ring-1 ring-forest/30"
                    : "border-border bg-card hover:bg-forest-soft/30",
                )}
              >
                <Icon
                  className={cn("mt-0.5 size-5 shrink-0", selected ? "text-forest" : "text-muted-foreground")}
                  aria-hidden
                />
                <span>
                  <span className="block text-sm font-medium text-ink">{title}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                    {body}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <input type="hidden" name="scheduleMode" value={mode} />
      </fieldset>

      {mode === "fixed" ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium text-ink">日程</legend>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="field-startDate" className="text-xs text-muted-foreground">
                初日
              </Label>
              <Input
                id="field-startDate"
                name="startDate"
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (!endDate || e.target.value > endDate) setEndDate(e.target.value);
                }}
                aria-invalid={Boolean(state.fieldErrors?.startDate) || undefined}
                className={inputClass}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="field-endDate" className="text-xs text-muted-foreground">
                最終日
              </Label>
              <Input
                id="field-endDate"
                name="endDate"
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
                aria-invalid={Boolean(state.fieldErrors?.endDate) || undefined}
                className={inputClass}
              />
            </div>
          </div>
          {(state.fieldErrors?.startDate?.[0] || state.fieldErrors?.endDate?.[0]) && (
            <p className="text-xs text-destructive">
              {state.fieldErrors?.startDate?.[0] ?? state.fieldErrors?.endDate?.[0]}
            </p>
          )}
        </fieldset>
      ) : (
        <fieldset className="flex flex-col gap-3">
          <legend className="text-sm font-medium text-ink">日程の候補</legend>
          <p className="-mt-1 text-xs leading-relaxed text-muted-foreground">
            受注した人に、まず大まかな期間で都合を聞きます。あとから追加・削除もできます。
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
                    onClick={() => setPeriods(periods.filter((_, j) => j !== i))}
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
                className={`flex-1 ${inputClass}`}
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
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="field-capacity" className="text-ink">
          定員
          <span className="text-xs font-normal text-muted-foreground">（あなたを含む）</span>
        </Label>
        <select
          id="field-capacity"
          name="capacity"
          defaultValue={state.values?.capacity ?? ""}
          className="h-11 rounded-lg border border-input bg-card px-3 text-base text-ink outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <option value="">制限なし</option>
          {CAPACITY_OPTIONS.map((n) => (
            <option key={n} value={n}>
              {n}人まで
            </option>
          ))}
        </select>
        {state.fieldErrors?.capacity?.[0] && (
          <p className="text-xs text-destructive">{state.fieldErrors.capacity[0]}</p>
        )}
      </div>

      <TextAreaField
        name="description"
        label="依頼内容"
        optional
        placeholder="例：冬の焚き火と鍋。温泉が近いキャンプ場がいいな"
        maxLength={500}
        defaultValue={state.values?.description}
        errors={state.fieldErrors?.description}
      />

      <SubmitButton pending={pending} className="mt-2">
        掲示板に貼り出す
      </SubmitButton>
    </form>
  );
}
