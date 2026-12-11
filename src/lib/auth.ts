import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = {
  id: string;
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
  /** クエストの招待リンクから名前だけで参加したゲスト（Supabase の匿名ログイン） */
  isGuest: boolean;
};

/**
 * ログイン中のユーザーを返す。未ログインならログイン画面へ移動する。
 * 1回のリクエスト内では React の cache で結果を使い回す。
 * Server Action では必ずこれ（または requireUserId）で本人確認してから DB を触る。
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const user = await getOptionalUser();
  if (!user) redirect("/login");
  return user;
});

/** ログイン中のユーザー。未ログインなら null（ログインしなくても開けるページ用） */
export const getOptionalUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, avatar_url")
    .eq("id", claims.sub)
    .maybeSingle();

  return {
    id: claims.sub,
    email: typeof claims.email === "string" && claims.email ? claims.email : null,
    displayName: profile?.display_name ?? "メンバー",
    avatarUrl: profile?.avatar_url ?? null,
    isGuest: claims.is_anonymous === true,
  };
});
