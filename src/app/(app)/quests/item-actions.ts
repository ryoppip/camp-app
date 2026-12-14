"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { itemSchema, uuidSchema } from "@/lib/validators";
import type { ActionResult } from "./actions";

const fail = (error: string): ActionResult => ({ ok: false, error });

function isUuid(...values: string[]) {
  return values.every((v) => uuidSchema.safeParse(v).success);
}

function errorMessage(message: string | undefined, fallback: string) {
  // DB が返す日本語のメッセージはそのまま見せる
  return message && /[ぁ-んァ-ン一-龥]/.test(message) ? message : fallback;
}

function refresh(questId: string) {
  revalidatePath(`/quests/${questId}`, "layout");
}

/** 持ち物・買い出しを追加する */
export async function addItem(
  questId: string,
  input: {
    kind: string;
    category: string;
    name: string;
    quantity?: string;
    assigneeId: string | null;
  },
): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId)) return fail("クエストが見つかりません");
  const parsed = itemSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "入力を確認してください");

  const supabase = await createClient();
  const { error } = await supabase.from("quest_items").insert({
    quest_id: questId,
    kind: parsed.data.kind,
    category: parsed.data.category,
    name: parsed.data.name,
    quantity: parsed.data.quantity,
    assignee_id: parsed.data.assigneeId,
  });
  if (error) return fail(errorMessage(error.message, "追加できませんでした"));
  refresh(questId);
  return { ok: true };
}

/** 担当者を変える（null で担当なし） */
export async function setItemAssignee(
  questId: string,
  itemId: string,
  assigneeId: string | null,
): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId, itemId) || (assigneeId !== null && !isUuid(assigneeId))) {
    return fail("見つかりません");
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quest_items")
    .update({ assignee_id: assigneeId })
    .eq("id", itemId)
    .eq("quest_id", questId)
    .select("id");
  if (error) return fail(errorMessage(error.message, "担当を変えられませんでした"));
  if (data.length === 0) return fail("変更できるのは、このクエストに参加している人だけです");
  refresh(questId);
  return { ok: true };
}

/** 準備済み・購入済みのチェック */
export async function setItemDone(
  questId: string,
  itemId: string,
  done: boolean,
): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId, itemId)) return fail("見つかりません");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quest_items")
    .update({ is_done: done })
    .eq("id", itemId)
    .eq("quest_id", questId)
    .select("id");
  if (error) return fail(errorMessage(error.message, "更新できませんでした"));
  if (data.length === 0) return fail("変更できるのは、このクエストに参加している人だけです");
  refresh(questId);
  return { ok: true };
}

/** 削除（追加した人か依頼主） */
export async function deleteItem(questId: string, itemId: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId, itemId)) return fail("見つかりません");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quest_items")
    .delete()
    .eq("id", itemId)
    .eq("quest_id", questId)
    .select("id");
  if (error) return fail(errorMessage(error.message, "削除できませんでした"));
  if (data.length === 0) return fail("削除できるのは、追加した人か依頼主だけです");
  refresh(questId);
  return { ok: true };
}
