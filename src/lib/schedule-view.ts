import type { DateCandidate, ScheduleResponse, VillageDetail } from "@/lib/data/villages";
import { tallyCandidates, type CandidateTally, type DateAnswer } from "@/lib/schedule";

export type ScheduleView = {
  step: 1 | 2;
  /** STEP 2 で絞り込み中の期間 */
  selectedPeriod: DateCandidate | null;
  /** いま回答を集めている候補 */
  candidates: DateCandidate[];
  tallies: Map<string, CandidateTally>;
  /** 自分の回答（候補 ID → 回答） */
  myAnswers: Record<string, DateAnswer>;
  /** いまの候補のうち、自分がまだ回答していない数 */
  myUnansweredCount: number;
  /** いまの候補のどれかに未回答がある参加者（不参加の人は除く） */
  unansweredMembers: VillageDetail["members"];
  /** STEP 1 の候補（STEP 2 の画面で「別の期間」として使う） */
  periodCandidates: DateCandidate[];
};

export function buildScheduleView(
  village: VillageDetail,
  schedule: { candidates: DateCandidate[]; responses: ScheduleResponse[] },
): ScheduleView {
  const step = village.scheduleStep;
  const periodCandidates = schedule.candidates.filter((c) => c.step === 1);
  const selectedPeriod =
    step === 2 ? (periodCandidates.find((c) => c.id === village.selectedPeriodId) ?? null) : null;

  const candidates =
    step === 1
      ? periodCandidates
      : schedule.candidates.filter(
          (c) => c.step === 2 && (selectedPeriod ? c.parentId === selectedPeriod.id : true),
        );

  const ids = candidates.map((c) => c.id);
  const tallies = new Map(
    tallyCandidates(ids, village.members, schedule.responses).map((t) => [t.candidateId, t]),
  );

  const myAnswers: Record<string, DateAnswer> = {};
  for (const r of schedule.responses) {
    if (r.userId === village.me.userId) myAnswers[r.candidateId] = r.answer;
  }

  const unansweredIds = new Set<string>();
  for (const t of tallies.values()) for (const id of t.unanswered) unansweredIds.add(id);

  return {
    step,
    selectedPeriod,
    candidates,
    tallies,
    myAnswers,
    myUnansweredCount:
      village.me.attendance === "not_going" ? 0 : ids.filter((id) => !myAnswers[id]).length,
    unansweredMembers: village.members.filter((m) => unansweredIds.has(m.userId)),
    periodCandidates,
  };
}
