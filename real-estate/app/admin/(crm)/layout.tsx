import { Suspense } from "react";
import { LogOut } from "lucide-react";

import { signOut } from "@/app/actions/auth";
import { RoleBadge } from "@/components/crm/badges";
import { Brand, MobileNav, NavLinks } from "@/components/crm/nav";
import { Button } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth";
import { displayName } from "@/lib/crm";

export default function CrmLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: React.ReactNode }) {
  const { profile } = await requireStaff();

  const account = (
    <div className="space-y-3 border-t pt-4">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{displayName(profile)}</p>
        <p className="truncate text-xs text-muted-foreground">{profile.email}</p>
        <RoleBadge role={profile.role} className="mt-2" />
      </div>
      <form action={signOut}>
        <Button type="submit" variant="outline" size="sm" className="w-full">
          <LogOut /> Sign out
        </Button>
      </form>
    </div>
  );

  return (
    <div className="flex min-h-svh flex-1">
      <aside className="sticky top-0 hidden h-svh w-60 shrink-0 flex-col gap-6 border-r bg-background p-4 lg:flex">
        <Brand />
        <NavLinks role={profile.role} />
        <div className="mt-auto">{account}</div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-background/95 px-4 backdrop-blur lg:hidden">
          <Brand />
          <div className="flex items-center gap-2">
            <RoleBadge role={profile.role} />
            <MobileNav role={profile.role} footer={account} />
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      </div>
    </div>
  );
}

function ShellFallback() {
  return (
    <div className="flex min-h-svh flex-1">
      <aside className="hidden w-60 shrink-0 border-r bg-background lg:block" />
      <div className="flex-1 animate-pulse space-y-4 p-8">
        <div className="h-8 w-48 rounded-md bg-muted" />
        <div className="h-32 rounded-xl bg-muted" />
      </div>
    </div>
  );
}
