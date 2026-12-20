import Link from "next/link";
import { Suspense } from "react";
import { Tent } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { ShareAppButton } from "@/components/app/share-app-button";
import { UserAvatar } from "@/components/app/user-avatar";
import { getCurrentUser } from "@/lib/auth";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    // 村（ホーム）の景色は画面の端まで広がるので、横にはみ出した分を切る
    <div className="flex w-full flex-1 flex-col overflow-x-clip">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-5 lg:px-8">
          <Link href="/home" className="inline-flex items-center gap-2">
            <Tent className="size-5 text-forest" aria-hidden />
            <span className="text-sm font-bold tracking-[0.2em] text-forest">CAMP GUILD</span>
          </Link>
          <div className="flex items-center gap-2">
            <ShareAppButton />
            <Suspense fallback={<Skeleton className="size-8 rounded-full" />}>
              <HeaderUser />
            </Suspense>
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pt-6 pb-16 lg:px-8">
        {children}
      </main>
    </div>
  );
}

async function HeaderUser() {
  const user = await getCurrentUser();
  return (
    <Link href="/me" aria-label="マイページ" className="rounded-full">
      <UserAvatar name={user.displayName} src={user.avatarUrl} seed={user.id} className="size-8" />
    </Link>
  );
}
