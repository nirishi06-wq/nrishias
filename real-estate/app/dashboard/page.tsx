import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LogOut, MessageCircle, Phone, Search } from "lucide-react";

import { dashboardSignOut } from "@/app/dashboard/actions";
import { AutoRefresh, DashboardLogin } from "@/components/dashboard/client";
import { DashboardNav } from "@/components/dashboard/nav";
import { CALL_COLOURS, CallBadge, SiteVisitBadge, fmtDate, fmtWhen, followUpText, lakhs, relDay, waNumber, wants } from "@/components/dashboard/parts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  BHKS,
  BUDGETS,
  SITE_VISITS,
  SIZES,
  STATUSES,
  TYPES,
  budgetBand,
  countBy,
  daysFromToday,
  followUpGroups,
  isOpen,
  loadCustomers,
  parseLastUpdated,
  sizeBand,
  todayIST,
  type Count,
  type Customer,
} from "@/lib/customer-sheet";
import { isSignedIn } from "@/lib/dashboard-auth";

export const metadata: Metadata = {
  title: "Customers dashboard",
  robots: { index: false, follow: false },
};

type Filters = { type: string; loc: string; call: string; q: string };

export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <main className="min-h-dvh bg-muted/40">
      <Suspense fallback={<p className="p-8 text-sm text-muted-foreground">Loading…</p>}>
        <Gate searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Gate({ searchParams }: { searchParams: PageProps<"/dashboard">["searchParams"] }) {
  if (!(await isSignedIn())) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-sm items-center px-4">
        <Card className="w-full">
          <CardHeader>
            <CardTitle className="font-serif text-2xl">5 Star Real Estate</CardTitle>
            <CardDescription>Master dashboard. Enter the password to continue.</CardDescription>
          </CardHeader>
          <CardContent>
            <DashboardLogin />
          </CardContent>
        </Card>
      </div>
    );
  }

  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v ?? "").trim();
  const filters: Filters = { type: one(sp.type), loc: one(sp.loc), call: one(sp.call), q: one(sp.q) };
  const result = await loadCustomers();

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold sm:text-3xl">Customers dashboard</h1>
          <p className="text-sm text-muted-foreground">Live from the “Customers” Google Sheet. Edits show here within a few seconds.</p>
        </div>
        <div className="flex items-center gap-2">
          {result.ok && <AutoRefresh fetchedAt={result.fetchedAt.toISOString()} />}
          <form action={dashboardSignOut}>
            <Button variant="ghost" size="sm" type="submit">
              <LogOut /> Sign out
            </Button>
          </form>
        </div>
      </header>

      <DashboardNav
        current="/dashboard"
        followUpsDue={result.ok ? result.customers.filter((c) => c.followUp && isOpen(c) && daysFromToday(c.followUp, todayIST()) <= 0).length : 0}
      />

      {result.ok ? (
        <Dashboard all={result.customers} filters={filters} via={result.via} />
      ) : (
        <NotConnected reason={result.reason} message={result.message} />
      )}
    </div>
  );
}

function NotConnected({ reason, message }: { reason: string; message: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{reason === "not_configured" ? "Connect the Google Sheet" : "Could not read the Google Sheet"}</CardTitle>
        <CardDescription>{message}</CardDescription>
      </CardHeader>
      {reason === "not_configured" && (
        <CardContent className="space-y-2 text-sm">
          <p>In the Google Sheet: File → Share → Publish to web → choose the “Customers” tab and “Comma-separated values (.csv)” → Publish, then copy the link.</p>
          <p>In Vercel: Settings → Environment Variables → add <code>CUSTOMER_SHEET_CSV_URL</code> with that link, then redeploy.</p>
        </CardContent>
      )}
    </Card>
  );
}

// ── Dashboard ────────────────────────────────────────────────────────────────
const avg = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const HOT_WARM = ["Hot", "Warm"];

function Dashboard({ all, filters, via }: { all: Customer[]; filters: Filters; via: "api" | "csv" | "published" }) {
  // Cold calls are left out of the dashboard entirely.
  const active = all.filter((c) => c.call !== "Cold");
  const coldCount = all.length - active.length;
  const q = filters.q.toLowerCase();
  const rows = active.filter(
    (c) =>
      (!filters.type || c.type === filters.type) &&
      (!filters.loc || c.location === filters.loc) &&
      (!filters.call || c.call === filters.call) &&
      (!q || [c.name, c.phone, c.location, c.agent, c.notes].some((s) => s.toLowerCase().includes(q))),
  );
  // The full list takes every row, cold calls included; the call filter does not apply to it.
  const everyone = all.filter(
    (c) =>
      (!filters.type || c.type === filters.type) &&
      (!filters.loc || c.location === filters.loc) &&
      (!q || [c.name, c.phone, c.location, c.agent, c.notes].some((s) => s.toLowerCase().includes(q))),
  );
  const locations = [...new Set(active.map((c) => c.location).filter(Boolean))].sort();
  const types = [...new Set([...TYPES, ...active.map((c) => c.type).filter(Boolean)])];
  const avgBudget = avg(rows.map((c) => c.budget));
  const flats = rows.filter((c) => c.type === "Flat");
  const filtered = Boolean(filters.type || filters.loc || filters.call || filters.q);

  const today = todayIST();
  const { overdue, today: dueToday, tomorrow, thisWeek, noDate } = followUpGroups(rows, today);

  const kpis = [
    { label: "Hot & warm customers", value: rows.length.toLocaleString("en-IN") },
    { label: "Hot", value: rows.filter((c) => c.call === "Hot").length },
    { label: "Warm", value: rows.filter((c) => c.call === "Warm").length },
    { label: "Overdue follow-ups", value: overdue.length, tone: overdue.length ? "text-red-600" : "" },
    { label: "Follow up today", value: dueToday.length, tone: dueToday.length ? "text-orange-600" : "" },
    { label: "Follow up tomorrow", value: tomorrow.length, tone: tomorrow.length ? "text-amber-600" : "" },
    { label: "Average budget", value: avgBudget ? lakhs(avgBudget) : "—" },
  ];

  return (
    <>
      <form method="get" className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_2fr_auto_auto]">
        <NativeSelect name="type" defaultValue={filters.type} aria-label="Property type">
          <option value="">All property types</option>
          {types.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </NativeSelect>
        <NativeSelect name="loc" defaultValue={filters.loc} aria-label="Location">
          <option value="">All locations</option>
          {locations.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </NativeSelect>
        <NativeSelect name="call" defaultValue={filters.call} aria-label="Call type">
          <option value="">Hot and warm</option>
          {HOT_WARM.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </NativeSelect>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" defaultValue={filters.q} placeholder="Search name, phone, agent, notes…" className="pl-8" />
        </div>
        <Button type="submit">Apply</Button>
        {filtered && (
          <Button variant="ghost" asChild>
            <Link href="/dashboard">Clear</Link>
          </Button>
        )}
      </form>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {kpis.map((k) => (
          <Card key={k.label} className="gap-1 py-4">
            <CardContent className="px-4">
              <p className="text-xs text-muted-foreground">{k.label}</p>
              <p className={`mt-1 text-xl font-semibold tabular-nums ${k.tone ?? ""}`}>{k.value}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-serif text-xl font-semibold">Follow-ups</h2>
          <p className="text-xs text-muted-foreground">
            {noDate ? `${noDate} hot or warm customer${noDate === 1 ? " has" : "s have"} no follow-up date yet.` : "Every open hot and warm customer has a follow-up date."}
          </p>
        </div>
        {overdue.length + dueToday.length + tomorrow.length + thisWeek.length === 0 ? (
          <Card className="py-6">
            <CardContent className="text-sm text-muted-foreground">No follow-ups due in the next 7 days.</CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <FollowUpColumn title="Overdue" hint="Call them now" tone="red" items={overdue} />
            <FollowUpColumn title="Today" hint="Call as promised" tone="orange" items={dueToday} />
            <FollowUpColumn title="Tomorrow" hint="Reminder: text them today" tone="amber" items={tomorrow} />
            <FollowUpColumn title="Later this week" hint="Next 7 days" tone="slate" items={thisWeek} />
          </div>
        )}
      </section>

      <SiteVisits rows={everyone} today={today} />

      <CustomerList rows={rows} total={active.length} today={today} />

      <AllEntries rows={everyone} total={all.length} />

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
        <Bars title="Property type" data={countBy(rows, (c) => c.type, TYPES)} />
        <Bars title="Call type" data={countBy(rows, (c) => c.call, HOT_WARM)} tone="call" />
        <Bars title="BHK (flats only)" data={countBy(flats, (c) => c.bhk, BHKS)} />
        <Bars title="Budget" data={countBy(rows, (c) => budgetBand(c.budget), BUDGETS)} />
        <Bars title="Size (sq ft)" data={countBy(rows, (c) => sizeBand(c.sqft), SIZES)} />
        <Bars title="Status" data={countBy(rows, (c) => c.status, STATUSES)} />
        <Bars title="Site visits" data={countBy(rows, (c) => c.siteVisit, SITE_VISITS)} />
        <Bars title="Top locations" data={countBy(rows, (c) => c.location, [], 10)} />
        <Bars title="Handled by" data={countBy(rows, (c) => c.agent, [], 10)} />
        <Matrix rows={rows} />
      </section>

      <p className="text-center text-xs text-muted-foreground">
        {coldCount > 0 && `${coldCount} cold call${coldCount === 1 ? " is" : "s are"} left out of the counts and charts, and listed under All entries. `}
        {via === "published"
          ? "Read from the published copy of the sheet; Google can take up to 5 minutes to publish an edit."
          : "Read straight from Google Sheets; updates every few seconds."}
      </p>
    </>
  );
}

// ── Follow-ups ───────────────────────────────────────────────────────────────
const TONES = {
  red: "border-t-red-500",
  orange: "border-t-orange-500",
  amber: "border-t-amber-400",
  slate: "border-t-slate-300",
} as const;

function FollowUpColumn({ title, hint, tone, items }: { title: string; hint: string; tone: keyof typeof TONES; items: { c: Customer; d: number }[] }) {
  return (
    <Card className={`gap-3 border-t-4 ${TONES[tone]}`}>
      <CardHeader>
        <CardTitle className="flex items-baseline justify-between text-base">
          {title} <span className="text-sm font-normal text-muted-foreground tabular-nums">{items.length}</span>
        </CardTitle>
        <CardDescription>{hint}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nobody.</p>
        ) : (
          items.map(({ c, d }) => <FollowUpCard key={c.sno} c={c} d={d} />)
        )}
      </CardContent>
    </Card>
  );
}

function FollowUpCard({ c, d }: { c: Customer; d: number }) {
  const wa = waNumber(c.phone);
  const text = followUpText(c, d);
  const details = [
    wants(c),
    c.location,
    c.budget ? lakhs(c.budget) : "",
    c.sqft ? `${c.sqft.toLocaleString("en-IN")} sq ft` : "",
  ].filter(Boolean);

  return (
    <div className="rounded-lg border bg-background p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="font-medium">{c.name}</p>
        <CallBadge call={c.call} />
      </div>
      <p className="mt-1 text-muted-foreground">{details.join(" · ") || "No requirements filled in"}</p>
      <p className="mt-1 text-xs">
        <span className={d < 0 ? "font-medium text-red-600" : ""}>{fmtWhen(c)}</span>
        {d < 0 && ` · ${relDay(d)}`}
        {c.agent && <span className="text-muted-foreground"> · {c.agent}</span>}
      </p>
      {c.notes && <p className="mt-1 text-xs text-muted-foreground italic">{c.notes}</p>}
      {wa ? (
        <div className="mt-2 flex gap-2">
          <Button size="sm" variant="outline" asChild>
            <a href={`tel:+${wa}`}>
              <Phone /> Call
            </a>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <a href={`https://wa.me/${wa}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
              <MessageCircle /> {d === 1 ? "Text reminder" : "WhatsApp"}
            </a>
          </Button>
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">No phone number in the sheet.</p>
      )}
    </div>
  );
}

// ── Site visits ──────────────────────────────────────────────────────────────
function SiteVisits({ rows, today }: { rows: Customer[]; today: string }) {
  const coming = rows
    .filter((c) => c.siteVisit === "Scheduled" && isOpen(c))
    .sort((a, b) => (a.siteVisitDate ?? "9999").localeCompare(b.siteVisitDate ?? "9999"));
  const visited = rows.filter((c) => c.siteVisit === "Visited").sort((a, b) => (b.siteVisitDate ?? "").localeCompare(a.siteVisitDate ?? ""));
  const updates = rows
    .map((c) => ({ c, u: parseLastUpdated(c.lastUpdated) }))
    .filter((x): x is { c: Customer; u: { at: string; by: string } } => x.u !== null)
    .sort((a, b) => b.u.at.localeCompare(a.u.at))
    .slice(0, 8);
  const SHOW = 8;
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-serif text-xl font-semibold">Site visits</h2>
        <p className="text-xs text-muted-foreground">Updated by the team from the employee dashboard, or typed in the sheet.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
        <Card className="gap-3 border-t-4 border-t-sky-400">
          <CardHeader>
            <CardTitle className="flex items-baseline justify-between text-base">
              Coming up <span className="text-sm font-normal text-muted-foreground tabular-nums">{coming.length}</span>
            </CardTitle>
            <CardDescription>Scheduled, soonest first</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {coming.length === 0 ? (
              <p className="text-sm text-muted-foreground">No site visits scheduled.</p>
            ) : (
              coming.slice(0, SHOW).map((c) => {
                const d = c.siteVisitDate ? daysFromToday(c.siteVisitDate, today) : null;
                return (
                  <div key={c.sno} className="rounded-lg border bg-background p-3 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium">{c.name}</p>
                      <CallBadge call={c.call} />
                    </div>
                    <p className={`mt-1 text-xs ${d !== null && d < 0 ? "font-medium text-red-600" : ""}`}>
                      {c.siteVisitDate ? `${fmtDate(c.siteVisitDate)} · ${d! < 0 ? "date passed, not marked visited" : relDay(d!)}` : "No date set"}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">{[wants(c), c.location, c.agent].filter(Boolean).join(" · ")}</p>
                  </div>
                );
              })
            )}
            {coming.length > SHOW && <p className="text-xs text-muted-foreground">And {coming.length - SHOW} more.</p>}
          </CardContent>
        </Card>
        <Card className="gap-3 border-t-4 border-t-emerald-500">
          <CardHeader>
            <CardTitle className="flex items-baseline justify-between text-base">
              Visited <span className="text-sm font-normal text-muted-foreground tabular-nums">{visited.length}</span>
            </CardTitle>
            <CardDescription>Latest first, with the agent&apos;s feedback</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {visited.length === 0 ? (
              <p className="text-sm text-muted-foreground">No visits marked as done yet.</p>
            ) : (
              visited.slice(0, SHOW).map((c) => (
                <div key={c.sno} className="rounded-lg border bg-background p-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium">{c.name}</p>
                    <CallBadge call={c.call} />
                  </div>
                  <p className="mt-1 text-xs">
                    {c.siteVisitDate ? fmtDate(c.siteVisitDate) : "Date not set"}
                    {c.followUp && isOpen(c) ? ` · next follow-up ${fmtWhen(c)}` : ""}
                  </p>
                  {c.visitFeedback && <p className="mt-1 text-xs text-muted-foreground italic">{c.visitFeedback}</p>}
                </div>
              ))
            )}
            {visited.length > SHOW && <p className="text-xs text-muted-foreground">And {visited.length - SHOW} more, in All entries below.</p>}
          </CardContent>
        </Card>
        <Card className="gap-3 border-t-4 border-t-slate-300 md:col-span-2 xl:col-span-1">
          <CardHeader>
            <CardTitle className="text-base">Latest updates</CardTitle>
            <CardDescription>Saved from the employee dashboard</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {updates.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing saved from the employee dashboard yet.</p>
            ) : (
              updates.map(({ c }) => (
                <div key={c.sno} className="flex items-start justify-between gap-3 border-b pb-2 text-sm last:border-0">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{c.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {[c.siteVisit && c.siteVisit !== "Not yet" ? c.siteVisit : "", c.status, c.followUp ? `follow-up ${fmtWhen(c)}` : ""].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <span className="shrink-0 text-right text-xs text-muted-foreground">{c.lastUpdated}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </section>
  );
}

function Bars({ title, data, tone }: { title: string; data: Count[]; tone?: "call" }) {
  const max = Math.max(1, ...data.map((d) => d.n));
  const total = data.reduce((a, d) => a + d.n, 0);
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {total === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing yet.</p>
        ) : (
          data.map((d) => (
            <div key={d.label} className="grid grid-cols-[8rem_1fr_3rem] items-center gap-2 text-sm">
              <span className={d.label === "Not filled in" ? "truncate text-muted-foreground italic" : "truncate"}>{d.label}</span>
              <div className="h-2.5 rounded-full bg-muted">
                <div
                  className={`h-full rounded-full ${tone === "call" ? (CALL_COLOURS[d.label] ?? "bg-muted-foreground/40") : d.label === "Not filled in" ? "bg-muted-foreground/30" : "bg-primary"}`}
                  style={{ width: `${(d.n / max) * 100}%` }}
                />
              </div>
              <span className="text-right tabular-nums">{d.n}</span>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

/** Property type × budget band: who wants what, at what price. */
function Matrix({ rows }: { rows: Customer[] }) {
  const bands = BUDGETS.filter((b) => rows.some((c) => budgetBand(c.budget) === b));
  const types = [...new Set([...TYPES, ...rows.map((c) => c.type).filter(Boolean)])];
  return (
    <Card className="gap-3 md:col-span-2 xl:col-span-3">
      <CardHeader>
        <CardTitle className="text-base">Property type by budget</CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        {bands.length === 0 ? (
          <p className="text-sm text-muted-foreground">No budgets filled in yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="py-1 pr-3 font-medium">Type</th>
                {bands.map((b) => (
                  <th key={b} className="px-2 py-1 text-right font-medium whitespace-nowrap">
                    {b}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {types.map((t) => (
                <tr key={t} className="border-t">
                  <td className="py-1.5 pr-3 whitespace-nowrap">{t}</td>
                  {bands.map((b) => {
                    const n = rows.filter((c) => c.type === t && budgetBand(c.budget) === b).length;
                    return (
                      <td key={b} className={`px-2 py-1.5 text-right tabular-nums ${n ? "font-medium" : "text-muted-foreground/50"}`}>
                        {n || "·"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}

function CustomerList({ rows, total, today }: { rows: Customer[]; total: number; today: string }) {
  const sorted = [...rows].sort(
    (a, b) =>
      Number(!isOpen(a)) - Number(!isOpen(b)) ||
      (a.followUp ?? "9999").localeCompare(b.followUp ?? "9999") ||
      (a.call === b.call ? 0 : a.call === "Hot" ? -1 : 1) ||
      b.sno - a.sno,
  );
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="text-base">
          Hot &amp; warm customers{" "}
          <span className="font-normal text-muted-foreground">({rows.length === total ? total : `${rows.length} of ${total}`})</span>
        </CardTitle>
        <CardDescription>Soonest follow-up first; closed and lost at the end.</CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        {sorted.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hot or warm customers match.</p>
        ) : (
          <table className="w-full min-w-[66rem] text-sm">
            <thead>
              <tr className="text-left text-muted-foreground">
                {["Customer", "Call", "Phone", "Wants", "Location", "Budget", "Sq ft", "Follow-up", "Site visit", "Status", "Handled by", "Notes"].map((h) => (
                  <th key={h} className="px-2 py-1.5 font-medium whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((c) => {
                const d = c.followUp ? daysFromToday(c.followUp, today) : null;
                const urgent = d !== null && d <= 1 && isOpen(c);
                return (
                  <tr key={c.sno} className="border-t align-top">
                    <td className="px-2 py-2 font-medium">{c.name}</td>
                    <td className="px-2 py-2">
                      <CallBadge call={c.call} />
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">{c.phone ? <a href={`tel:${c.phone.replace(/\s/g, "")}`}>{c.phone}</a> : "—"}</td>
                    <td className="px-2 py-2 whitespace-nowrap">{wants(c) || "—"}</td>
                    <td className="px-2 py-2">{c.location || "—"}</td>
                    <td className="px-2 py-2 text-right whitespace-nowrap tabular-nums">{c.budget ? lakhs(c.budget) : "—"}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{c.sqft ? c.sqft.toLocaleString("en-IN") : "—"}</td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {c.followUp ? (
                        <>
                          {fmtWhen(c)}
                          {isOpen(c) && (
                            <span className={`block text-xs ${d! < 0 ? "text-red-600" : urgent ? "text-orange-600" : "text-muted-foreground"}`}>{relDay(d!)}</span>
                          )}
                        </>
                      ) : (
                        <span className="text-muted-foreground">Not set</span>
                      )}
                    </td>
                    <td className="px-2 py-2">
                      <SiteVisitBadge c={c} empty="—" />
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">{c.status || "—"}</td>
                    <td className="px-2 py-2 whitespace-nowrap">{c.agent || "—"}</td>
                    <td className="max-w-64 px-2 py-2 text-muted-foreground">{c.notes}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}

/** Every row of the sheet, newest entry first, with all its columns. */
function AllEntries({ rows, total }: { rows: Customer[]; total: number }) {
  const sorted = [...rows].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || b.sno - a.sno);
  const cols = ["S.No", "Date", "Customer", "Phone", "Property type", "BHK", "Location", "Budget", "Sq ft", "Status", "Call", "Follow-up", "Site visit", "Visit feedback", "Handled by", "Notes", "Last updated"];
  return (
    <Card id="all-entries" className="gap-3">
      <CardHeader>
        <CardTitle className="text-base">
          All entries{" "}
          <span className="font-normal text-muted-foreground">({rows.length === total ? total : `${rows.length} of ${total}`})</span>
        </CardTitle>
        <CardDescription>Everything in the Customers sheet, hot, warm, cold and closed. Newest entry first.</CardDescription>
      </CardHeader>
      <CardContent>
        {sorted.length === 0 ? (
          <p className="text-sm text-muted-foreground">{total === 0 ? "The sheet has no entries yet." : "No entries match."}</p>
        ) : (
          <div className="max-h-[36rem] overflow-auto rounded-md border">
            <table className="w-full min-w-[96rem] text-sm">
              <thead className="sticky top-0 z-10 bg-muted">
                <tr className="text-left text-muted-foreground">
                  {cols.map((h) => (
                    <th key={h} className="px-2 py-2 font-medium whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted.map((c) => (
                  <tr key={c.sno} className="border-t align-top">
                    <td className="px-2 py-2 text-muted-foreground tabular-nums">{c.sno}</td>
                    <td className="px-2 py-2 whitespace-nowrap">{c.date ? fmtDate(c.date) : "—"}</td>
                    <td className="px-2 py-2 font-medium whitespace-nowrap">{c.name}</td>
                    <td className="px-2 py-2 whitespace-nowrap">{c.phone ? <a href={`tel:${c.phone.replace(/\s/g, "")}`}>{c.phone}</a> : "—"}</td>
                    <td className="px-2 py-2 whitespace-nowrap">{c.type || "—"}</td>
                    <td className="px-2 py-2 whitespace-nowrap">{c.bhk || "—"}</td>
                    <td className="px-2 py-2">{c.location || "—"}</td>
                    <td className="px-2 py-2 text-right whitespace-nowrap tabular-nums">{c.budget ? lakhs(c.budget) : "—"}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{c.sqft ? c.sqft.toLocaleString("en-IN") : "—"}</td>
                    <td className="px-2 py-2 whitespace-nowrap">{c.status || "—"}</td>
                    <td className="px-2 py-2">
                      <CallBadge call={c.call} />
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">{c.followUp ? fmtWhen(c) : "—"}</td>
                    <td className="px-2 py-2">
                      <SiteVisitBadge c={c} empty="—" />
                    </td>
                    <td className="max-w-60 min-w-40 px-2 py-2 text-muted-foreground">{c.visitFeedback}</td>
                    <td className="px-2 py-2 whitespace-nowrap">{c.agent || "—"}</td>
                    <td className="max-w-72 px-2 py-2 text-muted-foreground">{c.notes}</td>
                    <td className="px-2 py-2 text-xs whitespace-nowrap text-muted-foreground">{c.lastUpdated}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

