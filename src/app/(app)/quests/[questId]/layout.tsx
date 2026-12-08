import { Suspense } from "react";
import { QuestNav } from "@/components/quest/quest-nav";

export default function QuestLayout({ children, params }: LayoutProps<"/quests/[questId]">) {
  return (
    <>
      {/* 下部タブの高さぶん余白をとる */}
      <div className="pb-20">{children}</div>
      <Suspense fallback={null}>
        <QuestNavLoader params={params} />
      </Suspense>
    </>
  );
}

async function QuestNavLoader({ params }: { params: LayoutProps<"/quests/[questId]">["params"] }) {
  const { questId } = await params;
  return <QuestNav questId={questId} />;
}
