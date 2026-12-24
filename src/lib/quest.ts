import type { Enums } from "@/types/database";

export type QuestStatus = Enums<"quest_status">;
export type ScheduleMode = Enums<"schedule_mode">;

export const QUEST_STATUS_LABEL: Record<QuestStatus, string> = {
  planning: "日程調整中",
  scheduled: "日程決定",
  preparing: "準備中",
  cleared: "クリア",
};

export const SCHEDULE_MODE_LABEL: Record<ScheduleMode, string> = {
  fixed: "日程を決めて募集",
  poll: "参加者で日程調整",
};

/** 泊まりか日帰りか（依頼書を作るときに選ぶ） */
export type StayType = "overnight" | "day";

export const STAY_LABEL: Record<StayType, string> = {
  overnight: "キャンプ（泊まり）",
  day: "デイキャンプ（日帰り）",
};

export const stayOf = (q: { isDayTrip: boolean }): StayType => (q.isDayTrip ? "day" : "overnight");

/** クエストの進み具合（概要のステップ表示） */
export const QUEST_STAGES = [
  { status: "planning", label: "日程調整" },
  { status: "scheduled", label: "日程決定" },
  { status: "preparing", label: "準備" },
  { status: "cleared", label: "クリア" },
] as const satisfies { status: QuestStatus; label: string }[];

/** 掲示板に出す受付の状態 */
export function recruitLabel(q: {
  status: QuestStatus;
  recruiting: boolean;
  capacity: number | null;
  memberCount: number;
}): { label: string; open: boolean } {
  if (q.status === "cleared") return { label: "クリア", open: false };
  if (!q.recruiting) return { label: "締切", open: false };
  if (q.capacity !== null && q.memberCount >= q.capacity) return { label: "満員", open: false };
  return { label: "受付中", open: true };
}

/** いま有効な回答の期限（日程調整中のときだけ。決めていなければ null） */
export function activeDeadline(q: {
  scheduleMode: ScheduleMode;
  status: QuestStatus;
  answerDeadline: string | null;
}): string | null {
  return q.scheduleMode === "poll" && q.status === "planning" ? q.answerDeadline : null;
}
