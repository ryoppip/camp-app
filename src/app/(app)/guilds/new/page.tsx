import type { Metadata } from "next";
import { PageHeading } from "@/components/app/page-heading";
import { CreateGuildForm } from "./create-guild-form";

export const metadata: Metadata = { title: "ギルドを作る" };

export default function NewGuildPage() {
  return (
    <div className="mx-auto w-full max-w-xl">
      <PageHeading
        title="ギルドを作る"
        description="いつもキャンプに行く仲間のグループです。作ったあと、招待キーで友達を招待できます。"
        backHref="/home"
      />
      <CreateGuildForm />
    </div>
  );
}
