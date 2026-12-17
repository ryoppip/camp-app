"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteGuild } from "../actions";

/** ギルドの削除（オーナーだけに表示）。取り消せないので、ギルド名の入力で確認する */
export function DeleteGuildPanel({
  guildId,
  guildName,
  questCount,
}: {
  guildId: string;
  guildName: string;
  questCount: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [pending, startTransition] = useTransition();
  const matches = typed.trim() === guildName;

  if (!open) {
    return (
      <Button
        type="button"
        variant="outline"
        className="h-11 w-full border-destructive/40 bg-card text-destructive hover:bg-destructive/5 hover:text-destructive"
        onClick={() => setOpen(true)}
      >
        <Trash2 aria-hidden />
        このギルドを削除する
      </Button>
    );
  }

  return (
    <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4">
      <p className="text-sm font-medium text-ink">ギルドを削除しますか？</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        メンバー全員がこのギルドに入れなくなり、
        {questCount > 0 ? `掲示板のクエスト${questCount}件と、` : ""}
        日程の回答、ギルドの思い出（写真とひとこと）もすべて消えます。元に戻すことはできません。
      </p>
      <div className="mt-4 flex flex-col gap-1.5">
        <Label htmlFor="confirm-guild-name" className="text-xs text-ink">
          確認のため、ギルド名「{guildName}」を入力してください
        </Label>
        <Input
          id="confirm-guild-name"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          className="h-11 bg-card text-base"
        />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-11 bg-card"
          disabled={pending}
          onClick={() => {
            setOpen(false);
            setTyped("");
          }}
        >
          やめる
        </Button>
        <Button
          type="button"
          variant="destructive"
          className="h-11"
          disabled={!matches || pending}
          onClick={() =>
            startTransition(async () => {
              const result = await deleteGuild(guildId);
              if (!result.ok) {
                toast.error(result.error);
                return;
              }
              toast.success(`「${guildName}」を削除しました`);
              router.replace("/home");
            })
          }
        >
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          削除する
        </Button>
      </div>
    </div>
  );
}
