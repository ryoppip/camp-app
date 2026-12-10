import Link from "next/link";
import { Tent } from "lucide-react";

/** プライバシーポリシー・利用規約（ログインしなくても読める） */
export default function LegalLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-6">
      <header className="py-5">
        <Link href="/" className="inline-flex items-center gap-2">
          <Tent className="size-5 text-forest" aria-hidden />
          <span className="text-sm font-bold tracking-[0.2em] text-forest">CAMP GUILD</span>
        </Link>
      </header>
      <main className="flex-1 pt-4 pb-16 text-sm leading-relaxed text-ink [&_h1]:font-heading [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mt-8 [&_h2]:font-heading [&_h2]:text-lg [&_h2]:font-bold [&_li]:mt-1 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </main>
      <footer className="flex justify-center gap-4 py-6 text-xs text-muted-foreground">
        <Link href="/privacy" className="underline underline-offset-4">
          プライバシーポリシー
        </Link>
        <Link href="/terms" className="underline underline-offset-4">
          利用規約
        </Link>
      </footer>
    </div>
  );
}
