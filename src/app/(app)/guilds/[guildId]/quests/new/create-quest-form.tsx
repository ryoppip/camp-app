"use client";

import { useActionState, useState } from "react";
import { CalendarCheck, CalendarSearch, Sun, Tent } from "lucide-react";
import { DeadlineChoices } from "@/components/quest/answer-deadline";
import { AddedCampsites, CampsiteCard, CampsiteInputs } from "@/components/quest/campsite-forms";
import { PeriodSlots } from "@/components/quest/period-picker";
import { FormAlert, SubmitButton, TextAreaField, TextField } from "@/components/form/form-parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { STAY_LABEL, type ScheduleMode, type StayType } from "@/lib/quest";
import { PRESET_PERIODS, toYmdString, type PeriodDraft, type YMD } from "@/lib/schedule";
import type { FormState } from "@/lib/validators";
import { createQuest } from "@/app/(app)/quests/actions";

const MAX_CAMPSITES = 5;
const CAPACITY_OPTIONS = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20];
const inputClass = "h-11 bg-card px-3 text-base placeholder:text-muted-foreground/55";

const MODES: { value: ScheduleMode; title: string; body: string; icon: typeof CalendarCheck }[] = [
  {
    value: "poll",
    title: "参加者で日程調整",
    body: "「1月後半」などの候補ごとに、受注した人が都合と行けない日を答えます",
    icon: CalendarSearch,
  },
  {
    value: "fixed",
    title: "日程を決めて募集",
    body: "日程はもう決まっていて、行ける人を募ります",
    icon: CalendarCheck,
  },
];

const STAYS: { value: StayType; body: string; icon: typeof Tent }[] = [
  { value: "overnight", body: "テントやコテージに泊まる", icon: Tent },
  { value: "day", body: "日帰りで、BBQ や焚き火を楽しむ", icon: Sun },
];

export function CreateQuestForm({
  guildId,
  today,
  titlePlaceholder,
}: {
  guildId: string;
  today: YMD;
  titlePlaceholder: string;
}) {
  const [state, formAction, pending] = useActionState(
    createQuest.bind(null, guildId),
    {} as FormState,
  );
  const [mode, setMode] = useState<ScheduleMode>(
    (state.values?.scheduleMode as ScheduleMode | undefined) ?? "poll",
  );
  const [stay, setStay] = useState<StayType>(
    (state.values?.stayType as StayType | undefined) ?? "overnight",
  );
  const dayTrip = stay === "day";
  const [periods, setPeriods] = useState<PeriodDraft[]>([]);
  const [campsites, setCampsites] = useState<{ name: string; url: string }[]>([]);
  const [startDate, setStartDate] = useState(state.values?.startDate ?? "");
  const [endDate, setEndDate] = useState(state.values?.endDate ?? "");
  const [deadline, setDeadline] = useState(state.values?.answerDeadline ?? "");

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
        <legend className="mb-2 text-sm font-medium text-ink">泊まり・日帰り</legend>
        <div role="radiogroup" aria-label="泊まり・日帰り" className="grid grid-cols-2 gap-2">
          {STAYS.map(({ value, body, icon: Icon }) => {
            const selected = stay === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setStay(value)}
                className={cn(
                  "flex flex-col items-start gap-1.5 rounded-xl border px-3 py-3 text-left transition-colors",
                  selected
                    ? "border-forest bg-forest-soft/60 ring-1 ring-forest/30"
                    : "border-border bg-card hover:bg-forest-soft/30",
                )}
              >
                <Icon
                  className={cn("size-5", selected ? "text-forest" : "text-muted-foreground")}
                  aria-hidden
                />
                <span className="text-sm font-medium text-ink">{STAY_LABEL[value]}</span>
                <span className="text-xs leading-relaxed text-muted-foreground">{body}</span>
              </button>
            );
          })}
        </div>
        <input type="hidden" name="stayType" value={stay} />
      </fieldset>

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
                  className={cn(
                    "mt-0.5 size-5 shrink-0",
                    selected ? "text-forest" : "text-muted-foreground",
                  )}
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
          <div className={cn("grid gap-2", dayTrip ? "grid-cols-1" : "grid-cols-2")}>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="field-startDate" className="text-xs text-muted-foreground">
                {dayTrip ? "日にち" : "初日"}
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
            <div className={cn("flex flex-col gap-1.5", dayTrip && "hidden")}>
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
      ) : null}

      {/* 日程を決めて募集に切り替えても、書いた候補が消えないように隠すだけにする */}
      <fieldset className={cn("flex flex-col gap-3", mode === "fixed" && "hidden")}>
        <legend className="text-sm font-medium text-ink">日程の候補</legend>
        <p className="-mt-1 text-xs leading-relaxed text-muted-foreground">
          枠を押して、行けそうな時期を{PRESET_PERIODS}つまで選んでください（1つ以上）。
          受注した人は、それぞれの時期に行けるかと、その中の行けない日を答えます。GW
          などは「5つ目の候補」に自由に書けます。
        </p>
        <PeriodSlots today={today} onChange={setPeriods} />
        {state.fieldErrors?.periods?.[0] && (
          <p className="text-xs text-destructive">{state.fieldErrors.periods[0]}</p>
        )}
        <input type="hidden" name="periods" value={JSON.stringify(periods)} />
      </fieldset>

      <fieldset className={cn("flex flex-col gap-2", mode === "fixed" && "hidden")}>
        <legend className="mb-1 text-sm font-medium text-ink">
          回答の期限
          <span className="ml-1 text-xs font-normal text-muted-foreground">（任意）</span>
        </legend>
        <p className="-mt-1 mb-1 text-xs leading-relaxed text-muted-foreground">
          「この日までに答えてね」という目安です。画面と LINE
          の文面に出ます。過ぎても回答はできます。
        </p>
        <DeadlineChoices today={toYmdString(today)} value={deadline} onChange={setDeadline} />
        {state.fieldErrors?.answerDeadline?.[0] && (
          <p className="text-xs text-destructive">{state.fieldErrors.answerDeadline[0]}</p>
        )}
        <input type="hidden" name="answerDeadline" value={mode === "fixed" ? "" : deadline} />
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium text-ink">
          キャンプ場の候補
          <span className="ml-1 text-xs font-normal text-muted-foreground">（任意）</span>
        </legend>
        <CampsiteCard
          title="キャンプ場の候補を出す"
          description={`候補を入れると、受注した人が 1 人 1 票で投票できます（${MAX_CAMPSITES}つまで）。決まっていなければ空のままで大丈夫です`}
          count={campsites.length || undefined}
        >
          <AddedCampsites
            title="出した候補"
            items={campsites.map((c, i) => ({ key: String(i), name: c.name, url: c.url || null }))}
            onRemove={(key) => setCampsites(campsites.filter((_, j) => String(j) !== key))}
          />
          {campsites.length < MAX_CAMPSITES ? (
            <CampsiteInputs
              onAdd={(c) => {
                if (c.url && !/^https?:\/\/\S+$/.test(c.url)) {
                  window.alert("URL は https:// から入力してください");
                  return false;
                }
                setCampsites([...campsites, c]);
                return true;
              }}
            />
          ) : (
            <p className="text-xs text-muted-foreground">
              候補は{MAX_CAMPSITES}つまでです。貼り出した後は、参加者も合わせて 10 個まで出せます。
            </p>
          )}
        </CampsiteCard>
        {state.fieldErrors?.campsites?.[0] && (
          <p className="text-xs text-destructive">{state.fieldErrors.campsites[0]}</p>
        )}
        <input type="hidden" name="campsites" value={JSON.stringify(campsites)} />
      </fieldset>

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
