"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { ChevronLeft, ChevronRight, Download, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { QuestPhoto } from "@/lib/memories";
import { deletePhoto } from "@/app/(app)/quests/memory-actions";

/** 写真の一覧（3 列）。タップで大きく表示する */
export function PhotoGallery({
  questId,
  photos,
  nameOf,
  userId,
  isLeader,
}: {
  questId: string;
  photos: QuestPhoto[];
  nameOf: Record<string, string>;
  userId: string;
  isLeader: boolean;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const current = open !== null ? photos[open] : null;

  const move = useCallback(
    (step: number) => setOpen((i) => (i === null ? i : (i + step + photos.length) % photos.length)),
    [photos.length],
  );

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowLeft") move(-1);
      if (e.key === "ArrowRight") move(1);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, move]);

  if (photos.length === 0) return null;

  return (
    <>
      <ul className="grid grid-cols-3 gap-1">
        {photos.map((p, i) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => setOpen(i)}
              aria-label={`写真 ${i + 1} を大きく見る`}
              className="block aspect-square w-full overflow-hidden rounded-md bg-muted"
            >
              {/* 署名付き URL なので next/image の最適化は使わない */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.thumbUrl}
                alt=""
                loading="lazy"
                className="size-full object-cover transition-transform hover:scale-105"
              />
            </button>
          </li>
        ))}
      </ul>

      {current && open !== null && (
        <div
          role="dialog"
          aria-modal
          aria-label="写真"
          className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white"
        >
          <div className="flex items-center justify-between gap-2 px-2 pt-[env(safe-area-inset-top)]">
            <span className="px-2 text-sm text-white/70">
              {open + 1} / {photos.length}
            </span>
            <div className="flex items-center">
              <a
                href={current.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="元の大きさで開く"
                className="flex size-11 items-center justify-center text-white/80 hover:text-white"
              >
                <Download className="size-5" aria-hidden />
              </a>
              {(current.uploadedBy === userId || isLeader) && (
                <button
                  type="button"
                  aria-label="この写真を削除"
                  disabled={pending}
                  onClick={() => {
                    if (!window.confirm("この写真を削除します。よろしいですか？")) return;
                    const id = current.id;
                    startTransition(async () => {
                      const r = await deletePhoto(questId, id);
                      if (!r.ok) {
                        toast.error(r.error);
                        return;
                      }
                      toast.success("写真を削除しました");
                      setOpen(null);
                    });
                  }}
                  className="flex size-11 items-center justify-center text-white/80 hover:text-white"
                >
                  <Trash2 className="size-5" aria-hidden />
                </button>
              )}
              <button
                type="button"
                aria-label="閉じる"
                onClick={() => setOpen(null)}
                className="flex size-11 items-center justify-center text-white/80 hover:text-white"
              >
                <X className="size-6" aria-hidden />
              </button>
            </div>
          </div>

          <div
            className="relative flex min-h-0 flex-1 items-center justify-center"
            onTouchStart={(e) => {
              (e.currentTarget as HTMLDivElement).dataset.x = String(e.touches[0].clientX);
            }}
            onTouchEnd={(e) => {
              const start = Number((e.currentTarget as HTMLDivElement).dataset.x);
              const dx = e.changedTouches[0].clientX - start;
              if (Math.abs(dx) > 50) move(dx < 0 ? 1 : -1);
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={current.id}
              src={current.url}
              alt={current.caption ?? ""}
              className="max-h-full max-w-full object-contain"
            />
            {photos.length > 1 && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="前の写真"
                  onClick={() => move(-1)}
                  className="absolute left-1 text-white hover:bg-white/10 hover:text-white"
                >
                  <ChevronLeft className="size-6" aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="次の写真"
                  onClick={() => move(1)}
                  className="absolute right-1 text-white hover:bg-white/10 hover:text-white"
                >
                  <ChevronRight className="size-6" aria-hidden />
                </Button>
              </>
            )}
          </div>

          <p className="px-4 pt-2 pb-[calc(env(safe-area-inset-bottom)+1rem)] text-center text-xs text-white/60">
            {current.uploadedBy ? `${nameOf[current.uploadedBy] ?? "メンバー"} さんの写真` : ""}
            {current.caption && (
              <span className="mt-1 block text-sm text-white">{current.caption}</span>
            )}
          </p>
        </div>
      )}
    </>
  );
}
