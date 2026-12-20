import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ExternalLink, MapPin, Phone } from "lucide-react";
import { QuestHeader } from "@/components/quest/quest-header";
import { QuestSkeleton } from "@/components/quest/quest-skeleton";
import { DecideCampsiteForm, SiteEditor } from "@/components/site/site-editor";
import { getCurrentUser } from "@/lib/auth";
import { getCampsitePoll, getQuest } from "@/lib/data/quests";
import { getQuestSite } from "@/lib/data/sites";
import { formatDecided, formatNights } from "@/lib/schedule";
import { campsiteNamesLabel, isNapCampUrl } from "@/lib/campsite-link";
import { mapUrl } from "@/lib/site";

export const metadata: Metadata = { title: "キャンプ場" };

type Props = PageProps<"/quests/[questId]/site">;

export default function SitePage({ params }: Props) {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <Suspense fallback={<QuestSkeleton />}>
        <SiteContent params={params} />
      </Suspense>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8 first:mt-0">
      <h2 className="mb-3 text-xs font-medium tracking-widest text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

async function SiteContent({ params }: { params: Props["params"] }) {
  const user = await getCurrentUser();
  const { questId } = await params;
  const quest = await getQuest(questId, user.id);
  if (!quest) notFound();
  const [campsites, site] = await Promise.all([getCampsitePoll(quest.id), getQuestSite(quest.id)]);

  const cleared = quest.status === "cleared";
  const canEdit = Boolean(quest.me) && !cleared;
  const decided = campsites.candidates.find((c) => c.id === quest.campsiteCandidateId);
  const polling = !decided && campsites.candidates.length > 0;

  return (
    <>
      <QuestHeader quest={quest} subtitle="キャンプ場・予約" />

      <Section title="キャンプ場">
        {decided ? (
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="flex items-start gap-2 font-heading text-lg leading-snug font-bold text-ink">
              <MapPin className="mt-1 size-4 shrink-0 text-forest" aria-hidden />
              {decided.name}
            </p>
            {quest.startDate && (
              <p className="mt-1 pl-6 text-sm text-muted-foreground">
                {formatDecided(quest.startDate, quest.endDate)}・
                {formatNights(quest.startDate, quest.endDate)}
              </p>
            )}
            {site.address && <p className="mt-2 pl-6 text-sm text-ink">{site.address}</p>}
            {isNapCampUrl(decided.url) && (
              <a
                href={decided.url!}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-forest text-base font-medium text-paper hover:bg-forest/90"
              >
                <ExternalLink className="size-4" aria-hidden />
                なっぷで見る・予約する
              </a>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <LinkButton href={mapUrl(decided.name, site.address)} external>
                <MapPin aria-hidden />
                地図で見る
              </LinkButton>
              {decided.url && !isNapCampUrl(decided.url) && (
                <LinkButton href={decided.url} external>
                  <ExternalLink aria-hidden />
                  サイトを開く
                </LinkButton>
              )}
              {site.phone && (
                <LinkButton href={`tel:${site.phone.replace(/[^\d+]/g, "")}`}>
                  <Phone aria-hidden />
                  電話する
                </LinkButton>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4 rounded-xl border border-dashed border-border px-4 py-4">
            <p className="text-sm leading-relaxed text-ink">
              {polling ? (
                <>
                  アンケート中です（{campsiteNamesLabel(campsites.candidates.map((c) => c.name))}
                  ）。
                  <Link
                    href={`/quests/${quest.id}/schedule`}
                    className="ml-1 text-forest underline underline-offset-4"
                  >
                    結果を見る
                  </Link>
                </>
              ) : (
                "キャンプ場はまだ決まっていません。"
              )}
            </p>
            {quest.isLeader && !cleared && (
              <div className="flex flex-col gap-2">
                <p className="text-xs text-muted-foreground">
                  {polling
                    ? "アンケートの結果を待たずに決めることもできます。"
                    : "行く場所が決まっていれば、ここで決めてください。"}
                </p>
                <DecideCampsiteForm questId={quest.id} />
              </div>
            )}
            {!quest.isLeader && !cleared && (
              <p className="text-xs text-muted-foreground">キャンプ場を決めるのは依頼主です。</p>
            )}
          </div>
        )}
      </Section>

      <Section title="予約">
        <SiteEditor
          questId={quest.id}
          site={site}
          members={quest.members.map((m) => ({ userId: m.userId, displayName: m.displayName }))}
          canEdit={canEdit}
        />
        {!quest.me && !cleared && (
          <p className="mt-3 text-xs text-muted-foreground">
            書き込めるのは、このクエストを受注した人です。
          </p>
        )}
      </Section>
    </>
  );
}

function LinkButton({
  href,
  external,
  children,
}: {
  href: string;
  external?: boolean;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-paper px-3 text-sm text-ink hover:border-forest/50 [&_svg]:size-4 [&_svg]:text-forest"
    >
      {children}
    </a>
  );
}
