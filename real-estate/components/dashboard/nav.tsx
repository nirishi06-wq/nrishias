import Link from "next/link";
import { CalendarClock, LayoutDashboard } from "lucide-react";

const TABS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/follow-ups", label: "Follow-ups", icon: CalendarClock },
] as const;

/** Tabs between the dashboard's pages. */
export function DashboardNav({ current, followUpsDue }: { current: (typeof TABS)[number]["href"]; followUpsDue?: number }) {
  return (
    <nav aria-label="Dashboard pages" className="flex gap-1 border-b">
      {TABS.map(({ href, label, icon: Icon }) => {
        const active = href === current;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`-mb-px flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium ${
              active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className="size-4" />
            {label}
            {href === "/dashboard/follow-ups" && followUpsDue ? (
              <span className="rounded-full bg-red-600 px-1.5 text-xs leading-5 text-white tabular-nums">{followUpsDue}</span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
