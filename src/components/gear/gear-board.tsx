"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  groupByCategory,
  isPersonal,
  ITEM_CATEGORIES,
  ITEM_KIND_LABEL,
  ITEM_TEMPLATES,
  type ItemKind,
  type QuestItem,
} from "@/lib/gear";
import { addItem, deleteItem, setItemAssignee, setItemDone } from "@/app/(app)/quests/item-actions";

type Member = { userId: string; displayName: string };

type Change =
  | { type: "add"; item: QuestItem }
  | { type: "assign"; id: string; assigneeId: string | null }
  | { type: "done"; id: string; done: boolean }
  | { type: "delete"; id: string };

function apply(items: QuestItem[], c: Change): QuestItem[] {
  switch (c.type) {
    case "add":
      return [...items, c.item];
    case "assign":
      return items.map((i) =>
        i.id === c.id
          ? { ...i, assigneeId: c.assigneeId, isDone: c.assigneeId ? false : i.isDone }
          : i,
      );
    case "done":
      return items.map((i) => (i.id === c.id ? { ...i, isDone: c.done } : i));
    case "delete":
      return items.filter((i) => i.id !== c.id);
  }
}

const selectClass =
  "h-9 rounded-lg border border-border bg-card px-2 text-sm text-ink focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

/** 持ち物・買い出しのリスト。受注した人は追加・担当決め・チェックができる */
export function GearBoard({
  questId,
  items: serverItems,
  members,
  userId,
  canEdit,
  isLeader,
}: {
  questId: string;
  items: QuestItem[];
  members: Member[];
  userId: string;
  /** 受注している人だけ編集できる */
  canEdit: boolean;
  isLeader: boolean;
}) {
  const [items, change] = useOptimistic(serverItems, apply);
  const [, startTransition] = useTransition();
  const [kind, setKind] = useState<ItemKind>("gear");
  const [mineOnly, setMineOnly] = useState(false);

  const nameOf = (id: string) => members.find((m) => m.userId === id)?.displayName ?? "（不参加）";

  const run = (optimistic: Change, action: () => Promise<{ ok: boolean; error?: string }>) => {
    startTransition(async () => {
      change(optimistic);
      const r = await action();
      if (!r.ok) toast.error(r.error ?? "うまくいきませんでした");
    });
  };

  const ofKind = items.filter((i) => i.kind === kind);
  const shown = mineOnly ? ofKind.filter((i) => i.assigneeId === userId) : ofKind;
  const mine = items.filter((i) => i.assigneeId === userId);
  // 個人の持ち物（各自）は担当を決めないので、担当・準備済みの数には入れない
  const shared = ofKind.filter((i) => !isPersonal(i));
  const unassigned = shared.filter((i) => !i.assigneeId).length;
  const doneCount = shared.filter((i) => i.isDone).length;
  const names = new Set(ofKind.map((i) => i.name));
  const templates = ITEM_TEMPLATES.filter((t) => t.kind === kind && !names.has(t.name));

  const add = (input: {
    category: string;
    name: string;
    quantity: string;
    assigneeId: string | null;
  }) => {
    const temp: QuestItem = {
      id: `temp-${Date.now()}-${Math.random()}`,
      kind,
      category: input.category,
      name: input.name.trim(),
      quantity: input.quantity.trim() || null,
      assigneeId: isPersonal(input) ? null : input.assigneeId,
      isDone: false,
      isPreset: false,
      createdBy: userId,
    };
    run({ type: "add", item: temp }, () =>
      addItem(questId, { ...input, assigneeId: temp.assigneeId, kind }),
    );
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
              onClick={() => setKind(k)}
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

      {/* 状況 */}
      {shared.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <span className={unassigned > 0 ? "text-ember" : "text-forest"}>
            {unassigned > 0 ? `担当が決まっていない：${unassigned}件` : "すべて担当が決まりました"}
          </span>
          <span className="text-muted-foreground">
            {kind === "gear" ? "準備済み" : "購入済み"} {doneCount} / {shared.length}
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
      )}

      {/* リスト */}
      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          {mineOnly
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
                  const canDelete =
                    canEdit && (item.isPreset || item.createdBy === userId || isLeader);
                  return (
                    <li
                      key={item.id}
                      className={cn(
                        "flex items-center gap-2 py-2 pr-1.5 pl-3",
                        temp && "opacity-60",
                      )}
                    >
                      {personal ? (
                        <span
                          aria-hidden
                          className="flex size-7 shrink-0 items-center justify-center"
                        >
                          <span className="size-1.5 rounded-full bg-muted-foreground/50" />
                        </span>
                      ) : (
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={item.isDone}
                          aria-label={`${item.name}を${kind === "gear" ? "準備済み" : "購入済み"}にする`}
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
                      )}
                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            "truncate text-sm text-ink",
                            item.isDone && "text-muted-foreground line-through",
                          )}
                        >
                          {item.name}
                          {item.quantity && (
                            <span className="ml-1.5 text-xs text-muted-foreground">
                              {item.quantity}
                            </span>
                          )}
                        </p>
                      </div>
                      {personal ? (
                        <span className="shrink-0 px-2 text-xs text-muted-foreground">各自</span>
                      ) : canEdit && !temp ? (
                        <select
                          aria-label={`${item.name}の担当`}
                          value={item.assigneeId ?? ""}
                          onChange={(e) => {
                            const v = e.target.value || null;
                            run({ type: "assign", id: item.id, assigneeId: v }, () =>
                              setItemAssignee(questId, item.id, v),
                            );
                          }}
                          className={cn(
                            selectClass,
                            "max-w-[7.5rem]",
                            !item.assigneeId && "border-ember/40 text-ember",
                          )}
                        >
                          <option value="">担当なし</option>
                          {members.map((m) => (
                            <option key={m.userId} value={m.userId}>
                              {m.userId === userId ? "自分" : m.displayName}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span
                          className={cn(
                            "max-w-[7.5rem] truncate text-xs",
                            item.assigneeId ? "text-ink" : "text-ember",
                          )}
                        >
                          {item.assigneeId ? nameOf(item.assigneeId) : "担当なし"}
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
                            if (!window.confirm(`「${item.name}」を削除します。よろしいですか？`)) {
                              return;
                            }
                            run({ type: "delete", id: item.id }, () =>
                              deleteItem(questId, item.id),
                            );
                          }}
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      ) : (
                        canEdit && <span className="w-9 shrink-0" aria-hidden />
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
                あると便利なもの（タップで追加。担当はあとで決められます）
              </p>
              <div className="flex flex-wrap gap-1.5">
                {templates.map((t) => (
                  <button
                    key={t.name}
                    type="button"
                    onClick={() =>
                      add({ category: t.category, name: t.name, quantity: "", assigneeId: null })
                    }
                    className="flex h-9 items-center gap-1 rounded-full border border-border bg-card px-3 text-sm text-ink hover:border-forest/50"
                  >
                    <Plus className="size-3.5 text-forest" aria-hidden />
                    {t.name}
                  </button>
                ))}
              </div>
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

  const submit = () => {
    if (!name.trim()) return;
    onAdd({ category, name, quantity, assigneeId: personal ? null : assignee || null });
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
          placeholder={kind === "gear" ? "例：ランタン" : "例：焼きそば"}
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
      </div>
      <Button type="submit" className="h-11" disabled={!name.trim()}>
        <Plus aria-hidden />
        追加
      </Button>
    </form>
  );
}
