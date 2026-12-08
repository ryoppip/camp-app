import type { ComponentProps, ReactNode } from "react";
import { CircleAlert, CircleCheck, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type FieldShellProps = {
  id: string;
  label: string;
  hint?: ReactNode;
  errors?: string[];
  optional?: boolean;
  children: ReactNode;
};

function FieldShell({ id, label, hint, errors, optional, children }: FieldShellProps) {
  const error = errors?.[0];
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="text-ink">
        {label}
        {optional && (
          <span className="text-xs font-normal text-muted-foreground">（任意）</span>
        )}
      </Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type TextFieldProps = Omit<ComponentProps<typeof Input>, "id"> & {
  name: string;
  label: string;
  hint?: ReactNode;
  errors?: string[];
  optional?: boolean;
};

/** ラベル・入力欄・エラーをまとめた1項目。スマホで押しやすい高さにしている */
export function TextField({
  name,
  label,
  hint,
  errors,
  optional,
  className,
  ...props
}: TextFieldProps) {
  const id = `field-${name}`;
  const invalid = Boolean(errors?.length);
  return (
    <FieldShell id={id} label={label} hint={hint} errors={errors} optional={optional}>
      <Input
        id={id}
        name={name}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={cn("h-11 bg-card px-3 text-base placeholder:text-muted-foreground/55", className)}
        {...props}
      />
    </FieldShell>
  );
}

type TextAreaFieldProps = Omit<ComponentProps<typeof Textarea>, "id"> & {
  name: string;
  label: string;
  hint?: ReactNode;
  errors?: string[];
  optional?: boolean;
};

export function TextAreaField({
  name,
  label,
  hint,
  errors,
  optional,
  className,
  ...props
}: TextAreaFieldProps) {
  const id = `field-${name}`;
  const invalid = Boolean(errors?.length);
  return (
    <FieldShell id={id} label={label} hint={hint} errors={errors} optional={optional}>
      <Textarea
        id={id}
        name={name}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={cn("min-h-24 bg-card px-3 py-2 text-base placeholder:text-muted-foreground/55", className)}
        {...props}
      />
    </FieldShell>
  );
}

export function SubmitButton({
  pending,
  children,
  className,
  ...props
}: ComponentProps<typeof Button> & { pending: boolean }) {
  return (
    <Button
      type="submit"
      size="lg"
      disabled={pending}
      className={cn("h-12 w-full text-base", className)}
      {...props}
    >
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </Button>
  );
}

export function FormAlert({
  tone,
  children,
}: {
  tone: "error" | "success";
  children: ReactNode;
}) {
  const Icon = tone === "error" ? CircleAlert : CircleCheck;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex gap-2 rounded-lg px-3 py-2.5 text-sm leading-relaxed",
        tone === "error"
          ? "bg-destructive/10 text-destructive"
          : "bg-forest-soft text-forest",
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>{children}</p>
    </div>
  );
}
