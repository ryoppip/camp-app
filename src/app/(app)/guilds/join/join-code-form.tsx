"use client";

import { useActionState } from "react";
import { SubmitButton, TextField } from "@/components/form/form-parts";
import type { FormState } from "@/lib/validators";
import { goToJoin } from "../actions";

const initialState: FormState = {};

export function JoinCodeForm() {
  const [state, formAction, pending] = useActionState(goToJoin, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <TextField
        name="code"
        label="招待キー"
        placeholder="K7QF-M2XP"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={12}
        className="h-14 text-center font-mono text-xl tracking-[0.3em] uppercase"
        defaultValue={state.values?.code}
        errors={state.fieldErrors?.code}
        required
      />
      <SubmitButton pending={pending}>次へ</SubmitButton>
    </form>
  );
}
