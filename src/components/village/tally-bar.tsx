import type { CandidateTally } from "@/lib/schedule";

/** ◎ / △ / × / 未回答 の割合を表す横棒。色だけに頼らず、件数は文字でも出す */
export function TallyBar({ tally }: { tally: CandidateTally }) {
  const total =
    tally.yes.length + tally.maybe.length + tally.no.length + tally.unanswered.length;
  const pct = (n: number) => (total === 0 ? 0 : (n / total) * 100);

  return (
    <div className="flex flex-col gap-1.5">
      <div
        className="flex h-2.5 w-full overflow-hidden rounded-full border border-dashed border-border bg-paper"
        aria-hidden
      >
        <span className="bg-forest" style={{ width: `${pct(tally.yes.length)}%` }} />
        <span className="bg-[#c9b994]" style={{ width: `${pct(tally.maybe.length)}%` }} />
        <span className="bg-[#d9d4c9]" style={{ width: `${pct(tally.no.length)}%` }} />
      </div>
      <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
        <span>
          <span className="font-medium text-forest">◎</span> {tally.yes.length}
        </span>
        <span>
          <span className="font-medium text-[#8a7445]">△</span> {tally.maybe.length}
        </span>
        <span>× {tally.no.length}</span>
        {tally.unanswered.length > 0 && (
          <span className="text-ember">未回答 {tally.unanswered.length}</span>
        )}
      </p>
    </div>
  );
}
