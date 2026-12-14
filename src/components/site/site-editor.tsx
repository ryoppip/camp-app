"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { FormAlert, SubmitButton, TextAreaField, TextField } from "@/components/form/form-parts";
import { CampsiteInputs } from "@/components/quest/campsite-forms";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BOOKING_LABEL, type BookingStatus, type QuestSite } from "@/lib/site";
import type { FormState } from "@/lib/validators";
import { decideCampsiteDirect, saveQuestSite } from "@/app/(app)/quests/site-actions";

type Member = { userId: string; displayName: string };

const STATUSES: BookingStatus[] = ["not_booked", "booked", "not_needed"];

const STATUS_STYLE: Record<BookingStatus, string> = {
  not_booked: "border-ember/40 bg-ember/10 text-ember",
  booked: "border-forest bg-forest text-paper",
  not_needed: "border-border bg-muted text-ink",
};

/** 予約の情報。見るときは一覧、受注した人は「編集する」で書き換えられる */
export function SiteEditor({
  questId,
  site,
  members,
  canEdit,
}: {
  questId: string;
  site: QuestSite;
  members: Member[];
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const nameOf = (id: string | null) =>
    id ? (members.find((m) => m.userId === id)?.displayName ?? "—") : null;

  if (editing) {
    return (
      <SiteForm questId={questId} site={site} members={members} onDone={() => setEditing(false)} />
    );
  }

  const rows: [string, string | null][] = [
    ["予約した人", site.bookingStatus === "booked" ? nameOf(site.bookedBy) : null],
    ["予約番号", site.bookingStatus === "booked" ? site.bookingRef : null],
    ["料金", site.price],
    ["区画・サイト", site.siteNo],
    ["チェックイン", site.checkIn],
    ["チェックアウト", site.checkOut],
  ];
  const filled = rows.filter((r): r is [string, string] => Boolean(r[1]));

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl border border-border bg-card p-4">
        <span
          className={cn(
            "inline-flex h-7 items-center rounded-full border px-3 text-xs font-medium",
            STATUS_STYLE[site.bookingStatus],
          )}
        >
          {BOOKING_LABEL[site.bookingStatus]}
        </span>
        {filled.length > 0 && (
          <dl className="mt-3 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-2 text-sm">
            {filled.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-xs leading-5 text-muted-foreground">{label}</dt>
                <dd className="break-words text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {site.notes && (
          <div className="mt-3 border-t border-dashed border-border pt-3">
            <p className="text-xs text-muted-foreground">メモ</p>
            <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap text-ink">
              {site.notes}
            </p>
          </div>
        )}
        {filled.length === 0 && !site.notes && site.bookingStatus === "not_booked" && (
          <p className="mt-3 text-sm text-muted-foreground">
            {canEdit
              ? "予約したら、予約番号や料金、チェックインの時間などを書いておきましょう。"
              : "まだ何も書かれていません。"}
          </p>
        )}
      </div>
      {canEdit && (
        <Button
          type="button"
          variant="outline"
          className="h-11 self-start bg-card"
          onClick={() => setEditing(true)}
        >
          <Pencil aria-hidden />
          編集する
        </Button>
      )}
    </div>
  );
}

const initialState: FormState & { savedAt?: number } = {};

function SiteForm({
  questId,
  site,
  members,
  onDone,
}: {
  questId: string;
  site: QuestSite;
  members: Member[];
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState(
    saveQuestSite.bind(null, questId),
    initialState,
  );
  const [status, setStatus] = useState<BookingStatus>(site.bookingStatus);
  const v = (key: string, fallback: string | null) => state.values?.[key] ?? fallback ?? "";
  const err = (key: string) => state.fieldErrors?.[key];

  useEffect(() => {
    if (state.savedAt) {
      toast.success("保存しました");
      onDone();
    }
  }, [state.savedAt, onDone]);

  return (
    <form
      action={formAction}
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4"
      noValidate
    >
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium text-ink">予約の状況</legend>
        <div role="radiogroup" className="grid grid-cols-3 gap-1.5">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={status === s}
              onClick={() => setStatus(s)}
              className={cn(
                "h-11 rounded-lg border px-1 text-sm transition-colors",
                status === s ? STATUS_STYLE[s] : "border-border bg-paper text-ink",
              )}
            >
              {BOOKING_LABEL[s]}
            </button>
          ))}
        </div>
        <input type="hidden" name="bookingStatus" value={status} />
      </fieldset>

      {status === "booked" && (
        <>
          <div className="flex flex-col gap-2">
            <label htmlFor="site-booked-by" className="text-sm font-medium text-ink">
              予約した人
            </label>
            <select
              id="site-booked-by"
              name="bookedBy"
              defaultValue={v("bookedBy", site.bookedBy)}
              className="h-11 rounded-lg border border-input bg-card px-3 text-base text-ink"
            >
              <option value="">選ばない</option>
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.displayName}
                </option>
              ))}
            </select>
          </div>
          <TextField
            name="bookingRef"
            label="予約番号"
            optional
            maxLength={50}
            defaultValue={v("bookingRef", site.bookingRef)}
            errors={err("bookingRef")}
          />
        </>
      )}

      <div className="grid grid-cols-2 gap-3">
        <TextField
          name="price"
          label="料金"
          optional
          placeholder="例：1泊 6,000円"
          maxLength={50}
          defaultValue={v("price", site.price)}
          errors={err("price")}
        />
        <TextField
          name="siteNo"
          label="区画・サイト"
          optional
          placeholder="例：A-12"
          maxLength={30}
          defaultValue={v("siteNo", site.siteNo)}
          errors={err("siteNo")}
        />
        <TextField
          name="checkIn"
          label="チェックイン"
          optional
          placeholder="例：13:00〜"
          maxLength={20}
          defaultValue={v("checkIn", site.checkIn)}
          errors={err("checkIn")}
        />
        <TextField
          name="checkOut"
          label="チェックアウト"
          optional
          placeholder="例：〜11:00"
          maxLength={20}
          defaultValue={v("checkOut", site.checkOut)}
          errors={err("checkOut")}
        />
      </div>

      <TextField
        name="address"
        label="住所"
        optional
        placeholder="地図のリンクに使います"
        maxLength={200}
        defaultValue={v("address", site.address)}
        errors={err("address")}
      />
      <TextField
        name="phone"
        label="電話番号"
        optional
        type="tel"
        inputMode="tel"
        maxLength={20}
        defaultValue={v("phone", site.phone)}
        errors={err("phone")}
      />
      <TextAreaField
        name="notes"
        label="メモ"
        optional
        placeholder="例：ゴミは持ち帰り。直火は禁止。売店は17時まで"
        maxLength={500}
        defaultValue={v("notes", site.notes)}
        errors={err("notes")}
      />

      <div className="flex flex-col gap-2">
        <SubmitButton pending={pending}>保存する</SubmitButton>
        <Button type="button" variant="ghost" onClick={onDone} disabled={pending}>
          やめる
        </Button>
      </div>
    </form>
  );
}

/** 依頼主：アンケートをせずにキャンプ場を決める */
export function DecideCampsiteForm({ questId }: { questId: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <CampsiteInputs
      disabled={pending}
      buttonLabel="このキャンプ場に決める"
      onAdd={(c) =>
        new Promise((resolve) =>
          startTransition(async () => {
            const r = await decideCampsiteDirect(questId, c);
            if (r.ok) toast.success(`キャンプ場を「${c.name}」に決めました`);
            else toast.error(r.error);
            resolve(r.ok);
          }),
        )
      }
    />
  );
}
