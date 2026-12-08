import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validators";
import type { Enums } from "@/types/database";

export type GuildSummary = {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
  role: Enums<"guild_role">;
};

export type GuildMember = {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  role: Enums<"guild_role">;
  joinedAt: string;
};

export type GuildDetail = {
  id: string;
  name: string;
  description: string | null;
  inviteCode: string;
  createdAt: string;
  members: GuildMember[];
  myRole: Enums<"guild_role">;
};

/** 自分が所属しているギルドの一覧（参加が新しい順）。1回のリクエスト内では結果を使い回す */
export const listMyGuilds = cache(async (userId: string): Promise<GuildSummary[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("guild_members")
    .select("role, joined_at, guilds ( id, name, description, guild_members ( count ) )")
    .eq("user_id", userId)
    .order("joined_at", { ascending: false });

  if (error) throw error;

  return data.flatMap((row) => {
    const guild = row.guilds;
    if (!guild) return [];
    return [
      {
        id: guild.id,
        name: guild.name,
        description: guild.description,
        memberCount: guild.guild_members[0]?.count ?? 0,
        role: row.role,
      },
    ];
  });
});

/** ギルドの詳細。見つからない・メンバーでない場合は null（RLS で見えない） */
export async function getGuild(
  guildId: string,
  userId: string,
): Promise<GuildDetail | null> {
  if (!uuidSchema.safeParse(guildId).success) return null;

  const supabase = await createClient();
  const [guildResult, membersResult] = await Promise.all([
    supabase
      .from("guilds")
      .select("id, name, description, invite_code, created_at")
      .eq("id", guildId)
      .maybeSingle(),
    supabase
      .from("guild_members")
      .select("user_id, role, joined_at, profiles ( display_name, avatar_url )")
      .eq("guild_id", guildId)
      .order("joined_at", { ascending: true }),
  ]);

  if (guildResult.error) throw guildResult.error;
  if (membersResult.error) throw membersResult.error;
  const guild = guildResult.data;
  if (!guild) return null;

  const members: GuildMember[] = membersResult.data.map((m) => ({
    userId: m.user_id,
    displayName: m.profiles?.display_name ?? "メンバー",
    avatarUrl: m.profiles?.avatar_url ?? null,
    role: m.role,
    joinedAt: m.joined_at,
  }));

  const me = members.find((m) => m.userId === userId);
  if (!me) return null;

  // オーナーを先頭に
  members.sort((a, b) => (a.role === b.role ? 0 : a.role === "owner" ? -1 : 1));

  return {
    id: guild.id,
    name: guild.name,
    description: guild.description,
    inviteCode: guild.invite_code,
    createdAt: guild.created_at,
    members,
    myRole: me.role,
  };
}

export type GuildPreview = {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
  isMember: boolean;
};

/** 招待キーからギルドの概要を取得（参加前の確認画面用） */
export async function previewGuildByCode(code: string): Promise<GuildPreview | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("preview_guild_by_code", { p_code: code });
  if (error) throw error;
  const row = data[0];
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    memberCount: row.member_count,
    isMember: row.is_member,
  };
}
