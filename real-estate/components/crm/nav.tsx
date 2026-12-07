"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building, ChartColumn, FileSpreadsheet, LayoutDashboard, Menu, Star, Users, UserRoundCog } from "lucide-react";

import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { Role } from "@/lib/crm";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/leads", label: "Leads", icon: Users },
  { href: "/admin/properties", label: "Properties", icon: Building },
  { href: "/admin/reports", label: "Reports", icon: ChartColumn },
  { href: "/admin/sheets", label: "Excel & Sheets", icon: FileSpreadsheet },
  { href: "/admin/users", label: "Team & access", icon: UserRoundCog, masterOnly: true },
];

export function NavLinks({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="CRM" className="grid gap-1">
      {ITEMS.filter((i) => !i.masterOnly || role === "master_admin").map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
              active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
          >
            <Icon className="size-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function Brand() {
  return (
    <Link href="/admin" className="flex items-center gap-2 font-serif text-lg font-semibold">
      <span className="grid size-8 place-items-center rounded-md bg-primary text-primary-foreground">
        <Star className="size-4 fill-current" />
      </span>
      5 Star CRM
    </Link>
  );
}

export function MobileNav({ role, footer }: { role: Role; footer: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className="grid size-9 place-items-center rounded-md border bg-background" aria-label="Open menu">
        <Menu className="size-4" />
      </SheetTrigger>
      <SheetContent side="left" className="w-72 p-4">
        <SheetTitle className="sr-only">Menu</SheetTitle>
        <Brand />
        <NavLinks role={role} onNavigate={() => setOpen(false)} />
        <div className="mt-auto">{footer}</div>
      </SheetContent>
    </Sheet>
  );
}
