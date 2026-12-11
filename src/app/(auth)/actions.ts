"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  fieldErrorsOf,
  formValues,
  loginSchema,
  signupSchema,
  type FormState,
} from "@/lib/validators";

/** ログイン後に戻る先。外部サイトへの移動を防ぐため、/ から始まるアプリ内のパスだけ許可する */
function safeNext(value: FormDataEntryValue | null): string {
  if (typeof value === "string" && value.startsWith("/") && !value.startsWith("//")) {
    return value;
  }
  return "/home";
}

function authErrorMessage(code: string | undefined): string {
  switch (code) {
    case "invalid_credentials":
      return "メールアドレスかパスワードが違います";
    case "email_not_confirmed":
      return "メールアドレスの確認が済んでいません。届いたメールのリンクを開いてください";
    case "user_already_exists":
    case "email_exists":
      return "このメールアドレスはすでに登録されています";
    case "weak_password":
      return "パスワードが弱すぎます。もっと長く、推測されにくいものにしてください";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "短時間に操作が集中しています。しばらく待ってからもう一度お試しください";
    case "signup_disabled":
      return "現在、新規登録を受け付けていません";
    default:
      return "うまくいきませんでした。時間をおいてもう一度お試しください";
  }
}

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["email"]);
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { fieldErrors: fieldErrorsOf(parsed.error), values };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return { error: authErrorMessage(error.code), values };
  }

  redirect(safeNext(formData.get("next")));
}

export async function signup(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["displayName", "email"]);
  const parsed = signupSchema.safeParse({
    displayName: formData.get("displayName"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { fieldErrors: fieldErrorsOf(parsed.error), values };
  }

  const next = safeNext(formData.get("next"));
  const origin = (await headers()).get("origin") ?? "";

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.displayName },
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) {
    return { error: authErrorMessage(error.code), values };
  }

  // メール確認が不要な設定ならそのままログイン済みになる
  if (data.session) {
    redirect(next);
  }

  return {
    message: `${parsed.data.email} に確認メールを送りました。メール内のリンクを開くと登録が完了します。`,
    values,
  };
}

/** Google でログイン（初めてならそのまま登録）。Google の画面へ移り、/auth/callback に戻ってくる */
export async function loginWithGoogle(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const origin = (await headers()).get("origin") ?? "";

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) {
    redirect("/login?error=google");
  }
  redirect(data.url);
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

/** アカウントを削除する。ギルドのオーナーやクエストの依頼主は、ほかのメンバーに引き継がれる */
export async function deleteAccount(): Promise<{ error: string } | void> {
  await getCurrentUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_my_account");
  if (error) {
    return { error: "アカウントを削除できませんでした。時間をおいてもう一度お試しください。" };
  }
  await supabase.auth.signOut();
  redirect("/");
}
