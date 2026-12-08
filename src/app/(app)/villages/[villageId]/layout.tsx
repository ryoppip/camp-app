import { Suspense } from "react";
import { VillageNav } from "@/components/village/village-nav";

export default function VillageLayout({
  children,
  params,
}: LayoutProps<"/villages/[villageId]">) {
  return (
    <>
      {/* 下部タブの高さぶん余白をとる */}
      <div className="pb-20">{children}</div>
      <Suspense fallback={null}>
        <VillageNavLoader params={params} />
      </Suspense>
    </>
  );
}

async function VillageNavLoader({
  params,
}: {
  params: LayoutProps<"/villages/[villageId]">["params"];
}) {
  const { villageId } = await params;
  return <VillageNav villageId={villageId} />;
}
