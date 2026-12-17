import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { PHOTO_BUCKET, type MemoryNote, type QuestPhoto } from "@/lib/memories";

/** 写真の署名付き URL の有効期間（秒） */
const URL_TTL = 60 * 60;

/** クエストの写真（古い順）。表示用に署名付き URL を付ける */
export const getQuestPhotos = cache(async (questId: string): Promise<QuestPhoto[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quest_photos")
    .select("id, path, thumb_path, width, height, caption, uploaded_by, created_at")
    .eq("quest_id", questId)
    .order("created_at");
  if (error) throw error;
  if (data.length === 0) return [];

  const paths = data.flatMap((p) => [p.path, p.thumb_path]);
  const { data: signed, error: signError } = await supabase.storage
    .from(PHOTO_BUCKET)
    .createSignedUrls(paths, URL_TTL);
  if (signError) throw signError;
  const urlOf = new Map(signed.map((s) => [s.path, s.signedUrl]));

  return data
    .filter((p) => urlOf.get(p.path))
    .map((p) => ({
      id: p.id,
      url: urlOf.get(p.path)!,
      thumbUrl: urlOf.get(p.thumb_path) ?? urlOf.get(p.path)!,
      width: p.width,
      height: p.height,
      caption: p.caption,
      uploadedBy: p.uploaded_by,
      createdAt: p.created_at,
    }));
});

/** クエストのひとこと（古い順） */
export const getMemoryNotes = cache(async (questId: string): Promise<MemoryNote[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memory_notes")
    .select("id, user_id, body, created_at, profiles ( display_name, avatar_url )")
    .eq("quest_id", questId)
    .order("created_at");
  if (error) throw error;
  return data.map((n) => ({
    id: n.id,
    userId: n.user_id,
    displayName: n.profiles?.display_name ?? "退会したメンバー",
    avatarUrl: n.profiles?.avatar_url ?? null,
    body: n.body,
    createdAt: n.created_at,
  }));
});

/** ギルドの思い出のアルバム（クエストごと。削除したクエストも含む） */
export type MemoryAlbum = {
  questId: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  /** クエストが残っているか（残っていればクエストの思い出のページへ） */
  questExists: boolean;
  photoCount: number;
  noteCount: number;
  /** 表紙に出す写真（新しい順に 4 枚まで） */
  covers: string[];
  /** いちばん新しい思い出の日時（並べる順） */
  latestAt: string;
};

/** ギルドの思い出をクエストごとにまとめる（新しい思い出があるものから） */
export const getGuildMemoryAlbums = cache(async (guildId: string): Promise<MemoryAlbum[]> => {
  const supabase = await createClient();
  const [photos, notes, quests, albums] = await Promise.all([
    supabase
      .from("quest_photos")
      .select("quest_id, thumb_path, created_at")
      .eq("guild_id", guildId)
      .order("created_at", { ascending: false }),
    supabase
      .from("memory_notes")
      .select("quest_id, created_at")
      .eq("guild_id", guildId)
      .order("created_at", { ascending: false }),
    supabase.from("quests").select("id, title, start_date, end_date").eq("guild_id", guildId),
    supabase
      .from("memory_albums")
      .select("quest_id, title, start_date, end_date")
      .eq("guild_id", guildId),
  ]);
  if (photos.error || notes.error) {
    // ギルドに思い出を残す前（マイグレーション前）なら空にする
    console.warn("[memories]", photos.error?.message ?? notes.error?.message);
    return [];
  }

  const meta = new Map<
    string,
    { title: string; startDate: string | null; endDate: string | null; exists: boolean }
  >();
  for (const a of albums.data ?? []) {
    meta.set(a.quest_id, {
      title: a.title,
      startDate: a.start_date,
      endDate: a.end_date,
      exists: false,
    });
  }
  for (const q of quests.data ?? []) {
    meta.set(q.id, { title: q.title, startDate: q.start_date, endDate: q.end_date, exists: true });
  }

  const byQuest = new Map<
    string,
    { photoCount: number; noteCount: number; covers: string[]; latestAt: string }
  >();
  const entry = (questId: string, at: string) => {
    const e = byQuest.get(questId) ?? { photoCount: 0, noteCount: 0, covers: [], latestAt: at };
    if (at > e.latestAt) e.latestAt = at;
    byQuest.set(questId, e);
    return e;
  };
  for (const p of photos.data) {
    const e = entry(p.quest_id, p.created_at);
    e.photoCount++;
    if (e.covers.length < 4) e.covers.push(p.thumb_path);
  }
  for (const n of notes.data) entry(n.quest_id, n.created_at).noteCount++;

  const coverPaths = [...byQuest.values()].flatMap((e) => e.covers);
  const urlOf = new Map<string, string>();
  if (coverPaths.length > 0) {
    const { data: signed } = await supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrls(coverPaths, URL_TTL);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urlOf.set(s.path, s.signedUrl);
  }

  return [...byQuest.entries()]
    .map(([questId, e]) => {
      const m = meta.get(questId);
      return {
        questId,
        title: m?.title ?? "削除したクエスト",
        startDate: m?.startDate ?? null,
        endDate: m?.endDate ?? null,
        questExists: m?.exists ?? false,
        photoCount: e.photoCount,
        noteCount: e.noteCount,
        covers: e.covers.map((p) => urlOf.get(p)).filter((u): u is string => Boolean(u)),
        latestAt: e.latestAt,
      };
    })
    .sort((a, b) => (b.startDate ?? b.latestAt).localeCompare(a.startDate ?? a.latestAt));
});

/** 削除したクエストのアルバムの題名と日程（ギルドのメンバーだけ見られる） */
export const getMemoryAlbum = cache(async (guildId: string, questId: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("memory_albums")
    .select("title, start_date, end_date")
    .eq("guild_id", guildId)
    .eq("quest_id", questId)
    .maybeSingle();
  return data;
});
