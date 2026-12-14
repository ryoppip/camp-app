"use client";

import { useActionState, useEffect, useState } from "react";
import { Captcha, CAPTCHA_ENABLED } from "@/components/auth/captcha";
import { FormAlert, SubmitButton, TextField } from "@/components/form/form-parts";
import { lineDisplayName, LIFF_ID } from "@/lib/liff";
import type { FormState } from "@/lib/validators";
import { joinQuestAsGuest, joinQuestAsMember } from "../../actions";

const initialState: FormState = {};

/** ログインしていない人：名前だけ入れて参加する */
export function GuestJoinForm({
  questId,
  code,
  submitLabel,
}: {
  questId: string;
  code: string;
  submitLabel: string;
}) {
  const [captchaReady, setCaptchaReady] = useState(!CAPTCHA_ENABLED);
  // LINE の中で開いたときは、LINE の名前を入れておく
  const [lineName, setLineName] = useState<string | null>(null);
  useEffect(() => {
    if (!LIFF_ID) return;
    let active = true;
    void lineDisplayName().then((name) => {
      if (active && name) setLineName(name);
    });
    return () => {
      active = false;
    };
  }, []);
  const [state, formAction, pending] = useActionState(
    joinQuestAsGuest.bind(null, questId, code),
    initialState,
  );

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
      <TextField
        key={lineName ?? "manual"}
        name="displayName"
        label="あなたの名前"
        autoComplete="nickname"
        placeholder="例：たろう"
        hint={
          lineName
            ? "LINE の名前を入れました（変えても大丈夫です）。登録やパスワードはいりません。"
            : "ギルドの仲間に表示されます。登録やパスワードはいりません。"
        }
        maxLength={30}
        defaultValue={state.values?.displayName ?? lineName ?? undefined}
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
  submitLabel,
}: {
  questId: string;
  code: string;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(
    joinQuestAsMember.bind(null, questId, code),
    initialState,
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
      <SubmitButton pending={pending}>{submitLabel}</SubmitButton>
    </form>
  );
}
