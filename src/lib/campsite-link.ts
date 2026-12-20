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

/** インスタグラムでキャンプ場の名前のハッシュタグを開く（記号や空白は取り除く） */
export function instagramTagUrl(name: string): string {
  const tag = name.normalize("NFKC").replace(/[^\p{L}\p{N}_]/gu, "");
  return `https://www.instagram.com/explore/tags/${encodeURIComponent(tag)}/`;
}

/** 候補の名前を短く並べる（3 つまで。残りは「ほか◯件」） */
export function campsiteNamesLabel(names: string[], max = 3): string {
  const head = names.slice(0, max).join("・");
  return names.length > max ? `${head} ほか${names.length - max}件` : head;
}
