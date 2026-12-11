import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { CalendarCheck, Check, Swords, Trash2 } from "lucide-react";
import { UserAvatar } from "@/components/app/user-avatar";
import { ActionButton } from "@/components/quest/action-button";
import { AnswerList } from "@/components/quest/answer-list";
import { AddDateForm, AddPeriodForm } from "@/components/quest/candidate-forms";
import { ResultsView } from "@/components/quest/results-view";
import { FormAlert } from "@/components/form/form-parts";
import { GuestNotice } from "@/components/quest/guest-notice";
import { ShareNudge } from "@/components/quest/share-nudge";
import { TallyBar } from "@/components/quest/tally-bar";
import { QuestHeader } from "@/components/quest/quest-header";
import { QuestSkeleton } from "@/components/quest/quest-skeleton";
import { cn } from "@/lib/utils";
import { getCurrentUser } from "@/lib/auth";
import { getQuest, getSchedule, type DateCandidate, type QuestDetail } from "@/lib/data/quests";
import {
  ANSWER_LABEL,
  formatDecided,
  formatNights,
  formatRange,
  weekendSuggestions,
  type CandidateTally,
} from "@/lib/schedule";
import { recruitLabel } from "@/lib/quest";
import { buildScheduleView, type ScheduleView } from "@/lib/schedule-view";
import {
  acceptQuest,
  backToPeriodStep,
  decideSchedule,
  deleteCandidate,
  reopenSchedule,
  selectPeriod,
} from "../../actions";

export const metadata: Metadata = { title: "日程調整" };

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

async function ScheduleContent({ params, searchParams }: Props) {
  const user = await getCurrentUser();
  const { questId } = await params;
  const query = await searchParams;
  const quest = await getQuest(questId, user.id);
  if (!quest) notFound();

  const schedule = await getSchedule(quest.id);
  const view = buildScheduleView(quest, schedule);
  const decided = quest.status !== "planning" && quest.startDate;

  return (
    <>
      <QuestHeader quest={quest} subtitle="日程調整" />
      {query.joined && (
        <div className="mb-6">
          <FormAlert tone="success">
            参加しました。行けそうなものに ◎ / △ / ×
            で答えてください。タップするとすぐ保存されます。
          </FormAlert>
        </div>
      )}
      {quest.scheduleMode === "poll" && (
        <StepIndicator step={view.step} decided={Boolean(decided)} />
      )}

      {quest.scheduleMode === "fixed" || (decided && quest.startDate) ? (
        <DecidedCard quest={quest} isGuest={user.isGuest} />
      ) : (
        <>
          <Section
            title={
              view.step === 1
                ? "STEP 1　行けそうな期間は？"
                : `STEP 2　${view.selectedPeriod?.label ?? "具体的な日付"}のどこにする？`
            }
            description={
              view.step === 1
                ? "期間ごとに ◎ 参加できる / △ 予定次第 / × 参加できない を選んでください。タップするとすぐ保存されます。"
                : "行ける人が多かった期間の中で、具体的な日付を決めます。もう一度、候補ごとに回答してください。"
            }
          >
            <MyAnswers quest={quest} view={view} isGuest={user.isGuest} />
          </Section>

          <Section title="みんなの回答">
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
              />
            </Section>
          )}

          {quest.isLeader && <LeaderTools quest={quest} view={view} />}
        </>
      )}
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

function StepIndicator({ step, decided }: { step: 1 | 2; decided: boolean }) {
  const current = decided ? 3 : step;
  const steps = ["期間を決める", "日付を決める", "決定"];
  return (
    <ol className="grid grid-cols-3 gap-1.5" aria-label="日程調整の進み具合">
      {steps.map((label, i) => {
        const n = i + 1;
        const done = n < current;
        const active = n === current;
        return (
          <li
            key={label}
            aria-current={active ? "step" : undefined}
            className="flex flex-col gap-1.5"
          >
            <span className={cn("h-1 rounded-full", done || active ? "bg-forest" : "bg-border")} />
            <span
              className={cn(
                "flex items-center gap-1 text-xs",
                active ? "font-medium text-forest" : "text-muted-foreground",
              )}
            >
              {done && <Check className="size-3" aria-hidden />}
              {n <= 2 ? `STEP ${n} ` : ""}
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function candidateSub(c: DateCandidate) {
  return c.step === 1 && c.startDate ? formatRange(c.startDate, c.endDate) : undefined;
}

function MyAnswers({
  quest,
  view,
  isGuest,
}: {
  quest: QuestDetail;
  view: ScheduleView;
  isGuest: boolean;
}) {
  if (!quest.me) {
    return isGuest ? (
      <GuestNotice>
        ゲストは、LINE で届いたリンクから参加したクエストにだけ回答できます。
      </GuestNotice>
    ) : (
      <AcceptPrompt quest={quest} />
    );
  }
  if (view.candidates.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
        {quest.isLeader
          ? "まだ候補がありません。下の「依頼主メニュー」から追加してください。"
          : "依頼主が候補を追加するまでお待ちください。"}
      </p>
    );
  }
  return (
    <AnswerList
      questId={quest.id}
      candidates={view.candidates.map((c) => ({ id: c.id, label: c.label, sub: candidateSub(c) }))}
      myAnswers={view.myAnswers}
    />
  );
}

function CandidateResults({ quest, view }: { quest: QuestDetail; view: ScheduleView }) {
  const nameOf = new Map(quest.members.map((m) => [m.userId, m]));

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
              {tally.isTop && (
                <span className="shrink-0 rounded-full bg-forest px-2 py-0.5 text-xs font-medium text-paper">
                  有力
                </span>
              )}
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
                    <dd className="text-ink">
                      {tally[a].map((id) => nameOf.get(id)?.displayName).join("、") || "—"}
                    </dd>
                  </div>
                ))}
                {tally.unanswered.length > 0 && (
                  <div className="flex gap-3">
                    <dt className="w-16 shrink-0 text-xs text-ember">未回答</dt>
                    <dd className="text-ink">
                      {tally.unanswered.map((id) => nameOf.get(id)?.displayName).join("、")}
                    </dd>
                  </div>
                )}
              </dl>
            </details>

            {quest.isLeader && (
              <div className="mt-4 flex items-center gap-2 border-t border-border pt-3">
                {view.step === 1 ? (
                  <ActionButton
                    action={selectPeriod.bind(null, quest.id, c.id)}
                    confirmMessage={`「${c.label}」の中で具体的な日付を決めます（STEP 2 へ進みます）。よろしいですか？`}
                    size="sm"
                    variant={tally.isTop ? "default" : "outline"}
                    className="h-9 flex-1"
                  >
                    この期間で日付を決める
                  </ActionButton>
                ) : (
                  <ActionButton
                    action={decideSchedule.bind(null, quest.id, c.id)}
                    confirmMessage={`日程を「${c.label}」に決定します。よろしいですか？`}
                    successMessage="日程を決定しました"
                    size="sm"
                    variant={tally.isTop ? "default" : "outline"}
                    className="h-9 flex-1"
                  >
                    <CalendarCheck aria-hidden />
                    この日程に決定
                  </ActionButton>
                )}
                <ActionButton
                  action={deleteCandidate.bind(null, quest.id, c.id)}
                  confirmMessage={`候補「${c.label}」を削除します。この候補への回答も消えます。よろしいですか？`}
                  successMessage="候補を削除しました"
                  variant="ghost"
                  size="icon"
                  className="size-9 text-muted-foreground"
                  aria-label={`候補「${c.label}」を削除`}
                >
                  <Trash2 aria-hidden />
                </ActionButton>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ResultsTable({ quest, view }: { quest: QuestDetail; view: ScheduleView }) {
  const cell = (tally: CandidateTally | undefined, userId: string) => {
    if (!tally) return null;
    if (tally.yes.includes(userId)) return <span className="font-medium text-forest">◎</span>;
    if (tally.maybe.includes(userId)) return <span className="font-medium text-[#8a7445]">△</span>;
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
          {quest.members.map((m) => {
            return (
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
                    {cell(view.tallies.get(c.id), m.userId)}
                  </td>
                ))}
              </tr>
            );
          })}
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

function LeaderTools({ quest, view }: { quest: QuestDetail; view: ScheduleView }) {
  const period = view.selectedPeriod;
  const existingStarts = new Set(view.candidates.map((c) => c.startDate));
  const suggestions =
    period?.startDate && period.endDate
      ? weekendSuggestions(period.startDate, period.endDate).filter(
          (s) => !existingStarts.has(s.start_date),
        )
      : [];

  return (
    <section className="mt-10 rounded-xl border border-border bg-sand/40 p-4">
      <h2 className="text-sm font-medium text-ink">依頼主メニュー</h2>
      {view.step === 1 ? (
        <>
          <p className="mt-1 mb-3 text-xs leading-relaxed text-muted-foreground">
            期間の候補を追加できます。回答が集まったら、上の候補の「この期間で日付を決める」で STEP
            2 へ進みます。
          </p>
          <AddPeriodForm questId={quest.id} />
        </>
      ) : (
        <>
          <p className="mt-1 mb-4 text-xs leading-relaxed text-muted-foreground">
            {period ? `「${period.label}」の中の` : ""}
            具体的な日付の候補を追加してください。回答が集まったら「この日程に決定」で決まります。
          </p>
          <AddDateForm
            questId={quest.id}
            parentId={period?.id ?? null}
            suggestions={suggestions}
            min={period?.startDate ?? undefined}
            max={period?.endDate ?? undefined}
          />
          <div className="mt-5 border-t border-border pt-4">
            <ActionButton
              action={backToPeriodStep.bind(null, quest.id)}
              confirmMessage="STEP 1（期間の調整）に戻ります。STEP 2 の候補と回答は残ります。よろしいですか？"
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
            >
              期間を選び直す（STEP 1 に戻る）
            </ActionButton>
          </div>
        </>
      )}
    </section>
  );
}

function DecidedCard({ quest, isGuest }: { quest: QuestDetail; isGuest: boolean }) {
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

/** 受注していない人向け：日程に回答できるのは受注した人だけ */
function AcceptPrompt({ quest }: { quest: QuestDetail }) {
  const { open, label } = recruitLabel({ ...quest, memberCount: quest.members.length });
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <p className="text-sm leading-relaxed text-ink">
        {open
          ? "日程に回答できるのは、このクエストを受注した人です。"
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
