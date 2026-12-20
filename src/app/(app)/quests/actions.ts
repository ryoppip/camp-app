"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { z } from "zod";
import type { DateAnswer } from "@/lib/schedule";
import { createClient } from "@/lib/supabase/server";
import {
  campsiteSchema,
  dateAnswerItemSchema,
  dateCandidateSchema,
  datedPeriodSchema,
  fieldErrorsOf,
  formValues,
  questSchema,
  questTextSchema,
  uuidSchema,
  type FormState,
} from "@/lib/validators";

/** 操作の結果（ボタン操作など、フォーム以外から呼ぶもの） */
export type ActionResult = { ok: true } | { ok: false; error: string };

const fail = (error: string): ActionResult => ({ ok: false, error });

function refreshQuest(questId: string) {
  revalidatePath(`/quests/${questId}`, "layout");
}

function isUuid(...values: string[]) {
  return values.every((v) => uuidSchema.safeParse(v).success);
}

// ---------------------------------------------------------------------
// クエスト名と依頼内容を直す（依頼主のみ。RLS でも確認している）
// ---------------------------------------------------------------------

export async function updateQuestText(
  questId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await getCurrentUser();
  const values = formValues(formData, ["title", "description"]);
  if (!isUuid(questId)) return { error: "クエストが見つかりません", values };
  const parsed = questTextSchema.safeParse(values);
  if (!parsed.success) {
    return { fieldErrors: fieldErrorsOf(parsed.error), values };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quests")
    .update({ title: parsed.data.title, description: parsed.data.description ?? null })
    .eq("id", questId)
    .select("guild_id");
  if (error) return { error: "保存できませんでした。もう一度お試しください。", values };
  if (!data || data.length === 0) {
    return { error: "クエスト名と依頼内容を直せるのは依頼主だけです", values };
  }

  refreshQuest(questId);
  revalidatePath("/home");
  revalidatePath(`/guilds/${data[0].guild_id}`, "layout");
  return { message: "クエスト名と依頼内容を保存しました" };
}

// ---------------------------------------------------------------------
// クエストを貼り出す
// ---------------------------------------------------------------------

export async function createQuest(
  guildId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await getCurrentUser();
  const values = formValues(formData, [
    "title",
    "description",
    "scheduleMode",
    "stayType",
    "capacity",
    "startDate",
    "endDate",
    "periods",
    "campsites",
  ]);
  if (!isUuid(guildId)) return { error: "ギルドが見つかりません", values };

  let periods: unknown = [];
  let campsites: unknown = [];
  try {
    periods = JSON.parse(values.periods || "[]");
    campsites = JSON.parse(values.campsites || "[]");
  } catch {
    return { error: "入力を読み取れませんでした", values };
  }

  const parsed = questSchema.safeParse({ ...values, periods, campsites });
  if (!parsed.success) {
    const fieldErrors = fieldErrorsOf(parsed.error);
    const issueOf = (key: string) => parsed.error.issues.find((i) => i.path[0] === key)?.message;
    const periodError = issueOf("periods");
    const campsiteError = issueOf("campsites");
    return {
      fieldErrors: {
        ...fieldErrors,
        periods: periodError ? [periodError] : undefined,
        campsites: campsiteError ? [campsiteError] : undefined,
      },
      values,
    };
  }

  const q = parsed.data;
  const fixed = q.scheduleMode === "fixed";
  const dayTrip = q.stayType === "day";
  const supabase = await createClient();
  const { data: questId, error } = await supabase.rpc("create_quest", {
    p_guild_id: guildId,
    p_title: q.title,
    p_description: q.description ?? null,
    p_schedule_mode: q.scheduleMode,
    p_capacity: q.capacity,
    p_start_date: fixed ? q.startDate || null : null,
    p_end_date: fixed ? (dayTrip ? q.startDate : q.endDate || q.startDate) || null : null,
    p_periods: fixed ? [] : q.periods,
    p_campsites: q.campsites,
    p_day_trip: dayTrip,
  });
  if (error || !questId) {
    return { error: "クエストを貼り出せませんでした。もう一度お試しください。", values };
  }

  revalidatePath(`/guilds/${guildId}`);
  revalidatePath("/home");
  redirect(`/quests/${questId}?created=1`);
}

// ---------------------------------------------------------------------
// 受注・取り消し・受付
// ---------------------------------------------------------------------

function rpcErrorMessage(message: string | undefined, fallback: string) {
  // DB の関数が返す日本語のメッセージはそのまま見せる
  return message && /[ぁ-んァ-ン一-龥]/.test(message) ? message : fallback;
}

export async function acceptQuest(questId: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId)) return fail("クエストが見つかりません");
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_quest", { p_quest_id: questId });
  if (error) return fail(rpcErrorMessage(error.message, "受注できませんでした"));
  refreshQuest(questId);
  revalidatePath("/home");
  return { ok: true };
}

export async function leaveQuest(questId: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId)) return fail("クエストが見つかりません");
  const supabase = await createClient();
  const { error } = await supabase.rpc("leave_quest", { p_quest_id: questId });
  if (error) return fail(rpcErrorMessage(error.message, "受注を取り消せませんでした"));
  refreshQuest(questId);
  revalidatePath("/home");
  return { ok: true };
}

export async function clearQuest(questId: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId)) return fail("クエストが見つかりません");
  const supabase = await createClient();
  const { error } = await supabase.rpc("clear_quest", { p_quest_id: questId });
  if (error) return fail(rpcErrorMessage(error.message, "クリアにできませんでした"));
  refreshQuest(questId);
  revalidatePath("/home");
  return { ok: true };
}

/**
 * クエストを削除する（依頼主かギルドのオーナー）。
 * 日程・持ち物などは DB で一緒に消える。思い出（写真とひとこと）はギルドに残る
 */
export async function deleteQuest(questId: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId)) return fail("クエストが見つかりません");
  const supabase = await createClient();

  const { data: allowed, error: checkError } = await supabase.rpc("can_delete_quest", {
    p_quest_id: questId,
  });
  if (checkError || !allowed)
    return fail("クエストを削除できるのは、依頼主かギルドのオーナーだけです");

  const { data: quest } = await supabase
    .from("quests")
    .select("guild_id")
    .eq("id", questId)
    .maybeSingle();
  if (!quest) return fail("クエストが見つかりません");

  const { data, error } = await supabase.from("quests").delete().eq("id", questId).select("id");
  if (error || data.length === 0) return fail("クエストを削除できませんでした");

  revalidatePath("/home");
  revalidatePath(`/guilds/${quest.guild_id}`, "layout");
  redirect(`/guilds/${quest.guild_id}?deleted=1`);
}

// ---------------------------------------------------------------------
// 回答（日程と キャンプ場）をまとめて送信する。受注した本人だけ（DB の関数でも確認している）
// ---------------------------------------------------------------------

export type DateAnswerInput = { candidate_id: string; answer: DateAnswer; ng_dates: string[] };

/** dates が null なら日程の回答は変えない。campsiteId が null ならキャンプ場の投票を取り消す */
export async function submitAnswers(
  questId: string,
  dates: DateAnswerInput[] | null,
  campsiteId: string | null,
): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId) || (campsiteId !== null && !isUuid(campsiteId))) {
    return fail("クエストが見つかりません");
  }
  const parsedDates = dates === null ? null : z.array(dateAnswerItemSchema).max(4).safeParse(dates);
  if (parsedDates && !parsedDates.success) return fail("回答の形式が正しくありません");

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_quest_answers", {
    p_quest_id: questId,
    p_dates: parsedDates ? parsedDates.data : null,
    p_campsite_id: campsiteId,
  });
  if (error) return fail(rpcErrorMessage(error.message, "回答を送信できませんでした"));

  refreshQuest(questId);
  return { ok: true };
}

// ---------------------------------------------------------------------
// 日程の候補（期間）の編集と日程の決定（依頼主のみ。RLS と DB の関数でも制限している）
// ---------------------------------------------------------------------

export async function addPeriodCandidate(
  questId: string,
  period: { label: string; start_date: string | null; end_date: string | null },
): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId)) return fail("クエストが見つかりません");
  const parsed = datedPeriodSchema.safeParse(period);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "入力を確認してください");

  const supabase = await createClient();
  const { error } = await supabase.from("date_candidates").insert({
    quest_id: questId,
    step: 1,
    label: parsed.data.label,
    start_date: parsed.data.start_date,
    end_date: parsed.data.end_date,
    sort_order: 1000,
  });
  if (error) return fail(rpcErrorMessage(error.message, "候補を追加できませんでした"));

  refreshQuest(questId);
  return { ok: true };
}

export async function deleteCandidate(questId: string, candidateId: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId, candidateId)) return fail("候補が見つかりません");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("date_candidates")
    .delete()
    .eq("id", candidateId)
    .eq("quest_id", questId)
    .select("id");
  if (error || data.length === 0) return fail("候補を削除できませんでした");

  refreshQuest(questId);
  return { ok: true };
}

export async function decideScheduleDates(
  questId: string,
  startDate: string,
  endDate: string,
): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId)) return fail("クエストが見つかりません");
  const parsed = dateCandidateSchema.safeParse({ start_date: startDate, end_date: endDate });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "日付を確認してください");

  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_schedule_dates", {
    p_quest_id: questId,
    p_start_date: parsed.data.start_date,
    p_end_date: parsed.data.end_date ?? parsed.data.start_date,
  });
  if (error) return fail(rpcErrorMessage(error.message, "日程を決定できませんでした"));
  refreshQuest(questId);
  revalidatePath("/home");
  return { ok: true };
}

export async function reopenSchedule(questId: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId)) return fail("クエストが見つかりません");
  const supabase = await createClient();
  const { error } = await supabase.rpc("reopen_schedule", { p_quest_id: questId });
  if (error) return fail("日程の決定を取り消せませんでした");
  refreshQuest(questId);
  revalidatePath("/home");
  return { ok: true };
}

// ---------------------------------------------------------------------
// キャンプ場アンケート（候補の編集と決定は依頼主のみ）
// ---------------------------------------------------------------------

const failAdd = (error: string) => ({ ok: false as const, error });

export async function addCampsiteCandidate(
  questId: string,
  campsite: { name: string; url: string },
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  await getCurrentUser();
  if (!isUuid(questId)) return failAdd("クエストが見つかりません");
  const parsed = campsiteSchema.safeParse(campsite);
  if (!parsed.success) return failAdd(parsed.error.issues[0]?.message ?? "入力を確認してください");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("campsite_candidates")
    .insert({
      quest_id: questId,
      name: parsed.data.name,
      url: parsed.data.url,
      sort_order: 1000,
    })
    .select("id")
    .single();
  if (error || !data) {
    if (error?.code === "42501") {
      return failAdd(
        "キャンプ場を提案できるのは、このクエストに参加している人だけです（決まる前まで）",
      );
    }
    return failAdd(rpcErrorMessage(error?.message, "キャンプ場を追加できませんでした"));
  }
  refreshQuest(questId);
  return { ok: true, id: data.id };
}

export async function deleteCampsiteCandidate(
  questId: string,
  candidateId: string,
): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId, candidateId)) return fail("候補が見つかりません");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("campsite_candidates")
    .delete()
    .eq("id", candidateId)
    .eq("quest_id", questId)
    .select("id");
  if (error) return fail("キャンプ場を削除できませんでした");
  if (data.length === 0) return fail("候補を削除できるのは、提案した人か依頼主だけです");
  refreshQuest(questId);
  return { ok: true };
}

/** candidateId が null なら未定に戻す */
export async function decideCampsite(
  questId: string,
  candidateId: string | null,
): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId) || (candidateId !== null && !isUuid(candidateId))) {
    return fail("候補が見つかりません");
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_campsite", {
    p_quest_id: questId,
    p_candidate_id: candidateId,
  });
  if (error) return fail(rpcErrorMessage(error.message, "キャンプ場を決定できませんでした"));
  refreshQuest(questId);
  return { ok: true };
}
