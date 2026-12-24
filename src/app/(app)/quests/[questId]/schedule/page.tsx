import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { Check, ChevronDown, ExternalLink, MapPin, Swords, Trash2 } from "lucide-react";
import { UserAvatar } from "@/components/app/user-avatar";
import { FormAlert } from "@/components/form/form-parts";
import { ActionButton } from "@/components/quest/action-button";
import { AnswerDeadlineForm } from "@/components/quest/answer-deadline";
import { AnswerForm } from "@/components/quest/answer-form";
import { AvailabilityCalendar } from "@/components/quest/availability-calendar";
import { AddCampsiteForm, CampsiteCard } from "@/components/quest/campsite-forms";
import { DecideDatesForm } from "@/components/quest/decide-dates-form";
import { DeadlineNote } from "@/components/quest/deadline-note";
import { DecidedShare } from "@/components/quest/decided-share";
import { GuestNotice } from "@/components/quest/guest-notice";
import { AddPeriodForm } from "@/components/quest/period-picker";
import { QuestHeader } from "@/components/quest/quest-header";
import { QuestSkeleton } from "@/components/quest/quest-skeleton";
import { ResultsView } from "@/components/quest/results-view";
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
  type DateCandidate,
  type QuestDetail,
} from "@/lib/data/quests";
import {
  ANSWER_LABEL,
  dayAvailability,
  toYmdString,
  formatDecided,
  formatNights,
  formatRange,
  type CandidateTally,
} from "@/lib/schedule";
import { isNapCampUrl } from "@/lib/campsite-link";
import { activeDeadline, recruitLabel } from "@/lib/quest";
import { buildScheduleView, type ScheduleView } from "@/lib/schedule-view";
import { todayInJapan } from "@/lib/today";
import {
  acceptQuest,
  decideCampsite,
  deleteCampsiteCandidate,
  deleteCandidate,
  reopenSchedule,
} from "../../actions";

export const metadata: Metadata = { title: "日程・キャンプ場" };

/** キャンプ場アンケートの候補の上限（DB のトリガーと同じ） */
const MAX_CAMPSITES = 10;

type Props = PageProps<"/quests/[questId]/schedule">;

export default function SchedulePage({ params, searchParams }: Props) {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <Suspense fallback={<QuestSkeleton />}>
        <ScheduleContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type CampsitePoll = { candidates: CampsiteCandidate[]; votes: CampsiteVote[] };

async function ScheduleContent({ params, searchParams }: Props) {
  const user = await getCurrentUser();
  const { questId } = await params;
  const query = await searchParams;
  const quest = await getQuest(questId, user.id);
  if (!quest) notFound();

  const [schedule, campsites] = await Promise.all([
    getSchedule(quest.id),
    getCampsitePoll(quest.id),
  ]);
  const view = buildScheduleView(quest, schedule);
  const polling = quest.scheduleMode === "poll" && quest.status === "planning";
  const campsiteOpen = campsites.candidates.length > 0 && !quest.campsiteCandidateId;
  const cleared = quest.status === "cleared";
  const hasQuestions = !cleared && (polling || campsiteOpen);
  const myVote = campsites.votes.find((v) => v.userId === user.id)?.candidateId ?? null;
  // 取り消せる候補：依頼主はすべて、受注した人は自分が出したもの
  const myCampsites = campsites.candidates.filter((c) => quest.isLeader || c.createdBy === user.id);
  const deadline = activeDeadline(quest);
  const today = toYmdString(await todayInJapan());

  return (
    <>
      <QuestHeader quest={quest} subtitle="日程・キャンプ場" />
      {query.joined && (
        <div className="mb-6">
          <FormAlert tone="success">
            クエストに参加しました！ 候補ごとに答えて、最後に「回答を送信」を押してください。
          </FormAlert>
        </div>
      )}

      {!polling && <DecidedCard quest={quest} isGuest={user.isGuest} campsites={campsites} />}

      {deadline && <DeadlineNote deadline={deadline} today={today} className="mt-6" />}

      {hasQuestions && (
        <Section
          title="あなたの回答"
          description={
            polling
              ? "候補ごとに ◎ 参加できる / △ 予定次第 / × 参加できない を選びます。◎△ のときは、行けない日もタップで選べます。"
              : undefined
          }
        >
          {quest.me ? (
            polling && view.candidates.length === 0 && !campsiteOpen ? (
              <EmptyNote>
                {quest.isLeader
                  ? "まだ日程の候補がありません。下の「依頼主メニュー」から追加してください。"
                  : "依頼主が日程の候補を追加するまでお待ちください。"}
              </EmptyNote>
            ) : (
              <AnswerForm
                questId={quest.id}
                periods={
                  polling
                    ? view.candidates.map((c) => ({
                        id: c.id,
                        label: c.label,
                        sub: candidateSub(c),
                        startDate: c.startDate,
                        endDate: c.endDate,
                      }))
                    : []
                }
                initialAnswers={view.myAnswers}
                initialNgDates={view.myNgDates}
                campsites={campsiteOpen ? campsites.candidates : []}
                initialCampsite={myVote}
              />
            )
          ) : user.isGuest ? (
            <GuestNotice>
              ゲストは、LINE で届いたリンクから参加したクエストにだけ回答できます。
            </GuestNotice>
          ) : (
            <AcceptPrompt quest={quest} />
          )}
        </Section>
      )}

      {/* キャンプ場の提案（受注した人・依頼主）。出した候補はキャンプ場アンケートに入る */}
      {quest.me &&
        !cleared &&
        !quest.campsiteCandidateId &&
        campsites.candidates.length < MAX_CAMPSITES && (
          <div className="mt-6">
            <CampsiteCard
              title="キャンプ場を提案する"
              description={`行ってみたいところを、キャンプ場アンケートの候補に出せます（${MAX_CAMPSITES}個まで）`}
              count={myCampsites.length || undefined}
            >
              <AddCampsiteForm
                questId={quest.id}
                removable={myCampsites}
                removableTitle={quest.isLeader ? "いまの候補" : "あなたが出した候補"}
              />
            </CampsiteCard>
          </div>
        )}

      {polling && (
        <>
          <Section title="みんなの回答（日程）">
            {view.candidates.length > 0 ? (
              <ResultsView
                list={<CandidateResults quest={quest} view={view} />}
                table={<ResultsTable quest={quest} view={view} />}
              />
            ) : (
              <p className="text-sm text-muted-foreground">まだ候補がありません。</p>
            )}
          </Section>

          {!user.isGuest && view.unansweredMembers.length > 0 && view.candidates.length > 0 && (
            <Section title={`まだ回答していない人　${view.unansweredMembers.length}人`}>
              <p className="mb-3 text-sm text-ink">
                {view.unansweredMembers.map((m) => m.displayName).join("、")}
              </p>
              <ShareNudge
                kind="answer"
                questTitle={quest.title}
                path={quest.invitePath}
                names={view.unansweredMembers.map((m) => m.displayName)}
                deadline={deadline}
              />
            </Section>
          )}
        </>
      )}

      {campsites.candidates.length > 0 && (
        <Section title="キャンプ場アンケート">
          <CampsiteResults quest={quest} poll={campsites} />
        </Section>
      )}

      {quest.isLeader && !cleared && <LeaderTools quest={quest} view={view} polling={polling} />}
    </>
  );
}

// ---------------------------------------------------------------------

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-8">
      <h2 className="font-medium text-ink">{title}</h2>
      {description && (
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
      )}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

function candidateSub(c: DateCandidate) {
  return c.startDate ? formatRange(c.startDate, c.endDate) : undefined;
}

function CandidateResults({ quest, view }: { quest: QuestDetail; view: ScheduleView }) {
  const nameOf = new Map(quest.members.map((m) => [m.userId, m.displayName]));
  const name = (id: string) => nameOf.get(id) ?? "メンバー";
  const memberIds = quest.members.map((m) => m.userId);

  return (
    <ul className="flex flex-col gap-3">
      {view.candidates.map((c) => {
        const tally = view.tallies.get(c.id) as CandidateTally;
        const sub = candidateSub(c);
        return (
          <li
            key={c.id}
            className={cn(
              "rounded-xl border bg-card p-4",
              tally.isTop ? "border-forest/40 ring-1 ring-forest/15" : "border-border",
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium text-ink">{c.label}</p>
                {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {tally.isTop && (
                  <span className="rounded-full bg-forest px-2 py-0.5 text-xs font-medium text-paper">
                    有力
                  </span>
                )}
                {quest.isLeader && (
                  <ActionButton
                    action={deleteCandidate.bind(null, quest.id, c.id)}
                    confirmMessage={`候補「${c.label}」を削除します。この候補への回答も消えます。よろしいですか？`}
                    successMessage="候補を削除しました"
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground"
                    aria-label={`候補「${c.label}」を削除`}
                  >
                    <Trash2 aria-hidden />
                  </ActionButton>
                )}
              </div>
            </div>
            <div className="mt-3">
              <TallyBar tally={tally} />
            </div>

            <details className="group mt-3">
              <summary className="cursor-pointer list-none text-xs text-forest underline-offset-4 hover:underline">
                <span className="group-open:hidden">誰がどう答えたか見る</span>
                <span className="hidden group-open:inline">閉じる</span>
              </summary>
              <dl className="mt-3 flex flex-col gap-2 text-sm">
                {(["yes", "maybe", "no"] as const).map((a) => (
                  <div key={a} className="flex gap-3">
                    <dt className="w-16 shrink-0 text-xs text-muted-foreground">
                      {ANSWER_LABEL[a].symbol} {ANSWER_LABEL[a].text}
                    </dt>
                    <dd className="text-ink">{tally[a].map(name).join("、") || "—"}</dd>
                  </div>
                ))}
                {tally.unanswered.length > 0 && (
                  <div className="flex gap-3">
                    <dt className="w-16 shrink-0 text-xs text-ember">未回答</dt>
                    <dd className="text-ink">{tally.unanswered.map(name).join("、")}</dd>
                  </div>
                )}
              </dl>
            </details>

            {c.startDate && tally.yes.length + tally.maybe.length > 0 && (
              // 日ごとの集計は最初は閉じておき、押すと開く
              <details className="group/days mt-4 border-t border-border pt-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg py-1 text-xs font-medium text-ink [&::-webkit-details-marker]:hidden">
                  <span>日ごとの集計を見る</span>
                  <ChevronDown
                    className="size-4 text-muted-foreground transition-transform group-open/days:rotate-180"
                    aria-hidden
                  />
                </summary>
                <div className="mt-2">
                  <AvailabilityCalendar
                    label={c.label}
                    days={dayAvailability(c, memberIds, view.responses)}
                    memberCount={quest.members.length}
                    nameOf={name}
                  />
                </div>
              </details>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ResultsTable({ quest, view }: { quest: QuestDetail; view: ScheduleView }) {
  const cell = (tally: CandidateTally | undefined, userId: string, candidateId: string) => {
    if (!tally) return null;
    const ng = view.responses.find((r) => r.candidateId === candidateId && r.userId === userId)
      ?.ngDates.length;
    const mark = (symbol: ReactNode) => (
      <span className="inline-flex flex-col items-center leading-none">
        {symbol}
        {ng ? <span className="mt-0.5 text-[9px] text-ember">NG{ng}日</span> : null}
      </span>
    );
    if (tally.yes.includes(userId)) return mark(<span className="font-medium text-forest">◎</span>);
    if (tally.maybe.includes(userId))
      return mark(<span className="font-medium text-[#8a7445]">△</span>);
    if (tally.no.includes(userId)) return <span className="text-muted-foreground">×</span>;
    return <span className="text-ember/70">−</span>;
  };

  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-border">
            <th
              scope="col"
              className="sticky left-0 z-10 bg-card px-3 py-2 text-left text-xs font-medium text-muted-foreground"
            >
              メンバー
            </th>
            {view.candidates.map((c) => (
              <th
                key={c.id}
                scope="col"
                className="min-w-16 px-2 py-2 text-center text-xs font-medium whitespace-nowrap text-ink"
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {quest.members.map((m) => (
            <tr key={m.userId} className="border-b border-border last:border-0">
              <th
                scope="row"
                className="sticky left-0 z-10 bg-card px-3 py-2 text-left font-normal whitespace-nowrap"
              >
                <span className="flex items-center gap-2">
                  <UserAvatar
                    name={m.displayName}
                    src={m.avatarUrl}
                    seed={m.userId}
                    className="size-6 [&_[data-slot=avatar-fallback]]:text-[10px]"
                  />
                  <span className="max-w-24 truncate">{m.displayName}</span>
                </span>
              </th>
              {view.candidates.map((c) => (
                <td key={c.id} className="px-2 py-2 text-center text-base">
                  {cell(view.tallies.get(c.id), m.userId, c.id)}
                </td>
              ))}
            </tr>
          ))}
          <tr className="bg-muted/50">
            <th
              scope="row"
              className="sticky left-0 z-10 bg-muted px-3 py-2 text-left text-xs font-medium text-muted-foreground"
            >
              ◎ の人数
            </th>
            {view.candidates.map((c) => (
              <td key={c.id} className="px-2 py-2 text-center text-xs font-medium text-forest">
                {view.tallies.get(c.id)?.yes.length ?? 0}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function CampsiteResults({ quest, poll }: { quest: QuestDetail; poll: CampsitePoll }) {
  const nameOf = new Map(quest.members.map((m) => [m.userId, m.displayName]));
  const memberIds = new Set(quest.members.map((m) => m.userId));
  const votes = poll.votes.filter((v) => memberIds.has(v.userId));
  const counts = poll.candidates.map((c) => votes.filter((v) => v.candidateId === c.id));
  const best = Math.max(0, ...counts.map((v) => v.length));
  const decided = quest.campsiteCandidateId;
  const notVoted = quest.members.filter((m) => !votes.some((v) => v.userId === m.userId));

  return (
    <div className="flex flex-col gap-3">
      {decided && (
        <p className="flex items-center gap-2 rounded-xl bg-forest px-4 py-3 text-sm font-medium text-paper">
          <Check className="size-4" aria-hidden />
          キャンプ場は「{poll.candidates.find((c) => c.id === decided)?.name}」に決まりました
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {poll.candidates.map((c, i) => {
          const voters = counts[i];
          const isDecided = decided === c.id;
          const top = !decided && voters.length > 0 && voters.length === best;
          return (
            <li
              key={c.id}
              className={cn(
                "rounded-xl border bg-card p-4",
                isDecided || top ? "border-forest/40 ring-1 ring-forest/15" : "border-border",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 font-medium text-ink">
                    <MapPin className="size-4 shrink-0 text-forest" aria-hidden />
                    <span className="truncate">{c.name}</span>
                  </p>
                  {c.url && (
                    <a
                      href={c.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-0.5 inline-flex items-center gap-1 text-xs text-forest underline underline-offset-4"
                    >
                      {isNapCampUrl(c.url) ? "なっぷで見る" : "サイトを見る"}
                      <ExternalLink className="size-3" aria-hidden />
                    </a>
                  )}
                  {c.createdBy && nameOf.has(c.createdBy) && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {nameOf.get(c.createdBy)}さんの提案
                    </p>
                  )}
                </div>
                <span className="shrink-0 text-sm font-medium text-ink">{voters.length}票</span>
              </div>
              {quest.members.length > 0 && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-forest"
                    style={{ width: `${(voters.length / quest.members.length) * 100}%` }}
                  />
                </div>
              )}
              {voters.length > 0 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  {voters.map((v) => nameOf.get(v.userId) ?? "メンバー").join("、")}
                </p>
              )}
              {quest.isLeader && quest.status !== "cleared" && (
                <div className="mt-3 flex items-center gap-2 border-t border-border pt-3">
                  {isDecided ? (
                    <ActionButton
                      action={decideCampsite.bind(null, quest.id, null)}
                      confirmMessage="キャンプ場の決定を取り消して、アンケートに戻します。よろしいですか？"
                      variant="ghost"
                      size="sm"
                      className="h-9 flex-1 text-muted-foreground"
                    >
                      決定を取り消す
                    </ActionButton>
                  ) : (
                    !decided && (
                      <ActionButton
                        action={decideCampsite.bind(null, quest.id, c.id)}
                        confirmMessage={`キャンプ場を「${c.name}」に決定します。よろしいですか？`}
                        successMessage="キャンプ場を決定しました"
                        size="sm"
                        variant={top ? "default" : "outline"}
                        className="h-9 flex-1"
                      >
                        ここに決定
                      </ActionButton>
                    )
                  )}
                  {!isDecided && (
                    <ActionButton
                      action={deleteCampsiteCandidate.bind(null, quest.id, c.id)}
                      confirmMessage={`候補「${c.name}」を削除します。この候補への投票も消えます。よろしいですか？`}
                      successMessage="候補を削除しました"
                      variant="ghost"
                      size="icon"
                      className="size-9 text-muted-foreground"
                      aria-label={`候補「${c.name}」を削除`}
                    >
                      <Trash2 aria-hidden />
                    </ActionButton>
                  )}
                </div>
              )}
              {!quest.isLeader &&
                quest.me &&
                c.createdBy === quest.me.userId &&
                !decided &&
                quest.status !== "cleared" && (
                  <div className="mt-3 flex justify-end border-t border-border pt-3">
                    <ActionButton
                      action={deleteCampsiteCandidate.bind(null, quest.id, c.id)}
                      confirmMessage={`提案した「${c.name}」を候補から消します。この候補への投票も消えます。よろしいですか？`}
                      successMessage="提案を取り消しました"
                      variant="ghost"
                      size="sm"
                      className="h-9 text-muted-foreground"
                    >
                      <Trash2 aria-hidden />
                      提案を取り消す
                    </ActionButton>
                  </div>
                )}
            </li>
          );
        })}
      </ul>
      {!decided && notVoted.length > 0 && (
        <p className="text-xs text-muted-foreground">
          まだ投票していない人：{notVoted.map((m) => m.displayName).join("、")}
        </p>
      )}
    </div>
  );
}

async function LeaderTools({
  quest,
  view,
  polling,
}: {
  quest: QuestDetail;
  view: ScheduleView;
  polling: boolean;
}) {
  if (!polling) return null;
  const today = await todayInJapan();

  return (
    <section className="mt-10 flex flex-col gap-6 rounded-xl border border-border bg-sand/40 p-4">
      <h2 className="text-sm font-medium text-ink">依頼主メニュー</h2>

      {polling && view.candidates.length > 0 && (
        <div>
          <h3 className="text-sm font-medium text-ink">日程を決める</h3>
          <p className="mt-1 mb-3 text-xs leading-relaxed text-muted-foreground">
            みんなの回答から、行ける人が多い日程をおすすめします。タップで選んで「この日程に決定」を押してください。日付を自分で選ぶこともできます。
          </p>
          <DecideDatesForm
            questId={quest.id}
            candidates={view.candidates}
            members={quest.members}
            responses={view.responses}
            dayTrip={quest.isDayTrip}
            today={toYmdString(today)}
          />
        </div>
      )}

      <div>
        <h3 className="text-sm font-medium text-ink">回答の期限</h3>
        <p className="mt-1 mb-3 text-xs leading-relaxed text-muted-foreground">
          「この日までに答えてね」という目安です。みんなの画面と LINE
          の文面に出ます。過ぎても回答はできます。
        </p>
        <AnswerDeadlineForm
          questId={quest.id}
          initial={quest.answerDeadline}
          today={toYmdString(today)}
        />
      </div>

      {polling && (
        <div>
          <h3 className="text-sm font-medium text-ink">日程の候補を追加する</h3>
          <p className="mt-1 mb-3 text-xs leading-relaxed text-muted-foreground">
            候補は5つまで。「2月後半」のように書くと日付が自動で付きます。
          </p>
          <AddPeriodForm questId={quest.id} today={today} count={view.candidates.length} />
        </div>
      )}
    </section>
  );
}

function DecidedCard({
  quest,
  isGuest,
  campsites,
}: {
  quest: QuestDetail;
  isGuest: boolean;
  campsites: CampsitePoll;
}) {
  if (!quest.startDate) return null;
  const fixed = quest.scheduleMode === "fixed";
  return (
    <section className="mt-8 flex flex-col gap-4">
      <div className="rounded-2xl bg-forest px-5 py-6 text-paper">
        <p className="text-xs tracking-widest text-paper/70">
          {fixed ? "依頼主が決めた日程" : "日程が決まりました"}
        </p>
        <p className="mt-2 font-heading text-xl leading-snug font-bold">
          {formatDecided(quest.startDate, quest.endDate)}
        </p>
        <p className="mt-1 text-sm text-paper/80">
          {formatNights(quest.startDate, quest.endDate)}・参加 {quest.members.length}人
        </p>
      </div>
      {quest.me && quest.status === "scheduled" && (
        <DecidedShare quest={quest} campsites={campsites} />
      )}
      {!quest.me && quest.status !== "cleared" && !isGuest && <AcceptPrompt quest={quest} />}
      {quest.isLeader && !fixed && quest.status !== "cleared" && (
        <ActionButton
          action={reopenSchedule.bind(null, quest.id)}
          confirmMessage="決定した日程を取り消して、日程調整に戻します。よろしいですか？"
          variant="ghost"
          size="sm"
          className="self-start text-muted-foreground"
        >
          日程を決め直す
        </ActionButton>
      )}
    </section>
  );
}

/** 受注していない人向け：回答できるのは受注した人だけ */
function AcceptPrompt({ quest }: { quest: QuestDetail }) {
  const { open, label } = recruitLabel({ ...quest, memberCount: quest.members.length });
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <p className="text-sm leading-relaxed text-ink">
        {open
          ? "回答できるのは、このクエストを受注した人です。"
          : label === "満員"
            ? "定員に達しているため受注できません。回答の様子は見ることができます。"
            : "受付は締め切られています。回答の様子は見ることができます。"}
      </p>
      {open && (
        <ActionButton
          action={acceptQuest.bind(null, quest.id)}
          successMessage="クエストを受注しました"
          className="h-11"
        >
          <Swords aria-hidden />
          このクエストを受注する
        </ActionButton>
      )}
    </div>
  );
}
