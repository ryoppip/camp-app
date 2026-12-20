"use client";

import { useState, useTransition } from "react";
import { ArrowRight, Check, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ShareNudge } from "@/components/quest/share-nudge";
import {
  balancesOf,
  costsOf,
  settle,
  settleShareLines,
  splitExpense,
  yen,
  type Expense,
} from "@/lib/expenses";
import { cn } from "@/lib/utils";
import { expenseSchema } from "@/lib/validators";
import { addExpense, deleteExpense, updateExpense } from "@/app/(app)/quests/expense-actions";

type Member = { userId: string; displayName: string };

/** 割り勘：立て替えた費用の記録と、誰が誰にいくら渡すか */
export function ExpenseBoard({
  questId,
  questTitle,
  sharePath,
  expenses,
  names,
  members,
  userId,
  canEdit,
  isLeader,
}: {
  questId: string;
  questTitle: string;
  /** 精算を LINE で知らせるときのリンク */
  sharePath: string;
  expenses: Expense[];
  names: Record<string, string>;
  members: Member[];
  userId: string;
  canEdit: boolean;
  isLeader: boolean;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(expenses.length === 0);

  const nameOf = (id: string) =>
    members.find((m) => m.userId === id)?.displayName ?? names[id] ?? "（やめた人）";
  const label = (id: string) => (id === userId ? "あなた" : nameOf(id));

  const total = expenses.reduce((sum, e) => sum + e.amount, 0);
  const balances = balancesOf(expenses);
  const transfers = settle(balances);
  const costs = costsOf(expenses);
  const mine = balances.get(userId) ?? 0;
  const myCost = costs.get(userId) ?? 0;
  const shareLines = settleShareLines(
    expenses,
    members.map((m) => m.userId),
    nameOf,
  );

  // 割り勘のことを知らせる（記録をお願いする）
  const invite = (
    <ShareNudge
      kind="money"
      questTitle={questTitle}
      path={sharePath}
      details={
        expenses.length > 0 ? [`いま ${expenses.length}件・合計 ${yen(total)} 記録されてるよ`] : []
      }
    />
  );

  return (
    <div className="flex flex-col gap-5">
      {/* まだ記録がないとき：割り勘のことを知らせる */}
      {expenses.length === 0 && canEdit && (
        <section className="rounded-2xl border border-border bg-sand/40 p-4">
          <p className="text-sm font-medium text-ink">割り勘のことを、みんなに知らせよう</p>
          <p className="mt-1 mb-3 text-xs leading-relaxed text-muted-foreground">
            立て替えた人が、それぞれここに記録できます。LINE
            で「割り勘はアプリでできるよ」と送っておくと、記録が集まりやすくなります。
          </p>
          {invite}
        </section>
      )}

      {/* まとめ */}
      {expenses.length > 0 && (
        <section className="qg-rise rounded-2xl border border-forest/30 bg-forest-soft/60 p-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-xs text-muted-foreground">合計（{expenses.length}件）</p>
              <p className="font-heading text-2xl font-bold text-ink">{yen(total)}</p>
            </div>
            {myCost > 0 && (
              <p className="text-right text-xs text-muted-foreground">
                あなたの負担
                <span className="block text-base font-medium text-ink">{yen(myCost)}</span>
              </p>
            )}
          </div>
          <p
            className={cn(
              "mt-3 rounded-xl bg-card px-3 py-2.5 text-sm font-medium",
              mine > 0 ? "text-forest" : mine < 0 ? "text-ember" : "text-ink",
            )}
          >
            {mine > 0
              ? `あなたは ${yen(mine)} 受け取ります`
              : mine < 0
                ? `あなたは ${yen(-mine)} 払います`
                : "あなたの精算はありません"}
          </p>
          <div className="mt-3">
            <p className="mb-2 text-xs text-muted-foreground">
              合計・ひとりの負担・精算・内訳を、LINE でみんなに送れます。
            </p>
            <ShareNudge
              kind="settle"
              questTitle={questTitle}
              path={sharePath}
              details={shareLines}
            />
          </div>
        </section>
      )}

      {/* 精算のしかた */}
      {transfers.length > 0 && (
        <section>
          <h2 className="mb-2 font-heading text-base font-bold text-ink">精算のしかた</h2>
          <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
            {transfers.map((t) => {
              const involved = t.from === userId || t.to === userId;
              return (
                <li
                  key={`${t.from}-${t.to}`}
                  className={cn(
                    "flex items-center gap-2 px-3 py-3 text-sm",
                    involved && "bg-sand/40",
                  )}
                >
                  <span className="min-w-0 truncate font-medium text-ink">{label(t.from)}</span>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-label="から" />
                  <span className="min-w-0 truncate font-medium text-ink">{label(t.to)}</span>
                  <span className="ml-auto shrink-0 font-medium text-ink">{yen(t.amount)}</span>
                </li>
              );
            })}
          </ul>
          <p className="mt-1.5 text-xs text-muted-foreground">
            渡す回数が少なくなるように計算しています。
          </p>
        </section>
      )}

      {/* 立て替えた費用 */}
      <section>
        <h2 className="mb-2 font-heading text-base font-bold text-ink">立て替えた費用</h2>
        {expenses.length === 0 && !canEdit && (
          <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
            まだ記録がありません。
          </p>
        )}
        {expenses.length > 0 && (
          <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
            {expenses.map((e) => {
              const canChange =
                canEdit && (e.createdBy === userId || e.paidBy === userId || isLeader);
              if (editing === e.id) {
                return (
                  <li key={e.id} className="p-3">
                    <ExpenseForm
                      questId={questId}
                      members={members}
                      userId={userId}
                      expense={e}
                      onDone={() => setEditing(null)}
                    />
                  </li>
                );
              }
              const each = splitExpense(e.amount, e.sharerIds, e.paidBy);
              const per = Math.floor(e.amount / Math.max(1, e.sharerIds.length));
              return (
                <li key={e.id} className="flex items-start gap-2 py-2.5 pr-1.5 pl-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-baseline gap-2">
                      <span className="min-w-0 truncate text-sm text-ink">{e.title}</span>
                      <span className="ml-auto shrink-0 text-sm font-medium text-ink">
                        {yen(e.amount)}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed break-normal text-muted-foreground">
                      {label(e.paidBy)}が立て替え・
                      {e.sharerIds.length === members.length &&
                      members.every((m) => e.sharerIds.includes(m.userId))
                        ? "全員"
                        : e.sharerIds.map(nameOf).join("、")}
                      で割る（1人 {yen(per)}
                      {[...each.values()].some((v) => v !== per) && "ほど"}）
                    </p>
                  </div>
                  {canChange && (
                    <div className="flex shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`${e.title}を直す`}
                        className="text-muted-foreground"
                        onClick={() => {
                          setEditing(e.id);
                          setAdding(false);
                        }}
                      >
                        <Pencil aria-hidden />
                      </Button>
                      <DeleteButton questId={questId} expense={e} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {canEdit &&
          (adding ? (
            <div className="mt-3 rounded-xl border border-border bg-card p-3">
              <p className="mb-2 text-sm font-medium text-ink">立て替えた費用を記録する</p>
              <ExpenseForm
                questId={questId}
                members={members}
                userId={userId}
                onDone={() => setAdding(expenses.length === 0)}
              />
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="mt-3 h-11 w-full bg-card"
              onClick={() => {
                setAdding(true);
                setEditing(null);
              }}
            >
              <Plus aria-hidden />
              立て替えた費用を記録する
            </Button>
          ))}

        {/* 記録があるとき：まだ記録していない人に知らせる */}
        {canEdit && expenses.length > 0 && (
          <div className="mt-5 rounded-xl border border-dashed border-border p-3">
            <p className="mb-2 text-xs leading-relaxed text-muted-foreground">
              まだ記録していない人に、割り勘のことを LINE で知らせられます。
            </p>
            {invite}
          </div>
        )}
      </section>
    </div>
  );
}

function DeleteButton({ questId, expense }: { questId: string; expense: Expense }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={`${expense.title}を消す`}
      className="text-muted-foreground"
      disabled={pending}
      onClick={() => {
        if (
          !window.confirm(
            `「${expense.title}」（${yen(expense.amount)}）を消します。よろしいですか？`,
          )
        ) {
          return;
        }
        startTransition(async () => {
          const r = await deleteExpense(questId, expense.id);
          if (!r.ok) toast.error(r.error);
        });
      }}
    >
      {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Trash2 aria-hidden />}
    </Button>
  );
}

/** 記録の入力（新しく記録する・直す） */
function ExpenseForm({
  questId,
  members,
  userId,
  expense,
  onDone,
}: {
  questId: string;
  members: Member[];
  userId: string;
  expense?: Expense;
  onDone: () => void;
}) {
  const memberIds = members.map((m) => m.userId);
  const [title, setTitle] = useState(expense?.title ?? "");
  const [amount, setAmount] = useState(expense ? String(expense.amount) : "");
  const [paidBy, setPaidBy] = useState(
    expense?.paidBy ?? (memberIds.includes(userId) ? userId : (memberIds[0] ?? "")),
  );
  const [sharers, setSharers] = useState<string[]>(expense?.sharerIds ?? memberIds);
  const [pending, startTransition] = useTransition();

  // 全角数字やカンマ・円も受け付ける
  const value = Number(
    amount
      .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
      .replace(/[,，円¥\s]/g, ""),
  );
  const per = sharers.length > 0 && value > 0 ? Math.ceil(value / sharers.length) : null;
  const nameOf = (id: string) => members.find((m) => m.userId === id)?.displayName ?? "";

  const submit = () => {
    const input = { title, amount: value, paidBy, userIds: sharers };
    const parsed = expenseSchema.safeParse(input);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "入力を確認してください");
      return;
    }
    startTransition(async () => {
      const r = expense
        ? await updateExpense(questId, expense.id, input)
        : await addExpense(questId, input);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(expense ? "直しました" : "記録しました");
      if (!expense) {
        setTitle("");
        setAmount("");
      }
      onDone();
    });
  };

  const chip = (on: boolean) =>
    cn(
      "flex h-9 items-center gap-1 rounded-full border px-3 text-sm transition-colors",
      on
        ? "border-forest bg-forest text-paper"
        : "border-border bg-paper text-ink hover:border-forest/50",
    );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex flex-col gap-3"
    >
      <div className="flex gap-2">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="何に（例：キャンプ場代）"
          maxLength={40}
          aria-label="何の費用か"
          className="h-11 flex-1 bg-paper text-base"
        />
        <div className="relative w-32">
          <Input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="金額"
            inputMode="numeric"
            maxLength={12}
            aria-label="金額（円）"
            className="h-11 bg-paper pr-7 text-right text-base"
          />
          <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-muted-foreground">
            円
          </span>
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-xs text-muted-foreground">払った人</p>
        <div className="flex flex-wrap gap-1.5">
          {members.map((m) => (
            <button
              key={m.userId}
              type="button"
              aria-pressed={paidBy === m.userId}
              onClick={() => setPaidBy(m.userId)}
              className={chip(paidBy === m.userId)}
            >
              {m.userId === userId ? `${m.displayName}（自分）` : m.displayName}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs text-muted-foreground">
          <span>割る人（{sharers.length}人）</span>
          <button
            type="button"
            onClick={() => setSharers(sharers.length === memberIds.length ? [] : memberIds)}
            className="text-forest underline underline-offset-4"
          >
            {sharers.length === memberIds.length ? "全員はずす" : "全員にする"}
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {members.map((m) => {
            const on = sharers.includes(m.userId);
            return (
              <button
                key={m.userId}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  setSharers(on ? sharers.filter((id) => id !== m.userId) : [...sharers, m.userId])
                }
                className={chip(on)}
              >
                {on && <Check className="size-3.5" aria-hidden />}
                {m.displayName}
              </button>
            );
          })}
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        {per !== null
          ? `${nameOf(paidBy) || "払った人"}が立て替えて、1人 ${yen(per)}${value % sharers.length ? "ほど" : ""}`
          : "金額と割る人を入れると、1人あたりが出ます"}
      </p>

      <div className="flex gap-2">
        <Button type="submit" className="h-11 flex-1" disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {expense ? "直す" : "記録する"}
        </Button>
        {expense && (
          <Button type="button" variant="ghost" className="h-11" onClick={onDone}>
            やめる
          </Button>
        )}
      </div>
    </form>
  );
}
