import type { MetadataRoute } from "next";

/** ホーム画面に追加したとき（PWA）の設定 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CAMP GUILD",
    short_name: "CAMP GUILD",
    description: "友達とのキャンプの企画・日程調整・準備・思い出をひとつに。",
    lang: "ja",
    start_url: "/home",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#faf8f3",
    theme_color: "#2f4a3a",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
