"use client";

import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { daysUntil, formatDay } from "@/lib/schedule";

/** 日本時間の今日（'YYYY-MM-DD'） */
function todayInJapan(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * LINE で仲間に知らせる・文面をコピーする。
 * - recruit: クエストを貼り出したことを知らせて受注を呼びかける
 * - answer : 日程調整の回答をお願いする
 * - decided: 決まった日程・場所・参加者を知らせる
 * - prepared: 準備の担当がそろったことと、誰が何を持っていくかを知らせる
 * - money  : 割り勘をアプリでできることを知らせ、立て替えたお金の記録をお願いする
 * - settle : 割り勘の精算（誰が誰にいくら渡すか）を知らせる
 */
export function ShareNudge({
  kind,
  questTitle,
  path,
  names = [],
  details = [],
  deadline = null,
}: {
  kind: "recruit" | "answer" | "decided" | "prepared" | "money" | "settle";
  questTitle: string;
  /** 開いてほしいページのパス（クエストの招待リンク: /q/<クエストID>/<招待キー>） */
  path: string;
  /** answer のとき、まだ回答していない人 */
  names?: string[];
  /** decided・prepared のとき、文面に入れる行（日程・場所・参加者、担当ごとの持ち物） */
  details?: string[];
  /** recruit・answer のとき、日程調整の回答の期限（'YYYY-MM-DD'） */
  deadline?: string | null;
}) {
  const message = () => {
    const url = `${window.location.origin}${path}`;
    const left = deadline ? daysUntil(todayInJapan(), deadline) : null;
    // 友達に送る文面なので、くだけた言い方にする（アプリの用語は使わない）
    if (kind === "recruit") {
      return [
        `「${questTitle}」に行こう！🏕️`,
        "",
        "下のリンクから予定を合わせよう⛺",
        ...(deadline && left !== null && left >= 0
          ? [`📅 ${formatDay(deadline)}までに行ける日を入れてね`]
          : []),
        url,
      ].join("\n");
    }
    if (kind === "decided") {
      return [
        `「${questTitle}」の日程が決まったよ！🎉`,
        "",
        ...details,
        "",
        "下のリンクから準備を進めよう🎒",
        url,
      ].join("\n");
    }
    if (kind === "money") {
      return [
        `「${questTitle}」の割り勘、アプリでできるよ💰`,
        "",
        "キャンプ場代や買い出しなど、立て替えたお金があったら下のリンクから記録してね🧾",
        "誰が誰にいくら渡せばいいか、自動で計算するよ",
        ...(details.length > 0 ? ["", ...details] : []),
        "",
        url,
      ].join("\n");
    }
    if (kind === "settle") {
      return [
        `「${questTitle}」の割り勘を計算したよ！💰`,
        "",
        ...details,
        "",
        "下のリンクからくわしく見られるよ🧾",
        url,
      ].join("\n");
    }
    if (kind === "prepared") {
      return [
        `「${questTitle}」の持ち物の担当がそろったよ！👍`,
        "",
        ...details,
        "",
        "下のリンクから自分の担当を確認してね🎒",
        url,
      ].join("\n");
    }
    return [
      `「${questTitle}」の予定を合わせています🙏`,
      ...(deadline && left !== null
        ? [
            left < 0
              ? `📅 回答の期限（${formatDay(deadline)}）を過ぎちゃったので、早めにお願い！`
              : left === 0
                ? `📅 今日 ${formatDay(deadline)} が回答の期限だよ！`
                : `📅 ${formatDay(deadline)}までに回答してね（あと${left}日）`,
          ]
        : []),
      ...(names.length > 0 ? [`（まだの人：${names.join("、")}）`] : []),
      "",
      "下のリンクから行ける日を入れてね⛺",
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
