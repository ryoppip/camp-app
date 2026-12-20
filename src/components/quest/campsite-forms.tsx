"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import {
  Camera,
  ChevronDown,
  ClipboardPaste,
  ExternalLink,
  MapPin,
  Plus,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { instagramTagUrl, isNapCampUrl, napSearchUrl } from "@/lib/campsite-link";
import { addCampsiteCandidate, deleteCampsiteCandidate } from "@/app/(app)/quests/actions";

const inputClass = "h-11 bg-card px-3 text-base placeholder:text-muted-foreground/55";

/** キャンプ場の候補の入力欄（名前と URL）。add に渡して追加する */
export function CampsiteInputs({
  onAdd,
  disabled,
  buttonLabel = "候補に追加",
}: {
  onAdd: (c: { name: string; url: string }) => boolean | Promise<boolean>;
  disabled?: boolean;
  buttonLabel?: string;
}) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  // なっぷを開いたか・なっぷから戻ってきたか（戻ったら URL の貼り付けを案内する）
  const [away, setAway] = useState(false);
  const [returned, setReturned] = useState(false);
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

  const add = async () => {
    if (!name.trim()) return;
    if (await onAdd({ name: name.trim(), url: url.trim() })) {
      setName("");
      setUrl("");
      setAway(false);
      setReturned(false);
    }
  };

  /** コピーしてきた URL を貼り付ける。読めなければ URL の欄に入れてもらう */
  const paste = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      const found = text.match(/https?:\/\/\S+/)?.[0];
      if (!found) {
        toast.error(
          "コピーした中に URL がありませんでした。なっぷのページの URL をコピーしてください",
        );
        return;
      }
      setUrl(found.slice(0, 500));
      setReturned(false);
      toast.success(
        isNapCampUrl(found) ? "なっぷのページを貼り付けました" : "URL を貼り付けました",
      );
    } catch {
      toast("URL の欄を長押しして「ペースト」を選んでください");
      urlRef.current?.focus();
    }
  };

  const trimmed = name.trim();
  const showBackHint = returned && !url.trim();
  const napUrl = isNapCampUrl(url);

  return (
    <div className="flex flex-col gap-4">
      {/* ① 名前 */}
      <Step no={1} title="キャンプ場の名前">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="例：ふもとっぱら"
          maxLength={60}
          aria-label="キャンプ場の名前"
          className={inputClass}
        />
      </Step>

      {/* ② なっぷで探す */}
      <Step no={2} title="なっぷで調べる" optional>
        {trimmed ? (
          <a
            href={napSearchUrl(name)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              setAway(true);
              setReturned(false);
            }}
            className="flex h-11 items-center justify-center gap-1.5 rounded-lg border border-forest/40 bg-forest-soft/50 px-3 text-sm font-medium text-forest hover:bg-forest-soft"
          >
            <Search className="size-4 shrink-0" aria-hidden />
            <span className="truncate">「{trimmed}」をなっぷで探す</span>
            <ExternalLink className="size-3.5 shrink-0" aria-hidden />
          </a>
        ) : (
          <p className="flex h-11 items-center justify-center gap-1.5 rounded-lg border border-dashed border-border px-3 text-sm text-muted-foreground">
            <Search className="size-4" aria-hidden />
            名前を入れると、なっぷで探せます
          </p>
        )}
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          なっぷが別のタブで開きます。キャンプ場のページの URL
          をコピーして、このタブに戻ってください。
          {trimmed && (
            <a
              href={instagramTagUrl(name)}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-1 inline-flex items-center gap-0.5 font-medium text-forest underline underline-offset-4"
            >
              <Camera className="size-3" aria-hidden />
              インスタで写真を見る
            </a>
          )}
        </p>
      </Step>

      {/* ③ URL を貼り付ける */}
      <Step no={3} title="ページの URL を貼り付ける" optional>
        {showBackHint && (
          <div className="qg-rise mb-2 rounded-lg border border-forest/30 bg-forest-soft/60 px-3 py-2.5">
            <p className="text-sm font-medium text-ink">おかえりなさい！</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              コピーした URL を「貼り付け」で入れてください。
            </p>
          </div>
        )}
        <div className="flex gap-2">
          <Input
            ref={urlRef}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://..."
            type="url"
            inputMode="url"
            maxLength={500}
            aria-label="キャンプ場のページの URL（任意）"
            className={inputClass}
          />
          <Button
            type="button"
            variant={showBackHint ? "default" : "outline"}
            className={cn("h-11 shrink-0", !showBackHint && "bg-card")}
            onClick={paste}
          >
            <ClipboardPaste aria-hidden />
            貼り付け
          </Button>
        </div>
        {napUrl && (
          <p className="mt-1.5 text-xs leading-relaxed text-forest">
            なっぷのページです。予約もそこからできます。
          </p>
        )}
      </Step>

      <Button type="button" className="h-11" disabled={disabled || !trimmed} onClick={add}>
        <Plus aria-hidden />
        {buttonLabel}
      </Button>
    </div>
  );
}

function Step({
  no,
  title,
  optional = false,
  children,
}: {
  no: number;
  title: string;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <p className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink">
        <span
          className="flex size-5 items-center justify-center rounded-full bg-forest text-[11px] font-bold text-paper"
          aria-hidden
        >
          {no}
        </span>
        {title}
        {optional && <span className="text-xs font-normal text-muted-foreground">（任意）</span>}
      </p>
      {children}
    </div>
  );
}

/** キャンプ場の候補を出す欄（押すと開くカード）。依頼書を作る画面と日程・キャンプ場の画面で使う */
export function CampsiteCard({
  title,
  description,
  count,
  children,
}: {
  title: string;
  description: string;
  /** 出した候補の数（閉じていても見えるように見出しに出す） */
  count?: number;
  children: ReactNode;
}) {
  return (
    <details className="group rounded-xl border border-border bg-card">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 [&::-webkit-details-marker]:hidden">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-forest-soft text-forest">
          <MapPin className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-sm font-medium text-ink">
            {title}
            {count ? (
              <span className="rounded-full bg-forest px-2 py-0.5 text-[11px] text-paper">
                {count}件
              </span>
            ) : null}
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
            {description}
          </span>
        </span>
        <ChevronDown
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="flex flex-col gap-4 border-t border-border px-4 pt-4 pb-4">{children}</div>
    </details>
  );
}

/** 出したキャンプ場の一覧。「取り消す」で候補から外す */
export function AddedCampsites({
  title,
  items,
  onRemove,
  disabled,
}: {
  title: string;
  items: { key: string; name: string; url: string | null }[];
  onRemove: (key: string) => void;
  disabled?: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-muted-foreground">{title}</p>
      <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-paper/60">
        {items.map((c) => (
          <li key={c.key} className="flex items-center gap-3 py-2 pr-2 pl-3">
            <MapPin className="size-4 shrink-0 text-forest" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{c.name}</p>
              {c.url && (
                <p className="truncate text-xs text-muted-foreground">
                  {isNapCampUrl(c.url) ? "なっぷのページ" : c.url}
                </p>
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              className="h-9 shrink-0 text-muted-foreground hover:text-destructive"
              aria-label={`${c.name}を候補から取り消す`}
              onClick={() => onRemove(c.key)}
            >
              <X aria-hidden />
              取り消す
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * 貼り出した後にキャンプ場の候補を追加する（依頼主・受注した人の提案）。
 * 追加した直後の通知から取り消せる。removable に出した候補（依頼主はすべて）を渡すと、一覧から取り消せる
 */
export function AddCampsiteForm({
  questId,
  removable = [],
  removableTitle = "あなたが出した候補",
}: {
  questId: string;
  removable?: { id: string; name: string; url: string | null }[];
  removableTitle?: string;
}) {
  const [pending, startTransition] = useTransition();

  const remove = (id: string, name: string, confirm = true) => {
    if (
      confirm &&
      !window.confirm(
        `「${name}」を候補から取り消します。この候補への投票も消えます。よろしいですか？`,
      )
    ) {
      return;
    }
    startTransition(async () => {
      const r = await deleteCampsiteCandidate(questId, id);
      if (r.ok) toast.success(`「${name}」を取り消しました`);
      else toast.error(r.error);
    });
  };

  return (
    <>
      <AddedCampsites
        title={removableTitle}
        items={removable.map((c) => ({ key: c.id, name: c.name, url: c.url }))}
        disabled={pending}
        onRemove={(id) => remove(id, removable.find((c) => c.id === id)?.name ?? "候補")}
      />
      <CampsiteInputs
        disabled={pending}
        onAdd={(c) =>
          new Promise((resolve) =>
            startTransition(async () => {
              const r = await addCampsiteCandidate(questId, c);
              if (r.ok) {
                toast.success(`「${c.name}」を候補に追加しました`, {
                  action: { label: "取り消す", onClick: () => remove(r.id, c.name, false) },
                });
              } else {
                toast.error(r.error);
              }
              resolve(r.ok);
            }),
          )
        }
      />
    </>
  );
}
