"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { expenseSchema, type ExpenseInput } from "@/lib/validators";
import type { ActionResult } from "./actions";

const fail = (error: string) => ({ ok: false as const, error });

function errorMessage(message: string | undefined, fallback: string) {
  // DB が返す日本語のメッセージはそのまま見せる
  return message && /[ぁ-んァ-ン一-龥]/.test(message) ? message : fallback;
}

function refresh(questId: string) {
  revalidatePath(`/quests/${questId}`, "layout");
}

/** 立て替えた費用を記録する（受注した人） */
export async function addExpense(questId: string, input: ExpenseInput): Promise<ActionResult> {
  await getCurrentUser();
  if (!z.uuid().safeParse(questId).success) return fail("クエストが見つかりません");
  const parsed = expenseSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "入力を確認してください");
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_quest_expense", {
    p_quest_id: questId,
    p_title: parsed.data.title,
    p_amount: parsed.data.amount,
    p_paid_by: parsed.data.paidBy,
    p_user_ids: parsed.data.userIds,
  });
  if (error) return fail(errorMessage(error.message, "記録できませんでした"));
  refresh(questId);
  return { ok: true };
}

/** 記録を直す（記録した人・払った人・依頼主） */
export async function updateExpense(
  questId: string,
  expenseId: string,
  input: ExpenseInput,
): Promise<ActionResult> {
  await getCurrentUser();
  if (!z.uuid().safeParse(questId).success || !z.uuid().safeParse(expenseId).success) {
    return fail("見つかりません");
  }
  const parsed = expenseSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "入力を確認してください");
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_quest_expense", {
    p_expense_id: expenseId,
    p_title: parsed.data.title,
    p_amount: parsed.data.amount,
    p_paid_by: parsed.data.paidBy,
    p_user_ids: parsed.data.userIds,
  });
  if (error) return fail(errorMessage(error.message, "直せませんでした"));
  refresh(questId);
  return { ok: true };
}

/** 記録を消す（記録した人・払った人・依頼主） */
export async function deleteExpense(questId: string, expenseId: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!z.uuid().safeParse(questId).success || !z.uuid().safeParse(expenseId).success) {
    return fail("見つかりません");
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quest_expenses")
    .delete()
    .eq("id", expenseId)
    .eq("quest_id", questId)
    .select("id");
  if (error) return fail(errorMessage(error.message, "消せませんでした"));
  if (data.length === 0) return fail("消せるのは、記録した人・払った人・依頼主だけです");
  refresh(questId);
  return { ok: true };
}
