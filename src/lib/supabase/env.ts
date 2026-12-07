/**
 * Supabase の接続情報。
 * NEXT_PUBLIC_ の値はブラウザにも公開される前提のもの（URL と publishable key）だけを置く。
 */
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const supabasePublishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl && supabasePublishableKey);
}

export function getSupabaseEnv(): { url: string; key: string } {
  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error(
      "Supabase の環境変数が未設定です。.env.example を参考に .env.local を作成してください。",
    );
  }
  return { url: supabaseUrl, key: supabasePublishableKey };
}
