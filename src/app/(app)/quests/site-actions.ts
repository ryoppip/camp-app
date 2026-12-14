"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  campsiteSchema,
  fieldErrorsOf,
  formValues,
  siteSchema,
  uuidSchema,
  type FormState,
} from "@/lib/validators";
import type { ActionResult } from "./actions";

function errorMessage(message: string | undefined, fallback: string) {
  // DB が返す日本語のメッセージはそのまま見せる
  return message && /[ぁ-んァ-ン一-龥]/.test(message) ? message : fallback;
}

const SITE_FIELDS = [
  "address",
  "phone",
  "bookingStatus",
  "bookedBy",
  "bookingRef",
  "price",
  "siteNo",
  "checkIn",
  "checkOut",
  "notes",
] as const;

/** キャンプ場・予約の情報を保存する（受注した人） */
export async function saveQuestSite(
  questId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState & { savedAt?: number }> {
  await getCurrentUser();
  const values = formValues(formData, [...SITE_FIELDS]);
  if (!uuidSchema.safeParse(questId).success) return { error: "クエストが見つかりません", values };
  const parsed = siteSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const s = parsed.data;
  const row = {
    address: s.address,
    phone: s.phone,
    booking_status: s.bookingStatus,
    booked_by: s.bookedBy,
    booking_ref: s.bookingRef,
    price: s.price,
    site_no: s.siteNo,
    check_in: s.checkIn,
    check_out: s.checkOut,
    notes: s.notes,
  };

  const supabase = await createClient();
  // 行があれば更新、なければ作る（quest_id は更新できない列なので upsert は使わない）
  const { data: updated, error: updateError } = await supabase
    .from("quest_sites")
    .update(row)
    .eq("quest_id", questId)
    .select("quest_id");
  if (updateError) {
    return { error: errorMessage(updateError.message, "保存できませんでした"), values };
  }
  if (updated.length === 0) {
    const { error } = await supabase.from("quest_sites").insert({ quest_id: questId, ...row });
    if (error) {
      return {
        error: errorMessage(
          error.message,
          "保存できませんでした。編集できるのは、このクエストに参加している人だけです",
        ),
        values,
      };
    }
  }
  revalidatePath(`/quests/${questId}`, "layout");
  return { savedAt: Date.now() };
}

/** 依頼主が、アンケートをせずにキャンプ場を決める */
export async function decideCampsiteDirect(
  questId: string,
  campsite: { name: string; url: string },
): Promise<ActionResult> {
  await getCurrentUser();
  if (!uuidSchema.safeParse(questId).success) {
    return { ok: false, error: "クエストが見つかりません" };
  }
  const parsed = campsiteSchema.safeParse(campsite);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "入力を確認してください" };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_campsite_direct", {
    p_quest_id: questId,
    p_name: parsed.data.name,
    p_url: parsed.data.url,
  });
  if (error) return { ok: false, error: errorMessage(error.message, "決められませんでした") };
  revalidatePath(`/quests/${questId}`, "layout");
  return { ok: true };
}
