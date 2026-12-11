"use client";

import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/**
 * LINE で仲間に知らせる・文面をコピーする。
 * - recruit: クエストを貼り出したことを知らせて受注を呼びかける
 * - answer : 日程調整の回答をお願いする
 */
export function ShareNudge({
  kind,
  questTitle,
  path,
  names = [],
}: {
  kind: "recruit" | "answer";
  questTitle: string;
  /** 開いてほしいページのパス（クエストの招待リンク: /q/<クエストID>/<招待キー>） */
  path: string;
  /** answer のとき、まだ回答していない人 */
  names?: string[];
}) {
  const message = () => {
    const url = `${window.location.origin}${path}`;
    if (kind === "recruit") {
      return `キャンプのクエスト「${questTitle}」を貼り出しました！\n行ける人はリンクから参加してください（登録なしで、名前だけで参加できます）。\n${url}`;
    }
    const who = names.length > 0 ? `\n（まだの人：${names.join("、")}）` : "";
    return `クエスト「${questTitle}」の日程調整の回答をお願いします！${who}\n${url}`;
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
        {kind === "recruit" ? "LINEで知らせる" : "LINEで催促"}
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
