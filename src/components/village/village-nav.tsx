"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Backpack, CalendarDays, Images, LayoutGrid, MapPin, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type Tab = { label: string; icon: LucideIcon; path: string; ready: boolean };

const TABS: Tab[] = [
  { label: "概要", icon: LayoutGrid, path: "", ready: true },
  { label: "日程", icon: CalendarDays, path: "/schedule", ready: true },
  { label: "準備", icon: Backpack, path: "/gear", ready: false },
  { label: "キャンプ場", icon: MapPin, path: "/site", ready: false },
  { label: "思い出", icon: Images, path: "/memories", ready: false },
];

/** 村の中を移動する、画面下部に固定のタブ */
export function VillageNav({ villageId }: { villageId: string }) {
  const pathname = usePathname();
  const base = `/villages/${villageId}`;

  return (
    <nav
      aria-label="村のメニュー"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {TABS.map(({ label, icon: Icon, path, ready }) => {
          const href = base + path;
          const active = path === "" ? pathname === base : pathname.startsWith(href);
          const content = (
            <>
              <Icon className="size-5" aria-hidden />
              <span className="text-[11px] leading-none">{label}</span>
              {!ready && <span className="sr-only">（近日公開）</span>}
            </>
          );
          return (
            <li key={label}>
              {ready ? (
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-16 flex-col items-center justify-center gap-1.5 transition-colors",
                    active ? "text-forest" : "text-muted-foreground hover:text-ink",
                  )}
                >
                  {content}
                  <span
                    aria-hidden
                    className={cn(
                      "h-0.5 w-6 rounded-full",
                      active ? "bg-forest" : "bg-transparent",
                    )}
                  />
                </Link>
              ) : (
                <span
                  aria-disabled
                  title="近日公開"
                  className="flex h-16 flex-col items-center justify-center gap-1.5 text-muted-foreground/40"
                >
                  {content}
                  <span aria-hidden className="h-0.5 w-6" />
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
