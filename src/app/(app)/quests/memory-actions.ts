"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { MAX_PHOTOS_PER_UPLOAD, PHOTO_BUCKET } from "@/lib/memories";
import { createClient } from "@/lib/supabase/server";
import { formValues, uuidSchema, type FormState } from "@/lib/validators";
import type { ActionResult } from "./actions";

function errorMessage(message: string | undefined, fallback: string) {
  // DB が返す日本語のメッセージはそのまま見せる
  return message && /[ぁ-んァ-ン一-龥]/.test(message) ? message : fallback;
}

function isUuid(...values: string[]) {
  return values.every((v) => uuidSchema.safeParse(v).success);
}

function refresh(questId: string) {
  revalidatePath(`/quests/${questId}`, "layout");
  // ギルドの思い出（削除したクエストのアルバムも）
  revalidatePath("/guilds", "layout");
}

const photoFileSchema = z.object({
  path: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/),
  thumbPath: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}_t\.jpg$/),
  width: z.number().int().min(1).max(4000),
  height: z.number().int().min(1).max(4000),
});

/** アップロードし終えた写真を記録する */
export async function registerPhotos(
  questId: string,
  photos: { path: string; thumbPath: string; width: number; height: number }[],
): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId)) return { ok: false, error: "クエストが見つかりません" };
  const parsed = z.array(photoFileSchema).min(1).max(MAX_PHOTOS_PER_UPLOAD).safeParse(photos);
  if (
    !parsed.success ||
    parsed.data.some(
      (p) => !p.path.startsWith(`${questId}/`) || !p.thumbPath.startsWith(`${questId}/`),
    )
  ) {
    return { ok: false, error: "写真を保存できませんでした" };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("quest_photos").insert(
    parsed.data.map((p) => ({
      quest_id: questId,
      path: p.path,
      thumb_path: p.thumbPath,
      width: p.width,
      height: p.height,
    })),
  );
  if (error) {
    // 記録できなかったファイルは消しておく
    await supabase.storage
      .from(PHOTO_BUCKET)
      .remove(parsed.data.flatMap((p) => [p.path, p.thumbPath]));
    return { ok: false, error: errorMessage(error.message, "写真を保存できませんでした") };
  }
  refresh(questId);
  return { ok: true };
}

/** 写真を削除する（投稿した人・依頼主・ギルドのオーナー） */
export async function deletePhoto(questId: string, photoId: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId, photoId)) return { ok: false, error: "写真が見つかりません" };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quest_photos")
    .delete()
    .eq("id", photoId)
    .eq("quest_id", questId)
    .select("path, thumb_path");
  if (error) return { ok: false, error: "削除できませんでした" };
  if (data.length === 0) {
    return { ok: false, error: "削除できるのは、投稿した人・依頼主・ギルドのオーナーだけです" };
  }
  await supabase.storage.from(PHOTO_BUCKET).remove(data.flatMap((p) => [p.path, p.thumb_path]));
  refresh(questId);
  return { ok: true };
}

const noteSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "ひとことを入力してください")
    .max(1000, "1000文字以内で入力してください"),
});

/** ひとことを書く */
export async function addMemoryNote(
  questId: string,
  _prev: FormState & { savedAt?: number },
  formData: FormData,
): Promise<FormState & { savedAt?: number }> {
  await getCurrentUser();
  const values = formValues(formData, ["body"]);
  if (!isUuid(questId)) return { error: "クエストが見つかりません", values };
  const parsed = noteSchema.safeParse(values);
  if (!parsed.success) {
    return { fieldErrors: { body: [parsed.error.issues[0]?.message ?? ""] }, values };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("memory_notes")
    .insert({ quest_id: questId, body: parsed.data.body });
  if (error) {
    return {
      error: errorMessage(error.message, "書き込めるのは、このクエストに参加した人だけです"),
      values,
    };
  }
  refresh(questId);
  return { savedAt: Date.now() };
}

/** ひとことを削除する（書いた人・依頼主・ギルドのオーナー） */
export async function deleteMemoryNote(questId: string, noteId: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId, noteId)) return { ok: false, error: "見つかりません" };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memory_notes")
    .delete()
    .eq("id", noteId)
    .eq("quest_id", questId)
    .select("id");
  if (error) return { ok: false, error: "削除できませんでした" };
  if (data.length === 0)
    return { ok: false, error: "削除できるのは、書いた人・依頼主・ギルドのオーナーだけです" };
  refresh(questId);
  return { ok: true };
}
