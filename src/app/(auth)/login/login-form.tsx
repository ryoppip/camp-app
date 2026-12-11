"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { Captcha } from "@/components/auth/captcha";
import { GoogleLogin } from "@/components/auth/google-login";
import { FormAlert, SubmitButton, TextField } from "@/components/form/form-parts";
import type { FormState } from "@/lib/validators";
import { login } from "../actions";

const initialState: FormState = {};

export function LoginForm() {
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? "";
  const linkError = searchParams.get("error") === "link";
  const googleError = searchParams.get("error") === "google";
  const [state, formAction, pending] = useActionState(login, initialState);

  return (
    <div className="flex flex-col gap-5">
      <GoogleLogin next={next} />
      <form action={formAction} className="flex flex-col gap-5" noValidate>
        {linkError && !state.error && (
          <FormAlert tone="error">
            リンクの有効期限が切れているか、すでに使われています。もう一度ログインしてください。
          </FormAlert>
        )}
        {googleError && !state.error && (
          <FormAlert tone="error">
            Google でログインできませんでした。もう一度お試しください。
          </FormAlert>
        )}
        {state.error && <FormAlert tone="error">{state.error}</FormAlert>}

        <input type="hidden" name="next" value={next} />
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
          autoComplete="current-password"
          errors={state.fieldErrors?.password}
          required
        />

        <Captcha resetKey={state} />
        <SubmitButton pending={pending} className="mt-2">
          ログイン
        </SubmitButton>

        <p className="text-center text-sm text-muted-foreground">
          はじめての方は{" "}
          <Link
            href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"}
            className="font-medium text-forest underline underline-offset-4"
          >
            新規登録
          </Link>
        </p>
      </form>
    </div>
  );
}
