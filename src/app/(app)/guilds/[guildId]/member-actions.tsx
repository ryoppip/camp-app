"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogOut, UserMinus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { leaveGuild } from "../actions";

/** ギルドを抜ける（オーナー以外）。抜けたら村へ戻る */
export function LeaveGuildButton({ guildId, guildName }: { guildId: string; guildName: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant="outline"
      className="h-11 w-full border-destructive/40 bg-card text-destructive hover:bg-destructive/5 hover:text-destructive"
      disabled={pending}
      onClick={() => {
        if (
          !window.confirm(
            `「${guildName}」を抜けますか？このギルドのクエストの受注も外れます（依頼主のクエストは、ほかの参加者に引き継ぎます）。もう一度入るには招待キーが必要です。`,
          )
        )
          return;
        startTransition(async () => {
          const result = await leaveGuild(guildId);
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          toast.success(`「${guildName}」を抜けました`);
          router.replace("/home");
        });
      }}
    >
      {pending ? <Loader2 className="animate-spin" aria-hidden /> : <LogOut aria-hidden />}
      このギルドを抜ける
    </Button>
  );
}

/** メンバーを外す（オーナーだけに表示） */
export function RemoveMemberButton({
  guildId,
  userId,
  displayName,
}: {
  guildId: string;
  userId: string;
  displayName: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="h-8 shrink-0 px-2 text-xs text-muted-foreground hover:text-destructive"
      disabled={pending}
      aria-label={`${displayName}さんをギルドから外す`}
      onClick={() => {
        if (
          !window.confirm(
            `${displayName}さんをギルドから外しますか？このギルドのクエストの受注も外れます（依頼主のクエストは、ほかの参加者に引き継ぎます）。`,
          )
        )
          return;
        startTransition(async () => {
          const result = await leaveGuild(guildId, userId);
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          toast.success(`${displayName}さんを外しました`);
          router.refresh();
        });
      }}
    >
      {pending ? (
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
      ) : (
        <UserMinus className="size-3.5" aria-hidden />
      )}
      外す
    </Button>
  );
}
