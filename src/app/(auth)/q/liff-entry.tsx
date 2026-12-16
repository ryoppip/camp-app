"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { initLiff } from "@/lib/liff";

/** liff.line.me/<ID>/<クエストID>/<招待キー> → /q?liff.state=/<クエストID>/<招待キー> → 招待ページ */
export function LiffEntry() {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const state = new URLSearchParams(window.location.search).get("liff.state");
    const target = state && /^\/[\w-]+\/[\w-]+/.test(state) ? `/q${state}` : null;
    let done = false;
    initLiff()
      .catch((error) => console.warn("[liff]", error))
      .finally(() => {
        // liff.init が移動しなかったときは自分で進める
        if (done) return;
        done = true;
        if (target && window.location.pathname === "/q") window.location.replace(target);
        else if (!target) setFailed(true);
      });
    return () => {
      done = true;
    };
  }, []);

  if (failed) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="font-heading text-2xl font-bold text-ink">リンクが使えません</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          招待リンクが正しくないようです。送ってくれた人に、もう一度リンクを送ってもらってください。
        </p>
        <Link href="/" className="text-sm text-forest underline underline-offset-4">
          トップへ
        </Link>
      </div>
    );
  }
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      招待ページを開いています…
    </p>
  );
}
