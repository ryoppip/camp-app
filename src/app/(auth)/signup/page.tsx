import type { Metadata } from "next";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/form/form-skeleton";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "新規登録" };

export default function SignupPage() {
  return (
    <>
      <h1 className="font-heading text-2xl font-bold text-ink">ギルドへようこそ</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        アカウントを作って、仲間とのキャンプをはじめましょう。
      </p>
      <div className="mt-8">
        <Suspense fallback={<FormSkeleton fields={3} />}>
          <SignupForm />
        </Suspense>
      </div>
    </>
  );
}
