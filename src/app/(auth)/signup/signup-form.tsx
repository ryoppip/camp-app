"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Captcha, CAPTCHA_ENABLED } from "@/components/auth/captcha";
import { GoogleLogin } from "@/components/auth/google-login";
import { FormAlert, SubmitButton, TextField } from "@/components/form/form-parts";
import type { FormState } from "@/lib/validators";
import { signup } from "../actions";

const initialState: FormState = {};

export function SignupForm() {
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? "";
  const [captchaReady, setCaptchaReady] = useState(!CAPTCHA_ENABLED);
  const [state, formAction, pending] = useActionState(signup, initialState);

  if (state.message) {
    return (
      <div className="flex flex-col gap-4">
        <FormAlert tone="success">{state.message}</FormAlert>
        <p className="text-sm text-muted-foreground">
          メールが届かない場合は、迷惑メールフォルダも確認してください。
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <GoogleLogin next={next} />
      <form action={formAction} className="flex flex-col gap-5" noValidate>
        {state.error && <FormAlert tone="error">{state.error}</FormAlert>}

        <input type="hidden" name="next" value={next} />
        <TextField
          name="displayName"
          label="表示名"
          autoComplete="nickname"
          placeholder="例：たろう"
          hint="ギルドの仲間に表示される名前です。あとから変えられます。"
          maxLength={30}
          defaultValue={state.values?.displayName}
          errors={state.fieldErrors?.displayName}
          required
        />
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

        <Captcha resetKey={state} onTokenChange={setCaptchaReady} />
        <SubmitButton pending={pending} disabled={pending || !captchaReady} className="mt-2">
          登録する
        </SubmitButton>

        <p className="text-center text-sm text-muted-foreground">
          アカウントをお持ちの方は{" "}
          <Link
            href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}
            className="font-medium text-forest underline underline-offset-4"
          >
            ログイン
          </Link>
        </p>
      </form>
    </div>
  );
}
