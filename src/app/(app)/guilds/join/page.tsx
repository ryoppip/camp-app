import type { Metadata } from "next";
import { PageHeading } from "@/components/app/page-heading";
import { JoinCodeForm } from "./join-code-form";

export const metadata: Metadata = { title: "招待キーで参加" };

export default function JoinGuildPage() {
  return (
    <div className="mx-auto w-full max-w-xl">
      <PageHeading
        title="招待キーで参加"
        description="友達から届いた8文字の招待キーを入力してください。招待リンクを受け取った場合は、リンクを開くだけで参加できます。"
        backHref="/home"
      />
      <JoinCodeForm />
    </div>
  );
}
