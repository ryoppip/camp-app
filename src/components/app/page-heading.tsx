import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";

/** 戻るリンク付きのページ見出し */
export function PageHeading({
  title,
  description,
  backHref,
  backLabel = "戻る",
}: {
  title: ReactNode;
  description?: ReactNode;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div className="mb-8">
      {backHref && (
        <Link
          href={backHref}
          className="-ml-1 mb-4 inline-flex items-center gap-0.5 text-sm text-muted-foreground hover:text-ink"
        >
          <ChevronLeft className="size-4" aria-hidden />
          {backLabel}
        </Link>
      )}
      <h1 className="font-heading text-2xl font-bold text-ink">{title}</h1>
      {description && (
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
      )}
    </div>
  );
}
