import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isSupabaseConfigured, getSupabaseEnv } from "./env";

/** ログインしなくても開けるページ */
const PUBLIC_PATHS = [
  "/",
  "/login",
  "/signup",
  "/privacy",
  "/terms",
  "/manifest.webmanifest",
  "/robots.txt",
  "/q",
];
const PUBLIC_PREFIXES = ["/auth/", "/q/"];
/** ゲスト（招待リンクから名前だけで参加した人）が使えないページ。マイページの登録案内へ移動させる */
const MEMBER_ONLY_PATTERNS = [
  /^\/guilds\/new$/,
  /^\/guilds\/join$/,
  /^\/join\//,
  /^\/guilds\/[^/]+\/quests\/new$/,
];
/** ログイン済みなら /home へ移動させるページ */
const GUEST_ONLY_PATHS = ["/", "/login", "/signup"];

function isPublic(pathname: string) {
  return (
    PUBLIC_PATHS.includes(pathname) || PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  );
}

/**
 * リクエストごとに Supabase のセッションを更新し、新しい Cookie をレスポンスに載せる。
 * あわせてログイン状態に応じたリダイレクトを行う（楽観的なチェック。最終的な認可は RLS とサーバー側で行う）。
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
  const { data } = await supabase.auth.getClaims();
  const isLoggedIn = Boolean(data?.claims?.sub);
  const isGuest = data?.claims?.is_anonymous === true;

  const { pathname, search } = request.nextUrl;

  if (!isLoggedIn && !isPublic(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = `?next=${encodeURIComponent(pathname + search)}`;
    return redirectWithCookies(loginUrl, response);
  }

  if (isLoggedIn && GUEST_ONLY_PATHS.includes(pathname)) {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/home";
    homeUrl.search = "";
    return redirectWithCookies(homeUrl, response);
  }

  if (isGuest && MEMBER_ONLY_PATTERNS.some((pattern) => pattern.test(pathname))) {
    const meUrl = request.nextUrl.clone();
    meUrl.pathname = "/me";
    meUrl.search = "?guest=1";
    return redirectWithCookies(meUrl, response);
  }

  return response;
}

/** 更新したセッションの Cookie を引き継いでリダイレクトする */
function redirectWithCookies(url: URL, from: NextResponse) {
  const redirect = NextResponse.redirect(url);
  for (const cookie of from.cookies.getAll()) {
    redirect.cookies.set(cookie);
  }
  return redirect;
}
