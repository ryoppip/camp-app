"use client";

import { useActionState, useState } from "react";
import { Captcha, CAPTCHA_ENABLED } from "@/components/auth/captcha";
import { FormAlert, SubmitButton, TextField } from "@/components/form/form-parts";
import { CampsiteChoices, type AnswerCampsite } from "@/components/quest/answer-form";
import type { FormState } from "@/lib/validators";
import { joinQuestAsGuest, joinQuestAsMember } from "../../actions";

const initialState: FormState = {};

/** ログインしていない人：名前だけ入れて参加する */
export function GuestJoinForm({
  questId,
  code,
  to,
  submitLabel,
  campsites,
}: {
  questId: string;
  code: string;
  to?: "gear" | "money";
  submitLabel: string;
  /** キャンプ場のアンケート中なら候補（参加と一緒に 1 つ選べる） */
  campsites: AnswerCampsite[];
}) {
  const [campsite, setCampsite] = useState<string | null>(null);
  const [captchaReady, setCaptchaReady] = useState(!CAPTCHA_ENABLED);
  const [state, formAction, pending] = useActionState(
    joinQuestAsGuest.bind(null, questId, code, to),
    initialState,
  );

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
      <TextField
        name="displayName"
        label="あなたの名前"
        autoComplete="nickname"
        placeholder="例：たろう"
        hint="ギルドの仲間に表示されます。登録やパスワードはいりません。"
        maxLength={30}
        defaultValue={state.values?.displayName}
        errors={state.fieldErrors?.displayName}
        required
      />
      <CampsiteVote campsites={campsites} selected={campsite} onSelect={setCampsite} />
      <Captcha resetKey={state} onTokenChange={setCaptchaReady} />
      <SubmitButton pending={pending} disabled={pending || !captchaReady}>
        {submitLabel}
      </SubmitButton>
    </form>
  );
}

/** ログインしている人：ボタンひとつで参加する */
export function MemberJoinForm({
  questId,
  code,
  to,
  submitLabel,
  campsites,
}: {
  questId: string;
  code: string;
  to?: "gear" | "money";
  submitLabel: string;
  /** キャンプ場のアンケート中なら候補（参加と一緒に 1 つ選べる） */
  campsites: AnswerCampsite[];
}) {
  const [campsite, setCampsite] = useState<string | null>(null);
  const [state, formAction, pending] = useActionState(
    joinQuestAsMember.bind(null, questId, code, to),
    initialState,
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
      <CampsiteVote campsites={campsites} selected={campsite} onSelect={setCampsite} />
      <SubmitButton pending={pending}>{submitLabel}</SubmitButton>
    </form>
  );
}

/** 参加と一緒にキャンプ場に投票する（任意） */
function CampsiteVote({
  campsites,
  selected,
  onSelect,
}: {
  campsites: AnswerCampsite[];
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  if (campsites.length === 0) return null;
  return (
    <fieldset
      className="qg-rise rounded-xl border border-border bg-card/60 p-4"
      style={{ animationDelay: "0.35s" }}
    >
      <legend className="sr-only">行きたいキャンプ場</legend>
      <p className="font-heading text-lg font-bold text-ink">どこに行きたい？</p>
      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
        キャンプ場の候補です。行きたいところを1つ選んでください（あとからでも選べます）。
      </p>
      <CampsiteChoices campsites={campsites} selected={selected} onSelect={onSelect} />
      <input type="hidden" name="campsiteId" value={selected ?? ""} />
    </fieldset>
  );
}
