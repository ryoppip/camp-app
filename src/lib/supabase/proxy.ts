import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isSupabaseConfigured, getSupabaseEnv } from "./env";

/**
 * リクエストごとに Supabase のセッションを更新し、新しい Cookie をレスポンスに載せる。
 * ログインが必要なページの保護（リダイレクト）は Phase 1 で追加する。
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  // 環境変数の設定前でもアプリを起動できるようにする
  if (!isSupabaseConfigured()) return response;

  const { url, key } = getSupabaseEnv();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [headerName, headerValue] of Object.entries(headers ?? {})) {
          response.headers.set(headerName, headerValue);
        }
      },
    },
  });

  // createServerClient とこの呼び出しの間に処理を挟まないこと（セッションが切れる原因になる）
  await supabase.auth.getClaims();

  return response;
}
