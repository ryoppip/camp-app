"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** 予期しないエラーのときの画面（error.tsx から使う） */
export function ErrorView({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : null;

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <p className="text-xs font-medium tracking-widest text-ember">ERROR</p>
      <h1 className="mt-3 font-heading text-2xl font-bold text-ink">うまく表示できませんでした</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        通信が不安定か、一時的な問題が起きたようです。少し待ってから、もう一度お試しください。
      </p>
      <Button size="lg" className="mt-8 h-12 w-full" onClick={() => retry()}>
        <RotateCw aria-hidden />
        もう一度読み込む
      </Button>
      <Button asChild variant="ghost" className="mt-2">
        <Link href="/home">村へ戻る</Link>
      </Button>
      {digest && <p className="mt-6 text-[10px] text-muted-foreground/60">エラー番号：{digest}</p>}
    </div>
  );
}
