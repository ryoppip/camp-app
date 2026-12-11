import type { Metadata } from "next";
import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { PageHeading } from "@/components/app/page-heading";
import { UserAvatar } from "@/components/app/user-avatar";
import { FormSkeleton } from "@/components/form/form-skeleton";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { logout } from "../../(auth)/actions";
import { DeleteAccount } from "./delete-account";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "マイページ" };

export default function MePage() {
  return (
    <div className="mx-auto w-full max-w-xl">
      <PageHeading title="マイページ" backHref="/home" backLabel="村" />
      <Suspense fallback={<FormSkeleton fields={1} />}>
        <MeContent />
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

async function MeContent() {
  const user = await getCurrentUser();
  return (
    <>
      <div className="mb-8 flex items-center gap-4">
        <UserAvatar
          name={user.displayName}
          src={user.avatarUrl}
          seed={user.id}
          className="size-14 [&_[data-slot=avatar-fallback]]:text-xl"
        />
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{user.displayName}</p>
          {user.email && <p className="truncate text-sm text-muted-foreground">{user.email}</p>}
        </div>
      </div>
      <ProfileForm displayName={user.displayName} />
    </>
  );
}
