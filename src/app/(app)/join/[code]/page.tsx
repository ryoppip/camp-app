import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth";
import { previewGuildByCode } from "@/lib/data/guilds";
import { formatInviteCode } from "@/lib/invite";
import { inviteCodeSchema } from "@/lib/validators";
import { JoinButton } from "./join-button";

export const metadata: Metadata = { title: "ギルドに参加" };

export default function JoinPage({ params }: PageProps<"/join/[code]">) {
  return (
    <div className="mx-auto w-full max-w-xl">
      <Suspense fallback={<JoinSkeleton />}>
        <JoinContent params={params} />
      </Suspense>
    </div>
  );
}

async function JoinContent({ params }: { params: PageProps<"/join/[code]">["params"] }) {
  await getCurrentUser();
  const { code: rawCode } = await params;
  const parsed = inviteCodeSchema.safeParse(decodeURIComponent(rawCode));
  const guild = parsed.success ? await previewGuildByCode(parsed.data) : null;

  if (!parsed.success || !guild) {
    return (
      <div className="flex flex-col gap-4 pt-6 text-center">
        <h1 className="font-heading text-xl font-bold text-ink">
          招待キーが見つかりません
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          キーが間違っているか、再発行されて古いキーが使えなくなっている可能性があります。招待してくれた友達に確認してください。
        </p>
        <Button asChild variant="outline" size="lg" className="mt-2 h-12 bg-card">
          <Link href="/guilds/join">招待キーを入力し直す</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col pt-4">
      <p className="text-center text-xs font-medium tracking-widest text-ember">
        ギルドへの招待
      </p>
      <div className="mt-6 flex flex-col items-center rounded-2xl border border-border bg-card px-6 py-8 text-center">
        <span
          aria-hidden
          className="flex size-16 items-center justify-center rounded-xl bg-forest font-heading text-2xl font-bold text-paper"
        >
          {Array.from(guild.name)[0]}
        </span>
        <h1 className="mt-4 font-heading text-2xl font-bold text-ink">{guild.name}</h1>
        {guild.description && (
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {guild.description}
          </p>
        )}
        <p className="mt-4 flex items-center gap-1 text-sm text-muted-foreground">
          <Users className="size-4" aria-hidden />
          メンバー {guild.memberCount}人
        </p>
        <p className="mt-1 font-mono text-xs tracking-widest text-muted-foreground">
          {formatInviteCode(parsed.data)}
        </p>
      </div>

      <div className="mt-8">
        {guild.isMember ? (
          <div className="flex flex-col gap-3 text-center">
            <p className="text-sm text-muted-foreground">すでにこのギルドのメンバーです。</p>
            <Button asChild size="lg" className="h-12">
              <Link href={`/guilds/${guild.id}`}>ギルドを開く</Link>
            </Button>
          </div>
        ) : (
          <JoinButton code={parsed.data} />
        )}
      </div>
    </div>
  );
}

function JoinSkeleton() {
  return (
    <div className="flex flex-col gap-6 pt-10" aria-hidden>
      <Skeleton className="h-56 w-full rounded-2xl" />
      <Skeleton className="h-12 w-full" />
    </div>
  );
}
