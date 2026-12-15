import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { QuestItem } from "@/lib/gear";

/** クエストの持ち物・買い出し（追加した順） */
export const getQuestItems = cache(async (questId: string): Promise<QuestItem[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quest_items")
    .select(
      "id, kind, category, name, quantity, is_preset, created_by, quest_item_assignees(user_id, created_at)",
    )
    .eq("quest_id", questId)
    .order("sort_order")
    .order("created_at");
  if (error) throw error;
  return data.map((r) => ({
    id: r.id,
    kind: r.kind,
    category: r.category,
    name: r.name,
    quantity: r.quantity,
    // 担当になった順
    assigneeIds: [...r.quest_item_assignees]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((a) => a.user_id),
    isPreset: r.is_preset,
    createdBy: r.created_by,
  }));
});
