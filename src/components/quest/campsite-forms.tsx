"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
