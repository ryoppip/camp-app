"use client";

import { useState, useTransition } from "react";
import { Loader2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deleteAccount } from "../../(auth)/actions";

/** アカウントの削除。押すと注意書きを開き、もう一度押して確定する */
export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <Button
        type="button"
        variant="ghost"
        className="h-11 w-full text-muted-foreground hover:text-destructive"
        onClick={() => setOpen(true)}
      >
        アカウントを削除
      </Button>
    );
  }

  return (
    <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4">
      <p className="flex items-center gap-2 font-medium text-destructive">
        <TriangleAlert className="size-4" aria-hidden />
        アカウントを削除しますか？
      </p>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink/80">
        <li>ログインできなくなり、元に戻せません。</li>
        <li>参加しているギルドとクエストから抜け、日程の回答も消えます。</li>
        <li>
          あなたがオーナーのギルドや依頼主のクエストは、ほかのメンバーに引き継がれます。ほかに誰もいない場合は削除されます。
        </li>
      </ul>
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="mt-4 flex flex-col gap-2">
        <Button
          type="button"
          variant="destructive"
          className="h-11"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              const result = await deleteAccount();
              if (result?.error) setError(result.error);
            })
          }
        >
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          削除する
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="h-11"
          disabled={pending}
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
        >
          やめる
        </Button>
      </div>
    </div>
  );
}
