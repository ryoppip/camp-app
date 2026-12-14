"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { compressImage } from "@/lib/image-compress";
import { MAX_PHOTOS_PER_UPLOAD, PHOTO_BUCKET } from "@/lib/memories";
import { createClient } from "@/lib/supabase/client";
import { registerPhotos } from "@/app/(app)/quests/memory-actions";

/** 写真を選んで、縮めてからアップロードする */
export function PhotoUploader({ questId }: { questId: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const upload = async (files: File[]) => {
    if (files.length === 0) return;
    if (files.length > MAX_PHOTOS_PER_UPLOAD) {
      toast.error(`一度に選べるのは${MAX_PHOTOS_PER_UPLOAD}枚までです`);
      files = files.slice(0, MAX_PHOTOS_PER_UPLOAD);
    }
    const supabase = createClient();
    const bucket = supabase.storage.from(PHOTO_BUCKET);
    const uploaded: { path: string; thumbPath: string; width: number; height: number }[] = [];
    let failed = 0;
    setProgress({ done: 0, total: files.length });

    for (const [i, file] of files.entries()) {
      try {
        const full = await compressImage(file, 1600, 0.82);
        const thumb = await compressImage(file, 480, 0.72);
        const id = crypto.randomUUID();
        const path = `${questId}/${id}.jpg`;
        const thumbPath = `${questId}/${id}_t.jpg`;
        const options = { contentType: "image/jpeg", upsert: false, cacheControl: "31536000" };
        const r1 = await bucket.upload(path, full.blob, options);
        if (r1.error) throw r1.error;
        const r2 = await bucket.upload(thumbPath, thumb.blob, options);
        if (r2.error) {
          await bucket.remove([path]);
          throw r2.error;
        }
        uploaded.push({ path, thumbPath, width: full.width, height: full.height });
      } catch (error) {
        console.warn("[photo]", error);
        failed += 1;
      }
      setProgress({ done: i + 1, total: files.length });
    }

    if (uploaded.length > 0) {
      const r = await registerPhotos(questId, uploaded);
      if (r.ok) toast.success(`${uploaded.length}枚の写真を追加しました`);
      else toast.error(r.error);
    }
    if (failed > 0) {
      toast.error(`${failed}枚は追加できませんでした（画像の形式が読めないか、通信が切れました）`);
    }
    setProgress(null);
  };

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          void upload(files);
        }}
      />
      <Button
        type="button"
        className="h-12 w-full text-base"
        disabled={progress !== null}
        onClick={() => inputRef.current?.click()}
      >
        {progress ? (
          <>
            <Loader2 className="animate-spin" aria-hidden />
            追加しています（{progress.done} / {progress.total}枚）
          </>
        ) : (
          <>
            <ImagePlus aria-hidden />
            写真を追加する
          </>
        )}
      </Button>
      <p className="mt-2 text-xs text-muted-foreground">
        一度に{MAX_PHOTOS_PER_UPLOAD}枚まで選べます。送る前に小さく縮めるので、通信量は少なめです。
      </p>
    </div>
  );
}
