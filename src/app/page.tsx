import Link from "next/link";
import { CalendarDays, Backpack, Images, Tent } from "lucide-react";
import { Button } from "@/components/ui/button";

const features = [
  {
    icon: CalendarDays,
    title: "日程を決める",
    body: "「12月前半」のような大まかな期間から聞いて、みんなが行ける日を絞り込みます。",
  },
  {
    icon: Backpack,
    title: "準備を分担する",
    body: "テントや焚き火台、買い出しまで、誰が何を持っていくかが一目で分かります。",
  },
  {
    icon: Images,
    title: "思い出を残す",
    body: "写真と記録をクエストごとに保存。仲間とのキャンプの歴史が積み重なっていきます。",
  },
] as const;

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-6">
      <header className="flex items-center gap-2 py-5">
        <Tent className="size-5 text-forest" aria-hidden />
        <span className="text-sm font-bold tracking-[0.2em] text-forest">
          CAMP GUILD
        </span>
      </header>

      <main className="flex flex-1 flex-col">
        <section className="pt-10 pb-12">
          <p className="mb-4 text-xs font-medium tracking-widest text-ember">
            仲間とのキャンプを、ひとつの場所で
          </p>
          <h1 className="font-heading text-[1.75rem] leading-snug font-bold text-ink">
            仲間と集まり、
            <br />
            冒険を計画し、
            <br />
            思い出を残そう。
          </h1>
          <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
            日程調整、キャンプ場の予約、持ち物の分担、写真の共有。
            LINE やアルバムに散らばっていたことを、ギルドにまとめます。
          </p>

          <div className="mt-8 flex flex-col gap-3">
            <Button asChild size="lg" className="h-12 text-base">
              <Link href="/signup">ギルドをはじめる</Link>
            </Button>
            <Button asChild size="lg" variant="ghost" className="h-12 text-base">
              <Link href="/login">ログイン</Link>
            </Button>
          </div>
        </section>

        <section aria-label="できること" className="border-t border-border py-8">
          <ul className="flex flex-col gap-6">
            {features.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-forest-soft text-forest">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div>
                  <h2 className="font-medium text-ink">{title}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {body}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="flex flex-col items-center gap-2 py-6 text-xs text-muted-foreground">
        <div className="flex gap-4">
          <Link href="/privacy" className="underline underline-offset-4">
            プライバシーポリシー
          </Link>
          <Link href="/terms" className="underline underline-offset-4">
            利用規約
          </Link>
        </div>
        © CAMP GUILD
      </footer>
    </div>
  );
}
