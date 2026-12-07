import type { Metadata } from "next";
import Link from "next/link";
import { Download, Trash } from "lucide-react";

import { deleteReport } from "@/app/actions/reports";
import { Avatar, RoleBadge } from "@/components/crm/badges";
import { ConfirmAction } from "@/components/crm/forms";
import { PageHeader } from "@/components/crm/page-header";
import { ReportForm } from "@/components/crm/report-form";
import { Button } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth";
import { can, displayName, type Activity, type DailyReport, type Profile } from "@/lib/crm";
import { addDaysISO, formatDate, LEAD_SOURCES, LEAD_STATUSES, STATUS_STYLES, todayISO, type Lead } from "@/lib/leads";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Reports" };

const RANGES = [7, 30, 90] as const;
const istDayStart = (d: string) => new Date(`${d}T00:00:00+05:30`).toISOString();

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const sp = await searchParams;
  const { supabase, profile } = await requireStaff();
  const rules = can(profile.role);
  const today = todayISO();

  const dateParam = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today;
  const date = dateParam > today ? today : dateParam;
  const rangeDays = RANGES.find((r) => String(r) === sp.range) ?? 7;
  const from = addDaysISO(today, -(rangeDays - 1));

  const [{ data: mine }, { data: dayActivities }] = await Promise.all([
    supabase
      .from("daily_reports")
      .select("*")
      .eq("user_id", profile.id)
      .order("report_date", { ascending: false })
      .limit(30),
    supabase
      .from("activities")
      .select("*")
      .eq("created_by", profile.id)
      .gte("created_at", istDayStart(date))
      .lt("created_at", istDayStart(addDaysISO(date, 1))),
  ]);
  const myReports = (mine ?? []) as DailyReport[];
  const current = myReports.find((r) => r.report_date === date) ?? null;
  const acts = (dayActivities ?? []) as Activity[];

  return (
    <>
      <PageHeader
        title="Reports"
        description={rules.seeTeamReports ? "Your daily report and the full team report." : "File your daily report. Only you and the master admin can see it."}
        actions={
          <Button asChild variant="outline">
            <a href="/api/export/reports?format=xlsx" download>
              <Download /> Download Excel
            </a>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[24rem_minmax(0,1fr)]">
        <section className="h-fit rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="mb-4 font-medium">Daily report</h2>
          <ReportForm
            date={date}
            today={today}
            report={current}
            crmCalls={acts.filter((a) => a.type === "call").length}
            crmVisits={acts.filter((a) => a.type === "site_visit").length}
          />
        </section>

        <section className="min-w-0 overflow-hidden rounded-xl border bg-card shadow-xs">
          <h2 className="border-b px-4 py-3 font-medium">My recent reports</h2>
          {myReports.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">No reports yet.</p>
          ) : (
            <ReportTable reports={myReports} />
          )}
        </section>
      </div>

      {rules.seeTeamReports && <TeamReport supabase={supabase} from={from} today={today} rangeDays={rangeDays} />}
    </>
  );
}

function ReportTable({
  reports,
  people,
  canDelete,
}: {
  reports: DailyReport[];
  people?: Map<string, Profile>;
  canDelete?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-2 font-medium">Date</th>
            {people && <th className="px-4 py-2 font-medium">Person</th>}
            <th className="px-3 py-2 text-right font-medium">Calls</th>
            <th className="px-3 py-2 text-right font-medium">Visits</th>
            <th className="px-3 py-2 text-right font-medium">Deals</th>
            <th className="px-4 py-2 font-medium">Summary</th>
            <th className="px-4 py-2" />
          </tr>
        </thead>
        <tbody className="divide-y">
          {reports.map((r) => (
            <tr key={r.id} className="align-top">
              <td className="px-4 py-2.5 whitespace-nowrap">{formatDate(r.report_date, true)}</td>
              {people && (
                <td className="px-4 py-2.5 whitespace-nowrap">
                  <span className="flex items-center gap-2">
                    <Avatar profile={people.get(r.user_id)} /> {displayName(people.get(r.user_id))}
                  </span>
                </td>
              )}
              <td className="px-3 py-2.5 text-right tabular-nums">{r.calls_made}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{r.site_visits}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{r.deals_closed}</td>
              <td className="max-w-md px-4 py-2.5 text-muted-foreground">
                <p className="line-clamp-2 whitespace-pre-wrap">{r.summary ?? "—"}</p>
              </td>
              <td className="px-4 py-2.5 text-right whitespace-nowrap">
                {canDelete ? (
                  <ConfirmAction
                    run={deleteReport.bind(null, r.id)}
                    title="Delete this report?"
                    description="It will be removed for everyone."
                    variant="ghost"
                    className="h-7 px-2 text-muted-foreground"
                  >
                    <Trash className="size-3.5" />
                    <span className="sr-only">Delete</span>
                  </ConfirmAction>
                ) : (
                  <Link href={`/admin/reports?date=${r.report_date}`} className="text-xs font-medium text-primary hover:underline">
                    Edit
                  </Link>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function TeamReport({
  supabase,
  from,
  today,
  rangeDays,
}: {
  supabase: Awaited<ReturnType<typeof requireStaff>>["supabase"];
  from: string;
  today: string;
  rangeDays: number;
}) {
  const [{ data: reports }, { data: calls }, { data: leadRows }, { data: people }] = await Promise.all([
    supabase.from("daily_reports").select("*").gte("report_date", from).order("report_date", { ascending: false }),
    supabase.from("activities").select("*").gte("created_at", istDayStart(from)),
    supabase.from("leads").select("*"),
    supabase.from("profiles").select("*").order("full_name"),
  ]);
  const allReports = (reports ?? []) as DailyReport[];
  const activities = (calls ?? []) as Activity[];
  const leads = (leadRows ?? []) as Lead[];
  const peopleList = (people ?? []) as Profile[];
  const peopleById = new Map(peopleList.map((p) => [p.id, p]));

  const newLeads = leads.filter((l) => l.created_at >= istDayStart(from));
  const byStatus = LEAD_STATUSES.map((s) => ({ label: s, value: leads.filter((l) => l.status === s).length }));
  const sources = [...new Set([...LEAD_SOURCES, ...leads.map((l) => l.source)])];
  const bySource = sources
    .map((s) => ({ label: s, value: newLeads.filter((l) => l.source === s).length }))
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value);
  const closed = leads.filter((l) => l.status === "Closed").length;
  const decided = closed + leads.filter((l) => l.status === "Lost").length;

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 border-t pt-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-serif text-xl font-semibold">Team report</h2>
          <p className="text-sm text-muted-foreground">
            {formatDate(from, true)} – {formatDate(today, true)} · master admin only
          </p>
        </div>
        <div role="group" aria-label="Range" className="inline-flex self-start rounded-lg border bg-background p-0.5">
          {RANGES.map((r) => (
            <Link
              key={r}
              href={`/admin/reports?range=${r}`}
              aria-current={r === rangeDays ? "true" : undefined}
              scroll={false}
              className={cn(
                "inline-flex h-8 items-center rounded-md px-3 text-sm font-medium",
                r === rangeDays ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {r} days
            </Link>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "New leads", value: newLeads.length },
          { label: "Calls logged", value: activities.filter((a) => a.type === "call").length },
          { label: "Site visits booked", value: activities.filter((a) => a.type === "site_visit").length },
          { label: "Win rate", value: decided ? `${Math.round((closed / decided) * 100)}%` : "—" },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border bg-card p-4 shadow-xs">
            <p className="text-2xl font-semibold tabular-nums">{k.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{k.label}</p>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <h3 className="border-b px-4 py-3 font-medium">By person</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 font-medium">Person</th>
                <th className="px-3 py-2 text-right font-medium">Reports filed</th>
                <th className="px-3 py-2 text-right font-medium">Calls (reported)</th>
                <th className="px-3 py-2 text-right font-medium">Calls (in CRM)</th>
                <th className="px-3 py-2 text-right font-medium">Site visits</th>
                <th className="px-3 py-2 text-right font-medium">Deals (reported)</th>
                <th className="px-3 py-2 text-right font-medium">Leads owned</th>
                <th className="px-4 py-2 text-right font-medium">Closed</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {peopleList.map((p) => {
                const reps = allReports.filter((r) => r.user_id === p.id);
                const sum = (k: "calls_made" | "site_visits" | "deals_closed") => reps.reduce((n, r) => n + r[k], 0);
                const owned = leads.filter((l) => l.owner_id === p.id);
                return (
                  <tr key={p.id} className={cn(!p.active && "opacity-60")}>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="flex items-center gap-2">
                        <Avatar profile={p} /> {displayName(p)} <RoleBadge role={p.role} />
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {reps.length}/{rangeDays}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{sum("calls_made")}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {activities.filter((a) => a.type === "call" && a.created_by === p.id).length}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{sum("site_visits")}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{sum("deals_closed")}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{owned.length}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{owned.filter((l) => l.status === "Closed").length}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Bars
          title="Pipeline now"
          rows={byStatus.map((s) => ({ ...s, color: STATUS_STYLES[s.label].dot }))}
        />
        <Bars
          title={`Where new leads came from (${rangeDays} days)`}
          rows={bySource.map((s) => ({ ...s, color: "bg-primary" }))}
          empty="No new leads in this period."
        />
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <h3 className="border-b px-4 py-3 font-medium">All daily reports</h3>
        {allReports.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">No reports filed in this period.</p>
        ) : (
          <ReportTable reports={allReports} people={peopleById} canDelete />
        )}
      </div>
    </section>
  );
}

function Bars({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: { label: string; value: number; color: string }[];
  empty?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="rounded-xl border bg-card p-4 shadow-xs">
      <h3 className="mb-4 font-medium">{title}</h3>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="space-y-2.5">
          {rows.map((r) => (
            <li key={r.label} className="grid grid-cols-[8.5rem_1fr_2rem] items-center gap-3 text-sm">
              <span className="truncate text-muted-foreground">{r.label}</span>
              <span className="h-2.5 overflow-hidden rounded-full bg-muted">
                <span className={cn("block h-full rounded-full", r.color)} style={{ width: `${(r.value / max) * 100}%` }} />
              </span>
              <span className="text-right font-medium tabular-nums">{r.value}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
