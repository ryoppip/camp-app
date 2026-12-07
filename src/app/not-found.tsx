import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <p className="text-xs font-medium tracking-widest text-ember">404</p>
      <h1 className="mt-3 font-heading text-2xl font-bold text-ink">ページが見つかりません</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        URL が間違っているか、このページを見る権限がない可能性があります。
      </p>
      <Button asChild size="lg" className="mt-8 h-12 w-full">
        <Link href="/home">ホームへ戻る</Link>
      </Button>
    </div>
  );
}
