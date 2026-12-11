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

// ---------------------------------------------------------------------
// クエスト・日程
// ---------------------------------------------------------------------

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日付の形式が正しくありません");

export const candidateLabelSchema = z
  .string()
  .trim()
  .min(1, "候補の名前を入力してください")
  .max(40, "候補の名前は40文字以内で入力してください");

export const periodDraftSchema = z
  .object({
    label: candidateLabelSchema,
    start_date: ymd.nullable(),
    end_date: ymd.nullable(),
  })
  .refine((p) => !p.start_date || !p.end_date || p.start_date <= p.end_date, {
    message: "終わりの日は始まりの日以降にしてください",
  });

export const questSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "クエスト名を入力してください")
      .max(40, "クエスト名は40文字以内で入力してください"),
    description: z
      .string()
      .trim()
      .max(500, "依頼内容は500文字以内で入力してください")
      .optional()
      .transform((v) => (v ? v : undefined)),
    scheduleMode: z.enum(["fixed", "poll"], "日程の決め方を選んでください"),
    /** 定員（空なら制限なし） */
    capacity: z
      .string()
      .optional()
      .transform((v) => (v ? Number(v) : null))
      .pipe(
        z
          .number()
          .int()
          .min(2, "定員は2人以上にしてください")
          .max(50, "定員は50人以下にしてください")
          .nullable(),
      ),
    startDate: ymd.or(z.literal("")).optional(),
    endDate: ymd.or(z.literal("")).optional(),
    periods: z.array(periodDraftSchema).max(12, "日程の候補は12個までです"),
  })
  .superRefine((q, ctx) => {
    if (q.scheduleMode === "fixed") {
      if (!q.startDate) {
        ctx.addIssue({ code: "custom", path: ["startDate"], message: "初日を選んでください" });
      } else if (q.endDate && q.endDate < q.startDate) {
        ctx.addIssue({
          code: "custom",
          path: ["endDate"],
          message: "最終日は初日以降にしてください",
        });
      }
    }
  });

/** STEP 2 の日付候補（開始日は必須、終了日は省略可） */
export const dateCandidateSchema = z
  .object({
    start_date: ymd,
    end_date: ymd.nullable(),
  })
  .refine((p) => !p.end_date || p.start_date <= p.end_date, {
    message: "終わりの日は始まりの日以降にしてください",
    path: ["end_date"],
  });

export const dateAnswerSchema = z.enum(["yes", "maybe", "no"]);

/** クエストの招待リンクから、名前だけで参加する（ゲスト） */
export const guestJoinSchema = z.object({
  displayName: displayNameSchema,
});

/** ゲストがアカウントを登録する（メールアドレスとパスワードを追加する） */
export const guestUpgradeSchema = z.object({
  email: z.email("メールアドレスの形式が正しくありません"),
  password: signupSchema.shape.password,
});
