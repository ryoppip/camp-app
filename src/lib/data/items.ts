import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { ItemIdea, QuestItem, QuestRecipe } from "@/lib/gear";

/** クエストの持ち物・買い出し（追加した順） */
export const getQuestItems = cache(async (questId: string): Promise<QuestItem[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quest_items")
    .select(
      "id, kind, category, name, quantity, is_done, is_preset, created_by, quest_item_assignees(user_id, created_at)",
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
    isDone: r.is_done,
    // 担当になった順
    assigneeIds: [...r.quest_item_assignees]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((a) => a.user_id),
    isPreset: r.is_preset,
    createdBy: r.created_by,
  }));
});

/** あると便利なもの（入った順） */
export const getQuestItemIdeas = cache(async (questId: string): Promise<ItemIdea[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quest_item_ideas")
    .select("id, kind, category, name")
    .eq("quest_id", questId)
    .order("created_at")
    .order("name");
  if (error) throw error;
  return data;
});

/** 買い出しに取り込んだレシピ（取り込んだ順）と材料 */
export const getQuestRecipes = cache(async (questId: string): Promise<QuestRecipe[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quest_recipes")
    .select(
      "id, title, url, image_url, servings, created_by, quest_recipe_ingredients(id, name, amount, sort_order, is_done)",
    )
    .eq("quest_id", questId)
    .order("created_at");
  if (error) {
    // レシピの表をまだ作っていない（マイグレーション前）なら空にする
    console.warn("[recipes]", error.message);
    return [];
  }
  return data.map((r) => ({
    id: r.id,
    title: r.title,
    url: r.url,
    imageUrl: r.image_url,
    servings: r.servings,
    createdBy: r.created_by,
    ingredients: [...r.quest_recipe_ingredients]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((i) => ({ id: i.id, name: i.name, amount: i.amount, isDone: i.is_done })),
  }));
});
