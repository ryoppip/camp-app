/** 料理名でレシピを探すサイト（API はないので検索結果のページを開く） */
export const RECIPE_SITES: { name: string; url: (word: string) => string }[] = [
  { name: "クックパッド", url: (w) => `https://cookpad.com/jp/search/${encodeURIComponent(w)}` },
  {
    name: "クラシル",
    url: (w) => `https://www.kurashiru.com/search?query=${encodeURIComponent(w)}`,
  },
  {
    name: "デリッシュキッチン",
    url: (w) => `https://delishkitchen.tv/search?q=${encodeURIComponent(w)}`,
  },
];

/** ブラウザで「アウトドアレシピ ＋ 料理名」を検索する */
export function outdoorRecipeSearchUrl(word: string): string {
  const q = ["アウトドアレシピ", word.trim()].filter(Boolean).join(" ");
  return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
}
