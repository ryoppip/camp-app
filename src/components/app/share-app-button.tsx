"use client";

import { Copy, Share2, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const appUrl = () => `${window.location.origin}/`;
const shareText = () =>
  [
    "キャンプの計画アプリ「CAMP GUILD」使ってみて！🏕️",
    "日程調整・持ち物・割り勘・思い出をまとめてできるよ",
  ].join("\n");

/** アプリそのものを友達に紹介する（ヘッダーのマイページの横） */
export function ShareAppButton() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 gap-1 rounded-full px-2.5 text-forest"
          aria-label="このアプリを友達に紹介する"
        >
          <Share2 className="size-4" aria-hidden />
          <span className="text-xs">共有</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          CAMP GUILD を友達に紹介する
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() =>
            window.open(
              `https://line.me/R/share?text=${encodeURIComponent(`${shareText()}\n${appUrl()}`)}`,
              "_blank",
              "noopener,noreferrer",
            )
          }
        >
          <span
            className="flex size-4 items-center justify-center rounded-sm bg-[#06C755] text-[9px] font-bold text-white"
            aria-hidden
          >
            L
          </span>
          LINE で送る
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={async () => {
            try {
              await navigator.clipboard.writeText(appUrl());
              toast.success("アプリの URL をコピーしました");
            } catch {
              toast.error("コピーできませんでした");
            }
          }}
        >
          <Copy aria-hidden />
          URL をコピー
        </DropdownMenuItem>
        {typeof navigator !== "undefined" && "share" in navigator && (
          <DropdownMenuItem
            onSelect={() => {
              navigator
                .share({ title: "CAMP GUILD", text: shareText(), url: appUrl() })
                .catch(() => {
                  // 共有の画面を閉じただけなら何もしない
                });
            }}
          >
            <Smartphone aria-hidden />
            その他の方法で共有
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
