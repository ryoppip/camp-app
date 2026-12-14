/**
 * LINE の LIFF（LINE の中で開くページ）。NEXT_PUBLIC_LIFF_ID があるときだけ使う。
 * LIFF アプリのエンドポイント URL は「https://<サイト>/q」にする。
 * 招待リンク /q/<クエストID>/<招待キー> は https://liff.line.me/<LIFF ID>/<クエストID>/<招待キー> になり、
 * LINE の中で開くと名前の欄に LINE の名前を入れておける。
 */
export const LIFF_ID = process.env.NEXT_PUBLIC_LIFF_ID ?? "";

/** 共有するリンク。招待リンクは LIFF の URL にする */
export function shareUrl(path: string): string {
  if (LIFF_ID && path.startsWith("/q/")) {
    return `https://liff.line.me/${LIFF_ID}/${path.slice("/q/".length)}`;
  }
  return `${window.location.origin}${path}`;
}

/** LIFF を初期化する（LIFF ID がなければ null） */
export async function initLiff() {
  if (!LIFF_ID) return null;
  const { default: liff } = await import("@line/liff");
  await liff.init({ liffId: LIFF_ID });
  return liff;
}

/** LINE の中で開いていれば、LINE の表示名を返す */
export async function lineDisplayName(): Promise<string | null> {
  try {
    const liff = await initLiff();
    if (!liff || !liff.isLoggedIn()) return null;
    const profile = await liff.getProfile();
    return profile.displayName.trim().slice(0, 30) || null;
  } catch (error) {
    console.warn("[liff]", error);
    return null;
  }
}
