import { CalendarCheck, Handshake, Inbox, PhoneCall, Users } from "lucide-react";

import { isFollowUpDue, OPEN_STATUSES, type Lead } from "@/lib/leads";

export function SummaryCards({ leads }: { leads: Lead[] }) {
  const count = (s: Lead["status"]) => leads.filter((l) => l.status === s).length;
  const callsDue = leads.filter(
    (l) => isFollowUpDue(l.next_follow_up) && OPEN_STATUSES.includes(l.status)
  ).length;

  const cards = [
    { label: "Total Leads", value: leads.length, icon: Users, tone: "text-foreground bg-muted" },
    { label: "New Leads", value: count("New Lead"), icon: Inbox, tone: "text-sky-700 bg-sky-100 dark:text-sky-300 dark:bg-sky-950" },
    { label: "Calls Due", value: callsDue, icon: PhoneCall, tone: "text-red-700 bg-red-100 dark:text-red-300 dark:bg-red-950" },
    {
      label: "Site Visits Scheduled",
      value: count("Site Visit Scheduled"),
      icon: CalendarCheck,
      tone: "text-amber-700 bg-amber-100 dark:text-amber-300 dark:bg-amber-950",
    },
    {
      label: "Closed Deals",
      value: count("Closed"),
      icon: Handshake,
      tone: "text-emerald-700 bg-emerald-100 dark:text-emerald-300 dark:bg-emerald-950",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
      {cards.map(({ label, value, icon: Icon, tone }) => (
        <div key={label} className="flex items-center gap-3 rounded-xl border bg-card p-4 shadow-xs">
          <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${tone}`}>
            <Icon className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-2xl leading-none font-semibold tabular-nums">{value}</p>
            <p className="mt-1 text-xs leading-tight text-muted-foreground sm:text-sm">{label}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
