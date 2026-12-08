import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { CalendarCheck, Check, Trash2 } from "lucide-react";
import { UserAvatar } from "@/components/app/user-avatar";
import { ActionButton } from "@/components/village/action-button";
import { AnswerList } from "@/components/village/answer-list";
import { AttendancePicker } from "@/components/village/attendance-picker";
import { AddDateForm, AddPeriodForm } from "@/components/village/candidate-forms";
import { ResultsView } from "@/components/village/results-view";
import { ShareNudge } from "@/components/village/share-nudge";
import { TallyBar } from "@/components/village/tally-bar";
import { VillageHeader } from "@/components/village/village-header";
import { VillageSkeleton } from "@/components/village/village-skeleton";
import { cn } from "@/lib/utils";
import { getCurrentUser } from "@/lib/auth";
import { getSchedule, getVillage, type DateCandidate, type VillageDetail } from "@/lib/data/villages";
import {
  ANSWER_LABEL,
  formatDecided,
  formatNights,
  formatRange,
  weekendSuggestions,
  type CandidateTally,
} from "@/lib/schedule";
import { buildScheduleView, type ScheduleView } from "@/lib/schedule-view";
import {
  backToPeriodStep,
  decideSchedule,
  deleteCandidate,
  reopenSchedule,
  selectPeriod,
} from "../../actions";

export const metadata: Metadata = { title: "日程調整" };

type Props = PageProps<"/villages/[villageId]/schedule">;

export default function SchedulePage({ params }: Props) {
  return (
    <Suspense fallback={<VillageSkeleton />}>
      <ScheduleContent params={params} />
    </Suspense>
  );
}

async function ScheduleContent({ params }: Pick<Props, "params">) {
  const user = await getCurrentUser();
  const { villageId } = await params;
  const village = await getVillage(villageId, user.id);
  if (!village) notFound();

  const schedule = await getSchedule(village.id);
  const view = buildScheduleView(village, schedule);
  const decided = village.status !== "planning" && village.startDate;

  return (
    <>
      <VillageHeader village={village} subtitle="日程調整" />
      <StepIndicator step={view.step} decided={Boolean(decided)} />

      {decided && village.startDate ? (
        <DecidedCard village={village} />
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
            <MyAnswers village={village} view={view} />
          </Section>

          <Section title="みんなの回答">
            {view.candidates.length > 0 ? (
              <ResultsView
                list={<CandidateResults village={village} view={view} />}
                table={<ResultsTable village={village} view={view} />}
              />
            ) : (
              <p className="text-sm text-muted-foreground">まだ候補がありません。</p>
            )}
          </Section>

          {view.unansweredMembers.length > 0 && view.candidates.length > 0 && (
            <Section title={`まだ回答していない人　${view.unansweredMembers.length}人`}>
              <p className="mb-3 text-sm text-ink">
                {view.unansweredMembers.map((m) => m.displayName).join("、")}
              </p>
              <ShareNudge
                villageName={village.name}
                path={`/villages/${village.id}/schedule`}
                unansweredNames={view.unansweredMembers.map((m) => m.displayName)}
              />
            </Section>
          )}

          {village.isOrganizer && <OrganizerTools village={village} view={view} />}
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
            <span
              className={cn(
                "h-1 rounded-full",
                done || active ? "bg-forest" : "bg-border",
              )}
            />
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

function MyAnswers({ village, view }: { village: VillageDetail; view: ScheduleView }) {
  if (village.me.attendance === "not_going") {
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
        <p className="text-sm text-ink">
          今回は「不参加」にしています。参加できそうなら切り替えて回答してください。
        </p>
        <AttendancePicker villageId={village.id} attendance={village.me.attendance} />
      </div>
    );
  }
  if (view.candidates.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
        {village.isOrganizer
          ? "まだ候補がありません。下の「企画者メニュー」から追加してください。"
          : "企画者が候補を追加するまでお待ちください。"}
      </p>
    );
  }
  return (
    <AnswerList
      villageId={village.id}
      candidates={view.candidates.map((c) => ({ id: c.id, label: c.label, sub: candidateSub(c) }))}
      myAnswers={view.myAnswers}
    />
  );
}

function CandidateResults({ village, view }: { village: VillageDetail; view: ScheduleView }) {
  const nameOf = new Map(village.members.map((m) => [m.userId, m]));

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

            {village.isOrganizer && (
              <div className="mt-4 flex items-center gap-2 border-t border-border pt-3">
                {view.step === 1 ? (
                  <ActionButton
                    action={selectPeriod.bind(null, village.id, c.id)}
                    confirmMessage={`「${c.label}」の中で具体的な日付を決めます（STEP 2 へ進みます）。よろしいですか？`}
                    size="sm"
                    variant={tally.isTop ? "default" : "outline"}
                    className="h-9 flex-1"
                  >
                    この期間で日付を決める
                  </ActionButton>
                ) : (
                  <ActionButton
                    action={decideSchedule.bind(null, village.id, c.id)}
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
                  action={deleteCandidate.bind(null, village.id, c.id)}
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

function ResultsTable({ village, view }: { village: VillageDetail; view: ScheduleView }) {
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
          {village.members.map((m) => {
            const out = m.attendance === "not_going";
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
                    <span className={cn("max-w-24 truncate", out && "text-muted-foreground")}>
                      {m.displayName}
                    </span>
                  </span>
                </th>
                {out ? (
                  <td
                    colSpan={view.candidates.length}
                    className="px-2 py-2 text-center text-xs text-muted-foreground"
                  >
                    今回は不参加
                  </td>
                ) : (
                  view.candidates.map((c) => (
                    <td key={c.id} className="px-2 py-2 text-center text-base">
                      {cell(view.tallies.get(c.id), m.userId)}
                    </td>
                  ))
                )}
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

function OrganizerTools({ village, view }: { village: VillageDetail; view: ScheduleView }) {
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
      <h2 className="text-sm font-medium text-ink">企画者メニュー</h2>
      {view.step === 1 ? (
        <>
          <p className="mt-1 mb-3 text-xs leading-relaxed text-muted-foreground">
            期間の候補を追加できます。回答が集まったら、上の候補の「この期間で日付を決める」で STEP 2 へ進みます。
          </p>
          <AddPeriodForm villageId={village.id} />
        </>
      ) : (
        <>
          <p className="mt-1 mb-4 text-xs leading-relaxed text-muted-foreground">
            {period ? `「${period.label}」の中の` : ""}具体的な日付の候補を追加してください。回答が集まったら「この日程に決定」で決まります。
          </p>
          <AddDateForm
            villageId={village.id}
            parentId={period?.id ?? null}
            suggestions={suggestions}
            min={period?.startDate ?? undefined}
            max={period?.endDate ?? undefined}
          />
          <div className="mt-5 border-t border-border pt-4">
            <ActionButton
              action={backToPeriodStep.bind(null, village.id)}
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

function DecidedCard({ village }: { village: VillageDetail }) {
  if (!village.startDate) return null;
  const going = village.members.filter((m) => m.attendance === "going").length;
  return (
    <section className="mt-8 flex flex-col gap-4">
      <div className="rounded-2xl bg-forest px-5 py-6 text-paper">
        <p className="text-xs tracking-widest text-paper/70">日程が決まりました</p>
        <p className="mt-2 font-heading text-xl leading-snug font-bold">
          {formatDecided(village.startDate, village.endDate)}
        </p>
        <p className="mt-1 text-sm text-paper/80">
          {formatNights(village.startDate, village.endDate)}・参加 {going}人
        </p>
      </div>
      <div className="rounded-xl border border-border bg-card p-4">
        <p className="mb-3 text-sm font-medium text-ink">あなたは参加しますか？</p>
        <AttendancePicker villageId={village.id} attendance={village.me.attendance} />
      </div>
      {village.isOrganizer && (
        <ActionButton
          action={reopenSchedule.bind(null, village.id)}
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
