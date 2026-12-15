"use client";

import { useEffect, type CSSProperties } from "react";

/** 火の粉の飛び方（毎回同じ並びにして、表示のたびに乱数を使わない） */
const SPARKS = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * Math.PI * 2;
  const dist = 90 + ((i * 37) % 60);
  return {
    dx: Math.round(Math.cos(angle) * dist),
    dy: Math.round(Math.sin(angle) * dist * 0.8 - 60),
    delay: (i % 6) * 0.05,
    duration: 0.9 + ((i * 13) % 5) / 10,
    size: 4 + (i % 3) * 2,
    color: ["#c8743a", "#f2b35c", "#ffd88a"][i % 3],
  };
});

/**
 * 回答を送ったときの演出。ハンコが押され、火の粉が舞う。
 * タップするか、しばらくすると閉じる
 */
export function Celebration({
  title,
  message,
  onClose,
}: {
  title: string;
  message: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(onClose, 2600);
    return () => window.clearTimeout(timer);
  }, [onClose]);

  return (
    <div
      role="status"
      aria-live="polite"
      onClick={onClose}
      className="qg-fade fixed inset-0 z-50 flex items-center justify-center bg-ink/45 px-6 backdrop-blur-[2px]"
    >
      <div className="qg-rise relative w-full max-w-xs rounded-2xl border border-[#e2d6bf] bg-[#fffaf0] px-6 pt-8 pb-6 text-center shadow-2xl">
        <div aria-hidden className="pointer-events-none absolute top-16 left-1/2">
          {SPARKS.map((s, i) => (
            <span
              key={i}
              className="qg-spark absolute rounded-full"
              style={
                {
                  width: s.size,
                  height: s.size,
                  background: s.color,
                  boxShadow: `0 0 6px ${s.color}`,
                  animationDelay: `${0.3 + s.delay}s`,
                  "--qg-dx": `${s.dx}px`,
                  "--qg-dy": `${s.dy}px`,
                  "--qg-t": `${s.duration}s`,
                } as CSSProperties
              }
            />
          ))}
        </div>
        <p className="text-[10px] font-bold tracking-[0.3em] text-ember">QUEST</p>
        <div
          className="qg-stamp mx-auto mt-3 inline-block rounded-lg border-[3px] border-ember px-4 py-1.5 font-heading text-2xl font-bold text-ember"
          style={{ animationDelay: "0.15s" }}
        >
          {title}
        </div>
        <p className="mt-5 text-sm leading-relaxed text-ink">{message}</p>
        <p className="mt-4 text-xs text-muted-foreground">タップで閉じる</p>
      </div>
    </div>
  );
}
