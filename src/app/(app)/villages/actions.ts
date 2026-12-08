"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { formatRange, type DateAnswer } from "@/lib/schedule";
import { createClient } from "@/lib/supabase/server";
import {
  attendanceSchema,
  candidateLabelSchema,
  dateAnswerSchema,
  dateCandidateSchema,
  fieldErrorsOf,
  formValues,
  uuidSchema,
  villageSchema,
  type FormState,
} from "@/lib/validators";
import type { Enums } from "@/types/database";

/** 操作の結果（ボタン操作など、フォーム以外から呼ぶもの） */
export type ActionResult = { ok: true } | { ok: false; error: string };

const fail = (error: string): ActionResult => ({ ok: false, error });

function refreshVillage(villageId: string) {
  revalidatePath(`/villages/${villageId}`, "layout");
}

function isUuid(...values: string[]) {
  return values.every((v) => uuidSchema.safeParse(v).success);
}

// ---------------------------------------------------------------------
// 村の作成
// ---------------------------------------------------------------------

export async function createVillage(
  guildId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await getCurrentUser();
  const values = formValues(formData, ["name", "description", "periods"]);
  if (!isUuid(guildId)) return { error: "ギルドが見つかりません", values };

  let periods: unknown = [];
  try {
    periods = JSON.parse(values.periods || "[]");
  } catch {
    return { error: "日程の候補を読み取れませんでした", values };
  }

  const parsed = villageSchema.safeParse({ ...values, periods });
  if (!parsed.success) {
    const fieldErrors = fieldErrorsOf(parsed.error);
    const periodError = parsed.error.issues.find((i) => i.path[0] === "periods");
    return {
      fieldErrors: { ...fieldErrors, periods: periodError ? [periodError.message] : undefined },
      values,
    };
  }

  const supabase = await createClient();
  const { data: villageId, error } = await supabase.rpc("create_village", {
    p_guild_id: guildId,
    p_name: parsed.data.name,
    p_description: parsed.data.description ?? null,
    p_periods: parsed.data.periods,
  });
  if (error || !villageId) {
    return { error: "村を作成できませんでした。もう一度お試しください。", values };
  }

  revalidatePath(`/guilds/${guildId}`);
  revalidatePath("/home");
  redirect(`/villages/${villageId}?created=1`);
}

// ---------------------------------------------------------------------
// 参加状況
// ---------------------------------------------------------------------

export async function setMyAttendance(
  villageId: string,
  attendance: Enums<"attendance_status">,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!isUuid(villageId) || !attendanceSchema.safeParse(attendance).success) {
    return fail("入力が正しくありません");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("village_members")
    .update({ attendance })
    .eq("village_id", villageId)
    .eq("user_id", user.id)
    .select("user_id");
  if (error || data.length === 0) return fail("参加状況を保存できませんでした");

  refreshVillage(villageId);
  return { ok: true };
}

// ---------------------------------------------------------------------
// 日程の回答
// ---------------------------------------------------------------------

/** 自分の回答を保存する。answer が null なら回答を取り消す */
export async function setDateAnswer(
  villageId: string,
  candidateId: string,
  answer: DateAnswer | null,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!isUuid(villageId, candidateId)) return fail("候補が見つかりません");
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

  refreshVillage(villageId);
  return { ok: true };
}

// ---------------------------------------------------------------------
// 日程候補の編集（企画者のみ。RLS でも制限している）
// ---------------------------------------------------------------------

/** STEP 1 の期間候補を追加する（名前だけ、または日付つき） */
export async function addPeriodCandidate(
  villageId: string,
  label: string,
): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(villageId)) return fail("村が見つかりません");
  const parsed = candidateLabelSchema.safeParse(label);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "入力を確認してください");

  const supabase = await createClient();
  const { error } = await supabase.from("date_candidates").insert({
    village_id: villageId,
    step: 1,
    label: parsed.data,
    sort_order: 1000,
  });
  if (error) return fail("候補を追加できませんでした");

  refreshVillage(villageId);
  return { ok: true };
}

/** STEP 2 の日付候補を追加する */
export async function addDateCandidate(
  villageId: string,
  parentId: string | null,
  startDate: string,
  endDate: string | null,
): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(villageId) || (parentId !== null && !isUuid(parentId))) {
    return fail("村が見つかりません");
  }
  const parsed = dateCandidateSchema.safeParse({ start_date: startDate, end_date: endDate });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "日付を確認してください");

  const { start_date, end_date } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("date_candidates").insert({
    village_id: villageId,
    step: 2,
    parent_id: parentId,
    label: formatRange(start_date, end_date),
    start_date,
    end_date: end_date ?? start_date,
  });
  if (error) return fail("候補を追加できませんでした");

  refreshVillage(villageId);
  return { ok: true };
}

export async function deleteCandidate(
  villageId: string,
  candidateId: string,
): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(villageId, candidateId)) return fail("候補が見つかりません");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("date_candidates")
    .delete()
    .eq("id", candidateId)
    .eq("village_id", villageId)
    .select("id");
  if (error || data.length === 0) return fail("候補を削除できませんでした");

  refreshVillage(villageId);
  return { ok: true };
}

// ---------------------------------------------------------------------
// 日程の段階を進める・決める（企画者のみ。DB の関数でも確認している）
// ---------------------------------------------------------------------

export async function selectPeriod(villageId: string, candidateId: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(villageId, candidateId)) return fail("候補が見つかりません");
  const supabase = await createClient();
  const { error } = await supabase.rpc("select_schedule_period", {
    p_village_id: villageId,
    p_candidate_id: candidateId,
  });
  if (error) return fail("STEP 2 に進めませんでした");
  refreshVillage(villageId);
  return { ok: true };
}

export async function backToPeriodStep(villageId: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(villageId)) return fail("村が見つかりません");
  const supabase = await createClient();
  const { error } = await supabase.rpc("back_to_period_step", { p_village_id: villageId });
  if (error) return fail("STEP 1 に戻せませんでした");
  refreshVillage(villageId);
  return { ok: true };
}

export async function decideSchedule(villageId: string, candidateId: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(villageId, candidateId)) return fail("候補が見つかりません");
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_schedule", {
    p_village_id: villageId,
    p_candidate_id: candidateId,
  });
  if (error) return fail("日程を決定できませんでした");
  refreshVillage(villageId);
  revalidatePath("/home");
  return { ok: true };
}

export async function reopenSchedule(villageId: string): Promise<ActionResult> {
  await getCurrentUser();
  if (!isUuid(villageId)) return fail("村が見つかりません");
  const supabase = await createClient();
  const { error } = await supabase.rpc("reopen_schedule", { p_village_id: villageId });
  if (error) return fail("日程の決定を取り消せませんでした");
  refreshVillage(villageId);
  revalidatePath("/home");
  return { ok: true };
}
