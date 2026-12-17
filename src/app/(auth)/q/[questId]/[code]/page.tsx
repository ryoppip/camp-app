import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getOptionalUser } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { recruitLabel } from "@/lib/quest";
import { formatNights, formatRange } from "@/lib/schedule";
import { createClient as createAnonClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";
import { inviteCodeSchema, uuidSchema } from "@/lib/validators";
import { GuestJoinForm, MemberJoinForm } from "./join-forms";

/**
 * LINE などで共有したときのプレビュー。クエスト名とギルド名を出す
 * （招待キーを知っている人には、ページ本体でも同じ内容を見せている）
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { questId, code } = await params;
  const id = uuidSchema.safeParse(questId);
  const key = inviteCodeSchema.safeParse(code);
  const fallback: Metadata = { title: "クエストへの招待" };
  if (!id.success || !key.success) return fallback;

  const { url, key: anonKey } = getSupabaseEnv();
  const supabase = createAnonClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await supabase.rpc("preview_quest_invite", {
    p_quest_id: id.data,
    p_code: key.data,
  });
  const quest = data?.[0];
  if (!quest) return fallback;

  const when = quest.start_date
    ? `${formatRange(quest.start_date, quest.end_date)}（${formatNights(quest.start_date, quest.end_date)}）`
    : "参加する人で日程を調整中";
  const title = `「${quest.title}」への招待`;
  const description = `ギルド「${quest.guild_name}」のキャンプ。${when}。名前を入れるだけで参加できます。`;
  return {
    title,
    description,
    openGraph: { title: `${quest.title}｜CAMP GUILD`, description },
  };
}

type Props = PageProps<"/q/[questId]/[code]">;

export default function QuestInvitePage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<InviteSkeleton />}>
      <InviteContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function InviteSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-48 w-full rounded-lg" />
      <Skeleton className="h-12 w-full" />
    </div>
  );
}

async function InviteContent({ params, searchParams }: Props) {
  const { questId, code } = await params;
  // ?to=gear：日程決定のお知らせから来たら、参加後に「準備」を開く
  // ?to=money：割り勘のお知らせから来たら「割り勘」を開く
  const toParam = (await searchParams).to;
  const to = toParam === "gear" || toParam === "money" ? toParam : undefined;
  const id = uuidSchema.safeParse(questId);
  const key = inviteCodeSchema.safeParse(code);

  const supabase = await createClient();
  const valid = id.success && key.success;
  const [user, preview, campsiteRows] = await Promise.all([
    getOptionalUser(),
    valid ? supabase.rpc("preview_quest_invite", { p_quest_id: id.data, p_code: key.data }) : null,
    // キャンプ場のアンケート中なら、候補を見せて参加と一緒に選んでもらう
    valid
      ? supabase.rpc("preview_quest_invite_campsites", { p_quest_id: id.data, p_code: key.data })
      : null,
  ]);
  const quest = preview?.data?.[0];
  const campsites = campsiteRows?.data ?? [];
  const inviteKey = key.success ? key.data : "";

  if (!quest) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="font-heading text-2xl font-bold text-ink">リンクが使えません</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          リンクが正しくないか、ギルドの招待キーが変更されています。送ってくれた人に、もう一度リンクをもらってください。
        </p>
        <Link href="/" className="text-sm text-forest underline underline-offset-4">
          トップへ
        </Link>
      </div>
    );
  }

  // すでに参加している人は、そのままクエストへ
  if (quest.is_quest_member) {
    redirect(
      to
        ? `/quests/${quest.quest_id}/${to}`
        : quest.schedule_mode === "poll" && quest.status === "planning"
          ? `/quests/${quest.quest_id}/schedule`
          : `/quests/${quest.quest_id}`,
    );
  }

  const { open, label } = recruitLabel({ ...quest, memberCount: quest.member_count });
  const polling = quest.schedule_mode === "poll" && quest.status === "planning";
  const when = quest.start_date
    ? `${formatRange(quest.start_date, quest.end_date)}（${formatNights(quest.start_date, quest.end_date)}）`
    : "参加する人で日程を調整中";
  const submitLabel = polling ? "参加して日程に答える" : "このキャンプに参加する";
  const loginHref = `/login?next=${encodeURIComponent(`/q/${quest.quest_id}/${inviteKey}${to ? `?to=${to}` : ""}`)}`;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-xs tracking-widest text-muted-foreground">{quest.guild_name}</p>
        <h1 className="mt-1 font-heading text-2xl leading-snug font-bold text-ink">
          {quest.title}
        </h1>
      </div>

      <article className="qg-poster relative rounded-lg border border-[#e2d6bf] bg-[#fffaf0] px-5 pt-4 pb-5 shadow-[0_2px_0_#e2d6bf,0_12px_28px_-16px_rgba(60,45,20,0.45)]">
        {/* 掲示板に留めるピン */}
        <span
          aria-hidden
          className="absolute -top-1.5 left-1/2 size-3 -translate-x-1/2 rounded-full bg-ember shadow-[0_1px_1px_rgba(0,0,0,0.25)]"
        />
        <div className="mb-3 flex items-start justify-between gap-3">
          <p className="text-[10px] font-bold tracking-[0.3em] text-ember">QUEST REQUEST</p>
          <span
            className={cn(
              "qg-stamp shrink-0 rounded-md border-2 px-2 py-0.5 font-heading text-sm font-bold",
              open ? "border-ember text-ember" : "border-muted-foreground text-muted-foreground",
            )}
            style={{ animationDelay: "0.55s" }}
          >
            {label}
          </span>
        </div>
        <dl className="grid grid-cols-[4.5rem_1fr] gap-x-3 gap-y-2.5 text-sm">
          <dt className="text-xs leading-5 text-muted-foreground">依頼主</dt>
          <dd className="text-ink">{quest.leader_name ?? "—"}</dd>
          <dt className="text-xs leading-5 text-muted-foreground">時期</dt>
          <dd className="text-ink">{when}</dd>
          <dt className="text-xs leading-5 text-muted-foreground">参加</dt>
          <dd className="text-ink">
            {quest.member_count}人{quest.capacity ? `（定員 ${quest.capacity}人）` : ""}
          </dd>
        </dl>
        {quest.description && (
          <p className="mt-4 border-t border-dashed border-[#d9cba9] pt-4 text-sm leading-relaxed whitespace-pre-wrap text-ink">
            {quest.description}
          </p>
        )}
      </article>

      {!open ? (
        <div className="flex flex-col gap-3 rounded-xl bg-muted/60 px-4 py-4 text-center">
          <p className="text-sm text-ink">
            {label === "満員"
              ? "定員に達したため、募集は終わりました。"
              : "このクエストの募集は終わりました。"}
          </p>
          {user && (
            <Link href="/home" className="text-sm text-forest underline underline-offset-4">
              村へ
            </Link>
          )}
        </div>
      ) : user ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            {user.displayName} さんとして参加します。ギルド「{quest.guild_name}
            」にも入ります。
          </p>
          <MemberJoinForm
            questId={quest.quest_id}
            code={inviteKey}
            to={to}
            submitLabel={submitLabel}
            campsites={campsites}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <GuestJoinForm
            questId={quest.quest_id}
            code={inviteKey}
            to={to}
            submitLabel={submitLabel}
            campsites={campsites}
          />
          <p className="text-center text-sm text-muted-foreground">
            CAMP GUILD のアカウントがある人は{" "}
            <Link href={loginHref} className="font-medium text-forest underline underline-offset-4">
              ログイン
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}
