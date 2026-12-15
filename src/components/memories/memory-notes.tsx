"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/app/user-avatar";
import { FormAlert, SubmitButton, TextAreaField } from "@/components/form/form-parts";
import { Button } from "@/components/ui/button";
import type { MemoryNote } from "@/lib/memories";
import type { FormState } from "@/lib/validators";
import { addMemoryNote, deleteMemoryNote } from "@/app/(app)/quests/memory-actions";

const dateFormat = new Intl.DateTimeFormat("ja-JP", {
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Tokyo",
});

/** ひとことの一覧と、書く欄 */
export function MemoryNotes({
  questId,
  notes,
  userId,
  canWrite,
  isLeader,
}: {
  questId: string;
  notes: MemoryNote[];
  userId: string;
  canWrite: boolean;
  isLeader: boolean;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-col gap-4">
      {notes.length > 0 && (
        <ul className="flex flex-col gap-3">
          {notes.map((n) => (
            <li key={n.id} className="flex gap-3 rounded-xl border border-border bg-card p-3">
              <UserAvatar name={n.displayName} src={n.avatarUrl} className="size-8 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline gap-2 text-xs text-muted-foreground">
                  <span className="font-medium text-ink">{n.displayName}</span>
                  {dateFormat.format(new Date(n.createdAt))}
                </p>
                <p className="mt-1 text-sm leading-relaxed break-words whitespace-pre-wrap text-ink">
                  {n.body}
                </p>
              </div>
              {(n.userId === userId || isLeader) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="このひとことを削除"
                  disabled={pending}
                  className="shrink-0 text-muted-foreground"
                  onClick={() => {
                    if (!window.confirm("このひとことを削除します。よろしいですか？")) return;
                    startTransition(async () => {
                      const r = await deleteMemoryNote(questId, n.id);
                      if (!r.ok) toast.error(r.error);
                    });
                  }}
                >
                  <Trash2 aria-hidden />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canWrite && <NoteForm questId={questId} />}
    </div>
  );
}

const initialState: FormState & { savedAt?: number } = {};

function NoteForm({ questId }: { questId: string }) {
  const [state, formAction, pending] = useActionState(
    addMemoryNote.bind(null, questId),
    initialState,
  );
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.savedAt) formRef.current?.reset();
  }, [state.savedAt]);

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-3" noValidate>
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
      <TextAreaField
        name="body"
        label="ひとことを書く"
        placeholder="例：焚き火で焼いたマシュマロが最高だった！次は夏に川沿いへ行きたい"
        maxLength={1000}
        defaultValue={state.savedAt ? "" : state.values?.body}
        errors={state.fieldErrors?.body}
      />
      <SubmitButton pending={pending} className="h-11 text-sm">
        書き込む
      </SubmitButton>
    </form>
  );
}
