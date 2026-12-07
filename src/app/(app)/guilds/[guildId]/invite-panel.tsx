"use client";

import { useState, useTransition } from "react";
import { Copy, Link2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatInviteCode, inviteUrl } from "@/lib/invite";
import { regenerateInviteCode } from "../actions";

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error("コピーできませんでした");
  }
}

export function InvitePanel({
  guildId,
  guildName,
  initialCode,
  canRegenerate,
}: {
  guildId: string;
  guildName: string;
  initialCode: string;
  canRegenerate: boolean;
}) {
  const [code, setCode] = useState(initialCode);
  const [pending, startTransition] = useTransition();

  const link = () => inviteUrl(window.location.origin, code);
  const shareText = () =>
    `CAMP GUILD のギルド「${guildName}」に招待します。\nリンクを開いて参加してください。\n${link()}\n招待キー: ${formatInviteCode(code)}`;

  const shareToLine = () => {
    const url = `https://line.me/R/share?text=${encodeURIComponent(shareText())}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const regenerate = () => {
    if (
      !window.confirm(
        "招待キーを作り直します。今のキーと招待リンクは使えなくなります。よろしいですか？",
      )
    ) {
      return;
    }
    startTransition(async () => {
      const result = await regenerateInviteCode(guildId);
      if (result.code) {
        setCode(result.code);
        toast.success("新しい招待キーを発行しました");
      } else {
        toast.error(result.error ?? "再発行できませんでした");
      }
    });
  };

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <p className="text-xs font-medium tracking-widest text-muted-foreground">招待キー</p>
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="font-mono text-2xl font-medium tracking-[0.2em] text-ink">
          {formatInviteCode(code)}
        </p>
        <Button
          variant="ghost"
          size="icon"
          aria-label="招待キーをコピー"
          onClick={() => copy(formatInviteCode(code), "招待キーをコピーしました")}
        >
          <Copy aria-hidden />
        </Button>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button
          size="lg"
          className="h-11 bg-[#06C755] text-white hover:bg-[#05b34c]"
          onClick={shareToLine}
        >
          LINEで送る
        </Button>
        <Button
          size="lg"
          variant="outline"
          className="h-11"
          onClick={() => copy(shareText(), "招待メッセージをコピーしました")}
        >
          <Link2 aria-hidden />
          リンクをコピー
        </Button>
      </div>

      {canRegenerate && (
        <button
          type="button"
          onClick={regenerate}
          disabled={pending}
          className="mt-4 inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:underline disabled:opacity-50"
        >
          <RefreshCw className={pending ? "size-3 animate-spin" : "size-3"} aria-hidden />
          招待キーを再発行する
        </button>
      )}
    </div>
  );
}
