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
