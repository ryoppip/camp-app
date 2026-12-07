"use client";

import { useActionState } from "react";
import { FormAlert, SubmitButton } from "@/components/form/form-parts";
import type { FormState } from "@/lib/validators";
import { joinGuild } from "../../guilds/actions";

export function JoinButton({ code }: { code: string }) {
  const [state, formAction, pending] = useActionState<FormState>(
    () => joinGuild(code),
    {},
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
      <SubmitButton pending={pending}>このギルドに参加する</SubmitButton>
    </form>
  );
}
