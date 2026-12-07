"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { FormAlert, SubmitButton, TextField } from "@/components/form/form-parts";
import type { FormState } from "@/lib/validators";
import { updateProfile } from "./actions";

export function ProfileForm({ displayName }: { displayName: string }) {
  const [state, formAction, pending] = useActionState(updateProfile, {} as FormState);

  useEffect(() => {
    if (state.message) toast.success(state.message);
  }, [state]);

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
      <TextField
        name="displayName"
        label="表示名"
        hint="ギルドの仲間に表示される名前です。"
        maxLength={30}
        defaultValue={state.values?.displayName ?? displayName}
        errors={state.fieldErrors?.displayName}
        required
      />
      <SubmitButton pending={pending} variant="outline" className="bg-card">
        保存する
      </SubmitButton>
    </form>
  );
}
