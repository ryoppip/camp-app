"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Check, ChefHat, ChevronDown, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ShareNudge } from "@/components/quest/share-nudge";
import { cn } from "@/lib/utils";
import {
  groupByCategory,
  isPersonal,
  ITEM_CATEGORIES,
  ITEM_KIND_LABEL,
  type ItemIdea,
  type ItemKind,
  type QuestItem,
  type QuestRecipe,
} from "@/lib/gear";
import {
  addItem,
  deleteItem,
  deleteItemIdea,
  setItemAssignee,
  setItemDone,
} from "@/app/(app)/quests/item-actions";
import { RecipeCards, RecipeImporter } from "./recipes";

type Member = { userId: string; displayName: string };

type Change =
  | { type: "add"; item: QuestItem }
  | { type: "assign"; id: string; userId: string; on: boolean }
  | { type: "done"; id: string; done: boolean }
  | { type: "delete"; id: string };

type IdeaChange = { type: "add"; idea: ItemIdea } | { type: "remove"; id: string };

function applyIdea(ideas: ItemIdea[], c: IdeaChange): ItemIdea[] {
  if (c.type === "remove") return ideas.filter((i) => i.id !== c.id);
  return ideas.some((i) => i.kind === c.idea.kind && i.name === c.idea.name)
    ? ideas
    : [...ideas, c.idea];
}

function apply(items: QuestItem[], c: Change): QuestItem[] {
  switch (c.type) {
    case "add":
      return [...items, c.item];
    case "assign":
      return items.map((i) =>
        i.id !== c.id
          ? i
          : {
              ...i,
              assigneeIds: c.on
                ? [...i.assigneeIds.filter((u) => u !== c.userId), c.userId]
                : i.assigneeIds.filter((u) => u !== c.userId),
            },
      );
    case "done":
      return items.map((i) => (i.id === c.id ? { ...i, isDone: c.done } : i));
    case "delete":
      return items.filter((i) => i.id !== c.id);
  }
}

const selectClass =
  "h-9 rounded-lg border border-border bg-card px-2 text-sm text-ink focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

/**
 * 持ち物・買い出しのリスト。受注した人は追加・担当決めができる。
 * 持ち物：左のチェックは「担当が決まった印」。押すと自分を担当に入れる・外す。担当は何人でも付けられる
 * 買い出し：担当は決めず、左のチェックは「買った」。レシピを取り込むと材料をチェックできる
 */
export function GearBoard({
  questId,
  items: serverItems,
  ideas: serverIdeas,
  recipes,
  members,
  userId,
  canEdit,
  isLeader,
  questTitle,
  sharePath,
  initialKind = "gear",
}: {
  /** 最初に開くタブ（URL の ?tab=shopping。ほかのサイトから戻ったときも同じタブを開く） */
  initialKind?: ItemKind;
  /** 準備完了を LINE で知らせるときの文面とリンク（参加済みの人は「準備」が開く） */
  questTitle: string;
  sharePath: string;
  questId: string;
  items: QuestItem[];
  /** あると便利なもの（削除した持ち物もここに入る） */
  ideas: ItemIdea[];
  recipes: QuestRecipe[];
  members: Member[];
  userId: string;
  /** 受注している人だけ編集できる */
  canEdit: boolean;
  isLeader: boolean;
}) {
  const [items, change] = useOptimistic(serverItems, apply);
  const [ideas, changeIdea] = useOptimistic(serverIdeas, applyIdea);
  const [, startTransition] = useTransition();
  const [kind, setKind] = useState<ItemKind>(initialKind);
  const [mineOnly, setMineOnly] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  // レシピを探す料理名
  const [recipeWord, setRecipeWord] = useState("");

  const nameOf = (id: string) =>
    id === userId ? "自分" : (members.find((m) => m.userId === id)?.displayName ?? "（不参加）");

  const run = (optimistic: Change, action: () => Promise<{ ok: boolean; error?: string }>) => {
    startTransition(async () => {
      change(optimistic);
      const r = await action();
      if (!r.ok) toast.error(r.error ?? "うまくいきませんでした");
    });
  };

  // 担当の表示：2人までは名前、3人からは「たろ ほか2人」
  const assigneeLabel = (item: QuestItem) => {
    const ids = item.assigneeIds;
    return ids.length <= 2
      ? ids.map(nameOf).join("、")
      : `${nameOf(ids[0])} ほか${ids.length - 1}人`;
  };

  const assign = (item: QuestItem, who: string, on: boolean) =>
    run({ type: "assign", id: item.id, userId: who, on }, () =>
      setItemAssignee(questId, item.id, who, on),
    );

  const shopping = kind === "shopping";
  const ofKind = items.filter((i) => i.kind === kind);
  const mine = items.filter((i) => i.kind === "gear" && i.assigneeIds.includes(userId));
  const mineFilter = mineOnly && !shopping;
  const shown = mineFilter ? ofKind.filter((i) => i.assigneeIds.includes(userId)) : ofKind;
  // 個人の持ち物（各自）は担当を決めないので数えない
  const shared = ofKind.filter((i) => !isPersonal(i));
  const assignedCount = shared.filter((i) => i.assigneeIds.length > 0).length;
  const unassigned = shared.length - assignedCount;
  const boughtCount = ofKind.filter((i) => i.isDone).length;
  // 持ち物のすべて（各自のもの以外）に担当がいれば、準備の担当がそろった（買い出しは担当を決めない）
  const allShared = items.filter(
    (i) => i.kind === "gear" && !isPersonal(i) && !i.id.startsWith("temp-"),
  );
  const prepared = allShared.length > 0 && allShared.every((i) => i.assigneeIds.length > 0);
  const preparedLines = members
    .map((m) => {
      const own = allShared.filter((i) => i.assigneeIds.includes(m.userId)).map((i) => i.name);
      return own.length > 0 ? `${m.displayName}：${own.join("、")}` : null;
    })
    .filter((line): line is string => line !== null);
  const names = new Set(ofKind.map((i) => i.name));
  const templates = ideas.filter((t) => t.kind === kind && !names.has(t.name));

  const removeIdea = (idea: ItemIdea) =>
    startTransition(async () => {
      changeIdea({ type: "remove", id: idea.id });
      const r = await deleteItemIdea(questId, idea.id);
      if (!r.ok) toast.error(r.error);
    });

  const add = (input: {
    category: string;
    name: string;
    quantity: string;
    assigneeId: string | null;
  }) => {
    const assigneeId = isPersonal(input) || kind === "shopping" ? null : input.assigneeId;
    const temp: QuestItem = {
      id: `temp-${Date.now()}-${Math.random()}`,
      kind,
      category: input.category,
      name: input.name.trim(),
      quantity: input.quantity.trim() || null,
      isDone: false,
      assigneeIds: assigneeId ? [assigneeId] : [],
      isPreset: false,
      createdBy: userId,
    };
    run({ type: "add", item: temp }, () => addItem(questId, { ...input, assigneeId, kind }));
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 持ち物 / 買い出し */}
      <div role="tablist" className="grid grid-cols-2 gap-1 rounded-xl bg-muted/60 p-1">
        {(["gear", "shopping"] as const).map((k) => {
          const count = items.filter((i) => i.kind === k).length;
          return (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={kind === k}
              onClick={() => {
                setKind(k);
                setOpenId(null);
                // 開いているタブを URL に残す（ブラウザの戻るで戻ったときも同じタブになる）
                const url = new URL(window.location.href);
                url.searchParams.delete("joined");
                if (k === "shopping") url.searchParams.set("tab", "shopping");
                else url.searchParams.delete("tab");
                window.history.replaceState(window.history.state, "", url);
              }}
              className={cn(
                "h-10 rounded-lg text-sm transition-colors",
                kind === k ? "bg-card font-medium text-ink shadow-sm" : "text-muted-foreground",
              )}
            >
              {ITEM_KIND_LABEL[k]}
              {count > 0 && <span className="ml-1 text-xs text-muted-foreground">{count}</span>}
            </button>
          );
        })}
      </div>

      {/* 担当がそろったら LINE で知らせる */}
      {prepared && !shopping && (
        <div className="qg-rise flex flex-col gap-3 rounded-2xl border border-forest/30 bg-forest-soft/60 p-4">
          <div>
            <p className="font-heading text-lg font-bold text-forest">準備の担当がそろいました！</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              誰が何を持っていくかを、LINE でみんなに知らせましょう。
            </p>
          </div>
          <ShareNudge
            kind="prepared"
            questTitle={questTitle}
            path={sharePath}
            details={preparedLines}
          />
        </div>
      )}

      {/* レシピ（買い出し） */}
      {shopping && (
        <RecipeCards
          questId={questId}
          recipes={recipes}
          userId={userId}
          canEdit={canEdit}
          isLeader={isLeader}
        />
      )}
      {shopping && canEdit && (
        <div id="recipe-importer" className="scroll-mt-4">
          <RecipeImporter
            questId={questId}
            word={recipeWord}
            onWordChange={setRecipeWord}
            hasRecipes={recipes.length > 0}
          />
        </div>
      )}

      {/* 状況（買い出し） */}
      {shopping && ofKind.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="font-heading text-base font-bold text-ink">買い出しリスト</h3>
          <p className="text-xs text-muted-foreground">
            <span className={boughtCount === ofKind.length ? "text-forest" : undefined}>
              買った {boughtCount} / {ofKind.length}
            </span>
            {canEdit && "　買ったものにチェックを付けましょう。"}
          </p>
        </div>
      )}

      {/* 状況（持ち物） */}
      {!shopping && shared.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <span className={unassigned > 0 ? "text-ember" : "text-forest"}>
              {unassigned > 0
                ? `担当が決まっていない：${unassigned}件`
                : "すべて担当が決まりました"}
            </span>
            <span className="text-muted-foreground">
              担当決定 {assignedCount} / {shared.length}
            </span>
            {mine.length > 0 && (
              <button
                type="button"
                aria-pressed={mineOnly}
                onClick={() => setMineOnly(!mineOnly)}
                className={cn(
                  "ml-auto h-8 rounded-full border px-3",
                  mineOnly
                    ? "border-forest bg-forest text-paper"
                    : "border-border bg-card text-ink hover:border-forest/50",
                )}
              >
                自分の担当だけ
              </button>
            )}
          </div>
          {canEdit && (
            <p className="text-xs text-muted-foreground">
              チェックを押すと自分が持っていく担当になります。担当の名前を押すと、ほかの人も選べます（何人でも）。
            </p>
          )}
        </div>
      )}

      {/* リスト */}
      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          {mineFilter
            ? "あなたの担当はありません。"
            : canEdit
              ? `まだ${ITEM_KIND_LABEL[kind]}がありません。下から追加してください。`
              : `まだ${ITEM_KIND_LABEL[kind]}がありません。`}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {groupByCategory(kind, shown).map((g) => (
            <section key={g.category}>
              <h3 className="mb-1.5 text-xs font-medium text-muted-foreground">
                {g.category}
                {isPersonal(g) && (
                  <span className="ml-1.5 font-normal">それぞれが自分の分を持ってきます</span>
                )}
              </h3>
              <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
                {g.items.map((item) => {
                  const temp = item.id.startsWith("temp-");
                  const personal = isPersonal(item);
                  const assigned = item.assigneeIds.length > 0;
                  const isMine = item.assigneeIds.includes(userId);
                  const shoppingItem = item.kind === "shopping";
                  const open = openId === item.id && canEdit && !temp && !personal && !shoppingItem;
                  const canDelete =
                    canEdit && (item.isPreset || item.createdBy === userId || isLeader);
                  return (
                    <li key={item.id} className={cn(temp && "opacity-60")}>
                      <div className="flex items-center gap-2 py-2 pr-1.5 pl-3">
                        {personal ? (
                          <span
                            aria-hidden
                            className="flex size-7 shrink-0 items-center justify-center"
                          >
                            <span className="size-1.5 rounded-full bg-muted-foreground/50" />
                          </span>
                        ) : shoppingItem ? (
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={item.isDone}
                            aria-label={`${item.name}を買った`}
                            disabled={!canEdit || temp}
                            onClick={() =>
                              run({ type: "done", id: item.id, done: !item.isDone }, () =>
                                setItemDone(questId, item.id, !item.isDone),
                              )
                            }
                            className={cn(
                              "flex size-7 shrink-0 items-center justify-center rounded-md border-2 transition-colors",
                              item.isDone
                                ? "border-forest bg-forest text-paper"
                                : "border-muted-foreground/40 bg-paper",
                            )}
                          >
                            {item.isDone && <Check className="size-4" aria-hidden />}
                          </button>
                        ) : (
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={assigned}
                            aria-label={
                              isMine
                                ? `${item.name}の担当から自分を外す`
                                : `${item.name}を自分が持っていく`
                            }
                            disabled={!canEdit || temp}
                            onClick={() => assign(item, userId, !isMine)}
                            className={cn(
                              "flex size-7 shrink-0 items-center justify-center rounded-md border-2 transition-colors",
                              assigned
                                ? "border-forest bg-forest text-paper"
                                : "border-muted-foreground/40 bg-paper",
                            )}
                          >
                            {assigned && <Check className="size-4" aria-hidden />}
                          </button>
                        )}
                        <div className="min-w-0 flex-1">
                          <p
                            className={cn(
                              "line-clamp-2 text-sm leading-snug break-normal",
                              shoppingItem && item.isDone
                                ? "text-muted-foreground line-through"
                                : "text-ink",
                            )}
                          >
                            {item.name}
                            {item.quantity && (
                              <span className="ml-1.5 text-xs text-muted-foreground">
                                {item.quantity}
                              </span>
                            )}
                          </p>
                          {shoppingItem && item.category === "料理" && canEdit && !temp && (
                            <button
                              type="button"
                              onClick={() => {
                                setRecipeWord(item.name);
                                document
                                  .getElementById("recipe-importer")
                                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
                              }}
                              className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-forest"
                            >
                              <ChefHat className="size-3" aria-hidden />
                              レシピを探す
                            </button>
                          )}
                        </div>
                        {shoppingItem ? null : personal ? (
                          <span className="shrink-0 px-2 text-xs text-muted-foreground">各自</span>
                        ) : canEdit && !temp ? (
                          <button
                            type="button"
                            aria-expanded={open}
                            aria-label={`${item.name}の担当を選ぶ`}
                            onClick={() => setOpenId(open ? null : item.id)}
                            className={cn(
                              "flex h-9 max-w-[8.5rem] shrink-0 items-center gap-1 rounded-lg border px-2 text-sm",
                              assigned
                                ? "border-border bg-card text-ink"
                                : "border-ember/40 bg-card text-ember",
                            )}
                          >
                            <span className="truncate">
                              {assigned ? assigneeLabel(item) : "担当なし"}
                            </span>
                            <ChevronDown
                              className={cn(
                                "size-3.5 shrink-0 opacity-60 transition-transform",
                                open && "rotate-180",
                              )}
                              aria-hidden
                            />
                          </button>
                        ) : (
                          <span
                            className={cn(
                              "max-w-[8.5rem] truncate text-xs",
                              assigned ? "text-ink" : "text-ember",
                            )}
                          >
                            {assigned ? assigneeLabel(item) : "担当なし"}
                          </span>
                        )}
                        {canDelete && !temp ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`${item.name}を削除`}
                            className="text-muted-foreground"
                            onClick={() => {
                              if (
                                !window.confirm(`「${item.name}」を削除します。よろしいですか？`)
                              ) {
                                return;
                              }
                              run({ type: "delete", id: item.id }, async () => {
                                // 削除したものは「あると便利なもの」に入る
                                changeIdea({
                                  type: "add",
                                  idea: {
                                    id: `temp-${item.id}`,
                                    kind: item.kind,
                                    category: item.category,
                                    name: item.name,
                                  },
                                });
                                return deleteItem(questId, item.id);
                              });
                            }}
                          >
                            <Trash2 aria-hidden />
                          </Button>
                        ) : (
                          canEdit && <span className="w-9 shrink-0" aria-hidden />
                        )}
                      </div>

                      {/* 担当を選ぶ（何人でも） */}
                      {open && (
                        <div className="flex flex-wrap gap-1.5 border-t border-border bg-paper/60 px-3 py-2.5">
                          {members.map((m) => {
                            const on = item.assigneeIds.includes(m.userId);
                            return (
                              <button
                                key={m.userId}
                                type="button"
                                aria-pressed={on}
                                onClick={() => assign(item, m.userId, !on)}
                                className={cn(
                                  "flex h-9 items-center gap-1 rounded-full border px-3 text-sm transition-colors",
                                  on
                                    ? "border-forest bg-forest text-paper"
                                    : "border-border bg-card text-ink hover:border-forest/50",
                                )}
                              >
                                {on && <Check className="size-3.5" aria-hidden />}
                                {m.userId === userId ? `${m.displayName}（自分）` : m.displayName}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() => setOpenId(null)}
                            className="ml-auto h-9 px-2 text-sm text-muted-foreground"
                          >
                            閉じる
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {canEdit && (
        <>
          <AddItemForm key={kind} kind={kind} members={members} userId={userId} onAdd={add} />
          {templates.length > 0 && (
            <div>
              <p className="mb-2 text-xs text-muted-foreground">
                {shopping
                  ? "よく買うもの（タップで追加）"
                  : "あると便利なもの（タップで追加。担当はあとで決められます）"}
              </p>
              <ul className="flex flex-wrap gap-1.5">
                {templates.map((t) => (
                  <li
                    key={t.id}
                    className="flex h-9 items-center rounded-full border border-border bg-card text-sm text-ink hover:border-forest/50"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        add({ category: t.category, name: t.name, quantity: "", assigneeId: null })
                      }
                      className="flex h-full items-center gap-1 pr-1 pl-3"
                    >
                      <Plus className="size-3.5 text-forest" aria-hidden />
                      {t.name}
                    </button>
                    <button
                      type="button"
                      aria-label={`${t.name}を候補から消す`}
                      disabled={t.id.startsWith("temp-")}
                      onClick={() => removeIdea(t)}
                      className="flex h-full w-8 items-center justify-center rounded-r-full text-muted-foreground hover:text-destructive disabled:opacity-40"
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                リストから削除したものもここに入ります。× で候補から消せます。
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function AddItemForm({
  kind,
  members,
  userId,
  onAdd,
}: {
  kind: ItemKind;
  members: Member[];
  userId: string;
  onAdd: (input: {
    category: string;
    name: string;
    quantity: string;
    assigneeId: string | null;
  }) => void;
}) {
  const categories = ITEM_CATEGORIES[kind];
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [category, setCategory] = useState(categories[0]);
  const [assignee, setAssignee] = useState("");
  const personal = isPersonal({ category });
  const shopping = kind === "shopping";

  const submit = () => {
    if (!name.trim()) return;
    onAdd({
      category,
      name,
      quantity,
      assigneeId: personal || shopping ? null : assignee || null,
    });
    setName("");
    setQuantity("");
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3"
    >
      <p className="text-sm font-medium text-ink">{ITEM_KIND_LABEL[kind]}を追加する</p>
      <div className="flex gap-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={kind === "gear" ? "例：ランタン" : "例：カレー、焼きそば"}
          maxLength={40}
          aria-label="名前"
          className="h-11 flex-1 bg-paper text-base"
        />
        <Input
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          placeholder="数（任意）"
          maxLength={20}
          aria-label="数量（任意）"
          className="h-11 w-24 bg-paper text-base"
        />
      </div>
      <div className="flex gap-2">
        <select
          aria-label="カテゴリ"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className={cn(selectClass, "h-11 flex-1 bg-paper")}
        >
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        {!shopping && (
          <select
            aria-label="担当"
            value={personal ? "" : assignee}
            disabled={personal}
            onChange={(e) => setAssignee(e.target.value)}
            className={cn(selectClass, "h-11 flex-1 bg-paper disabled:opacity-60")}
          >
            <option value="">{personal ? "各自で用意" : "担当なし"}</option>
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.userId === userId ? `${m.displayName}（自分）` : m.displayName}
              </option>
            ))}
          </select>
        )}
      </div>
      <Button type="submit" className="h-11" disabled={!name.trim()}>
        <Plus aria-hidden />
        追加
      </Button>
    </form>
  );
}
