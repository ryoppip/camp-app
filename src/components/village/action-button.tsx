"use client";

import { useTransition, type ComponentProps } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/app/(app)/villages/actions";

/**
 * Server Action を呼ぶボタン。確認ダイアログ・処理中表示・結果の通知をまとめて行う。
 * action には bind 済みの Server Action を渡す。
 */
export function ActionButton({
  action,
  confirmMessage,
  successMessage,
  children,
  disabled,
  ...props
}: Omit<ComponentProps<typeof Button>, "onClick"> & {
  action: () => Promise<ActionResult>;
  confirmMessage?: string;
  successMessage?: string;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      disabled={disabled || pending}
      onClick={() => {
        if (confirmMessage && !window.confirm(confirmMessage)) return;
        startTransition(async () => {
          const result = await action();
          if (!result.ok) toast.error(result.error);
          else if (successMessage) toast.success(successMessage);
        });
      }}
      {...props}
    >
      {pending && <Loader2 className="animate-spin" aria-hidden />}
      {children}
    </Button>
  );
}
