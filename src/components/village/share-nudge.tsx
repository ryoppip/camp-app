"use client";

import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/** 日程の回答をお願いするメッセージを LINE で送る・コピーする */
export function ShareNudge({
  villageName,
  path,
  unansweredNames,
}: {
  villageName: string;
  /** 回答ページのパス（例: /villages/xxx/schedule） */
  path: string;
  unansweredNames: string[];
}) {
  const message = () => {
    const url = `${window.location.origin}${path}`;
    const who =
      unansweredNames.length > 0 ? `\n（まだの人：${unansweredNames.join("、")}）` : "";
    return `「${villageName}」の日程調整の回答をお願いします！${who}\n${url}`;
  };

  return (
    <div className="grid grid-cols-2 gap-2">
      <Button
        type="button"
        className="h-11 bg-[#06C755] text-white hover:bg-[#05b34c]"
        onClick={() =>
          window.open(
            `https://line.me/R/share?text=${encodeURIComponent(message())}`,
            "_blank",
            "noopener,noreferrer",
          )
        }
      >
        LINEで催促
      </Button>
      <Button
        type="button"
        variant="outline"
        className="h-11 bg-card"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(message());
            toast.success("メッセージをコピーしました");
          } catch {
            toast.error("コピーできませんでした");
          }
        }}
      >
        <Copy aria-hidden />
        文面をコピー
      </Button>
    </div>
  );
}
