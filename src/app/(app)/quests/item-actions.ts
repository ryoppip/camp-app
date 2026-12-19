"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isPersonal } from "@/lib/gear";
import { findRecipeUrl, importRecipe, parseIngredientText } from "@/lib/recipe-import";
import { itemSchema, uuidSchema } from "@/lib/validators";
import type { ActionResult } from "./actions";

const fail = (error: string) => ({ ok: false as const, error });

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

/** 持ち物・買い出しを追加する（担当は 1 人まで一緒に付けられる） */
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
  const { data, error } = await supabase
    .from("quest_items")
    .insert({
      quest_id: questId,
      kind: parsed.data.kind,
      category: parsed.data.category,
      name: parsed.data.name,
      quantity: parsed.data.quantity,
    })
    .select("id")
    .single();
  if (error) return fail(errorMessage(error.message, "追加できませんでした"));
  // 買い出しは担当を決めない
  if (parsed.data.assigneeId && !isPersonal(parsed.data) && parsed.data.kind === "gear") {
    const { error: assignError } = await supabase
      .from("quest_item_assignees")
      .insert({ item_id: data.id, user_id: parsed.data.assigneeId });
    if (assignError) {
      refresh(questId);
      return fail(errorMessage(assignError.message, "追加しましたが、担当を付けられませんでした"));
    }
  }
  refresh(questId);
  return { ok: true };
}

/** 担当を付ける・外す（受注した人なら誰でも、自分以外も） */
export async function setItemAssignee(
  questId: string,
  itemId: string,
  userId: string,
  on: boolean,
): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId, itemId, userId)) return fail("見つかりません");
  const supabase = await createClient();
  if (on) {
    const { error } = await supabase
      .from("quest_item_assignees")
      .insert({ item_id: itemId, user_id: userId });
    // すでに担当になっていた（同時に押された）ときはそのままでよい
    if (error && error.code !== "23505") {
      return fail(errorMessage(error.message, "担当を付けられませんでした"));
    }
  } else {
    const { error } = await supabase
      .from("quest_item_assignees")
      .delete()
      .eq("item_id", itemId)
      .eq("user_id", userId)
      .eq("quest_id", questId);
    if (error) return fail(errorMessage(error.message, "担当を外せませんでした"));
  }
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

/** あると便利なものから消す（受注した人） */
export async function deleteItemIdea(questId: string, ideaId: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId, ideaId)) return fail("見つかりません");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quest_item_ideas")
    .delete()
    .eq("id", ideaId)
    .eq("quest_id", questId)
    .select("id");
  if (error) return fail("削除できませんでした");
  if (data.length === 0) return fail("削除できるのは、このクエストに参加している人だけです");
  refresh(questId);
  return { ok: true };
}

/** 買い出しの「買った」を付ける・外す（受注した人） */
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
    .eq("kind", "shopping")
    .select("id");
  if (error) return fail(errorMessage(error.message, "チェックできませんでした"));
  if (data.length === 0) return fail("チェックできるのは、このクエストに参加している人だけです");
  refresh(questId);
  return { ok: true };
}

/**
 * レシピのページの URL から、料理名・写真・材料を取り込む（受注した人）。
 * 材料を読み取れないページは、料理名と写真だけのカードにする（withIngredients が false）
 */
export async function addRecipeFromUrl(
  questId: string,
  text: string,
): Promise<{ ok: true; withIngredients: boolean } | { ok: false; error: string }> {
  await getCurrentUser();
  if (!isUuid(questId)) return fail("クエストが見つかりません");
  const url = findRecipeUrl(String(text).slice(0, 2000));
  if (!url) return fail("レシピのページの URL（https://…）を貼り付けてください");
  const result = await importRecipe(url);
  if (!result.ok) return fail(result.error);
  const { recipe } = result;
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_quest_recipe", {
    p_quest_id: questId,
    p_title: recipe.title,
    p_url: recipe.url,
    p_image_url: recipe.imageUrl,
    p_servings: recipe.servings,
    p_ingredients: recipe.ingredients,
  });
  if (error) return fail(errorMessage(error.message, "レシピを取り込めませんでした"));
  refresh(questId);
  return { ok: true, withIngredients: recipe.ingredients.length > 0 };
}

/** コピーした材料の文章を、1 行ずつ材料として足す（受注した人） */
export async function addRecipeIngredients(
  questId: string,
  recipeId: string,
  text: string,
): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  await getCurrentUser();
  if (!isUuid(questId, recipeId)) return fail("見つかりません");
  const ingredients = parseIngredientText(String(text).slice(0, 5000));
  if (ingredients.length === 0)
    return fail("材料が見つかりませんでした。材料の部分をコピーしてください");
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_quest_recipe_ingredients", {
    p_recipe_id: recipeId,
    p_ingredients: ingredients,
  });
  if (error) return fail(errorMessage(error.message, "材料を足せませんでした"));
  refresh(questId);
  return { ok: true, count: ingredients.length };
}

/** 材料を消す（受注した人） */
export async function deleteIngredient(
  questId: string,
  ingredientId: string,
): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId, ingredientId)) return fail("見つかりません");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quest_recipe_ingredients")
    .delete()
    .eq("id", ingredientId)
    .eq("quest_id", questId)
    .select("id");
  if (error) return fail(errorMessage(error.message, "消せませんでした"));
  if (data.length === 0) return fail("消せるのは、このクエストに参加している人だけです");
  refresh(questId);
  return { ok: true };
}

/** 材料の「買った」を付ける・外す（受注した人） */
export async function setIngredientDone(
  questId: string,
  ingredientId: string,
  done: boolean,
): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId, ingredientId)) return fail("見つかりません");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quest_recipe_ingredients")
    .update({ is_done: done })
    .eq("id", ingredientId)
    .eq("quest_id", questId)
    .select("id");
  if (error) return fail(errorMessage(error.message, "チェックできませんでした"));
  if (data.length === 0) return fail("チェックできるのは、このクエストに参加している人だけです");
  refresh(questId);
  return { ok: true };
}

/** レシピを削除する（取り込んだ人か依頼主） */
export async function deleteRecipe(questId: string, recipeId: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId, recipeId)) return fail("見つかりません");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quest_recipes")
    .delete()
    .eq("id", recipeId)
    .eq("quest_id", questId)
    .select("id");
  if (error) return fail(errorMessage(error.message, "削除できませんでした"));
  if (data.length === 0) return fail("削除できるのは、取り込んだ人か依頼主だけです");
  refresh(questId);
  return { ok: true };
}
