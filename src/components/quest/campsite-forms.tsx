"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { ClipboardPaste, Camera, ExternalLink, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { instagramTagUrl, isNapCampUrl, napSearchUrl } from "@/lib/campsite-link";
import { addCampsiteCandidate } from "@/app/(app)/quests/actions";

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

  const showBackHint = returned && !url.trim();

  return (
    <div className="flex flex-col gap-2">
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="キャンプ場の名前（例：ふもとっぱら）"
        maxLength={60}
        aria-label="キャンプ場の名前"
        className={inputClass}
      />
      <Input
        ref={urlRef}
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="URL（任意）https://..."
        type="url"
        inputMode="url"
        maxLength={500}
        aria-label="キャンプ場の URL（任意）"
        className={inputClass}
      />

      {showBackHint ? (
        // なっぷから戻ってきたとき
        <div className="qg-rise flex flex-col gap-2 rounded-xl border border-forest/30 bg-forest-soft/60 p-3">
          <p className="text-sm font-medium text-ink">おかえりなさい！</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            なっぷでキャンプ場のページの URL をコピーしてきたら、ここに貼り付けてください。
          </p>
          <Button type="button" className="h-10" onClick={paste}>
            <ClipboardPaste aria-hidden />
            コピーした URL を貼り付ける
          </Button>
          <a
            href={napSearchUrl(name)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setReturned(false)}
            className="self-center text-xs text-forest underline underline-offset-4"
          >
            もう一度なっぷを開く
          </a>
        </div>
      ) : isNapCampUrl(url) ? (
        <p className="text-xs leading-relaxed text-forest">
          なっぷのページです。予約もそこからできます。
        </p>
      ) : (
        <div className="text-xs leading-relaxed text-muted-foreground">
          <a
            href={napSearchUrl(name)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              setAway(true);
              setReturned(false);
            }}
            className="font-medium break-all text-forest underline underline-offset-4"
          >
            {name.trim() ? `「${name.trim()}」をなっぷで探す` : "なっぷで探す"}
            <ExternalLink className="ml-0.5 inline size-3 align-[-1px]" aria-hidden />
          </a>
          {name.trim() && (
            <a
              href={instagramTagUrl(name)}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-3 inline-flex items-center gap-0.5 font-medium text-forest underline underline-offset-4"
            >
              <Camera className="size-3" aria-hidden />
              インスタで見る
            </a>
          )}
          <ol className="mt-1 list-inside list-decimal">
            <li>なっぷが別のタブで開きます</li>
            <li>キャンプ場のページで URL をコピー</li>
            <li>このタブに戻ると、貼り付けボタンが出ます</li>
          </ol>
        </div>
      )}

      <Button
        type="button"
        variant="outline"
        className="h-11 bg-card"
        disabled={disabled || !name.trim()}
        onClick={add}
      >
        <Plus aria-hidden />
        {buttonLabel}
      </Button>
    </div>
  );
}

/** 依頼主：貼り出した後にキャンプ場の候補を追加する */
export function AddCampsiteForm({ questId }: { questId: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <CampsiteInputs
      disabled={pending}
      onAdd={(c) =>
        new Promise((resolve) =>
          startTransition(async () => {
            const r = await addCampsiteCandidate(questId, c);
            if (!r.ok) toast.error(r.error);
            resolve(r.ok);
          }),
        )
      }
    />
  );
}
