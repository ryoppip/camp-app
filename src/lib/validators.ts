import { z } from "zod";

/** フォーム送信の結果。useActionState で受け取る */
export type FormState = {
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  message?: string;
  /** 入力値を残すため、送信された値を返す */
  values?: Record<string, string>;
};

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, "表示名を入力してください")
  .max(30, "表示名は30文字以内で入力してください");

export const loginSchema = z.object({
  email: z.email("メールアドレスの形式が正しくありません"),
  password: z.string().min(1, "パスワードを入力してください"),
});

export const signupSchema = z.object({
  displayName: displayNameSchema,
  email: z.email("メールアドレスの形式が正しくありません"),
  password: z
    .string()
    .min(8, "パスワードは8文字以上にしてください")
    .max(72, "パスワードは72文字以内にしてください"),
});

export const guildSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "ギルド名を入力してください")
    .max(40, "ギルド名は40文字以内で入力してください"),
  description: z
    .string()
    .trim()
    .max(300, "説明は300文字以内で入力してください")
    .optional()
    .transform((v) => (v ? v : undefined)),
});

/** 招待キー: 空白・ハイフン・小文字を許して8文字に正規化する */
export const inviteCodeSchema = z
  .string()
  .transform((v) => v.replace(/[\s-]/g, "").toUpperCase())
  .pipe(
    z
      .string()
      .regex(/^[A-HJ-NP-Z2-9]{8}$/, "招待キーは英数字8文字です（例: K7QF-M2XP）"),
  );

export const uuidSchema = z.uuid();

/** FormData から文字列だけを取り出す */
export function formValues(formData: FormData, keys: string[]) {
  return Object.fromEntries(
    keys.map((k) => {
      const v = formData.get(k);
      return [k, typeof v === "string" ? v : ""];
    }),
  );
}

/** zod のエラーをフィールドごとのメッセージにする */
export function fieldErrorsOf(error: z.ZodError): FormState["fieldErrors"] {
  return z.flattenError(error).fieldErrors as FormState["fieldErrors"];
}
