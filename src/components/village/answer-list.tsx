"use client";

import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { ANSWER_LABEL, type DateAnswer } from "@/lib/schedule";
import { setDateAnswer } from "@/app/(app)/villages/actions";

const ANSWERS: DateAnswer[] = ["yes", "maybe", "no"];

const SELECTED_STYLE: Record<DateAnswer, string> = {
  yes: "border-forest bg-forest text-paper",
  maybe: "border-[#c9b994] bg-sand text-[#5b4a2c]",
  no: "border-ink/25 bg-ink/10 text-ink",
};

export type AnswerCandidate = { id: string; label: string; sub?: string };

/** 自分の回答。タップするとすぐ保存される。同じものをもう一度タップすると取り消し */
export function AnswerList({
  villageId,
  candidates,
  myAnswers,
}: {
  villageId: string;
  candidates: AnswerCandidate[];
  myAnswers: Record<string, DateAnswer>;
}) {
  const [optimistic, setOptimistic] = useOptimistic(
    myAnswers,
    (state, change: { id: string; answer: DateAnswer | null }) => {
      const next = { ...state };
      if (change.answer) next[change.id] = change.answer;
      else delete next[change.id];
      return next;
    },
  );
  const [, startTransition] = useTransition();

  const choose = (candidateId: string, answer: DateAnswer) => {
    const next = optimistic[candidateId] === answer ? null : answer;
    startTransition(async () => {
      setOptimistic({ id: candidateId, answer: next });
      const result = await setDateAnswer(villageId, candidateId, next);
      if (!result.ok) toast.error(result.error);
    });
  };

  return (
    <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
      {candidates.map((c) => {
        const current = optimistic[c.id];
        return (
          <li key={c.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{c.label}</p>
              {c.sub && <p className="mt-0.5 text-xs text-muted-foreground">{c.sub}</p>}
              {!current && <p className="mt-0.5 text-xs text-ember">未回答</p>}
            </div>
            <div role="radiogroup" aria-label={`${c.label}の回答`} className="flex gap-1.5">
              {ANSWERS.map((a) => {
                const selected = current === a;
                return (
                  <button
                    key={a}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={ANSWER_LABEL[a].text}
                    title={ANSWER_LABEL[a].text}
                    onClick={() => choose(c.id, a)}
                    className={cn(
                      "flex size-11 items-center justify-center rounded-lg border text-lg transition-colors",
                      selected
                        ? SELECTED_STYLE[a]
                        : "border-border bg-paper text-muted-foreground/70 hover:text-ink",
                    )}
                  >
                    {ANSWER_LABEL[a].symbol}
                  </button>
                );
              })}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
