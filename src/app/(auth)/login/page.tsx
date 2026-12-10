import type { Metadata } from "next";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/form/form-skeleton";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "ログイン" };

export default function LoginPage() {
  return (
    <>
      <h1 className="font-heading text-2xl font-bold text-ink">おかえりなさい</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Google アカウントか、メールアドレスとパスワードでログインします。
      </p>
      <div className="mt-8">
        <Suspense fallback={<FormSkeleton fields={2} />}>
          <LoginForm />
        </Suspense>
      </div>
    </>
  );
}
