"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { formatRange, type DateAnswer } from "@/lib/schedule";
import { createClient } from "@/lib/supabase/server";
import {
  candidateLabelSchema,
  dateAnswerSchema,
  dateCandidateSchema,
  fieldErrorsOf,
  formValues,
  questSchema,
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
    "capacity",
    "startDate",
    "endDate",
    "periods",
  ]);
  if (!isUuid(guildId)) return { error: "ギルドが見つかりません", values };

  let periods: unknown = [];
  try {
    periods = JSON.parse(values.periods || "[]");
  } catch {
    return { error: "日程の候補を読み取れませんでした", values };
  }

  const parsed = questSchema.safeParse({ ...values, periods });
  if (!parsed.success) {
    const fieldErrors = fieldErrorsOf(parsed.error);
    const periodError = parsed.error.issues.find((i) => i.path[0] === "periods");
    return {
      fieldErrors: { ...fieldErrors, periods: periodError ? [periodError.message] : undefined },
      values,
    };
  }

  const q = parsed.data;
  const fixed = q.scheduleMode === "fixed";
  const supabase = await createClient();
  const { data: questId, error } = await supabase.rpc("create_quest", {
    p_guild_id: guildId,
    p_title: q.title,
    p_description: q.description ?? null,
    p_schedule_mode: q.scheduleMode,
    p_capacity: q.capacity,
    p_start_date: fixed ? q.startDate || null : null,
    p_end_date: fixed ? q.endDate || q.startDate || null : null,
    p_periods: fixed ? [] : q.periods,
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

export async function setRecruiting(questId: string, recruiting: boolean): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId)) return fail("クエストが見つかりません");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_quest_recruiting", {
    p_quest_id: questId,
    p_recruiting: recruiting,
  });
  if (error) return fail(rpcErrorMessage(error.message, "受付を変更できませんでした"));
  refreshQuest(questId);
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

// ---------------------------------------------------------------------
// 日程の回答（受注した人だけ。RLS でも制限している）
// ---------------------------------------------------------------------

/** 自分の回答を保存する。answer が null なら回答を取り消す */
export async function setDateAnswer(
  questId: string,
  candidateId: string,
  answer: DateAnswer | null,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!isUuid(questId, candidateId)) return fail("候補が見つかりません");
  if (answer !== null && !dateAnswerSchema.safeParse(answer).success) {
    return fail("回答が正しくありません");
  }

  const supabase = await createClient();
  const { error } =
    answer === null
      ? await supabase
          .from("date_responses")
          .delete()
          .eq("candidate_id", candidateId)
          .eq("user_id", user.id)
      : await supabase
          .from("date_responses")
          .upsert(
            { candidate_id: candidateId, user_id: user.id, answer },
            { onConflict: "candidate_id,user_id" },
          );
  if (error) return fail("回答を保存できませんでした");

  refreshQuest(questId);
  return { ok: true };
}

// ---------------------------------------------------------------------
// 日程候補の編集（依頼主のみ。RLS でも制限している）
// ---------------------------------------------------------------------

export async function addPeriodCandidate(questId: string, label: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId)) return fail("クエストが見つかりません");
  const parsed = candidateLabelSchema.safeParse(label);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "入力を確認してください");

  const supabase = await createClient();
  const { error } = await supabase.from("date_candidates").insert({
    quest_id: questId,
    step: 1,
    label: parsed.data,
    sort_order: 1000,
  });
  if (error) return fail("候補を追加できませんでした");

  refreshQuest(questId);
  return { ok: true };
}

export async function addDateCandidate(
  questId: string,
  parentId: string | null,
  startDate: string,
  endDate: string | null,
): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId) || (parentId !== null && !isUuid(parentId))) {
    return fail("クエストが見つかりません");
  }
  const parsed = dateCandidateSchema.safeParse({ start_date: startDate, end_date: endDate });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "日付を確認してください");

  const { start_date, end_date } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("date_candidates").insert({
    quest_id: questId,
    step: 2,
    parent_id: parentId,
    label: formatRange(start_date, end_date),
    start_date,
    end_date: end_date ?? start_date,
  });
  if (error) return fail("候補を追加できませんでした");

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

// ---------------------------------------------------------------------
// 日程の段階を進める・決める（依頼主のみ。DB の関数でも確認している）
// ---------------------------------------------------------------------

export async function selectPeriod(questId: string, candidateId: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId, candidateId)) return fail("候補が見つかりません");
  const supabase = await createClient();
  const { error } = await supabase.rpc("select_schedule_period", {
    p_quest_id: questId,
    p_candidate_id: candidateId,
  });
  if (error) return fail("STEP 2 に進めませんでした");
  refreshQuest(questId);
  return { ok: true };
}

export async function backToPeriodStep(questId: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId)) return fail("クエストが見つかりません");
  const supabase = await createClient();
  const { error } = await supabase.rpc("back_to_period_step", { p_quest_id: questId });
  if (error) return fail("STEP 1 に戻せませんでした");
  refreshQuest(questId);
  return { ok: true };
}

export async function decideSchedule(questId: string, candidateId: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(questId, candidateId)) return fail("候補が見つかりません");
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_schedule", {
    p_quest_id: questId,
    p_candidate_id: candidateId,
  });
  if (error) return fail("日程を決定できませんでした");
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
