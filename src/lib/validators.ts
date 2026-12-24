import { z } from "zod";
import { addDays } from "@/lib/schedule";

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
  .pipe(z.string().regex(/^[A-HJ-NP-Z2-9]{8}$/, "招待キーは英数字8文字です（例: K7QF-M2XP）"));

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

/** 日程の候補（期間）。日付は任意（あると「行けない日」をカレンダーで選べる） */
export const datedPeriodSchema = z
  .object({
    label: candidateLabelSchema,
    start_date: ymd.nullable(),
    end_date: ymd.nullable(),
  })
  .transform((p) => ({
    ...p,
    end_date: p.start_date ? (p.end_date ?? p.start_date) : null,
  }))
  .refine((p) => !p.start_date || !p.end_date || p.start_date <= p.end_date, {
    message: "終わりの日は始まりの日以降にしてください",
  })
  .refine((p) => !p.start_date || !p.end_date || p.end_date <= addDays(p.start_date, 61), {
    message: "期間は2か月以内にしてください",
  });

/** キャンプ場の候補（名前は必須、URL は任意） */
export const campsiteSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "キャンプ場の名前を入力してください")
    .max(60, "キャンプ場の名前は60文字以内で入力してください"),
  url: z
    .string()
    .trim()
    .max(500, "URL が長すぎます")
    .refine((v) => v === "" || /^https?:\/\/\S+$/.test(v), "URL は https:// から入力してください")
    .optional()
    .transform((v) => (v ? v : null)),
});

/** 持ち物・買い出しの 1 件 */
export const itemSchema = z.object({
  kind: z.enum(["gear", "shopping"]),
  category: z.string().trim().min(1).max(20),
  name: z
    .string()
    .trim()
    .min(1, "名前を入力してください")
    .max(40, "名前は40文字以内で入力してください"),
  quantity: z
    .string()
    .trim()
    .max(20, "数量は20文字以内で入力してください")
    .optional()
    .transform((v) => (v ? v : null)),
  assigneeId: z.uuid().nullable(),
});

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label}は${max}文字以内で入力してください`)
    .optional()
    .transform((v) => (v ? v : null));

/** キャンプ場・予約の情報 */
export const siteSchema = z
  .object({
    address: optionalText(200, "住所"),
    phone: optionalText(20, "電話番号"),
    bookingStatus: z.enum(["not_booked", "booked", "not_needed"]),
    bookedBy: z
      .string()
      .optional()
      .transform((v) => (v ? v : null))
      .pipe(z.uuid().nullable()),
    bookingRef: optionalText(50, "予約番号"),
    price: optionalText(50, "料金"),
    siteNo: optionalText(30, "区画"),
    checkIn: optionalText(20, "チェックイン"),
    checkOut: optionalText(20, "チェックアウト"),
    notes: optionalText(500, "メモ"),
  })
  .transform((s) =>
    s.bookingStatus === "booked" ? s : { ...s, bookedBy: null, bookingRef: null },
  );

/** 日程の回答 1 件（送信用） */
export const dateAnswerItemSchema = z.object({
  candidate_id: z.uuid(),
  answer: z.enum(["yes", "maybe", "no"]),
  ng_dates: z.array(ymd).max(62),
});

const questTextFields = {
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
};

/** 日程調整の回答の期限（空なら期限なし） */
export const answerDeadlineSchema = ymd
  .or(z.literal(""))
  .nullish()
  .transform((v) => (v ? v : null));

/** クエスト名と依頼内容（貼り出した後に直すとき） */
export const questTextSchema = z.object(questTextFields);

export const questSchema = z
  .object({
    ...questTextFields,
    scheduleMode: z.enum(["fixed", "poll"], "日程の決め方を選んでください"),
    stayType: z.enum(["overnight", "day"], "泊まりか日帰りかを選んでください"),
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
    periods: z.array(datedPeriodSchema).max(5, "日程の候補は5つまでです"),
    campsites: z.array(campsiteSchema).max(5, "キャンプ場の候補は5つまでです"),
    /** 日程調整の回答の期限（空なら決めない） */
    answerDeadline: answerDeadlineSchema,
  })
  .superRefine((q, ctx) => {
    if (q.scheduleMode === "poll" && q.periods.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["periods"],
        message: "日程の候補を1つ以上選んでください",
      });
    }
    if (q.scheduleMode === "fixed") {
      if (!q.startDate) {
        ctx.addIssue({ code: "custom", path: ["startDate"], message: "初日を選んでください" });
      } else if (q.stayType !== "day" && q.endDate && q.endDate < q.startDate) {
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

/** 割り勘の記録 */
export const expenseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "何の費用かを入力してください")
    .max(40, "40文字以内で入力してください"),
  amount: z
    .number({ error: "金額を入力してください" })
    .int("金額は1円単位で入力してください")
    .min(1, "金額を入力してください")
    .max(10_000_000, "金額は1000万円までです"),
  paidBy: z.uuid(),
  userIds: z.array(z.uuid()).min(1, "割る人を1人以上選んでください").max(50),
});

export type ExpenseInput = z.input<typeof expenseSchema>;
