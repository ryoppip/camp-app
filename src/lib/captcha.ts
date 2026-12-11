/** フォームから CAPTCHA（Cloudflare Turnstile）のトークンを取り出す。未設定なら undefined */
export function captchaTokenFrom(formData: FormData): string | undefined {
  const value = formData.get("captchaToken");
  return typeof value === "string" && value ? value : undefined;
}

/**
 * CAPTCHA で断られたときのメッセージ。理由はサーバーのログ（Vercel の Logs）にも残す。
 * - トークンなし：確認が終わる前に送信した
 * - それ以外：トークンの期限切れ・使い回し、またはサイトキーとシークレットの組み合わせ違い
 */
export function captchaErrorMessage(detail: string | undefined): string {
  console.error("[captcha]", detail);
  if (detail && /no captcha_token/i.test(detail)) {
    return "ロボットではないことの確認が終わる前に送信されました。確認の欄に「成功しました」と出てから、もう一度押してください";
  }
  return "ロボットではないことの確認ができませんでした。ページを再読み込みして、もう一度お試しください";
}
