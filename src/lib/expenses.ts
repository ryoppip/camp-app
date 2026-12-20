/** 割り勘の記録 1 件 */
export type Expense = {
  id: string;
  title: string;
  amount: number;
  paidBy: string;
  createdBy: string | null;
  /** 割る人 */
  sharerIds: string[];
  createdAt: string;
};

/** 精算：from が to に amount 円渡す */
export type Transfer = { from: string; to: string; amount: number };

/**
 * 1 件の費用を、割る人ごとの負担額にする。
 * 割り切れない端数（1 円単位）は、払った人が割る人に入っていればその人が持ち、
 * 入っていなければ割る人の先頭から 1 円ずつ持つ
 */
export function splitExpense(amount: number, sharerIds: string[], paidBy: string) {
  const shares = new Map<string, number>();
  if (sharerIds.length === 0) return shares;
  const base = Math.floor(amount / sharerIds.length);
  let rest = amount - base * sharerIds.length;
  for (const id of sharerIds) shares.set(id, base);
  const order = sharerIds.includes(paidBy)
    ? [paidBy, ...sharerIds.filter((id) => id !== paidBy)]
    : sharerIds;
  for (const id of order) {
    if (rest <= 0) break;
    shares.set(id, (shares.get(id) ?? 0) + 1);
    rest--;
  }
  return shares;
}

/** 人ごとの差し引き（プラスは受け取る、マイナスは払う） */
export function balancesOf(expenses: Expense[]) {
  const balances = new Map<string, number>();
  const add = (id: string, v: number) => balances.set(id, (balances.get(id) ?? 0) + v);
  for (const e of expenses) {
    add(e.paidBy, e.amount);
    for (const [id, share] of splitExpense(e.amount, e.sharerIds, e.paidBy)) add(id, -share);
  }
  return balances;
}

/** 人ごとの負担額の合計 */
export function costsOf(expenses: Expense[]) {
  const costs = new Map<string, number>();
  for (const e of expenses) {
    for (const [id, share] of splitExpense(e.amount, e.sharerIds, e.paidBy)) {
      costs.set(id, (costs.get(id) ?? 0) + share);
    }
  }
  return costs;
}

/**
 * 差し引きから、渡す回数が少なくなるように精算を組む
 * （いちばん多く払う人から、いちばん多く受け取る人へ順に渡す）
 */
export function settle(balances: Map<string, number>): Transfer[] {
  const payers = [...balances]
    .filter(([, v]) => v < 0)
    .map(([id, v]) => ({ id, v: -v }))
    .sort((a, b) => b.v - a.v || a.id.localeCompare(b.id));
  const receivers = [...balances]
    .filter(([, v]) => v > 0)
    .map(([id, v]) => ({ id, v }))
    .sort((a, b) => b.v - a.v || a.id.localeCompare(b.id));
  const transfers: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < payers.length && j < receivers.length) {
    const amount = Math.min(payers[i].v, receivers[j].v);
    if (amount > 0) transfers.push({ from: payers[i].id, to: receivers[j].id, amount });
    payers[i].v -= amount;
    receivers[j].v -= amount;
    if (payers[i].v === 0) i++;
    if (receivers[j].v === 0) j++;
  }
  return transfers;
}

export const yen = (n: number) => `${n.toLocaleString("ja-JP")}円`;

/**
 * 割り勘を LINE で知らせる文面の行：合計、ひとりの負担、精算、内訳（10 件まで）
 * order は人の並び順（参加者の順）。nameOf で名前にする
 */
export function settleShareLines(
  expenses: Expense[],
  order: string[],
  nameOf: (id: string) => string,
): string[] {
  const total = expenses.reduce((sum, e) => sum + e.amount, 0);
  const costs = costsOf(expenses);
  const transfers = settle(balancesOf(expenses));
  const people = [
    ...order.filter((id) => costs.has(id)),
    ...[...costs.keys()].filter((id) => !order.includes(id)),
  ];
  const shown = expenses.slice(0, 10);
  return [
    `💴 合計 ${yen(total)}（${expenses.length}件）`,
    "",
    "🙋 ひとりの負担",
    ...people.map((id) => `${nameOf(id)}：${yen(costs.get(id) ?? 0)}`),
    "",
    "🔁 精算",
    ...(transfers.length > 0
      ? transfers.map((t) => `${nameOf(t.from)} → ${nameOf(t.to)}：${yen(t.amount)}`)
      : ["精算はなし！ぴったりだよ👌"]),
    "",
    "🧾 内訳",
    ...shown.map((e) => `・${e.title} ${yen(e.amount)}（${nameOf(e.paidBy)}が立て替え）`),
    ...(expenses.length > shown.length ? [`ほか${expenses.length - shown.length}件`] : []),
  ];
}
