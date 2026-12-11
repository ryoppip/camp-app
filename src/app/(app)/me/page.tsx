import type { Metadata } from "next";
import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { PageHeading } from "@/components/app/page-heading";
import { UserAvatar } from "@/components/app/user-avatar";
import { FormAlert } from "@/components/form/form-parts";
import { FormSkeleton } from "@/components/form/form-skeleton";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { logout } from "../../(auth)/actions";
import { DeleteAccount } from "./delete-account";
import { GuestUpgrade } from "./guest-upgrade";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "マイページ" };

const LINK_ERRORS: Record<string, string> = {
  google: "Google アカウントを登録できませんでした。もう一度お試しください。",
  "google-used":
    "その Google アカウントは、すでに CAMP GUILD で使われています。別のアカウントかメールアドレスで登録してください。",
};

export default function MePage({ searchParams }: PageProps<"/me">) {
  return (
    <div className="mx-auto w-full max-w-xl">
      <PageHeading title="マイページ" backHref="/home" backLabel="村" />
      <Suspense fallback={<FormSkeleton fields={1} />}>
        <MeContent searchParams={searchParams} />
      </Suspense>

      <form action={logout} className="mt-12 border-t border-border pt-6">
        <Button type="submit" variant="ghost" className="h-11 w-full text-muted-foreground">
          <LogOut aria-hidden />
          ログアウト
        </Button>
      </form>
      <div className="mt-2">
        <DeleteAccount />
      </div>
    </div>
  );
}

async function MeContent({ searchParams }: Pick<PageProps<"/me">, "searchParams">) {
  const [user, query] = await Promise.all([getCurrentUser(), searchParams]);
  const error = typeof query.error === "string" ? LINK_ERRORS[query.error] : undefined;

  return (
    <>
      {query.linked && !user.isGuest && (
        <div className="mb-6">
          <FormAlert tone="success">
            アカウントを登録しました。これまでの回答とギルドはそのまま使えます。
          </FormAlert>
        </div>
      )}
      {user.isGuest && <GuestUpgrade error={error} />}
      <div className="mb-8 flex items-center gap-4">
        <UserAvatar
          name={user.displayName}
          src={user.avatarUrl}
          seed={user.id}
          className="size-14 [&_[data-slot=avatar-fallback]]:text-xl"
        />
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{user.displayName}</p>
          <p className="truncate text-sm text-muted-foreground">
            {user.isGuest ? "ゲスト" : user.email}
          </p>
        </div>
      </div>
      <ProfileForm displayName={user.displayName} />
    </>
  );
}
