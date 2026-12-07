import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarCheck, Handshake, Inbox, ListTodo, Phone, PhoneCall, Plus, Users } from "lucide-react";

import { Avatar, PriorityBadge, RoleBadge } from "@/components/crm/badges";
import { PageHeader } from "@/components/crm/page-header";
import { StatusBadge } from "@/components/crm/status-badge";
import { Button } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth";
import { ACTIVITY_LABELS, can, displayName, type Activity, type Profile } from "@/lib/crm";
import {
  addDaysISO,
  formatDate,
  formatDateTime,
  isFollowUpDue,
  isoDaysAgo,
  OPEN_STATUSES,
  todayISO,
  type Lead,
} from "@/lib/leads";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

const PRIORITY_RANK = { Hot: 0, Warm: 1, Cold: 2 } as const;

export default async function DashboardPage() {
  const { supabase, profile } = await requireStaff();
  const rules = can(profile.role);
  const today = todayISO();
  const weekAgo = isoDaysAgo(7);
  const now = isoDaysAgo(0);

  const [{ data: leadRows }, { data: openItems }, { data: recent }, { data: people }] = await Promise.all([
    supabase.from("leads").select("*").order("created_at", { ascending: false }),
    supabase
      .from("activities")
      .select("*")
      .eq("done", false)
      .in("type", ["site_visit", "task"])
      .order("due_at", { ascending: true })
      .limit(10),
    supabase.from("activities").select("*").gte("created_at", weekAgo).order("created_at", { ascending: false }),
    supabase.from("profiles").select("*").order("full_name"),
  ]);

  const leads = (leadRows ?? []) as Lead[];
  const leadById = new Map(leads.map((l) => [l.id, l]));
  const peopleList = (people ?? []) as Profile[];
  const peopleById = new Map(peopleList.map((p) => [p.id, p]));
  const recentActivities = (recent ?? []) as Activity[];

  const open = leads.filter((l) => OPEN_STATUSES.includes(l.status));
  const byPriority = (a: Lead, b: Lead) =>
    (PRIORITY_RANK[a.priority ?? "Cold"] + (a.priority ? 0 : 1)) - (PRIORITY_RANK[b.priority ?? "Cold"] + (b.priority ? 0 : 1)) ||
    (a.next_follow_up ?? "").localeCompare(b.next_follow_up ?? "");
  const callsDue = open.filter((l) => isFollowUpDue(l.next_follow_up)).sort(byPriority);
  const upcomingCalls = open
    .filter((l) => l.next_follow_up && l.next_follow_up > today && l.next_follow_up <= addDaysISO(today, 7))
    .sort((a, b) => a.next_follow_up!.localeCompare(b.next_follow_up!));
  const monthStart = `${today.slice(0, 7)}-01`;
  const closedThisMonth = leads.filter((l) => l.status === "Closed" && (l.updated_at ?? l.created_at).slice(0, 10) >= monthStart);
  const newThisWeek = leads.filter((l) => l.created_at >= weekAgo);
  const unassigned = open.filter((l) => !l.owner_id);
  const scheduled = ((openItems ?? []) as Activity[]).filter((a) => leadById.has(a.lead_id));
  const callsThisWeek = recentActivities.filter((a) => a.type === "call");

  const kpis = [
    { label: "Open leads", value: open.length, icon: Users, tone: "text-foreground bg-muted"},
    { label: "New this week", value: newThisWeek.length, icon: Inbox, tone: "text-sky-700 bg-sky-100 dark:text-sky-300 dark:bg-sky-950" },
    { label: "Calls due", value: callsDue.length, icon: PhoneCall, tone: "text-red-700 bg-red-100 dark:text-red-300 dark:bg-red-950" },
    {
      label: "Visits & tasks",
      value: scheduled.length,
      icon: CalendarCheck,
      tone: "text-amber-700 bg-amber-100 dark:text-amber-300 dark:bg-amber-950",
    },
    {
      label: "Closed this month",
      value: closedThisMonth.length,
      icon: Handshake,
      tone: "text-emerald-700 bg-emerald-100 dark:text-emerald-300 dark:bg-emerald-950",
    },
  ];

  return (
    <>
      <PageHeader
        title={`Hello, ${displayName(profile).split(" ")[0]}`}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <RoleBadge role={profile.role} />
            {rules.seeAllLeads ? "Here's the whole team today." : "Here's your day."}
          </span>
        }
        actions={
          <Button asChild>
            <Link href="/admin/leads/new">
              <Plus /> New lead
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
        {kpis.map(({ label, value, icon: Icon, tone }) => (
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

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          title="Calls due"
          description="Today and overdue, hot leads first."
          icon={PhoneCall}
          count={callsDue.length}
        >
          {callsDue.length === 0 ? (
            <Empty text="No calls due. Nice work." />
          ) : (
            <ul className="divide-y">
              {callsDue.slice(0, 8).map((l) => (
                <LeadRow key={l.id} lead={l} owner={rules.seeAllLeads ? peopleById.get(l.owner_id ?? "") : undefined} showOwner={rules.seeAllLeads}>
                  <span className={cn("text-xs", l.next_follow_up! < today ? "font-medium text-destructive" : "text-muted-foreground")}>
                    {l.next_follow_up! < today ? `Overdue · ${formatDate(l.next_follow_up)}` : "Today"}
                  </span>
                </LeadRow>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Site visits & tasks" description="Open items, soonest first." icon={ListTodo} count={scheduled.length}>
          {scheduled.length === 0 ? (
            <Empty text="Nothing scheduled. Book a site visit from a lead's page." />
          ) : (
            <ul className="divide-y">
              {scheduled.map((a) => {
                const lead = leadById.get(a.lead_id)!;
                const overdue = a.due_at && a.due_at < now;
                return (
                  <li key={a.id}>
                    <Link href={`/admin/leads/${lead.id}`} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-muted/50">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {ACTIVITY_LABELS[a.type]} · {lead.name}
                        </p>
                        {a.body && <p className="truncate text-xs text-muted-foreground">{a.body}</p>}
                      </div>
                      <span className={cn("shrink-0 text-xs", overdue ? "font-medium text-destructive" : "text-muted-foreground")}>
                        {formatDateTime(a.due_at)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title="Coming up" description="Calls planned for the next 7 days." icon={CalendarCheck} count={upcomingCalls.length}>
          {upcomingCalls.length === 0 ? (
            <Empty text="No calls planned this week." />
          ) : (
            <ul className="divide-y">
              {upcomingCalls.slice(0, 8).map((l) => (
                <LeadRow key={l.id} lead={l} owner={peopleById.get(l.owner_id ?? "")} showOwner={rules.seeAllLeads}>
                  <span className="text-xs text-muted-foreground">{formatDate(l.next_follow_up)}</span>
                </LeadRow>
              ))}
            </ul>
          )}
        </Panel>

        {rules.assignLeads ? (
          <Panel title="Unassigned leads" description="Pick an owner and plan the first call." icon={Inbox} count={unassigned.length}>
            {unassigned.length === 0 ? (
              <Empty text="Every open lead has an owner." />
            ) : (
              <ul className="divide-y">
                {unassigned.slice(0, 8).map((l) => (
                  <LeadRow key={l.id} lead={l} showOwner={false}>
                    <span className="text-xs text-muted-foreground">
                      {l.source} · {formatDate(l.created_at)}
                    </span>
                  </LeadRow>
                ))}
              </ul>
            )}
          </Panel>
        ) : (
          <Panel title="Your week" description="Calls you logged in the last 7 days." icon={Phone} count={callsThisWeek.length}>
            {callsThisWeek.length === 0 ? (
              <Empty text="No calls logged yet this week." />
            ) : (
              <ul className="divide-y">
                {callsThisWeek.slice(0, 8).map((a) => {
                  const lead = leadById.get(a.lead_id);
                  return (
                    <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                      <span className="truncate">
                        {lead?.name ?? "Lead"} · <span className="text-muted-foreground">{a.outcome}</span>
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(a.created_at)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        )}
      </div>

      {rules.seeTeamReports && (
        <section className="overflow-hidden rounded-xl border bg-card shadow-xs">
          <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
            <div>
              <h2 className="font-medium">Team this week</h2>
              <p className="text-xs text-muted-foreground">Open leads, calls due and calls logged in the CRM.</p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/reports">
                Full report <ArrowRight />
              </Link>
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">Person</th>
                  <th className="px-4 py-2 text-right font-medium">Open leads</th>
                  <th className="px-4 py-2 text-right font-medium">Calls due</th>
                  <th className="px-4 py-2 text-right font-medium">Calls logged</th>
                  <th className="px-4 py-2 text-right font-medium">Closed</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {peopleList
                  .filter((p) => p.active)
                  .map((p) => {
                    const mine = leads.filter((l) => l.owner_id === p.id);
                    return (
                      <tr key={p.id}>
                        <td className="px-4 py-2.5">
                          <span className="flex items-center gap-2">
                            <Avatar profile={p} /> {displayName(p)}
                            <RoleBadge role={p.role} />
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {mine.filter((l) => OPEN_STATUSES.includes(l.status)).length}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {mine.filter((l) => OPEN_STATUSES.includes(l.status) && isFollowUpDue(l.next_follow_up)).length}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {callsThisWeek.filter((a) => a.created_by === p.id).length}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {mine.filter((l) => l.status === "Closed").length}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

function Panel({
  title,
  description,
  icon: Icon,
  count,
  children,
}: {
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-xs">
      <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <Icon className="size-4 text-muted-foreground" />
          <div>
            <h2 className="font-medium">{title}</h2>
            <p className="text-xs text-muted-foreground">{description}</p>
          </div>
        </div>
        <span className="rounded-full bg-muted px-2 text-xs tabular-nums">{count}</span>
      </div>
      {children}
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="px-4 py-8 text-center text-sm text-muted-foreground">{text}</p>;
}

function LeadRow({
  lead,
  owner,
  showOwner,
  children,
}: {
  lead: Lead;
  owner?: Profile;
  showOwner: boolean;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50">
      <Link href={`/admin/leads/${lead.id}`} className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-medium">{lead.name}</span>
          <PriorityBadge priority={lead.priority} />
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-2">
          <StatusBadge status={lead.status} />
          {children}
          {showOwner && (
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Avatar profile={owner} className="size-4 text-[8px]" /> {displayName(owner)}
            </span>
          )}
        </span>
      </Link>
      {lead.phone && (
        <a
          href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`}
          aria-label={`Call ${lead.name}`}
          className="grid size-8 shrink-0 place-items-center rounded-md border bg-background text-primary hover:bg-accent"
        >
          <Phone className="size-4" />
        </a>
      )}
    </li>
  );
}
