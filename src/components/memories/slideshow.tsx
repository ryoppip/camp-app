"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { Pause, Play, RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MemoryNote, QuestPhoto } from "@/lib/memories";

type Slide =
  | { kind: "title" }
  | { kind: "photo"; photo: QuestPhoto; n: number }
  | { kind: "note"; note: MemoryNote }
  | { kind: "end" };

/** 1 枚あたりの表示時間（秒） */
const DURATION: Record<Slide["kind"], number> = { title: 4, photo: 4.5, note: 5, end: 6 };

/** ひとことは写真 3 枚ごとに 1 つはさむ */
const NOTE_EVERY = 3;

/** 進み具合を 1 枚ずつの区切りで見せるのは、この枚数まで */
const MAX_SEGMENTS = 40;

function buildSlides(photos: QuestPhoto[], notes: MemoryNote[]): Slide[] {
  const slides: Slide[] = [{ kind: "title" }];
  const queue = [...notes];
  photos.forEach((photo, i) => {
    slides.push({ kind: "photo", photo, n: i });
    if ((i + 1) % NOTE_EVERY === 0 && queue.length > 0) {
      slides.push({ kind: "note", note: queue.shift() as MemoryNote });
    }
  });
  // 残ったひとことは最後にまとめて（多すぎると長くなるので 3 つまで）
  for (const note of queue.slice(0, 3)) slides.push({ kind: "note", note });
  slides.push({ kind: "end" });
  return slides;
}

/** 思い出のスライドショーを開くボタン */
export function SlideshowButton(props: Omit<SlideshowProps, "onClose">) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-paper text-sm font-bold text-forest shadow-[0_6px_16px_-8px_rgba(0,0,0,0.5)] transition-transform active:scale-[0.98]"
      >
        <Play className="size-4 fill-current" aria-hidden />
        スライドショーで見る
      </button>
      {open && <Slideshow {...props} onClose={close} />}
    </>
  );
}

type SlideshowProps = {
  title: string;
  dates: string;
  members: string[];
  photos: QuestPhoto[];
  notes: MemoryNote[];
  nameOf: Record<string, string>;
  onClose: () => void;
};

/**
 * 写真とひとことを自動で流すスライドショー。
 * タイトル → 写真（ゆっくり寄ったり流れたりする）とひとこと → 終わりのカード。
 * 左をタップで前へ、右で次へ、まん中で一時停止
 */
function Slideshow({ title, dates, members, photos, notes, nameOf, onClose }: SlideshowProps) {
  const slides = useMemo(() => buildSlides(photos, notes), [photos, notes]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  // もう一度見るときに、アニメーションを最初からやり直す
  const [round, setRound] = useState(0);
  const last = slides.length - 1;

  const go = useCallback((to: number) => setIndex(Math.max(0, Math.min(last, to))), [last]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") go(index - 1);
      if (e.key === "ArrowRight") go(index + 1);
      if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [index, go, onClose]);

  const restart = () => {
    setIndex(0);
    setPaused(false);
    setRound((r) => r + 1);
  };

  const current = slides[index];
  const duration = DURATION[current.kind];
  const segments = slides.length <= MAX_SEGMENTS;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title}のスライドショー`}
      className={cn(
        "qg-fade fixed inset-0 z-50 overflow-hidden bg-[#0f1512] text-paper select-none",
        paused && "[&_*]:[animation-play-state:paused]",
      )}
    >
      {/* スライド（前・今・次の 3 枚だけ描く。次は先に読み込んでおく） */}
      {slides.map((slide, i) =>
        Math.abs(i - index) <= 1 ? (
          <div
            key={`${round}-${i}`}
            aria-hidden={i !== index}
            className={cn(
              "absolute inset-0 transition-opacity duration-1000 ease-out",
              i === index ? "opacity-100" : "opacity-0",
            )}
            style={{ "--ss-d": `${DURATION[slide.kind] + 1}s` } as CSSProperties}
          >
            <SlideView
              slide={slide}
              active={i <= index}
              title={title}
              dates={dates}
              members={members}
              photoCount={photos.length}
              nameOf={nameOf}
            />
          </div>
        ) : null,
      )}

      {/* タップで操作：左 = 前へ、まん中 = 一時停止、右 = 次へ */}
      {current.kind !== "end" && (
        <div className="absolute inset-0 grid grid-cols-[1fr_1.2fr_1fr]">
          <button type="button" aria-label="前へ" onClick={() => go(index - 1)} />
          <button
            type="button"
            aria-label={paused ? "再生" : "一時停止"}
            onClick={() => setPaused((p) => !p)}
          />
          <button type="button" aria-label="次へ" onClick={() => go(index + 1)} />
        </div>
      )}

      {/* 上：進み具合と閉じる */}
      <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/50 to-transparent px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-8">
        {segments ? (
          <div className="flex gap-1">
            {slides.map((_, i) => (
              <span key={i} className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/25">
                {i < index && <span className="block h-full w-full bg-white" />}
                {i === index && (
                  <span
                    key={`${round}-${index}`}
                    className="ss-progress block h-full w-full origin-left bg-white"
                    style={{ "--ss-d": `${duration}s` } as CSSProperties}
                    onAnimationEnd={() => index < last && go(index + 1)}
                  />
                )}
              </span>
            ))}
          </div>
        ) : (
          <div className="h-0.5 overflow-hidden rounded-full bg-white/25">
            <span
              key={`${round}-${index}`}
              className="ss-progress block h-full w-full origin-left bg-white"
              style={{ "--ss-d": `${duration}s` } as CSSProperties}
              onAnimationEnd={() => index < last && go(index + 1)}
            />
          </div>
        )}
        <div className="pointer-events-auto mt-2 flex items-center justify-between">
          <span className="text-xs text-white/70">
            {index + 1} / {slides.length}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? "再生" : "一時停止"}
              className="flex size-10 items-center justify-center rounded-full text-white/90 hover:bg-white/10"
            >
              {paused ? <Play className="size-5 fill-current" /> : <Pause className="size-5" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="閉じる"
              className="flex size-10 items-center justify-center rounded-full text-white/90 hover:bg-white/10"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>
      </div>

      {paused && current.kind !== "end" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="qg-fade flex size-16 items-center justify-center rounded-full bg-black/45">
            <Play className="size-7 fill-current" aria-hidden />
          </span>
        </div>
      )}

      {current.kind === "end" && (
        <div className="absolute inset-x-0 bottom-0 flex justify-center gap-2 px-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={restart}
            className="flex h-11 items-center gap-2 rounded-full bg-paper px-5 text-sm font-bold text-forest"
          >
            <RotateCcw className="size-4" aria-hidden />
            もう一度見る
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-full border border-white/40 px-5 text-sm text-white"
          >
            閉じる
          </button>
        </div>
      )}
    </div>
  );
}

function SlideView({
  slide,
  active,
  title,
  dates,
  members,
  photoCount,
  nameOf,
}: {
  slide: Slide;
  /** 表示中か、表示し終わった（フェードアウト中）。次のスライドはまだ動かさない */
  active: boolean;
  title: string;
  dates: string;
  members: string[];
  photoCount: number;
  nameOf: Record<string, string>;
}) {
  if (slide.kind === "title") {
    return (
      <div className="flex h-full flex-col items-center justify-center bg-[radial-gradient(ellipse_at_50%_120%,#c8743a55,transparent_60%),linear-gradient(#16231c,#2f4a3a)] px-8 text-center">
        {active && (
          <>
            <p className="ss-text-in text-xs tracking-[0.4em] text-paper/70">冒険の記録</p>
            <h2
              className="ss-text-in mt-4 font-heading text-4xl leading-tight font-bold"
              style={{ animationDelay: "0.3s" }}
            >
              {title}
            </h2>
            <p className="ss-text-in mt-4 text-sm text-paper/80" style={{ animationDelay: "0.7s" }}>
              {dates}
            </p>
            <p
              className="ss-text-in mt-8 max-w-xs text-xs leading-relaxed text-paper/60"
              style={{ animationDelay: "1.1s" }}
            >
              {members.join("・")}
            </p>
          </>
        )}
      </div>
    );
  }

  if (slide.kind === "photo") {
    const { photo, n } = slide;
    const by = photo.uploadedBy ? nameOf[photo.uploadedBy] : undefined;
    return (
      <div className="relative h-full w-full overflow-hidden">
        {/* 背景：同じ写真をぼかして敷く（縦長・横長でも余白が黒くならない） */}
        {/* eslint-disable-next-line @next/next/no-img-element -- 署名付き URL の写真をそのまま出す */}
        <img
          src={photo.thumbUrl}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full scale-125 object-cover opacity-50 blur-2xl"
        />
        {/* eslint-disable-next-line @next/next/no-img-element -- 署名付き URL の写真をそのまま出す */}
        <img
          src={photo.url}
          alt={photo.caption ?? `写真 ${n + 1}`}
          className={cn(
            "absolute inset-0 h-full w-full object-contain",
            active && `ss-kb-${n % 4}`,
          )}
        />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-5 pt-16 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {photo.caption && (
            <p className="ss-text-in text-base leading-relaxed font-medium">{photo.caption}</p>
          )}
          <p className="mt-1 text-[11px] text-white/60">
            {n + 1} / {photoCount}
            {by ? `・${by}` : ""}
          </p>
        </div>
      </div>
    );
  }

  if (slide.kind === "note") {
    const { note } = slide;
    return (
      <div className="flex h-full items-center justify-center bg-[linear-gradient(#efe6d2,#e2d6bf)] px-8 text-ink">
        {active && (
          <figure className="ss-text-in max-w-sm text-center">
            <span aria-hidden className="font-heading text-6xl leading-none text-ember/60">
              “
            </span>
            <blockquote className="mt-2 line-clamp-[9] font-heading text-xl leading-relaxed font-bold whitespace-pre-wrap">
              {note.body}
            </blockquote>
            <figcaption className="mt-5 text-sm text-muted-foreground">
              — {note.displayName}
            </figcaption>
          </figure>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col items-center justify-center bg-[radial-gradient(ellipse_at_50%_100%,#c8743a66,transparent_55%),linear-gradient(#0f1512,#1d2c24)] px-8 pb-24 text-center">
      {active && (
        <>
          <p className="ss-text-in font-heading text-4xl font-bold">また行こう！</p>
          <p className="ss-text-in mt-4 text-sm text-paper/75" style={{ animationDelay: "0.5s" }}>
            {title}
          </p>
          <p
            className="ss-text-in mt-1 max-w-xs text-xs leading-relaxed text-paper/55"
            style={{ animationDelay: "0.8s" }}
          >
            {members.join("・")}
          </p>
        </>
      )}
    </div>
  );
}
