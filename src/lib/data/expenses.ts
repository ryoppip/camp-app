import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Expense } from "@/lib/expenses";

export type ExpenseData = {
  expenses: Expense[];
  /** 記録に出てくる人の名前（クエストをやめた人も含む） */
  names: Record<string, string>;
};

/** クエストの割り勘の記録（新しい順） */
export const getQuestExpenses = cache(async (questId: string): Promise<ExpenseData> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quest_expenses")
    .select(
      "id, title, amount, paid_by, created_by, created_at, payer:profiles!quest_expenses_paid_by_fkey ( display_name ), quest_expense_shares ( user_id, profiles ( display_name ) )",
    )
    .eq("quest_id", questId)
    .order("created_at", { ascending: false });
  if (error) {
    // 表をまだ作っていない（マイグレーション前）なら空にする
    console.warn("[expenses]", error.message);
    return { expenses: [], names: {} };
  }
  const names: Record<string, string> = {};
  const expenses = data.map((r) => {
    if (r.payer) names[r.paid_by] = r.payer.display_name;
    for (const s of r.quest_expense_shares) {
      if (s.profiles) names[s.user_id] = s.profiles.display_name;
    }
    return {
      id: r.id,
      title: r.title,
      amount: r.amount,
      paidBy: r.paid_by,
      createdBy: r.created_by,
      sharerIds: r.quest_expense_shares.map((s) => s.user_id).sort(),
      createdAt: r.created_at,
    };
  });
  return { expenses, names };
});
