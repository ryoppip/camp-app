import Link from "next/link";
import { Suspense } from "react";
import { Tent } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/app/user-avatar";
import { getCurrentUser } from "@/lib/auth";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-border/70 bg-paper/90 px-5 backdrop-blur">
        <Link href="/home" className="inline-flex items-center gap-2">
          <Tent className="size-5 text-forest" aria-hidden />
          <span className="text-sm font-bold tracking-[0.2em] text-forest">
            CAMP GUILD
          </span>
        </Link>
        <Suspense fallback={<Skeleton className="size-8 rounded-full" />}>
          <HeaderUser />
        </Suspense>
      </header>
      <main className="flex flex-1 flex-col px-5 pt-6 pb-16">{children}</main>
    </div>
  );
}

async function HeaderUser() {
  const user = await getCurrentUser();
  return (
    <Link href="/me" aria-label="マイページ" className="rounded-full">
      <UserAvatar
        name={user.displayName}
        src={user.avatarUrl}
        seed={user.id}
        className="size-8"
      />
    </Link>
  );
}
