import "server-only";
import { io } from "next/cache";
import { parseYmd, type YMD } from "@/lib/schedule";

/** 日本時間の今日（サーバーは UTC で動くため、タイムゾーンを指定して求める） */
export async function todayInJapan(): Promise<YMD> {
  // 事前レンダリング中に現在時刻を読まないよう、リクエスト時の処理だと Next.js に伝える
  await io();
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return parseYmd(ymd);
}
