import "server-only";

/**
 * レシピサイトのページから、料理名・写真・何人分・材料を読み取る。
 * 各サイトのページに入っている schema.org の Recipe（JSON-LD）を使う。
 * 読みに行くのは決まったサイトだけ（ほかのサーバーへのアクセスに使われないように）。
 */

const ALLOWED_HOSTS = [
  "cookpad.com",
  "www.cookpad.com",
  "kurashiru.com",
  "www.kurashiru.com",
  "delishkitchen.tv",
  "www.delishkitchen.tv",
];

const MAX_BYTES = 3 * 1024 * 1024;
const MAX_INGREDIENTS = 80;

export type ImportedRecipe = {
  title: string;
  url: string;
  imageUrl: string | null;
  servings: string | null;
  ingredients: { name: string; amount: string | null }[];
};

export type RecipeImportResult =
  { ok: true; recipe: ImportedRecipe } | { ok: false; error: string };

/** 貼り付けた文章から、読みに行ってよいレシピの URL を取り出す */
export function findRecipeUrl(text: string): URL | null {
  for (const match of text.matchAll(/https?:\/\/[^\s"'<>]+/g)) {
    const url = toAllowedUrl(match[0]);
    if (url) return url;
  }
  return null;
}

function toAllowedUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!ALLOWED_HOSTS.includes(url.hostname)) return null;
    url.protocol = "https:";
    url.hash = "";
    return url;
  } catch {
    return null;
  }
}

/** ページを読み、Recipe を取り出す */
export async function importRecipe(start: URL): Promise<RecipeImportResult> {
  let url = start;
  let response: Response | null = null;
  try {
    // 転送先も決まったサイトだけ（3 回まで）
    for (let i = 0; i < 4; i++) {
      response = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; CampGuildRecipeImport/1.0)",
          "Accept-Language": "ja",
          Accept: "text/html",
        },
        cache: "no-store",
      });
      if (response.status >= 300 && response.status < 400) {
        const next = response.headers.get("location");
        const nextUrl = next ? toAllowedUrl(new URL(next, url).toString()) : null;
        if (!nextUrl) return { ok: false, error: "このページは読み取れませんでした" };
        url = nextUrl;
        continue;
      }
      break;
    }
  } catch {
    return { ok: false, error: "レシピのページを開けませんでした。時間をおいてお試しください" };
  }
  if (!response || !response.ok) {
    return { ok: false, error: "レシピのページを開けませんでした。URL を確かめてください" };
  }

  const html = await readLimited(response);
  if (!html) return { ok: false, error: "レシピのページを読み取れませんでした" };
  const recipe = parseRecipe(html, url.toString());
  if (!recipe) {
    return {
      ok: false,
      error: "材料が見つかりませんでした。レシピ 1 つのページの URL を貼り付けてください",
    };
  }
  return { ok: true, recipe };
}

async function readLimited(response: Response): Promise<string | null> {
  const reader = response.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(Math.min(size, MAX_BYTES));
  let offset = 0;
  for (const chunk of chunks) {
    all.set(chunk.subarray(0, all.length - offset), offset);
    offset += chunk.byteLength;
    if (offset >= all.length) break;
  }
  return new TextDecoder("utf-8").decode(all);
}

type JsonObject = { [key: string]: unknown };

const isObject = (v: unknown): v is JsonObject =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** HTML の中の JSON-LD から Recipe を探す */
export function parseRecipe(html: string, url: string): ImportedRecipe | null {
  const scripts = html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const script of scripts) {
    let data: unknown;
    try {
      data = JSON.parse(script[1].trim());
    } catch {
      continue;
    }
    const found = findRecipeNode(data);
    if (!found) continue;
    const ingredients = toArray(found.recipeIngredient)
      .filter((v): v is string => typeof v === "string")
      .map(splitIngredient)
      .filter((v): v is { name: string; amount: string | null } => v !== null)
      .slice(0, MAX_INGREDIENTS);
    const title = clean(typeof found.name === "string" ? found.name : "").slice(0, 100);
    if (!title || ingredients.length === 0) continue;
    return {
      title,
      url: url.slice(0, 500),
      imageUrl: imageOf(found.image),
      servings: servingsOf(found.recipeYield),
      ingredients,
    };
  }
  return null;
}

function findRecipeNode(data: unknown, depth = 0): JsonObject | null {
  if (depth > 4) return null;
  if (Array.isArray(data)) {
    for (const v of data) {
      const found = findRecipeNode(v, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (!isObject(data)) return null;
  if (toArray(data["@type"]).includes("Recipe")) return data;
  if (data["@graph"]) return findRecipeNode(data["@graph"], depth + 1);
  return null;
}

const toArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null ? [] : [v]);

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&#039;": "'",
  "&nbsp;": " ",
};

/** 文字参照やタグ、余分な空白を取る */
function clean(text: string): string {
  return text
    .replace(/<[^>]*>/g, "")
    .replace(/&(amp|lt|gt|quot|nbsp|#0?39);/g, (m) => ENTITIES[m] ?? m)
    .replace(/[\s　]+/g, " ")
    .trim();
}

/** 「鶏もも肉 300g」→ 名前「鶏もも肉」と分量「300g」 */
function splitIngredient(raw: string): { name: string; amount: string | null } | null {
  const text = clean(raw);
  if (!text) return null;
  const space = text.indexOf(" ");
  const name = (space > 0 ? text.slice(0, space) : text).slice(0, 80);
  const amount =
    space > 0
      ? text
          .slice(space + 1)
          .trim()
          .slice(0, 40) || null
      : null;
  return { name, amount };
}

function imageOf(image: unknown): string | null {
  for (const v of toArray(image)) {
    const src = typeof v === "string" ? v : isObject(v) && typeof v.url === "string" ? v.url : null;
    if (src && /^https:\/\//.test(src) && src.length <= 1000) return src;
  }
  return null;
}

/** recipeYield は「4」「4人前」のどちらも来るので、言葉の入ったものを優先する */
function servingsOf(value: unknown): string | null {
  const texts = toArray(value)
    .map((v) => (typeof v === "number" ? String(v) : typeof v === "string" ? clean(v) : ""))
    .filter(Boolean);
  const best = texts.find((t) => /\D/.test(t)) ?? (texts[0] ? `${texts[0]}人分` : null);
  return best ? best.slice(0, 30) : null;
}
