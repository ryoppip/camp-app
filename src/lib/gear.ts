import type { Enums } from "@/types/database";

export type ItemKind = Enums<"item_kind">;

export const ITEM_KIND_LABEL: Record<ItemKind, string> = {
  gear: "持ち物",
  shopping: "買い出し",
};

/** 各自で用意する持ち物のカテゴリ。担当者と準備済みのチェックは持たない（DB でも担当なしにしている） */
export const PERSONAL_CATEGORY = "個人の持ち物";

/** カテゴリ（表示の順番もこの順）。必須の持ち物はクエストを作ったときに DB が入れる */
export const ITEM_CATEGORIES: Record<ItemKind, string[]> = {
  gear: ["テント・寝泊まり用品", "調理・食事用品", "清掃・衛生用品", PERSONAL_CATEGORY, "その他"],
  shopping: ["料理", "食材", "飲み物", "消耗品", "その他"],
};

/** あると便利なもの（必須ではないもの。タップで追加できる） */
export const ITEM_TEMPLATES: { kind: ItemKind; category: string; name: string }[] = [
  { kind: "gear", category: "テント・寝泊まり用品", name: "タープ" },
  { kind: "gear", category: "テント・寝泊まり用品", name: "ヘッドライト" },
  { kind: "gear", category: "調理・食事用品", name: "バーナー" },
  { kind: "gear", category: "調理・食事用品", name: "クッカー" },
  { kind: "gear", category: "その他", name: "軍手" },
  { kind: "shopping", category: "食材", name: "肉" },
  { kind: "shopping", category: "食材", name: "野菜" },
  { kind: "shopping", category: "食材", name: "米・パン" },
  { kind: "shopping", category: "飲み物", name: "飲み物" },
  { kind: "shopping", category: "飲み物", name: "氷" },
  { kind: "shopping", category: "消耗品", name: "紙皿・紙コップ" },
];

export type QuestItem = {
  id: string;
  kind: ItemKind;
  category: string;
  name: string;
  quantity: string | null;
  /** 買い出しの「買った」 */
  isDone: boolean;
  /** 担当者（複数可）。個人の持ち物と買い出しは空 */
  assigneeIds: string[];
  /** クエストを作ったときに入った必須の持ち物（参加者なら誰でも削除できる） */
  isPreset: boolean;
  createdBy: string | null;
};

/** 各自で用意するもの（担当を決めない） */
export const isPersonal = (item: { category: string }) => item.category === PERSONAL_CATEGORY;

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

/** 取り込んだレシピ（買い出しのカード） */
export type QuestRecipe = {
  id: string;
  title: string;
  url: string;
  imageUrl: string | null;
  servings: string | null;
  createdBy: string | null;
  ingredients: { id: string; name: string; amount: string | null; isDone: boolean }[];
};
