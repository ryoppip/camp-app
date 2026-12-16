"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import {
  Check,
  ChefHat,
  ChevronDown,
  ClipboardPaste,
  ExternalLink,
  Loader2,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RECIPE_SITES } from "@/lib/recipe-link";
import { cn } from "@/lib/utils";
import type { QuestRecipe } from "@/lib/gear";
import { addRecipeFromUrl, deleteRecipe, setIngredientDone } from "@/app/(app)/quests/item-actions";

type Change =
  | { type: "done"; recipeId: string; id: string; done: boolean }
  | { type: "delete"; recipeId: string };

function apply(recipes: QuestRecipe[], c: Change): QuestRecipe[] {
  if (c.type === "delete") return recipes.filter((r) => r.id !== c.recipeId);
  return recipes.map((r) =>
    r.id !== c.recipeId
      ? r
      : {
          ...r,
          ingredients: r.ingredients.map((i) => (i.id === c.id ? { ...i, isDone: c.done } : i)),
        },
  );
}

/** 取り込んだレシピのカード。材料ごとに「買った」をチェックできる */
export function RecipeCards({
  questId,
  recipes: serverRecipes,
  userId,
  canEdit,
  isLeader,
}: {
  questId: string;
  recipes: QuestRecipe[];
  userId: string;
  canEdit: boolean;
  isLeader: boolean;
}) {
  const [recipes, change] = useOptimistic(serverRecipes, apply);
  const [, startTransition] = useTransition();
  const [closed, setClosed] = useState<Set<string>>(new Set());

  const run = (optimistic: Change, action: () => Promise<{ ok: boolean; error?: string }>) => {
    startTransition(async () => {
      change(optimistic);
      const r = await action();
      if (!r.ok) toast.error(r.error ?? "うまくいきませんでした");
    });
  };

  if (recipes.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      {recipes.map((recipe) => {
        const done = recipe.ingredients.filter((i) => i.isDone).length;
        const total = recipe.ingredients.length;
        const complete = total > 0 && done === total;
        const open = !closed.has(recipe.id);
        const canDelete = canEdit && (recipe.createdBy === userId || isLeader);
        return (
          <article
            key={recipe.id}
            className="qg-rise overflow-hidden rounded-2xl border border-border bg-card"
          >
            <div className="flex items-start gap-3 p-3">
              {recipe.imageUrl ? (
                // 外部サイトの画像なので next/image の最適化は使わない
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={recipe.imageUrl}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="size-16 shrink-0 rounded-xl bg-muted object-cover"
                />
              ) : (
                <span className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-sand/60">
                  <ChefHat className="size-6 text-forest" aria-hidden />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-sm leading-snug font-medium break-normal text-ink">
                  {recipe.title}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  {recipe.servings && <span>{recipe.servings}</span>}
                  <span className={complete ? "font-medium text-forest" : undefined}>
                    {complete ? "材料がそろいました" : `買った ${done} / ${total}`}
                  </span>
                </p>
                <a
                  href={recipe.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-1 text-xs text-forest underline underline-offset-4"
                >
                  作り方を見る
                  <ExternalLink className="size-3" aria-hidden />
                </a>
              </div>
              {canDelete && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`${recipe.title}を削除`}
                  className="-mt-1 -mr-1 text-muted-foreground"
                  onClick={() => {
                    if (
                      !window.confirm(`「${recipe.title}」のレシピを削除します。よろしいですか？`)
                    ) {
                      return;
                    }
                    run({ type: "delete", recipeId: recipe.id }, () =>
                      deleteRecipe(questId, recipe.id),
                    );
                  }}
                >
                  <Trash2 aria-hidden />
                </Button>
              )}
            </div>

            {/* 進み具合 */}
            <div className="mx-3 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-forest transition-[width] duration-500"
                style={{ width: `${total ? (done / total) * 100 : 0}%` }}
              />
            </div>

            <button
              type="button"
              aria-expanded={open}
              onClick={() => {
                const next = new Set(closed);
                if (open) next.add(recipe.id);
                else next.delete(recipe.id);
                setClosed(next);
              }}
              className="flex h-10 w-full items-center gap-1 px-3 text-xs text-muted-foreground"
            >
              材料 {total}品
              <ChevronDown
                className={cn("size-3.5 transition-transform", open && "rotate-180")}
                aria-hidden
              />
            </button>

            {open && (
              <ul className="divide-y divide-border border-t border-border">
                {recipe.ingredients.map((ing) => (
                  <li key={ing.id}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={ing.isDone}
                      disabled={!canEdit}
                      onClick={() =>
                        run(
                          { type: "done", recipeId: recipe.id, id: ing.id, done: !ing.isDone },
                          () => setIngredientDone(questId, ing.id, !ing.isDone),
                        )
                      }
                      className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left disabled:cursor-default"
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "flex size-6 shrink-0 items-center justify-center rounded-md border-2 transition-colors",
                          ing.isDone
                            ? "border-forest bg-forest text-paper"
                            : "border-muted-foreground/40 bg-paper",
                        )}
                      >
                        {ing.isDone && <Check className="size-3.5" />}
                      </span>
                      <span
                        className={cn(
                          "min-w-0 flex-1 text-sm break-normal",
                          ing.isDone ? "text-muted-foreground line-through" : "text-ink",
                        )}
                      >
                        {ing.name}
                      </span>
                      {ing.amount && (
                        <span
                          className={cn(
                            "max-w-[45%] shrink-0 text-right text-xs break-normal",
                            ing.isDone ? "text-muted-foreground/70" : "text-muted-foreground",
                          )}
                        >
                          {ing.amount}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </article>
        );
      })}
    </div>
  );
}

/**
 * レシピを探して取り込む。
 * 料理名でレシピサイトを開き、レシピの URL をコピーして戻ると「取り込む」ボタンが出る
 */
export function RecipeImporter({
  questId,
  word,
  onWordChange,
  hasRecipes,
}: {
  questId: string;
  word: string;
  onWordChange: (word: string) => void;
  hasRecipes: boolean;
}) {
  const [url, setUrl] = useState("");
  const [away, setAway] = useState(false);
  const [returned, setReturned] = useState(false);
  const [pending, startTransition] = useTransition();
  const urlRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!away) return;
    const onBack = () => {
      if (document.visibilityState === "visible") setReturned(true);
    };
    document.addEventListener("visibilitychange", onBack);
    window.addEventListener("focus", onBack);
    return () => {
      document.removeEventListener("visibilitychange", onBack);
      window.removeEventListener("focus", onBack);
    };
  }, [away]);

  const importFrom = (text: string) => {
    startTransition(async () => {
      const r = await addRecipeFromUrl(questId, text);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success("レシピを取り込みました。材料を買ったらチェックしましょう");
      setUrl("");
      setAway(false);
      setReturned(false);
    });
  };

  /** コピーしてきたレシピの URL をそのまま取り込む。読めなければ URL の欄に入れてもらう */
  const paste = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!/https?:\/\//.test(text)) {
        toast.error(
          "コピーした中に URL がありませんでした。レシピのページの URL をコピーしてください",
        );
        return;
      }
      importFrom(text);
    } catch {
      toast("URL の欄を長押しして「ペースト」を選んでください");
      urlRef.current?.focus();
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
      <div>
        <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
          <ChefHat className="size-4 text-forest" aria-hidden />
          {hasRecipes ? "ほかのレシピも取り込む" : "レシピから材料を取り込む"}
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
          作りたい料理のレシピを取り込むと、材料が一覧になって、買ったものにチェックできます。
        </p>
      </div>

      {pending ? (
        <p className="flex items-center justify-center gap-2 rounded-xl bg-forest-soft/60 py-6 text-sm text-forest">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          レシピを読み込んでいます…
        </p>
      ) : returned ? (
        // レシピサイトから戻ってきたとき
        <div className="qg-rise flex flex-col gap-2 rounded-xl border border-forest/30 bg-forest-soft/60 p-3">
          <p className="text-sm font-medium text-ink">おかえりなさい！</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            レシピのページの URL をコピーしてきたら、ボタンを押すと材料を取り込みます。
          </p>
          <Button type="button" className="h-11" onClick={paste}>
            <ClipboardPaste aria-hidden />
            コピーしたレシピを取り込む
          </Button>
          <button
            type="button"
            onClick={() => setReturned(false)}
            className="self-center text-xs text-forest underline underline-offset-4"
          >
            ほかのサイトで探す
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <Input
              value={word}
              onChange={(e) => onWordChange(e.target.value)}
              placeholder="料理名（例：カレー、ホットサンド）"
              maxLength={40}
              aria-label="料理名"
              className="h-11 bg-paper text-base"
            />
            <div className="flex flex-wrap gap-1.5">
              {RECIPE_SITES.map((site) => (
                <a
                  key={site.name}
                  href={site.url(word.trim() || "キャンプ")}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    setAway(true);
                    setReturned(false);
                  }}
                  className="flex h-10 items-center gap-1 rounded-full border border-border bg-paper px-3 text-sm text-ink hover:border-forest/50"
                >
                  {site.name}
                  <ExternalLink className="size-3 shrink-0 text-muted-foreground" aria-hidden />
                </a>
              ))}
            </div>
            <ol className="list-inside list-decimal text-xs leading-relaxed text-muted-foreground">
              <li>レシピサイトが別のタブで開きます</li>
              <li>作りたいレシピのページで URL をコピー（共有 →「コピー」）</li>
              <li>このタブに戻ると、取り込むボタンが出ます</li>
            </ol>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (url.trim()) importFrom(url);
            }}
            className="flex gap-2"
          >
            <Input
              ref={urlRef}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="レシピの URL を貼り付け"
              inputMode="url"
              maxLength={2000}
              aria-label="レシピの URL"
              className="h-11 flex-1 bg-paper text-base"
            />
            <Button type="submit" variant="outline" className="h-11" disabled={!url.trim()}>
              取り込む
            </Button>
          </form>
        </>
      )}
    </section>
  );
}
