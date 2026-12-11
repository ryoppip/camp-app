import Link from "next/link";
import type { ReactNode } from "react";

/** ゲストにできないことを伝え、アカウント登録へ案内する */
export function GuestNotice({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3 text-sm leading-relaxed text-ink">
      <p>{children}</p>
      <p className="mt-1">
        <Link href="/me" className="font-medium text-forest underline underline-offset-4">
          アカウントを登録
        </Link>
        すると、ほかのクエストへの参加やギルド作りもできます。
      </p>
    </div>
  );
}
