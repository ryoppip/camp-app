import "server-only";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import zlib from "node:zlib";

/**
 * レシピのページから、料理名・写真・何人分・材料を読み取る。
 * ページに入っている schema.org の Recipe（JSON-LD）を使う（クックパッド・クラシル・デリッシュキッチンなど）。
 * Recipe がないページ（まとめ記事など）は、料理名と写真だけ読み取り、材料は貼り付けで足してもらう。
 * どのサイトでも読めるので、内部のネットワークなどへのアクセスに使われないよう、
 * 接続先の IP アドレスを確かめ、ポートは 80 / 443 だけにする。
 */

const MAX_BYTES = 3 * 1024 * 1024;
const MAX_INGREDIENTS = 80;
const TIMEOUT_MS = 8000;

export type ImportedRecipe = {
  title: string;
  url: string;
  imageUrl: string | null;
  servings: string | null;
  /** 読み取れなければ空（あとで貼り付けて足す） */
  ingredients: { name: string; amount: string | null }[];
};

export type RecipeImportResult =
  { ok: true; recipe: ImportedRecipe } | { ok: false; error: string };

/** 貼り付けた文章から、レシピのページの URL を取り出す */
export function findRecipeUrl(text: string): URL | null {
  for (const match of text.matchAll(/https?:\/\/[^\s"'<>]+/g)) {
    const url = toFetchableUrl(match[0]);
    if (url) return url;
  }
  return null;
}

function toFetchableUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password || url.port) return null;
    if (url.hostname === "localhost" || url.hostname.endsWith(".localhost")) return null;
    const literal = url.hostname.replace(/^\[|\]$/g, "");
    if (isIP(literal) && isBlockedAddress(literal)) return null;
    return url;
  } catch {
    return null;
  }
}

/** つないではいけない IP アドレス（内部・予約済みのもの） */
const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(net, prefix, "ipv4");
}
for (const [net, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96],
  ["100::", 64],
  ["2001:db8::", 32],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  blocked.addSubnet(net, prefix, "ipv6");
}

function isBlockedAddress(address: string): boolean {
  // IPv4 を IPv6 で書いたもの（::ffff:10.0.0.1 など）は IPv4 として確かめる
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)?.[1];
  if (mapped) return isBlockedAddress(mapped);
  if (/^::ffff:/i.test(address)) return true;
  const family = isIP(address);
  if (family === 4) return blocked.check(address, "ipv4");
  if (family === 6) return blocked.check(address, "ipv6");
  return true;
}

/** 名前解決のたびに、内部のアドレスでないかを確かめる（DNS の付け替えにも効く） */
function safeLookup(
  hostname: string,
  options: { all?: boolean; family?: number | string },
  callback: (
    err: NodeJS.ErrnoException | null,
    address: string | LookupAddress[],
    family?: number,
  ) => void,
) {
  dnsLookup(hostname, { all: true }, (err, addresses) => {
    if (err) return callback(err, "");
    const list = addresses as LookupAddress[];
    if (list.length === 0 || list.some((a) => isBlockedAddress(a.address))) {
      return callback(Object.assign(new Error("blocked address"), { code: "EBLOCKED" }), "");
    }
    if (options.all) return callback(null, list);
    callback(null, list[0].address, list[0].family);
  });
}

type Page = { status: number; location: string | null; contentType: string; body: Buffer | null };

function request(url: URL): Promise<Page> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const req = client.request(
      url,
      {
        method: "GET",
        lookup: safeLookup as unknown as typeof dnsLookup,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; CampGuildRecipeImport/1.0)",
          "Accept-Language": "ja",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Encoding": "gzip, deflate, br",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const location = typeof res.headers.location === "string" ? res.headers.location : null;
        const contentType = String(res.headers["content-type"] ?? "");
        if (status < 200 || status >= 300 || !/html/i.test(contentType)) {
          res.resume();
          resolve({ status, location, contentType, body: null });
          return;
        }
        const encoding = String(res.headers["content-encoding"] ?? "").toLowerCase();
        const stream =
          encoding === "gzip"
            ? res.pipe(zlib.createGunzip())
            : encoding === "deflate"
              ? res.pipe(zlib.createInflate())
              : encoding === "br"
                ? res.pipe(zlib.createBrotliDecompress())
                : res;
        const chunks: Buffer[] = [];
        let size = 0;
        stream.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) {
            req.destroy();
            resolve({ status, location, contentType, body: Buffer.concat(chunks) });
            return;
          }
          chunks.push(chunk);
        });
        stream.on("end", () =>
          resolve({ status, location, contentType, body: Buffer.concat(chunks) }),
        );
        stream.on("error", reject);
      },
    );
    req.setTimeout(TIMEOUT_MS, () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end();
  });
}

function decode(body: Buffer, contentType: string): string {
  const head = body.subarray(0, 4096).toString("latin1");
  const charset =
    contentType.match(/charset=["']?([\w-]+)/i)?.[1] ??
    head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ??
    "utf-8";
  try {
    return new TextDecoder(charset.toLowerCase()).decode(body);
  } catch {
    return new TextDecoder("utf-8").decode(body);
  }
}

/** ページを読み、Recipe を取り出す */
export async function importRecipe(start: URL): Promise<RecipeImportResult> {
  let url = new URL(start);
  url.hash = "";
  let page: Page | null = null;
  try {
    const deadline = AbortSignal.timeout(TIMEOUT_MS * 2);
    // 転送は 4 回まで。転送先も同じように確かめる
    for (let i = 0; i < 5; i++) {
      if (deadline.aborted) throw new Error("timeout");
      page = await request(url);
      if (page.status >= 300 && page.status < 400 && page.location) {
        const next = toFetchableUrl(new URL(page.location, url).toString());
        if (!next) return { ok: false, error: "このページは読み取れませんでした" };
        next.hash = "";
        url = next;
        continue;
      }
      break;
    }
  } catch {
    return {
      ok: false,
      error: "ページを開けませんでした。URL を確かめるか、時間をおいてお試しください",
    };
  }
  if (!page?.body) {
    return { ok: false, error: "ページを開けませんでした。URL を確かめてください" };
  }

  const html = decode(page.body, page.contentType);
  const storedUrl = start.toString().slice(0, 500);
  const recipe = parseRecipe(html, storedUrl) ?? parsePageInfo(html, storedUrl);
  if (!recipe) return { ok: false, error: "このページは読み取れませんでした" };
  return { ok: true, recipe };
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

/** Recipe がないページ：料理名（ページのタイトル）と写真だけ */
function parsePageInfo(html: string, url: string): ImportedRecipe | null {
  const meta = (key: string) => {
    for (const tag of html.matchAll(/<meta\s[^>]*>/gi)) {
      const t = tag[0];
      const name = t.match(/(?:property|name)=["']([^"']+)["']/i)?.[1];
      if (name?.toLowerCase() === key) return t.match(/content=["']([^"']*)["']/i)?.[1] ?? null;
    }
    return null;
  };
  const rawTitle =
    meta("og:title") ?? meta("twitter:title") ?? html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1];
  // 「… | サイト名」のサイト名は外す
  const title = clean(rawTitle ?? "")
    .split(/\s+[|｜]\s+|｜/)[0]
    .trim()
    .slice(0, 100);
  if (!title) return null;
  const image = meta("og:image") ?? meta("twitter:image");
  return {
    title,
    url,
    imageUrl: image ? imageOf(clean(image)) : null,
    servings: null,
    ingredients: [],
  };
}

/**
 * 貼り付けた材料の文章を 1 行ずつ材料にする。
 * 「鶏もも肉 300g」「鶏もも肉……300g」「鶏もも肉：300g」のほか、名前と分量が別の行でもよい
 */
export function parseIngredientText(text: string): { name: string; amount: string | null }[] {
  const result: { name: string; amount: string | null }[] = [];
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/^[\s\u3000・●○◆◇■□★☆※\-*>]+/, "").trim())
    .filter(Boolean);
  for (const line of lines) {
    // 見出し（「材料」「材料（2人分）」など）は飛ばす
    if (/^[【\[(（]?材料/.test(line) && line.length <= 16) continue;
    if (/^(作り方|手順)/.test(line)) break;
    const parts = line.split(/\s*(?:\t|…+|‥+|\.{3,}|・{2,}|：|:|[\s\u3000]+)\s*/);
    const name = parts[0]?.trim() ?? "";
    const rest = parts.slice(1).join(" ").trim();
    const prev = result[result.length - 1];
    // 分量だけの行は、ひとつ前の材料の分量にする
    if (prev && !prev.amount && !rest && looksLikeAmount(line)) {
      prev.amount = line.slice(0, 40);
      continue;
    }
    if (!name) continue;
    result.push({ name: name.slice(0, 80), amount: rest ? rest.slice(0, 40) : null });
    if (result.length >= MAX_INGREDIENTS) break;
  }
  return result;
}

function looksLikeAmount(text: string): boolean {
  return /^([0-9０-９½⅓¼]|大さじ|小さじ|少々|適量|適宜|ひとつまみ|ひとかけ|お好みで|各|約|半)/.test(
    text,
  );
}
