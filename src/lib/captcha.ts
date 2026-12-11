/** フォームから CAPTCHA（Cloudflare Turnstile）のトークンを取り出す。未設定なら undefined */
export function captchaTokenFrom(formData: FormData): string | undefined {
  const value = formData.get("captchaToken");
  return typeof value === "string" && value ? value : undefined;
}
