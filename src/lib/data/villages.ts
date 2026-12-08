import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validators";
import type { DateAnswer } from "@/lib/schedule";
import type { Enums, Tables } from "@/types/database";

export type VillageStatus = Enums<"village_status">;

export type VillageSummary = {
  id: string;
  guildId: string;
  guildName?: string;
  name: string;
  status: VillageStatus;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
};

function toSummary(
  v: Pick<
    Tables<"villages">,
    "id" | "guild_id" | "name" | "status" | "start_date" | "end_date" | "created_at"
  >,
): VillageSummary {
  return {
    id: v.id,
    guildId: v.guild_id,
    name: v.name,
    status: v.status,
    startDate: v.start_date,
    endDate: v.end_date,
    createdAt: v.created_at,
  };
}

/** ギルドの村一覧（新しい順） */
export async function listGuildVillages(guildId: string): Promise<VillageSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("villages")
    .select("id, guild_id, name, status, start_date, end_date, created_at")
    .eq("guild_id", guildId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map(toSummary);
}

/** 自分が参加している、終了していない村（ホームのショートカット用） */
export async function listMyActiveVillages(userId: string): Promise<VillageSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("village_members")
    .select(
      "villages!inner ( id, guild_id, name, status, start_date, end_date, created_at, guilds ( name ) )",
    )
    .eq("user_id", userId)
    .neq("villages.status", "finished");
  if (error) throw error;

  return data
    .map((row) => ({ ...toSummary(row.villages), guildName: row.villages.guilds?.name }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export type VillageMember = {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  role: Enums<"village_role">;
  attendance: Enums<"attendance_status">;
};

export type VillageDetail = {
  id: string;
  guildId: string;
  guildName: string;
  name: string;
  description: string | null;
  status: VillageStatus;
  scheduleStep: 1 | 2;
  selectedPeriodId: string | null;
  startDate: string | null;
  endDate: string | null;
  members: VillageMember[];
  me: VillageMember;
  isOrganizer: boolean;
};

/**
 * 村の詳細と参加者。参加者でなければ null（RLS で見えない）。
 * レイアウトとページの両方から呼ぶので、1回のリクエスト内では結果を使い回す。
 */
export const getVillage = cache(
  async (villageId: string, userId: string): Promise<VillageDetail | null> => {
    if (!uuidSchema.safeParse(villageId).success) return null;

    const supabase = await createClient();
    const [villageResult, membersResult] = await Promise.all([
      supabase
        .from("villages")
        .select(
          "id, guild_id, name, description, status, schedule_step, selected_period_id, start_date, end_date, guilds ( name )",
        )
        .eq("id", villageId)
        .maybeSingle(),
      supabase
        .from("village_members")
        .select("user_id, role, attendance, joined_at, profiles ( display_name, avatar_url )")
        .eq("village_id", villageId)
        .order("joined_at", { ascending: true }),
    ]);
    if (villageResult.error) throw villageResult.error;
    if (membersResult.error) throw membersResult.error;

    const v = villageResult.data;
    if (!v) return null;

    const members: VillageMember[] = membersResult.data
      .map((m) => ({
        userId: m.user_id,
        displayName: m.profiles?.display_name ?? "メンバー",
        avatarUrl: m.profiles?.avatar_url ?? null,
        role: m.role,
        attendance: m.attendance,
      }))
      // 企画者を先頭に
      .sort((a, b) => (a.role === b.role ? 0 : a.role === "organizer" ? -1 : 1));

    const me = members.find((m) => m.userId === userId);
    if (!me) return null;

    return {
      id: v.id,
      guildId: v.guild_id,
      guildName: v.guilds?.name ?? "",
      name: v.name,
      description: v.description,
      status: v.status,
      scheduleStep: v.schedule_step === 2 ? 2 : 1,
      selectedPeriodId: v.selected_period_id,
      startDate: v.start_date,
      endDate: v.end_date,
      members,
      me,
      isOrganizer: me.role === "organizer",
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
};

/** 日程候補と全員の回答 */
export const getSchedule = cache(
  async (
    villageId: string,
  ): Promise<{ candidates: DateCandidate[]; responses: ScheduleResponse[] }> => {
    const supabase = await createClient();
    const [candidatesResult, responsesResult] = await Promise.all([
      supabase
        .from("date_candidates")
        .select("id, step, parent_id, label, start_date, end_date, sort_order, created_at")
        .eq("village_id", villageId)
        .order("sort_order", { ascending: true })
        .order("start_date", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: true }),
      supabase
        .from("date_responses")
        .select("candidate_id, user_id, answer")
        .eq("village_id", villageId),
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
      })),
    };
  },
);
