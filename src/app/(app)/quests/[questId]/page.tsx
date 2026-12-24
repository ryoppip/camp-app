import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { CalendarDays, ChevronRight, Crown, Flag, Swords, Trash2 } from "lucide-react";
import { UserAvatar } from "@/components/app/user-avatar";
import { EditTextsPanel } from "@/components/form/edit-texts-panel";
import { FormAlert } from "@/components/form/form-parts";
import { ActionButton } from "@/components/quest/action-button";
import { QuestHeader, RecruitStamp } from "@/components/quest/quest-header";
import { QuestSkeleton } from "@/components/quest/quest-skeleton";
import { GuestNotice } from "@/components/quest/guest-notice";
import { DecidedShare } from "@/components/quest/decided-share";
import { ShareNudge } from "@/components/quest/share-nudge";
import { TallyBar } from "@/components/quest/tally-bar";
import { cn } from "@/lib/utils";
import { getCurrentUser } from "@/lib/auth";
import {
  getCampsitePoll,
  getQuest,
  getSchedule,
  type CampsiteCandidate,
  type CampsiteVote,
  type QuestDetail,
} from "@/lib/data/quests";
import { activeDeadline, QUEST_STAGES, recruitLabel, STAY_LABEL, stayOf } from "@/lib/quest";
import { formatDecided, formatNights, formatRange, toYmdString } from "@/lib/schedule";
import { todayInJapan } from "@/lib/today";
import { DeadlineNote } from "@/components/quest/deadline-note";
import { buildScheduleView, type ScheduleView } from "@/lib/schedule-view";
import { getQuestItems } from "@/lib/data/items";
import { getQuestSite } from "@/lib/data/sites";
import { getMemoryNotes, getQuestPhotos } from "@/lib/data/memories";
import { getQuestExpenses, type ExpenseData } from "@/lib/data/expenses";
import { campsiteNamesLabel } from "@/lib/campsite-link";
import { balancesOf, settle, settleShareLines, yen } from "@/lib/expenses";
import type { QuestPhoto } from "@/lib/memories";
import { BOOKING_LABEL, type BookingStatus } from "@/lib/site";
import { isPersonal, type QuestItem } from "@/lib/gear";
import { acceptQuest, clearQuest, deleteQuest, leaveQuest, updateQuestText } from "../actions";

export const metadata: Metadata = { title: "クエスト" };

type Props = PageProps<"/quests/[questId]">;

export default function QuestPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<QuestSkeleton />}>
      <QuestContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function QuestContent({ params, searchParams }: Props) {
  const user = await getCurrentUser();
  const { questId } = await params;
  const query = await searchParams;
  const quest = await getQuest(questId, user.id);
  if (!quest) notFound();

  const poll = quest.scheduleMode === "poll";
  const cleared = quest.status === "cleared";
  const deadline = activeDeadline(quest);
  const today = deadline ? toYmdString(await todayInJapan()) : "";
  const [schedule, campsites, items, site, photos, notes, money] = await Promise.all([
    poll ? getSchedule(quest.id) : null,
    getCampsitePoll(quest.id),
    getQuestItems(quest.id),
    getQuestSite(quest.id),
    getQuestPhotos(quest.id),
    getMemoryNotes(quest.id),
    // クリアした後は、割り勘のまとめを出す
    cleared ? getQuestExpenses(quest.id) : null,
  ]);
  const showMemories = photos.length > 0 || notes.length > 0 || quest.status === "cleared";
  const view = schedule ? buildScheduleView(quest, schedule) : null;
  const schedulePath = `/quests/${quest.id}/schedule`;

  return (
    <>
      <QuestHeader quest={quest} />

      {query.created && (
        <div className="mb-6 flex max-w-2xl flex-col gap-3">
          <FormAlert tone="success">
            掲示板にクエストを貼り出しました。ギルドの仲間に知らせましょう。
          </FormAlert>
          <ShareNudge
            kind="recruit"
            questTitle={quest.title}
            path={quest.invitePath}
            deadline={deadline}
          />
        </div>
      )}

      {query.joined && (
        <div className="mb-6 max-w-2xl">
          <FormAlert tone="success">クエストに参加しました。</FormAlert>
        </div>
      )}

      {/* パソコンでは 左：依頼書と日程 / 右：参加者と依頼主メニュー */}
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-10">
        <div>
          <QuestSheet quest={quest} campsites={campsites} booking={site.bookingStatus} />

          <div className="mt-5">
            <AcceptArea quest={quest} isGuest={user.isGuest} />
          </div>

          {quest.status !== "cleared" && (
            <div className="mt-8">
              <StageSteps quest={quest} />
            </div>
          )}

          {quest.startDate && quest.status !== "planning" ? (
            <>
              <DecidedBanner quest={quest} href={schedulePath} />
              {quest.me && quest.status === "scheduled" && (
                <DecidedShare quest={quest} campsites={campsites} />
              )}
            </>
          ) : (
            view && (
              <>
                <NextAction quest={quest} view={view} href={schedulePath} />
                {deadline && <DeadlineNote deadline={deadline} today={today} className="mt-3" />}
              </>
            )
          )}

          {view && quest.status === "planning" && view.candidates.length > 0 && (
            <Section
              title="日程調整"
              action={<SectionLink href={schedulePath}>すべて見る</SectionLink>}
            >
              <TopCandidates view={view} />
            </Section>
          )}

          {showMemories && (
            <Section
              title="思い出"
              action={<SectionLink href={`/quests/${quest.id}/memories`}>すべて見る</SectionLink>}
            >
              <MemoriesPreview
                questId={quest.id}
                photos={photos}
                noteCount={notes.length}
                canWrite={Boolean(quest.me)}
              />
            </Section>
          )}

          {money && (
            <Section
              title="割り勘"
              action={<SectionLink href={`/quests/${quest.id}/money`}>くわしく見る</SectionLink>}
            >
              <MoneySummary quest={quest} money={money} userId={user.id} />
            </Section>
          )}

          {(quest.me || items.length > 0) && (
            <Section
              title="準備（持ち物・買い出し）"
              action={<SectionLink href={`/quests/${quest.id}/gear`}>開く</SectionLink>}
            >
              <GearSummary questId={quest.id} items={items} userId={user.id} />
            </Section>
          )}
        </div>

        <aside className="lg:sticky lg:top-20 lg:[&>section:first-child]:mt-0">
          <Section
            title={`参加者　${quest.members.length}${quest.capacity ? ` / ${quest.capacity}` : ""}人`}
          >
            <MemberList quest={quest} view={view} />
          </Section>

          {quest.me &&
            !user.isGuest &&
            recruitLabel({ ...quest, memberCount: quest.members.length }).open && (
              <Section title="LINE で仲間を募集する">
                <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
                  リンクを開いた人は、登録しなくても名前を入れるだけで参加できます。参加するとギルドにも入ります。
                </p>
                <ShareNudge
                  kind="recruit"
                  questTitle={quest.title}
                  path={quest.invitePath}
                  deadline={deadline}
                />
              </Section>
            )}

          {quest.isLeader && <LeaderMenu quest={quest} />}
          {quest.isLeader && (
            <Section title="依頼書を直す">
              <EditTextsPanel
                action={updateQuestText.bind(null, quest.id)}
                openLabel="クエスト名と依頼内容を直す"
                nameField={{
                  name: "title",
                  label: "クエスト名",
                  defaultValue: quest.title,
                  maxLength: 40,
                }}
                textField={{
                  name: "description",
                  label: "依頼内容",
                  defaultValue: quest.description ?? "",
                  maxLength: 500,
                }}
              />
            </Section>
          )}
          {(quest.isLeader || quest.isGuildOwner) && <DeleteQuestMenu quest={quest} />}
        </aside>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mt-8">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-xs font-medium tracking-widest text-muted-foreground">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** 思い出：写真の一部とひとことの数 */
function MemoriesPreview({
  questId,
  photos,
  noteCount,
  canWrite,
}: {
  questId: string;
  photos: QuestPhoto[];
  noteCount: number;
  canWrite: boolean;
}) {
  const href = `/quests/${questId}/memories`;
  if (photos.length === 0) {
    return (
      <Link
        href={href}
        className="block rounded-xl border border-dashed border-border px-4 py-4 text-sm text-muted-foreground hover:border-forest/40"
      >
        {noteCount > 0
          ? `ひとことが${noteCount}件あります。`
          : canWrite
            ? "キャンプの写真やひとことを残しましょう。"
            : "まだ写真はありません。"}
      </Link>
    );
  }
  const shown = photos.slice(0, 6);
  return (
    <Link href={href} className="block">
      <ul className="grid grid-cols-3 gap-1">
        {shown.map((p, i) => (
          <li key={p.id} className="relative aspect-square overflow-hidden rounded-md bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.thumbUrl} alt="" loading="lazy" className="size-full object-cover" />
            {i === shown.length - 1 && photos.length > shown.length && (
              <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-sm font-medium text-white">
                +{photos.length - shown.length}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">
        写真 {photos.length}枚・ひとこと {noteCount}件
      </p>
    </Link>
  );
}

/** 割り勘のまとめ（クリアした後）：合計・自分の精算・誰が誰にいくら渡すか */
function MoneySummary({
  quest,
  money,
  userId,
}: {
  quest: QuestDetail;
  money: ExpenseData;
  userId: string;
}) {
  const { expenses, names } = money;
  const sharePath = `${quest.invitePath}?to=money`;
  const nameOf = (id: string) =>
    quest.members.find((m) => m.userId === id)?.displayName ?? names[id] ?? "（やめた人）";
  const label = (id: string) => (id === userId ? "あなた" : nameOf(id));

  if (expenses.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card p-4">
        <p className="text-sm text-ink">まだ割り勘の記録がありません。</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          キャンプ場代や買い出しなど、立て替えたお金を記録すると、誰が誰にいくら渡せばいいかを計算します。
        </p>
        {quest.me && (
          <div className="mt-3 flex flex-col gap-2">
            <Link
              href={`/quests/${quest.id}/money`}
              className="flex h-11 items-center justify-center rounded-lg bg-forest text-sm font-medium text-paper hover:bg-forest/90"
            >
              立て替えた費用を記録する
            </Link>
            <ShareNudge kind="money" questTitle={quest.title} path={sharePath} />
          </div>
        )}
      </div>
    );
  }

  const total = expenses.reduce((sum, e) => sum + e.amount, 0);
  const balances = balancesOf(expenses);
  const transfers = settle(balances);
  const mine = balances.get(userId) ?? 0;
  const shareLines = settleShareLines(
    expenses,
    quest.members.map((m) => m.userId),
    nameOf,
  );

  return (
    <div className="rounded-xl border border-forest/30 bg-forest-soft/50 p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-xs text-muted-foreground">合計（{expenses.length}件）</p>
        <p className="font-heading text-xl font-bold text-ink">{yen(total)}</p>
      </div>
      {quest.me && (
        <p
          className={cn(
            "mt-3 rounded-lg bg-card px-3 py-2 text-sm font-medium",
            mine > 0 ? "text-forest" : mine < 0 ? "text-ember" : "text-ink",
          )}
        >
          {mine > 0
            ? `あなたは ${yen(mine)} 受け取ります`
            : mine < 0
              ? `あなたは ${yen(-mine)} 払います`
              : "あなたの精算はありません"}
        </p>
      )}
      <p className="mt-3 mb-1.5 text-xs text-muted-foreground">精算のしかた</p>
      {transfers.length > 0 ? (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
          {transfers.map((t) => (
            <li
              key={`${t.from}-${t.to}`}
              className={cn(
                "flex items-center gap-2 px-3 py-2.5 text-sm",
                (t.from === userId || t.to === userId) && "bg-sand/40",
              )}
            >
              <span className="min-w-0 truncate font-medium text-ink">{label(t.from)}</span>
              <span className="text-muted-foreground" aria-label="から">
                →
              </span>
              <span className="min-w-0 truncate font-medium text-ink">{label(t.to)}</span>
              <span className="ml-auto shrink-0 font-medium text-ink">{yen(t.amount)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg bg-card px-3 py-2.5 text-sm text-ink">
          精算はありません。ぴったりです
        </p>
      )}
      {quest.me && (
        <div className="mt-3">
          <ShareNudge
            kind="settle"
            questTitle={quest.title}
            path={sharePath}
            details={shareLines}
          />
        </div>
      )}
    </div>
  );
}

/** 準備の状況：自分の担当と、担当が決まっていない数 */
function GearSummary({
  questId,
  items,
  userId,
}: {
  questId: string;
  items: QuestItem[];
  userId: string;
}) {
  const mine = items.filter((i) => i.assigneeIds.includes(userId));
  // 個人の持ち物（各自）と買い出しは担当を決めないので数えない
  const shared = items.filter((i) => i.kind === "gear" && !isPersonal(i));
  const shopping = items.filter((i) => i.kind === "shopping");
  const bought = shopping.filter((i) => i.isDone).length;
  const unassigned = shared.filter((i) => i.assigneeIds.length === 0).length;
  return (
    <Link
      href={`/quests/${questId}/gear`}
      className="block rounded-xl border border-border bg-card px-4 py-3 text-sm hover:border-forest/40"
    >
      {items.length === 0 ? (
        <span className="text-muted-foreground">
          まだ何もありません。誰が何を持っていくかを決めましょう。
        </span>
      ) : (
        <div className="flex flex-col gap-1">
          <p className="text-ink">
            あなたの担当：
            {mine.length > 0 ? (
              <span className="font-medium">{mine.map((i) => i.name).join("、")}</span>
            ) : (
              <span className="text-muted-foreground">なし</span>
            )}
          </p>
          <p className={cn("text-xs", unassigned > 0 ? "text-ember" : "text-forest")}>
            {unassigned > 0
              ? `担当が決まっていないもの：${unassigned}件`
              : shared.length > 0
                ? `全${shared.length}件の担当が決まっています`
                : "各自で用意するものだけです"}
          </p>
          {shopping.length > 0 && (
            <p className="text-xs text-muted-foreground">
              買い出し：買った {bought} / {shopping.length}
            </p>
          )}
        </div>
      )}
    </Link>
  );
}

function SectionLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center text-xs text-forest hover:underline">
      {children}
      <ChevronRight className="size-3.5" aria-hidden />
    </Link>
  );
}

/** 依頼書の本体 */
/** 依頼書の「場所」：決まったキャンプ場か、アンケートの状況 */
function CampsiteSummary({
  quest,
  campsites,
  booking,
}: {
  quest: QuestDetail;
  booking: BookingStatus;
  campsites: { candidates: CampsiteCandidate[]; votes: CampsiteVote[] };
}) {
  const decided = campsites.candidates.find((c) => c.id === quest.campsiteCandidateId);
  if (decided) {
    return (
      <Link
        href={`/quests/${quest.id}/site`}
        className="group inline-flex flex-wrap items-center gap-x-2"
      >
        <span className="text-forest underline underline-offset-4">{decided.name}</span>
        <span
          className={cn(
            "text-xs",
            booking === "not_booked" ? "text-ember" : "text-muted-foreground",
          )}
        >
          {BOOKING_LABEL[booking]}
        </span>
      </Link>
    );
  }
  if (campsites.candidates.length > 0) {
    return (
      <Link
        href={`/quests/${quest.id}/schedule`}
        className="text-forest underline underline-offset-4"
      >
        アンケート中（{campsiteNamesLabel(campsites.candidates.map((c) => c.name))}）
      </Link>
    );
  }
  return (
    <Link href={`/quests/${quest.id}/site`} className="text-muted-foreground hover:underline">
      キャンプ場はこれから
    </Link>
  );
}

function QuestSheet({
  quest,
  campsites,
  booking,
}: {
  quest: QuestDetail;
  booking: BookingStatus;
  campsites: { candidates: CampsiteCandidate[]; votes: CampsiteVote[] };
}) {
  const when = quest.startDate
    ? `${formatRange(quest.startDate, quest.endDate)}（${formatNights(quest.startDate, quest.endDate)}）`
    : "受注した人で日程調整";

  return (
    <article className="relative rounded-lg border border-[#e2d6bf] bg-[#fffaf0] px-5 pt-4 pb-5 shadow-[0_1px_0_#e2d6bf,0_2px_8px_-2px_rgba(60,45,20,0.12)]">
      <span
        aria-hidden
        className="absolute -top-1.5 left-1/2 size-3 -translate-x-1/2 rounded-full bg-ember shadow-[0_1px_1px_rgba(0,0,0,0.25)]"
      />
      <div className="flex items-start justify-between gap-3">
        <p className="text-[10px] font-bold tracking-[0.3em] text-ember">QUEST REQUEST</p>
        <RecruitStamp quest={{ ...quest, memberCount: quest.members.length }} />
      </div>

      <dl className="mt-3 grid grid-cols-[4.5rem_1fr] gap-x-3 gap-y-2.5 text-sm">
        <dt className="text-xs leading-5 text-muted-foreground">依頼主</dt>
        <dd className="text-ink">{quest.leader?.displayName ?? "—"}</dd>
        <dt className="text-xs leading-5 text-muted-foreground">種類</dt>
        <dd className="text-ink">{STAY_LABEL[stayOf(quest)]}</dd>
        <dt className="text-xs leading-5 text-muted-foreground">時期</dt>
        <dd className="text-ink">{when}</dd>
        <dt className="text-xs leading-5 text-muted-foreground">場所</dt>
        <dd>
          <CampsiteSummary quest={quest} campsites={campsites} booking={booking} />
        </dd>
        <dt className="text-xs leading-5 text-muted-foreground">定員</dt>
        <dd className="text-ink">{quest.capacity ? `${quest.capacity}人まで` : "制限なし"}</dd>
      </dl>

      {quest.description && (
        <div className="mt-4 border-t border-dashed border-[#d9cba9] pt-4">
          <p className="text-xs text-muted-foreground">依頼内容</p>
          <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-wrap text-ink">
            {quest.description}
          </p>
        </div>
      )}
    </article>
  );
}

/** 受注ボタンまわり */
function AcceptArea({ quest, isGuest }: { quest: QuestDetail; isGuest: boolean }) {
  if (quest.status === "cleared") {
    return (
      <p className="rounded-xl bg-sand/60 px-4 py-3 text-center text-sm text-[#5b4a2c]">
        このクエストはクリアしました。
      </p>
    );
  }

  if (quest.me) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-forest/30 bg-forest-soft/60 px-4 py-3">
        <p className="flex items-center gap-2 text-sm font-medium text-forest">
          <Swords className="size-4" aria-hidden />
          {quest.isLeader ? "あなたが依頼主です" : "受注しています"}
        </p>
        {!quest.isLeader && !isGuest && (
          <ActionButton
            action={leaveQuest.bind(null, quest.id)}
            confirmMessage="このクエストの受注を取り消します。日程の回答も集計から外れます。よろしいですか？"
            successMessage="受注を取り消しました"
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
          >
            受注を取り消す
          </ActionButton>
        )}
      </div>
    );
  }

  const { open, label } = recruitLabel({
    ...quest,
    memberCount: quest.members.length,
  });
  if (!open) {
    return (
      <p className="rounded-xl border border-border bg-muted/60 px-4 py-3 text-center text-sm text-muted-foreground">
        {label === "満員" ? "定員に達しているため受注できません。" : "受付は締め切られています。"}
      </p>
    );
  }

  if (isGuest) {
    return (
      <GuestNotice>
        ゲストは、LINE で届いたリンクから参加したクエストにだけ参加できます。
      </GuestNotice>
    );
  }

  return (
    <ActionButton
      action={acceptQuest.bind(null, quest.id)}
      successMessage="クエストを受注しました"
      size="lg"
      className="h-14 w-full text-base"
    >
      <Swords aria-hidden />
      このクエストを受注する
    </ActionButton>
  );
}

function StageSteps({ quest }: { quest: QuestDetail }) {
  // 日程を決めて募集したクエストは「日程調整」を飛ばす
  const stages = quest.scheduleMode === "fixed" ? QUEST_STAGES.slice(1) : QUEST_STAGES;
  const currentIndex = stages.findIndex((s) => s.status === quest.status);
  return (
    <ol
      className={cn("grid gap-1.5", stages.length === 4 ? "grid-cols-4" : "grid-cols-3")}
      aria-label="クエストの進み具合"
    >
      {stages.map((stage, i) => (
        <li
          key={stage.status}
          aria-current={i === currentIndex ? "step" : undefined}
          className="flex flex-col gap-1.5"
        >
          <span className={cn("h-1 rounded-full", i <= currentIndex ? "bg-forest" : "bg-border")} />
          <span
            className={cn(
              "text-xs",
              i === currentIndex ? "font-medium text-forest" : "text-muted-foreground",
            )}
          >
            {stage.label}
          </span>
        </li>
      ))}
    </ol>
  );
}

function DecidedBanner({ quest, href }: { quest: QuestDetail; href: string }) {
  if (!quest.startDate) return null;
  return (
    <Link href={href} className="mt-6 block rounded-2xl bg-forest px-5 py-5 text-paper">
      <p className="text-xs tracking-widest text-paper/70">
        {quest.status === "cleared" ? "クリアした日程" : "出発の日"}
      </p>
      <p className="mt-1 font-heading text-xl leading-snug font-bold">
        {formatDecided(quest.startDate, quest.endDate)}
      </p>
      <p className="mt-1 text-sm text-paper/80">
        {formatNights(quest.startDate, quest.endDate)}・参加 {quest.members.length}人
      </p>
    </Link>
  );
}

/** 参加者で日程調整するクエストの「次にやること」 */
function NextAction({
  quest,
  view,
  href,
}: {
  quest: QuestDetail;
  view: ScheduleView;
  href: string;
}) {
  let title: string;
  let body: string;
  let urgent = false;

  if (!quest.me) {
    title = "日程は受注した人で決めます";
    body = "受注すると、日程の候補に回答できるようになります。";
  } else if (view.candidates.length === 0) {
    title = quest.isLeader ? "日程の候補を追加しましょう" : "日程の候補を待っています";
    body = quest.isLeader
      ? "候補がまだありません。日程の画面から追加してください。"
      : "依頼主が候補を追加すると、回答できるようになります。";
  } else if (view.myUnansweredCount > 0) {
    title = "日程の回答をお願いします";
    body = `${view.myUnansweredCount}件の候補にまだ回答していません。`;
    urgent = true;
  } else if (quest.isLeader) {
    title = "日程を決めましょう";
    body =
      view.unansweredMembers.length > 0
        ? `まだ回答していない人が${view.unansweredMembers.length}人います。`
        : "全員の回答がそろいました。日ごとの集計を見て、日程を決定しましょう。";
  } else {
    title = "回答ありがとうございます";
    body =
      view.unansweredMembers.length > 0
        ? `みんなの回答を待っています（未回答 ${view.unansweredMembers.length}人）。`
        : "全員の回答がそろいました。依頼主が日程を決めるのを待ちましょう。";
  }

  return (
    <Link
      href={href}
      className={cn(
        "mt-6 flex items-center gap-4 rounded-2xl border px-5 py-4 transition-colors",
        urgent
          ? "border-ember/40 bg-[#fbf1e8] hover:bg-[#f8e9dc]"
          : "border-border bg-card hover:bg-forest-soft/40",
      )}
    >
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full",
          urgent ? "bg-ember text-white" : "bg-forest-soft text-forest",
        )}
      >
        <CalendarDays className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-ink">{title}</span>
        <span className="mt-0.5 block text-sm leading-relaxed text-muted-foreground">{body}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

function TopCandidates({ view }: { view: ScheduleView }) {
  const ranked = view.candidates
    .map((c) => ({ c, t: view.tallies.get(c.id)! }))
    .sort((a, b) => b.t.score - a.t.score)
    .slice(0, 3);

  return (
    <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
      {ranked.map(({ c, t }) => (
        <li key={c.id} className="px-4 py-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-ink">
              {c.label}
              {c.startDate && (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {formatRange(c.startDate, c.endDate)}
                </span>
              )}
            </p>
            {t.isTop && (
              <span className="rounded-full bg-forest px-2 py-0.5 text-xs font-medium text-paper">
                有力
              </span>
            )}
          </div>
          <TallyBar tally={t} />
        </li>
      ))}
    </ul>
  );
}

function MemberList({ quest, view }: { quest: QuestDetail; view: ScheduleView | null }) {
  const unanswered = new Set(view?.unansweredMembers.map((m) => m.userId));
  const showAnswers =
    Boolean(view) && quest.status === "planning" && (view?.candidates.length ?? 0) > 0;

  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card">
      {quest.members.map((m) => (
        <li key={m.userId} className="flex items-center gap-3 px-4 py-3">
          <UserAvatar name={m.displayName} src={m.avatarUrl} seed={m.userId} />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 truncate text-sm text-ink">
              {m.displayName}
              {m.userId === quest.me?.userId && (
                <span className="text-xs text-muted-foreground">（あなた）</span>
              )}
            </p>
            {showAnswers && (
              <p
                className={cn(
                  "text-xs",
                  unanswered.has(m.userId) ? "text-ember" : "text-muted-foreground",
                )}
              >
                {unanswered.has(m.userId) ? "日程 未回答" : "日程 回答済み"}
              </p>
            )}
          </div>
          {m.role === "leader" && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sand px-2 py-0.5 text-xs text-[#5b4a2c]">
              <Crown className="size-3" aria-hidden />
              依頼主
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** クエストの削除（依頼主かギルドのオーナー） */
function DeleteQuestMenu({ quest }: { quest: QuestDetail }) {
  return (
    <section className="mt-6 rounded-xl border border-destructive/30 p-4">
      <h2 className="text-sm font-medium text-ink">クエストを削除する</h2>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        日程の回答・キャンプ場・持ち物・割り勘は消え、元に戻せません。写真とひとことは、ギルドの思い出に残ります。
        {!quest.isLeader && "ギルドのオーナーなので削除できます。"}
      </p>
      <ActionButton
        action={deleteQuest.bind(null, quest.id)}
        confirmMessage={`「${quest.title}」を削除します。日程の回答・持ち物・割り勘は消え、元に戻せません（写真とひとことはギルドの思い出に残ります）。本当に削除しますか？`}
        variant="outline"
        className="mt-3 h-11 w-full border-destructive/40 bg-card text-destructive hover:bg-destructive/10 hover:text-destructive"
      >
        <Trash2 aria-hidden />
        このクエストを削除する
      </ActionButton>
    </section>
  );
}

function LeaderMenu({ quest }: { quest: QuestDetail }) {
  const canClear = quest.status !== "planning" && Boolean(quest.startDate);
  if (quest.status === "cleared" || !canClear) return null;

  return (
    <section className="mt-10 rounded-xl border border-border bg-sand/40 p-4">
      <h2 className="text-sm font-medium text-ink">依頼主メニュー</h2>
      <div className="mt-3 flex flex-col gap-2">
        {canClear && (
          <ActionButton
            action={clearQuest.bind(null, quest.id)}
            confirmMessage="キャンプお疲れさまでした！このクエストをクリアにします。よろしいですか？"
            successMessage="クエストクリア！"
            className="h-11"
          >
            <Flag aria-hidden />
            クエストクリアにする
          </ActionButton>
        )}
      </div>
    </section>
  );
}
