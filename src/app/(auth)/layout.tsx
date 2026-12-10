import Link from "next/link";
import { Tent } from "lucide-react";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-6">
      <header className="py-5">
        <Link href="/" className="inline-flex items-center gap-2">
          <Tent className="size-5 text-forest" aria-hidden />
          <span className="text-sm font-bold tracking-[0.2em] text-forest">
            CAMP GUILD
          </span>
        </Link>
      </header>
      <main className="flex flex-1 flex-col pt-6 pb-12">{children}</main>
      <footer className="flex justify-center gap-4 pb-6 text-xs text-muted-foreground">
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
