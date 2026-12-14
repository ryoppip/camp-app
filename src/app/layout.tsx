import type { Metadata, Viewport } from "next";
import { Noto_Sans_JP, Shippori_Mincho } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const notoSansJp = Noto_Sans_JP({
  variable: "--font-noto-sans-jp",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  display: "swap",
});

// クエスト名などの見出しにだけ使う明朝体
const shipporiMincho = Shippori_Mincho({
  variable: "--font-shippori-mincho",
  subsets: ["latin"],
  weight: ["500", "700"],
  display: "swap",
});

const description =
  "仲間と集まり、冒険を計画し、思い出を残そう。友達とのキャンプの企画・日程調整・準備・思い出をひとつに。";

// OGP の画像などの URL の基準。Vercel では本番のドメインを使う
const siteUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "CAMP GUILD",
    template: "%s | CAMP GUILD",
  },
  description,
  applicationName: "CAMP GUILD",
  appleWebApp: { capable: true, title: "CAMP GUILD", statusBarStyle: "default" },
  openGraph: {
    type: "website",
    siteName: "CAMP GUILD",
    locale: "ja_JP",
    title: "CAMP GUILD",
    description,
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#2f4a3a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ja"
      className={`${notoSansJp.variable} ${shipporiMincho.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        {children}
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
