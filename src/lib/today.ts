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

export type TimeOfDay = "morning" | "day" | "evening" | "night";

/** 日本時間の時間帯（村の景色の切り替えに使う） */
export async function timeOfDayInJapan(): Promise<TimeOfDay> {
  await io();
  const hour = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tokyo", hour: "numeric", hourCycle: "h23" }).format(
      new Date(),
    ),
  );
  if (hour >= 5 && hour < 10) return "morning";
  if (hour >= 10 && hour < 16) return "day";
  if (hour >= 16 && hour < 19) return "evening";
  return "night";
}
