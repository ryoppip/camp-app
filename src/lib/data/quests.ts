import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validators";
import type { DateAnswer } from "@/lib/schedule";
import type { QuestStatus, ScheduleMode } from "@/lib/quest";
import type { Enums } from "@/types/database";

export type QuestMember = {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  role: Enums<"quest_role">;
};

/** 掲示板に貼る1枚分 */
export type QuestSummary = {
  id: string;
  guildId: string;
  guildName?: string;
  title: string;
  scheduleMode: ScheduleMode;
  status: QuestStatus;
  recruiting: boolean;
  capacity: number | null;
  startDate: string | null;
  endDate: string | null;
  /** デイキャンプ（日帰り） */
  isDayTrip: boolean;
  createdAt: string;
  leader: QuestMember | null;
  members: QuestMember[];
  isMine: boolean;
};

const SUMMARY_COLUMNS =
  "id, guild_id, title, schedule_mode, status, recruiting, capacity, start_date, end_date, is_day_trip, created_at, guilds ( name ), quest_members ( user_id, role, joined_at, profiles ( display_name, avatar_url ) )";

type SummaryRow = {
  id: string;
  guild_id: string;
  title: string;
  schedule_mode: ScheduleMode;
  status: QuestStatus;
  recruiting: boolean;
  capacity: number | null;
  start_date: string | null;
  end_date: string | null;
  is_day_trip: boolean;
  created_at: string;
  guilds: { name: string } | null;
  quest_members: {
    user_id: string;
    role: Enums<"quest_role">;
    joined_at: string;
    profiles: { display_name: string; avatar_url: string | null } | null;
  }[];
};

function toMembers(rows: SummaryRow["quest_members"]): QuestMember[] {
  return [...rows]
    .sort((a, b) => a.joined_at.localeCompare(b.joined_at))
    .map((m) => ({
      userId: m.user_id,
      displayName: m.profiles?.display_name ?? "メンバー",
      avatarUrl: m.profiles?.avatar_url ?? null,
      role: m.role,
    }))
    .sort((a, b) => (a.role === b.role ? 0 : a.role === "leader" ? -1 : 1));
}

function toSummary(row: SummaryRow, userId: string): QuestSummary {
  const members = toMembers(row.quest_members);
  return {
    id: row.id,
    guildId: row.guild_id,
    guildName: row.guilds?.name,
    title: row.title,
    scheduleMode: row.schedule_mode,
    status: row.status,
    recruiting: row.recruiting,
    capacity: row.capacity,
    startDate: row.start_date,
    endDate: row.end_date,
    isDayTrip: row.is_day_trip,
    createdAt: row.created_at,
    leader: members.find((m) => m.role === "leader") ?? null,
    members,
    isMine: members.some((m) => m.userId === userId),
  };
}

/** ギルドの掲示板（新しい順） */
export async function listGuildQuests(guildId: string, userId: string): Promise<QuestSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quests")
    .select(SUMMARY_COLUMNS)
    .eq("guild_id", guildId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data as SummaryRow[]).map((row) => toSummary(row, userId));
}

/** 自分が受注している、クリアしていないクエスト（村＝ホームに出す） */
export async function listMyActiveQuests(userId: string): Promise<QuestSummary[]> {
  const supabase = await createClient();
  const { data: mine, error: mineError } = await supabase
    .from("quest_members")
    .select("quest_id")
    .eq("user_id", userId);
  if (mineError) throw mineError;
  if (mine.length === 0) return [];

  const { data, error } = await supabase
    .from("quests")
    .select(SUMMARY_COLUMNS)
    .in(
      "id",
      mine.map((m) => m.quest_id),
    )
    .neq("status", "cleared")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data as SummaryRow[]).map((row) => toSummary(row, userId));
}

export type QuestDetail = QuestSummary & {
  guildName: string;
  description: string | null;
  scheduleStep: 1 | 2;
  selectedPeriodId: string | null;
  /** 受注している場合の自分 */
  me: QuestMember | null;
  isLeader: boolean;
  /** ギルドのオーナー（依頼主でなくてもクエストを削除できる） */
  isGuildOwner: boolean;
  /** LINE で送る招待リンク（/q/<クエストID>/<ギルドの招待キー>） */
  invitePath: string;
  /** 決まったキャンプ場の候補 ID（未定なら null） */
  campsiteCandidateId: string | null;
  /** 日程調整の回答の期限（YYYY-MM-DD。決めていなければ null） */
  answerDeadline: string | null;
};

/**
 * クエストの詳細。ギルドのメンバーでなければ null（RLS で見えない）。
 * レイアウトとページの両方から呼ぶので、1回のリクエスト内では結果を使い回す。
 */
export const getQuest = cache(
  async (questId: string, userId: string): Promise<QuestDetail | null> => {
    if (!uuidSchema.safeParse(questId).success) return null;

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("quests")
      .select(
        `${SUMMARY_COLUMNS.replace("guilds ( name )", "guilds ( name, invite_code )")}, description, schedule_step, selected_period_id, campsite_candidate_id, answer_deadline`,
      )
      .eq("id", questId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;

    const row = data as unknown as SummaryRow & {
      guilds: { name: string; invite_code: string } | null;
      description: string | null;
      schedule_step: number;
      selected_period_id: string | null;
      campsite_candidate_id: string | null;
      answer_deadline: string | null;
    };
    const summary = toSummary(row, userId);
    const me = summary.members.find((m) => m.userId === userId) ?? null;
    const { data: membership } = await supabase
      .from("guild_members")
      .select("role")
      .eq("guild_id", summary.guildId)
      .eq("user_id", userId)
      .maybeSingle();

    return {
      ...summary,
      guildName: row.guilds?.name ?? "",
      description: row.description,
      scheduleStep: row.schedule_step === 2 ? 2 : 1,
      selectedPeriodId: row.selected_period_id,
      me,
      isLeader: me?.role === "leader",
      isGuildOwner: membership?.role === "owner",
      invitePath: `/q/${row.id}/${row.guilds?.invite_code ?? ""}`,
      campsiteCandidateId: row.campsite_candidate_id,
      answerDeadline: row.answer_deadline,
    };
  },
);

export type DateCandidate = {
  id: string;
  step: 1 | 2;
  parentId: string | null;
  label: string;
  startDate: string | null;
  endDate: string | null;
};

export type ScheduleResponse = {
  candidateId: string;
  userId: string;
  answer: DateAnswer;
  /** 行けない日（◎△ のときだけ） */
  ngDates: string[];
};

/** 日程候補と全員の回答 */
export const getSchedule = cache(
  async (
    questId: string,
  ): Promise<{ candidates: DateCandidate[]; responses: ScheduleResponse[] }> => {
    const supabase = await createClient();
    const [candidatesResult, responsesResult] = await Promise.all([
      supabase
        .from("date_candidates")
        .select("id, step, parent_id, label, start_date, end_date, sort_order, created_at")
        .eq("quest_id", questId)
        .order("sort_order", { ascending: true })
        .order("start_date", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: true }),
      supabase
        .from("date_responses")
        .select("candidate_id, user_id, answer, ng_dates")
        .eq("quest_id", questId),
    ]);
    if (candidatesResult.error) throw candidatesResult.error;
    if (responsesResult.error) throw responsesResult.error;

    return {
      candidates: candidatesResult.data.map((c) => ({
        id: c.id,
        step: c.step === 2 ? 2 : 1,
        parentId: c.parent_id,
        label: c.label,
        startDate: c.start_date,
        endDate: c.end_date,
      })),
      responses: responsesResult.data.map((r) => ({
        candidateId: r.candidate_id,
        userId: r.user_id,
        answer: r.answer,
        ngDates: r.ng_dates ?? [],
      })),
    };
  },
);

export type CampsiteCandidate = {
  id: string;
  name: string;
  url: string | null;
  /** 提案した人（依頼主か受注した人） */
  createdBy: string | null;
};
export type CampsiteVote = { userId: string; candidateId: string };

/** キャンプ場アンケートの候補と投票 */
export const getCampsitePoll = cache(
  async (questId: string): Promise<{ candidates: CampsiteCandidate[]; votes: CampsiteVote[] }> => {
    const supabase = await createClient();
    const [candidatesResult, votesResult] = await Promise.all([
      supabase
        .from("campsite_candidates")
        .select("id, name, url, created_by")
        .eq("quest_id", questId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase.from("campsite_votes").select("user_id, candidate_id").eq("quest_id", questId),
    ]);
    if (candidatesResult.error) throw candidatesResult.error;
    if (votesResult.error) throw votesResult.error;
    return {
      candidates: candidatesResult.data.map((c) => ({
        id: c.id,
        name: c.name,
        url: c.url,
        createdBy: c.created_by,
      })),
      votes: votesResult.data.map((v) => ({ userId: v.user_id, candidateId: v.candidate_id })),
    };
  },
);
