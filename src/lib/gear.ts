import type { Enums } from "@/types/database";

export type ItemKind = Enums<"item_kind">;

export const ITEM_KIND_LABEL: Record<ItemKind, string> = {
  gear: "持ち物",
  shopping: "買い出し",
};

/** カテゴリ（表示の順番もこの順） */
export const ITEM_CATEGORIES: Record<ItemKind, string[]> = {
  gear: ["テント・タープ", "寝具", "調理", "焚き火", "照明", "テーブル・チェア", "その他"],
  shopping: ["食材", "飲み物", "消耗品", "その他"],
};

/** よく使うもの（タップで追加できる） */
export const ITEM_TEMPLATES: { kind: ItemKind; category: string; name: string }[] = [
  { kind: "gear", category: "テント・タープ", name: "テント" },
  { kind: "gear", category: "テント・タープ", name: "タープ" },
  { kind: "gear", category: "テント・タープ", name: "ペグ・ハンマー" },
  { kind: "gear", category: "寝具", name: "寝袋" },
  { kind: "gear", category: "寝具", name: "マット" },
  { kind: "gear", category: "調理", name: "バーナー" },
  { kind: "gear", category: "調理", name: "クッカー" },
  { kind: "gear", category: "調理", name: "クーラーボックス" },
  { kind: "gear", category: "調理", name: "包丁・まな板" },
  { kind: "gear", category: "焚き火", name: "焚き火台" },
  { kind: "gear", category: "焚き火", name: "トング・火ばさみ" },
  { kind: "gear", category: "焚き火", name: "着火剤" },
  { kind: "gear", category: "照明", name: "ランタン" },
  { kind: "gear", category: "照明", name: "ヘッドライト" },
  { kind: "gear", category: "テーブル・チェア", name: "テーブル" },
  { kind: "gear", category: "テーブル・チェア", name: "チェア" },
  { kind: "gear", category: "その他", name: "軍手" },
  { kind: "gear", category: "その他", name: "ゴミ袋" },
  { kind: "shopping", category: "食材", name: "肉" },
  { kind: "shopping", category: "食材", name: "野菜" },
  { kind: "shopping", category: "食材", name: "米・パン" },
  { kind: "shopping", category: "食材", name: "調味料" },
  { kind: "shopping", category: "飲み物", name: "飲み物" },
  { kind: "shopping", category: "飲み物", name: "氷" },
  { kind: "shopping", category: "消耗品", name: "薪" },
  { kind: "shopping", category: "消耗品", name: "炭" },
  { kind: "shopping", category: "消耗品", name: "紙皿・紙コップ" },
  { kind: "shopping", category: "消耗品", name: "アルミホイル" },
];

export type QuestItem = {
  id: string;
  kind: ItemKind;
  category: string;
  name: string;
  quantity: string | null;
  assigneeId: string | null;
  isDone: boolean;
  createdBy: string | null;
};

/** カテゴリの順に並べてまとめる */
export function groupByCategory(kind: ItemKind, items: QuestItem[]) {
  const order = ITEM_CATEGORIES[kind];
  const groups = new Map<string, QuestItem[]>();
  for (const item of items) {
    const list = groups.get(item.category) ?? [];
    list.push(item);
    groups.set(item.category, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    })
    .map(([category, list]) => ({ category, items: list }));
}
