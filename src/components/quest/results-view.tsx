"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** 集計の「候補ごと」と「一覧表」を切り替える */
export function ResultsView({ list, table }: { list: ReactNode; table: ReactNode }) {
  const [view, setView] = useState<"list" | "table">("list");

  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" aria-label="表示の切り替え" className="flex gap-1 self-start rounded-lg bg-muted p-1">
        {(
          [
            ["list", "候補ごと"],
            ["table", "一覧表"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={view === value}
            onClick={() => setView(value)}
            className={cn(
              "h-8 rounded-md px-3 text-xs font-medium transition-colors",
              view === value ? "bg-card text-ink shadow-xs" : "text-muted-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel">{view === "list" ? list : table}</div>
    </div>
  );
}
