"use client";

import { useActionState } from "react";
import {
  FormAlert,
  SubmitButton,
  TextAreaField,
  TextField,
} from "@/components/form/form-parts";
import type { FormState } from "@/lib/validators";
import { createGuild } from "../actions";

const initialState: FormState = {};

export function CreateGuildForm() {
  const [state, formAction, pending] = useActionState(createGuild, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
      <TextField
        name="name"
        label="ギルド名"
        placeholder="例：週末焚き火部"
        maxLength={40}
        defaultValue={state.values?.name}
        errors={state.fieldErrors?.name}
        required
      />
      <TextAreaField
        name="description"
        label="説明"
        optional
        placeholder="例：大学の同期で年に数回キャンプに行くグループ"
        maxLength={300}
        defaultValue={state.values?.description}
        errors={state.fieldErrors?.description}
      />
      <SubmitButton pending={pending} className="mt-2">
        ギルドを作る
      </SubmitButton>
    </form>
  );
}
