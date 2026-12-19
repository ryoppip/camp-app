"use client";

import { useActionState, useState } from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { FormAlert, SubmitButton, TextAreaField, TextField } from "@/components/form/form-parts";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/validators";

type Field = {
  name: string;
  label: string;
  defaultValue: string;
  maxLength: number;
  placeholder?: string;
};

/**
 * 名前と説明を直すフォーム。ボタンを押すとその場で開き、保存すると閉じる。
 * action には対象の ID を bind した Server Action を渡す（成功したら message を返す）
 */
export function EditTextsPanel({
  action,
  openLabel,
  nameField,
  textField,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  openLabel: string;
  nameField: Field;
  textField: Field;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(
    async (prev: FormState, formData: FormData) => {
      const result = await action(prev, formData);
      if (result.message) {
        toast.success(result.message);
        setOpen(false);
        return {};
      }
      return result;
    },
    {},
  );

  if (!open) {
    return (
      <Button
        type="button"
        variant="outline"
        className="h-11 w-full bg-card"
        onClick={() => setOpen(true)}
      >
        <Pencil aria-hidden />
        {openLabel}
      </Button>
    );
  }

  return (
    <form
      action={formAction}
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4"
      noValidate
    >
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
      <TextField
        name={nameField.name}
        label={nameField.label}
        placeholder={nameField.placeholder}
        maxLength={nameField.maxLength}
        defaultValue={state.values?.[nameField.name] ?? nameField.defaultValue}
        errors={state.fieldErrors?.[nameField.name]}
        required
      />
      <TextAreaField
        name={textField.name}
        label={textField.label}
        optional
        placeholder={textField.placeholder}
        maxLength={textField.maxLength}
        defaultValue={state.values?.[textField.name] ?? textField.defaultValue}
        errors={state.fieldErrors?.[textField.name]}
      />
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-12"
          disabled={pending}
          onClick={() => setOpen(false)}
        >
          やめる
        </Button>
        <SubmitButton pending={pending}>保存する</SubmitButton>
      </div>
    </form>
  );
}
