"use client";

import { useActionState } from "react";
import { GoogleButton } from "@/components/auth/google-login";
import { FormAlert, SubmitButton, TextField } from "@/components/form/form-parts";
import type { FormState } from "@/lib/validators";
import { linkGoogle, upgradeWithEmail } from "../../(auth)/actions";

const initialState: FormState = {};

/** ゲストのアカウント登録。それまでの回答とギルドはそのまま引き継ぐ */
export function GuestUpgrade({ error }: { error?: string }) {
  const [state, formAction, pending] = useActionState(upgradeWithEmail, initialState);

  return (
    <section
      aria-labelledby="guest-heading"
      className="mb-8 rounded-xl border border-ember/30 bg-[#fff6ec] p-4"
    >
      <h2 id="guest-heading" className="font-medium text-ink">
        ゲストとして参加しています
      </h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink/80">
        <li>今の回答や参加しているギルドは、この端末のこのブラウザでだけ使えます。</li>
        <li>
          アカウントを登録すると、ほかの端末からも使えて、クエストの受注やギルド作りもできるようになります。今の回答とギルドはそのまま引き継がれます。
        </li>
        <li>登録しないままログアウトすると、元に戻れなくなります。</li>
      </ul>

      <div className="mt-4 flex flex-col gap-4">
        {error && <FormAlert tone="error">{error}</FormAlert>}
        <form action={linkGoogle}>
          <GoogleButton label="Google で登録する" />
        </form>

        <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden>
          <span className="h-px flex-1 bg-border" />
          またはメールアドレスで
          <span className="h-px flex-1 bg-border" />
        </div>

        {state.message ? (
          <FormAlert tone="success">{state.message}</FormAlert>
        ) : (
          <form action={formAction} className="flex flex-col gap-4" noValidate>
            {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
            <TextField
              name="email"
              label="メールアドレス"
              type="email"
              autoComplete="email"
              inputMode="email"
              defaultValue={state.values?.email}
              errors={state.fieldErrors?.email}
              required
            />
            <TextField
              name="password"
              label="パスワード"
              type="password"
              autoComplete="new-password"
              hint="8文字以上"
              errors={state.fieldErrors?.password}
              required
            />
            <SubmitButton pending={pending}>メールアドレスで登録する</SubmitButton>
          </form>
        )}
      </div>
    </section>
  );
}
