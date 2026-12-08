import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { CalendarDays, ChevronRight, Crown } from "lucide-react";
import { UserAvatar } from "@/components/app/user-avatar";
import { FormAlert } from "@/components/form/form-parts";
import { AttendancePicker } from "@/components/village/attendance-picker";
import { ShareNudge } from "@/components/village/share-nudge";
import { TallyBar } from "@/components/village/tally-bar";
import { VillageHeader } from "@/components/village/village-header";
import { VillageSkeleton } from "@/components/village/village-skeleton";
import { cn } from "@/lib/utils";
import { getCurrentUser } from "@/lib/auth";
import { getSchedule, getVillage, type VillageDetail } from "@/lib/data/villages";
import { formatDecided, formatNights, formatRange } from "@/lib/schedule";
import { buildScheduleView, type ScheduleView } from "@/lib/schedule-view";
import { ATTENDANCE_LABEL, VILLAGE_STAGES } from "@/lib/village";

export const metadata: Metadata = { title: "村" };

type Props = PageProps<"/villages/[villageId]">;

export default function VillagePage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<VillageSkeleton />}>
      <VillageContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function VillageContent({ params, searchParams }: Props) {
  const user = await getCurrentUser();
  const { villageId } = await params;
  const query = await searchParams;
  const village = await getVillage(villageId, user.id);
  if (!village) notFound();

  const schedule = await getSchedule(village.id);
  const view = buildScheduleView(village, schedule);
  const schedulePath = `/villages/${village.id}/schedule`;

  return (
    <>
      <VillageHeader village={village} />

      {query.created && (
        <div className="mb-6 flex flex-col gap-3">
          <FormAlert tone="success">
            村を作りました。ギルドのメンバーに日程の回答をお願いしましょう。
          </FormAlert>
          <ShareNudge villageName={village.name} path={schedulePath} unansweredNames={[]} />
        </div>
      )}

      <StageSteps status={village.status} />

      {village.status !== "planning" && village.startDate ? (
        <Link
          href={schedulePath}
          className="mt-6 block rounded-2xl bg-forest px-5 py-5 text-paper"
        >
          <p className="text-xs tracking-widest text-paper/70">日程</p>
          <p className="mt-1 font-heading text-xl leading-snug font-bold">
            {formatDecided(village.startDate, village.endDate)}
          </p>
          <p className="mt-1 text-sm text-paper/80">
            {formatNights(village.startDate, village.endDate)}
          </p>
        </Link>
      ) : (
        <NextAction village={village} view={view} schedulePath={schedulePath} />
      )}

      {village.status === "planning" && view.candidates.length > 0 && (
        <Section
          title={view.step === 1 ? "日程調整（STEP 1：期間）" : `日程調整（STEP 2：${view.selectedPeriod?.label ?? "日付"}）`}
          action={<SectionLink href={schedulePath}>すべて見る</SectionLink>}
        >
          <TopCandidates view={view} />
        </Section>
      )}

      <Section title="あなたの参加">
        <AttendancePicker villageId={village.id} attendance={village.me.attendance} />
      </Section>

      <Section title={`参加者　${village.members.length}人`}>
        <MemberList village={village} view={view} />
      </Section>

      {village.description && (
        <Section title="メモ">
          <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap text-ink">
            {village.description}
          </p>
        </Section>
      )}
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

function SectionLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center text-xs text-forest hover:underline">
      {children}
      <ChevronRight className="size-3.5" aria-hidden />
    </Link>
  );
}

function StageSteps({ status }: { status: VillageDetail["status"] }) {
  const currentIndex = VILLAGE_STAGES.findIndex((s) => s.status === status);
  return (
    <ol className="grid grid-cols-4 gap-1.5" aria-label="村の進み具合">
      {VILLAGE_STAGES.map((stage, i) => (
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

/** いちばん上に出す「次にやること」 */
function NextAction({
  village,
  view,
  schedulePath,
}: {
  village: VillageDetail;
  view: ScheduleView;
  schedulePath: string;
}) {
  let title: string;
  let body: string;
  let urgent = false;

  if (view.candidates.length === 0) {
    title = village.isOrganizer ? "日程の候補を追加しましょう" : "日程の候補を待っています";
    body = village.isOrganizer
      ? "候補がまだありません。日程調整の画面から追加してください。"
      : "企画者が候補を追加すると、回答できるようになります。";
  } else if (view.myUnansweredCount > 0) {
    title = "日程の回答をお願いします";
    body = `${view.myUnansweredCount}件の候補にまだ回答していません。`;
    urgent = true;
  } else if (village.isOrganizer) {
    title = view.step === 1 ? "期間を絞り込みましょう" : "日程を決めましょう";
    body =
      view.unansweredMembers.length > 0
        ? `まだ回答していない人が${view.unansweredMembers.length}人います。回答が集まったら${view.step === 1 ? "期間を選んで STEP 2 へ" : "日程を決定"}しましょう。`
        : `全員の回答がそろいました。${view.step === 1 ? "期間を選んで STEP 2 へ進みましょう。" : "日程を決定しましょう。"}`;
  } else {
    title = "回答ありがとうございます";
    body =
      view.unansweredMembers.length > 0
        ? `みんなの回答を待っています（未回答 ${view.unansweredMembers.length}人）。`
        : "全員の回答がそろいました。企画者が日程を決めるのを待ちましょう。";
  }

  return (
    <Link
      href={schedulePath}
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
  const ranked = [...view.candidates]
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
              {c.step === 1 && c.startDate && (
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

function MemberList({ village, view }: { village: VillageDetail; view: ScheduleView }) {
  const unanswered = new Set(view.unansweredMembers.map((m) => m.userId));
  const planning = village.status === "planning" && view.candidates.length > 0;

  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card">
      {village.members.map((m) => (
        <li key={m.userId} className="flex items-center gap-3 px-4 py-3">
          <UserAvatar name={m.displayName} src={m.avatarUrl} seed={m.userId} />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 truncate text-sm text-ink">
              {m.displayName}
              {m.userId === village.me.userId && (
                <span className="text-xs text-muted-foreground">（あなた）</span>
              )}
              {m.role === "organizer" && (
                <Crown className="size-3.5 text-[#8a7445]" aria-label="企画者" />
              )}
            </p>
            {planning && m.attendance !== "not_going" && (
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
          <span
            className={cn(
              "shrink-0 rounded-full px-2 py-0.5 text-xs",
              m.attendance === "going" && "bg-forest-soft text-forest",
              m.attendance === "undecided" && "bg-muted text-muted-foreground",
              m.attendance === "not_going" && "bg-ink/10 text-ink/70",
            )}
          >
            {ATTENDANCE_LABEL[m.attendance]}
          </span>
        </li>
      ))}
    </ul>
  );
}
