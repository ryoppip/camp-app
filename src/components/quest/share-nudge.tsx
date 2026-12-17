"use client";

import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/**
 * LINE で仲間に知らせる・文面をコピーする。
 * - recruit: クエストを貼り出したことを知らせて受注を呼びかける
 * - answer : 日程調整の回答をお願いする
 * - decided: 決まった日程・場所・参加者を知らせる
 * - prepared: 準備の担当がそろったことと、誰が何を持っていくかを知らせる
 */
export function ShareNudge({
  kind,
  questTitle,
  path,
  names = [],
  details = [],
}: {
  kind: "recruit" | "answer" | "decided" | "prepared";
  questTitle: string;
  /** 開いてほしいページのパス（クエストの招待リンク: /q/<クエストID>/<招待キー>） */
  path: string;
  /** answer のとき、まだ回答していない人 */
  names?: string[];
  /** decided・prepared のとき、文面に入れる行（日程・場所・参加者、担当ごとの持ち物） */
  details?: string[];
}) {
  const message = () => {
    const url = `${window.location.origin}${path}`;
    // 友達に送る文面なので、くだけた言い方にする（アプリの用語は使わない）
    if (kind === "recruit") {
      return [
        `「${questTitle}」行こうよ！🏕️`,
        "行けそうな人はここから参加してね〜",
        "登録なしで、名前を入れるだけでOK👌",
        url,
      ].join("\n");
    }
    if (kind === "decided") {
      return [
        `「${questTitle}」の日程決まったよ！🎉`,
        "",
        ...details,
        "",
        "持っていくもの、ここから担当決めよ〜",
        url,
      ].join("\n");
    }
    if (kind === "prepared") {
      return [
        `「${questTitle}」の持ち物、担当ぜんぶ決まったよ！`,
        "",
        ...details,
        "",
        "自分の担当チェックしといてね👍",
        url,
      ].join("\n");
    }
    return [
      `「${questTitle}」の日程、行ける日を教えて〜🙏`,
      ...(names.length > 0 ? [`まだの人：${names.join("、")}`] : []),
      url,
    ].join("\n");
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
        {kind === "answer"
          ? "LINEで催促"
          : kind === "recruit"
            ? "LINEで募集する"
            : "LINEで知らせる"}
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
