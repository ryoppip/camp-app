import type { DateCandidate, QuestDetail, QuestMember, ScheduleResponse } from "@/lib/data/quests";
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
  /** いまの候補のうち、自分がまだ回答していない数（受注していなければ 0） */
  myUnansweredCount: number;
  /** いまの候補のどれかに未回答がある参加者 */
  unansweredMembers: QuestMember[];
};

export function buildScheduleView(
  quest: QuestDetail,
  schedule: { candidates: DateCandidate[]; responses: ScheduleResponse[] },
): ScheduleView {
  const step = quest.scheduleStep;
  const periodCandidates = schedule.candidates.filter((c) => c.step === 1);
  const selectedPeriod =
    step === 2 ? (periodCandidates.find((c) => c.id === quest.selectedPeriodId) ?? null) : null;

  const candidates =
    step === 1
      ? periodCandidates
      : schedule.candidates.filter(
          (c) => c.step === 2 && (selectedPeriod ? c.parentId === selectedPeriod.id : true),
        );

  const ids = candidates.map((c) => c.id);
  const tallies = new Map(
    tallyCandidates(ids, quest.members, schedule.responses).map((t) => [t.candidateId, t]),
  );

  const myAnswers: Record<string, DateAnswer> = {};
  if (quest.me) {
    for (const r of schedule.responses) {
      if (r.userId === quest.me.userId) myAnswers[r.candidateId] = r.answer;
    }
  }

  const unansweredIds = new Set<string>();
  for (const t of tallies.values()) for (const id of t.unanswered) unansweredIds.add(id);

  return {
    step,
    selectedPeriod,
    candidates,
    tallies,
    myAnswers,
    myUnansweredCount: quest.me ? ids.filter((id) => !myAnswers[id]).length : 0,
    unansweredMembers: quest.members.filter((m) => unansweredIds.has(m.userId)),
  };
}
