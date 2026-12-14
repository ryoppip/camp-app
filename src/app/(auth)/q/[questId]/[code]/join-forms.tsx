"use client";

import { useActionState, useState } from "react";
import { Captcha, CAPTCHA_ENABLED } from "@/components/auth/captcha";
import { FormAlert, SubmitButton, TextField } from "@/components/form/form-parts";
import type { FormState } from "@/lib/validators";
import { joinQuestAsGuest, joinQuestAsMember } from "../../actions";

const initialState: FormState = {};

/** ログインしていない人：名前だけ入れて参加する */
export function GuestJoinForm({
  questId,
  code,
  to,
  submitLabel,
}: {
  questId: string;
  code: string;
  to?: "gear";
  submitLabel: string;
}) {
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
}: {
  questId: string;
  code: string;
  to?: "gear";
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(
    joinQuestAsMember.bind(null, questId, code, to),
    initialState,
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
      <SubmitButton pending={pending}>{submitLabel}</SubmitButton>
    </form>
  );
}
