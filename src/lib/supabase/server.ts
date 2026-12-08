import "server-only";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/types/database";
import { getSupabaseEnv } from "./env";

/**
 * Server Component / Server Action 用の Supabase クライアント。
 * cookies() を読むため、cacheComponents 有効時は <Suspense> の内側で呼ぶこと。
 */
export async function createClient() {
  const { url, key } = getSupabaseEnv();
  const cookieStore = await cookies();
  // Supabase はトークンの有効期限確認で Date.now() を読む。
  // 事前レンダリング中に時刻を読まないよう、ここから先はリクエスト時の処理だと Next.js に伝える
  await io();

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Component からは Cookie を書けない。
          // セッションの更新は proxy.ts で行うので無視してよい。
        }
      },
    },
  });
}
