import type { Enums } from "@/types/database";

export const VILLAGE_STATUS_LABEL: Record<Enums<"village_status">, string> = {
  planning: "日程調整中",
  scheduled: "日程決定",
  preparing: "準備中",
  finished: "思い出",
};

export const ATTENDANCE_LABEL: Record<Enums<"attendance_status">, string> = {
  going: "参加",
  undecided: "未定",
  not_going: "不参加",
};

/** 村の段階（ダッシュボードのステップ表示） */
export const VILLAGE_STAGES = [
  { status: "planning", label: "日程調整" },
  { status: "scheduled", label: "日程決定" },
  { status: "preparing", label: "準備" },
  { status: "finished", label: "思い出" },
] as const satisfies { status: Enums<"village_status">; label: string }[];
