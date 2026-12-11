import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

/**
 * 確認メールのリンクと、Google ログインから戻ってくる場所。
 * - ?code=...       PKCE フロー（標準のメールテンプレート・OAuth）
 * - ?token_hash=... メールテンプレートを token_hash 方式にした場合
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const nextParam = searchParams.get("next");
  const next =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/home";

  // Google の画面でキャンセルされたときなど
  if (searchParams.get("error")) {
    // ゲストが Google を追加しようとしたとき（マイページから）
    if (next.startsWith("/me")) {
      const reason =
        searchParams.get("error_code") === "identity_already_exists" ? "google-used" : "google";
      return NextResponse.redirect(new URL(`/me?error=${reason}`, origin));
    }
    return NextResponse.redirect(new URL("/login?error=google", origin));
  }

  const supabase = await createClient();

  const code = searchParams.get("code");
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, origin));
  }

  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) return NextResponse.redirect(new URL(next, origin));
  }

  return NextResponse.redirect(new URL("/login?error=link", origin));
}
