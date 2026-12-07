"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { displayNameSchema, formValues, type FormState } from "@/lib/validators";

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  const values = formValues(formData, ["displayName"]);
  const parsed = displayNameSchema.safeParse(values.displayName);
  if (!parsed.success) {
    return {
      fieldErrors: { displayName: [parsed.error.issues[0]?.message ?? "入力を確認してください"] },
      values,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: parsed.data })
    .eq("id", user.id);
  if (error) {
    return { error: "保存できませんでした。もう一度お試しください。", values };
  }

  revalidatePath("/", "layout");
  return { message: "表示名を保存しました", values: { displayName: parsed.data } };
}
