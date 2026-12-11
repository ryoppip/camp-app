import type { DateCandidate, QuestDetail, QuestMember, ScheduleResponse } from "@/lib/data/quests";
import { tallyCandidates, type CandidateTally, type DateAnswer } from "@/lib/schedule";

export type ScheduleView = {
  /** 日程の候補（期間） */
  candidates: DateCandidate[];
  tallies: Map<string, CandidateTally>;
  /** 全員の回答（行けない日を含む） */
  responses: ScheduleResponse[];
  /** 自分の回答（候補 ID → 回答） */
  myAnswers: Record<string, DateAnswer>;
  /** 自分の行けない日（候補 ID → 日付） */
  myNgDates: Record<string, string[]>;
  /** いまの候補のうち、自分がまだ回答していない数（受注していなければ 0） */
  myUnansweredCount: number;
  /** いまの候補のどれかに未回答がある参加者 */
  unansweredMembers: QuestMember[];
};

export function buildScheduleView(
  quest: QuestDetail,
  schedule: { candidates: DateCandidate[]; responses: ScheduleResponse[] },
): ScheduleView {
  const candidates = schedule.candidates.filter((c) => c.step === 1);
  const ids = candidates.map((c) => c.id);
  const responses = schedule.responses.filter((r) => ids.includes(r.candidateId));
  const tallies = new Map(
    tallyCandidates(ids, quest.members, responses).map((t) => [t.candidateId, t]),
  );

  const myAnswers: Record<string, DateAnswer> = {};
  const myNgDates: Record<string, string[]> = {};
  if (quest.me) {
    for (const r of responses) {
      if (r.userId !== quest.me.userId) continue;
      myAnswers[r.candidateId] = r.answer;
      myNgDates[r.candidateId] = r.ngDates;
    }
  }

  const unansweredIds = new Set<string>();
  for (const t of tallies.values()) for (const id of t.unanswered) unansweredIds.add(id);

  return {
    candidates,
    tallies,
    responses,
    myAnswers,
    myNgDates,
    myUnansweredCount: quest.me ? ids.filter((id) => !myAnswers[id]).length : 0,
    unansweredMembers: quest.members.filter((m) => unansweredIds.has(m.userId)),
  };
}
