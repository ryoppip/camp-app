/** なっぷ（キャンプ場の検索・予約サイト）のトップ。ここで探して URL を貼ってもらう */
export const NAP_CAMP_URL = "https://www.nap-camp.com/";

/** なっぷのページの URL か */
export function isNapCampUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const host = new URL(url).hostname;
    return host === "nap-camp.com" || host.endsWith(".nap-camp.com");
  } catch {
    return false;
  }
}
