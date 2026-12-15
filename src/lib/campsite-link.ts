/** なっぷ（キャンプ場の検索・予約サイト）のトップ。ここで探して URL を貼ってもらう */
export const NAP_CAMP_URL = "https://www.nap-camp.com/";

/** なっぷでキャンプ場の名前を検索するページ（名前が空ならトップ） */
export function napSearchUrl(name: string): string {
  const word = name.trim();
  if (!word) return NAP_CAMP_URL;
  return `${NAP_CAMP_URL}list?${new URLSearchParams({ freeword: word, sortId: "21" })}`;
}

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
