"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { PHOTO_BUCKET } from "@/lib/memories";
import { createClient } from "@/lib/supabase/server";
import {
  fieldErrorsOf,
  formValues,
  guildSchema,
  inviteCodeSchema,
  uuidSchema,
  type FormState,
} from "@/lib/validators";

export async function createGuild(_prev: FormState, formData: FormData): Promise<FormState> {
  await getCurrentUser();
  const values = formValues(formData, ["name", "description"]);
  const parsed = guildSchema.safeParse(values);
  if (!parsed.success) {
    return { fieldErrors: fieldErrorsOf(parsed.error), values };
  }

  const supabase = await createClient();
  const { data: guildId, error } = await supabase.rpc("create_guild", {
    p_name: parsed.data.name,
    p_description: parsed.data.description ?? null,
  });
  if (error || !guildId) {
    return { error: "ギルドを作成できませんでした。もう一度お試しください。", values };
  }

  revalidatePath("/home");
  redirect(`/guilds/${guildId}?created=1`);
}

/** 招待キーの入力画面から: 形式を確かめて、参加の確認画面へ進む */
export async function goToJoin(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["code"]);
  const parsed = inviteCodeSchema.safeParse(values.code);
  if (!parsed.success) {
    return {
      fieldErrors: { code: [parsed.error.issues[0]?.message ?? "招待キーが正しくありません"] },
      values,
    };
  }
  redirect(`/join/${parsed.data}`);
}

/** 参加の確認画面から: 実際にギルドへ参加する */
export async function joinGuild(code: string): Promise<FormState> {
  await getCurrentUser();
  const parsed = inviteCodeSchema.safeParse(code);
  if (!parsed.success) {
    return { error: "招待キーが正しくありません" };
  }

  const supabase = await createClient();
  const { data: guildId, error } = await supabase.rpc("join_guild_by_code", {
    p_code: parsed.data,
  });
  if (error || !guildId) {
    return {
      error:
        error?.code === "P0002"
          ? "招待キーが見つかりません。再発行されている可能性があります。"
          : "参加できませんでした。もう一度お試しください。",
    };
  }

  revalidatePath("/home");
  redirect(`/guilds/${guildId}?joined=1`);
}

export type DeleteGuildResult = { ok: true } | { ok: false; error: string };

/**
 * ギルドを削除する（オーナーのみ。RLS でも確認している）
 * 掲示板のクエスト・受注・日程の回答も一緒に消える
 */
export async function deleteGuild(guildId: string): Promise<DeleteGuildResult> {
  const user = await getCurrentUser();
  if (!uuidSchema.safeParse(guildId).success) return { ok: false, error: "ギルドが見つかりません" };

  const supabase = await createClient();
  // オーナーなら、思い出の写真のファイルを先に消す（行はギルドと一緒に消える）
  const { data: guild } = await supabase
    .from("guild_members")
    .select("role")
    .eq("guild_id", guildId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (guild?.role === "owner") {
    const { data: photos } = await supabase
      .from("quest_photos")
      .select("path, thumb_path")
      .eq("guild_id", guildId);
    const paths = (photos ?? []).flatMap((p) => [p.path, p.thumb_path]);
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await supabase.storage.from(PHOTO_BUCKET).remove(paths.slice(i, i + 100));
      if (error) {
        return { ok: false, error: "写真を消せなかったので、ギルドを削除できませんでした" };
      }
    }
  }
  const { data, error } = await supabase.from("guilds").delete().eq("id", guildId).select("id");
  if (error) {
    return { ok: false, error: "ギルドを削除できませんでした。もう一度お試しください。" };
  }
  // RLS で弾かれた場合はエラーにならず、0件になる
  if (!data || data.length === 0) {
    return { ok: false, error: "ギルドを削除できるのはオーナーだけです" };
  }

  revalidatePath("/home");
  return { ok: true };
}

/** ギルド名と説明を変える（オーナーのみ。RLS でも確認している） */
export async function updateGuild(
  guildId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await getCurrentUser();
  const values = formValues(formData, ["name", "description"]);
  if (!uuidSchema.safeParse(guildId).success) return { error: "ギルドが見つかりません", values };
  const parsed = guildSchema.safeParse(values);
  if (!parsed.success) {
    return { fieldErrors: fieldErrorsOf(parsed.error), values };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("guilds")
    .update({ name: parsed.data.name, description: parsed.data.description ?? null })
    .eq("id", guildId)
    .select("id");
  if (error) return { error: "保存できませんでした。もう一度お試しください。", values };
  if (!data || data.length === 0) {
    return { error: "ギルド名と説明を変えられるのはオーナーだけです", values };
  }

  revalidatePath("/home");
  revalidatePath(`/guilds/${guildId}`, "layout");
  return { message: "ギルドの名前と説明を保存しました" };
}

/**
 * ギルドを抜ける（userId を渡すと、オーナーがそのメンバーを外す）
 * そのギルドのクエストの受注も外れ、依頼主のクエストは一番早く受注した人に引き継ぐ（DB の関数）
 */
export async function leaveGuild(guildId: string, userId?: string): Promise<DeleteGuildResult> {
  const user = await getCurrentUser();
  if (!uuidSchema.safeParse(guildId).success || (userId && !uuidSchema.safeParse(userId).success)) {
    return { ok: false, error: "ギルドが見つかりません" };
  }
  const removing = Boolean(userId && userId !== user.id);

  const supabase = await createClient();
  const { error } = await supabase.rpc("leave_guild", {
    p_guild_id: guildId,
    ...(removing && userId ? { p_user_id: userId } : {}),
  });
  if (error) {
    // DB の関数が返す説明（P0001: 抜けられない理由）はそのまま出す
    if (error.code === "P0001") return { ok: false, error: error.message };
    if (error.code === "42501") return { ok: false, error: "メンバーを外せるのはオーナーだけです" };
    return {
      ok: false,
      error: removing ? "メンバーを外せませんでした" : "ギルドを抜けられませんでした",
    };
  }

  revalidatePath("/home");
  revalidatePath(`/guilds/${guildId}`, "layout");
  return { ok: true };
}

export type RegenerateResult = { code?: string; error?: string };

/** 招待キーを作り直す（オーナーのみ。DB 側でも確認している） */
export async function regenerateInviteCode(guildId: string): Promise<RegenerateResult> {
  await getCurrentUser();
  if (!uuidSchema.safeParse(guildId).success) return { error: "ギルドが見つかりません" };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("regenerate_guild_invite_code", {
    p_guild_id: guildId,
  });
  if (error || !data) {
    return { error: "招待キーを再発行できませんでした" };
  }

  revalidatePath(`/guilds/${guildId}`);
  return { code: data };
}
