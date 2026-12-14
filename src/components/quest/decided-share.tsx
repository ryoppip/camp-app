import { ShareNudge } from "@/components/quest/share-nudge";
import type { CampsiteCandidate, CampsiteVote, QuestDetail } from "@/lib/data/quests";
import { formatDecided, formatNights } from "@/lib/schedule";

/** 決まった日程・場所・参加者を LINE で知らせる */
export function DecidedShare({
  quest,
  campsites,
}: {
  quest: QuestDetail;
  campsites: { candidates: CampsiteCandidate[]; votes: CampsiteVote[] };
}) {
  if (!quest.startDate) return null;
  const place = campsites.candidates.find((c) => c.id === quest.campsiteCandidateId);
  const details = [
    `日程：${formatDecided(quest.startDate, quest.endDate)}（${formatNights(quest.startDate, quest.endDate)}）`,
    place ? `場所：${place.name}${place.url ? `\n${place.url}` : ""}` : "場所：これから決めます",
    `参加：${quest.members.map((m) => m.displayName).join("、")}（${quest.members.length}人）`,
    "",
    "持ち物の担当は、アプリの「準備」で決めよう！",
  ];
  return (
    <div className="mt-3 flex flex-col gap-2">
      <p className="text-xs leading-relaxed text-muted-foreground">
        決まった日程・場所・参加者を、LINE
        でみんなに知らせましょう。あわせて「準備」で持ち物の担当を決めてもらえます。
      </p>
      <ShareNudge
        kind="decided"
        questTitle={quest.title}
        path={quest.invitePath}
        details={details}
      />
    </div>
  );
}
