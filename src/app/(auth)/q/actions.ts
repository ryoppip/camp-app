"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser, getOptionalUser } from "@/lib/auth";
import { captchaErrorMessage, captchaTokenFrom } from "@/lib/captcha";
import { isLinePictureUrl } from "@/lib/liff";
import { recruitLabel } from "@/lib/quest";
import { createClient } from "@/lib/supabase/server";
import {
  fieldErrorsOf,
  formValues,
  guestJoinSchema,
  inviteCodeSchema,
  uuidSchema,
  type FormState,
} from "@/lib/validators";

/** 招待リンクのクエストと招待キーを確かめる */
function parseInvite(questId: string, code: string) {
  const id = uuidSchema.safeParse(questId);
  const key = inviteCodeSchema.safeParse(code);
  return id.success && key.success ? { questId: id.data, code: key.data } : null;
}

function rpcErrorMessage(message: string | undefined, fallback: string) {
  return message && /[ぁ-んァ-ン一-龥]/.test(message) ? message : fallback;
}

/** 参加したあとに開くページ。日程調整中なら回答の画面へ */
async function destination(questId: string, to?: string) {
  if (to === "gear") return `/quests/${questId}/gear?joined=1`;
  const supabase = await createClient();
  const { data } = await supabase
    .from("quests")
    .select(
      "schedule_mode, status, campsite_candidate_id, campsite_candidates!campsite_candidates_quest_id_fkey ( id )",
    )
    .eq("id", questId)
    .maybeSingle();
  const polling = data?.schedule_mode === "poll" && data.status === "planning";
  const campsitePoll =
    Boolean(data) && !data?.campsite_candidate_id && (data?.campsite_candidates.length ?? 0) > 0;
  return polling || campsitePoll
    ? `/quests/${questId}/schedule?joined=1`
    : `/quests/${questId}?joined=1`;
}

async function join(questId: string, code: string): Promise<string | null> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("join_quest_by_invite", {
    p_quest_id: questId,
    p_code: code,
  });
  if (error)
    return rpcErrorMessage(error.message, "参加できませんでした。もう一度お試しください。");
  revalidatePath("/home");
  revalidatePath(`/quests/${questId}`, "layout");
  return null;
}

/** 招待画面で選んだキャンプ場に投票する（参加したあと）。うまくいかなくても参加はできているので止めない */
async function voteCampsite(questId: string, formData: FormData) {
  const campsiteId = uuidSchema.safeParse(formData.get("campsiteId"));
  if (!campsiteId.success) return;
  const supabase = await createClient();
  await supabase.rpc("submit_quest_answers", {
    p_quest_id: questId,
    p_dates: null,
    p_campsite_id: campsiteId.data,
  });
}

/** ログインしていない人：名前を入れてゲストとして参加する */
export async function joinQuestAsGuest(
  rawQuestId: string,
  rawCode: string,
  to: string | undefined,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData, ["displayName"]);
  const invite = parseInvite(rawQuestId, rawCode);
  if (!invite) return { error: "リンクが正しくありません", values };

  const parsed = guestJoinSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };

  const supabase = await createClient();

  // 募集が終わっているなら、ゲストのアカウントを作らずに止める
  const { data: preview } = await supabase.rpc("preview_quest_invite", {
    p_quest_id: invite.questId,
    p_code: invite.code,
  });
  const quest = preview?.[0];
  if (!quest) return { error: "リンクが正しくないか、招待キーが変更されています", values };
  if (!recruitLabel({ ...quest, memberCount: quest.member_count }).open) {
    return { error: "このクエストの募集は終わりました", values };
  }

  // すでにログインしている（別のタブで参加した等）なら、そのまま参加する
  if (!(await getOptionalUser())) {
    const { error } = await supabase.auth.signInAnonymously({
      options: {
        data: { display_name: parsed.data.displayName },
        captchaToken: captchaTokenFrom(formData),
      },
    });
    if (error) {
      return {
        error:
          error.code === "captcha_failed"
            ? captchaErrorMessage(error.message)
            : "参加できませんでした。時間をおいてもう一度お試しください。",
        values,
      };
    }
  }

  const joinError = await join(invite.questId, invite.code);
  if (joinError) return { error: joinError, values };
  await saveLineAvatar(formData);
  await voteCampsite(invite.questId, formData);
  redirect(await destination(invite.questId, to));
}

/** LINE の中で参加したときは、LINE のアイコンをプロフィールに入れる（アイコンがまだない人だけ） */
async function saveLineAvatar(formData: FormData) {
  const avatarUrl = formData.get("avatarUrl");
  if (typeof avatarUrl !== "string" || !isLinePictureUrl(avatarUrl)) return;
  // サインインした直後なので、キャッシュされた getOptionalUser ではなく直接確かめる
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return;
  const { error } = await supabase
    .from("profiles")
    .update({ avatar_url: avatarUrl })
    .eq("id", userId)
    .is("avatar_url", null);
  if (error) console.warn("[join] avatar", error.message);
}

/** ログインしている人：ボタンひとつで参加する */
export async function joinQuestAsMember(
  rawQuestId: string,
  rawCode: string,
  to: string | undefined,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  // ゲストも、LINE で届いた別のクエストのリンクからなら参加できる
  await getCurrentUser();
  const invite = parseInvite(rawQuestId, rawCode);
  if (!invite) return { error: "リンクが正しくありません" };
  const joinError = await join(invite.questId, invite.code);
  if (joinError) return { error: joinError };
  await voteCampsite(invite.questId, formData);
  redirect(await destination(invite.questId, to));
}
