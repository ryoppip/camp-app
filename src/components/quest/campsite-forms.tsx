"use client";

import { useState, useTransition } from "react";
import { ExternalLink, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isNapCampUrl, napSearchUrl } from "@/lib/campsite-link";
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

  const add = async () => {
    if (!name.trim()) return;
    if (await onAdd({ name: name.trim(), url: url.trim() })) {
      setName("");
      setUrl("");
    }
  };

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
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="URL（任意）https://..."
        type="url"
        inputMode="url"
        maxLength={500}
        aria-label="キャンプ場の URL（任意）"
        className={inputClass}
      />
      <p className="text-xs leading-relaxed text-muted-foreground">
        {isNapCampUrl(url) ? (
          <span className="text-forest">なっぷのページです。予約もそこからできます。</span>
        ) : (
          <>
            <a
              href={napSearchUrl(name)}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium break-all text-forest underline underline-offset-4"
            >
              {name.trim() ? `「${name.trim()}」をなっぷで探す` : "なっぷで探す"}
              <ExternalLink className="ml-0.5 inline size-3 align-[-1px]" aria-hidden />
            </a>
            と、見つけたキャンプ場のページの URL をここに貼れます。
          </>
        )}
      </p>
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
