import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LogOut, MessageCircle, Phone, Search } from "lucide-react";

import { dashboardSignOut } from "@/app/dashboard/actions";
import { AutoRefresh, DashboardLogin } from "@/components/dashboard/client";
import { DashboardNav } from "@/components/dashboard/nav";
import { CallBadge, SiteVisitBadge, fmtDate, followUpText, lakhs, relDay, waNumber, wants } from "@/components/dashboard/parts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { CALLS, daysFromToday, fmtTime, isOpen, loadCustomers, todayIST, type Customer } from "@/lib/customer-sheet";
import { isSignedIn } from "@/lib/dashboard-auth";

export const metadata: Metadata = {
  title: "Follow-ups",
  robots: { index: false, follow: false },
};

type Filters = { when: string; call: string; agent: string; q: string };
type Item = { c: Customer; d: number };

const WHEN = [
  { value: "", label: "All follow-ups" },
  { value: "due", label: "Overdue and today" },
  { value: "week", label: "Next 7 days" },
] as const;

const GROUPS = [
  { key: "overdue", title: "Overdue", hint: "Call them now", tone: "border-l-red-500", test: (d: number) => d < 0 },
  { key: "today", title: "Today", hint: "Call as promised", tone: "border-l-orange-500", test: (d: number) => d === 0 },
  { key: "tomorrow", title: "Tomorrow", hint: "Text them a reminder today", tone: "border-l-amber-400", test: (d: number) => d === 1 },
  { key: "week", title: "Later this week", hint: "In 2 to 7 days", tone: "border-l-slate-400", test: (d: number) => d >= 2 && d <= 7 },
  { key: "later", title: "Later", hint: "More than a week away", tone: "border-l-slate-200", test: (d: number) => d > 7 },
] as const;

const CALL_ORDER: Record<string, number> = { Hot: 0, Warm: 1, Cold: 2 };

export default function FollowUpsPage({ searchParams }: PageProps<"/dashboard/follow-ups">) {
  return (
    <main className="min-h-dvh bg-muted/40">
      <Suspense fallback={<p className="p-8 text-sm text-muted-foreground">Loading…</p>}>
        <Gate searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Gate({ searchParams }: { searchParams: PageProps<"/dashboard/follow-ups">["searchParams"] }) {
  if (!(await isSignedIn())) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-sm items-center px-4">
        <Card className="w-full">
          <CardHeader>
            <CardTitle className="font-serif text-2xl">5 Star Real Estate</CardTitle>
            <CardDescription>Follow-ups. Enter the password to continue.</CardDescription>
          </CardHeader>
          <CardContent>
            <DashboardLogin next="/dashboard/follow-ups" />
          </CardContent>
        </Card>
      </div>
    );
  }

  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v ?? "").trim();
  const filters: Filters = { when: one(sp.when), call: one(sp.call), agent: one(sp.agent), q: one(sp.q) };
  const result = await loadCustomers();
  const today = todayIST();
  const dueNow = result.ok
    ? result.customers.filter((c) => c.followUp && isOpen(c) && daysFromToday(c.followUp, today) <= 0).length
    : 0;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold sm:text-3xl">Follow-ups</h1>
          <p className="text-sm text-muted-foreground">Every customer with a follow-up date, live from the “Customers” Google Sheet.</p>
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

      <DashboardNav current="/dashboard/follow-ups" followUpsDue={dueNow} />

      {result.ok ? (
        <FollowUps all={result.customers} filters={filters} today={today} />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Could not read the Google Sheet</CardTitle>
            <CardDescription>{result.message}</CardDescription>
          </CardHeader>
        </Card>
      )}
    </div>
  );
}

function FollowUps({ all, filters, today }: { all: Customer[]; filters: Filters; today: string }) {
  // Every open customer with a follow-up date, cold calls included; closed and lost are done.
  const scheduled: Item[] = all
    .filter((c) => c.followUp && isOpen(c))
    .map((c) => ({ c, d: daysFromToday(c.followUp!, today) }));
  const agents = [...new Set(scheduled.map(({ c }) => c.agent).filter(Boolean))].sort();
  const q = filters.q.toLowerCase();
  const items = scheduled
    .filter(
      ({ c, d }) =>
        (!filters.call || c.call === filters.call) &&
        (!filters.agent || c.agent === filters.agent) &&
        (filters.when !== "due" || d <= 0) &&
        (filters.when !== "week" || d <= 7) &&
        (!q || [c.name, c.phone, c.location, c.agent, c.notes, c.type].some((s) => s.toLowerCase().includes(q))),
    )
    .sort(
      (a, b) =>
        a.d - b.d ||
        (a.c.followUpTime ?? "99").localeCompare(b.c.followUpTime ?? "99") ||
        (CALL_ORDER[a.c.call] ?? 3) - (CALL_ORDER[b.c.call] ?? 3) ||
        a.c.sno - b.c.sno,
    );
  const filtered = Boolean(filters.when || filters.call || filters.agent || filters.q);
  const noDate = all.filter((c) => !c.followUp && isOpen(c) && c.call !== "Cold").length;
  const closedWithDate = all.filter((c) => c.followUp && !isOpen(c)).length;

  const counts = GROUPS.map((g) => ({ ...g, n: items.filter((x) => g.test(x.d)).length }));

  return (
    <>
      <form method="get" className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_2fr_auto_auto]">
        <NativeSelect name="when" defaultValue={filters.when} aria-label="When">
          {WHEN.map((w) => (
            <option key={w.value} value={w.value}>
              {w.label}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect name="call" defaultValue={filters.call} aria-label="Call type">
          <option value="">All call types</option>
          {CALLS.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </NativeSelect>
        <NativeSelect name="agent" defaultValue={filters.agent} aria-label="Handled by">
          <option value="">Everyone</option>
          {agents.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </NativeSelect>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" defaultValue={filters.q} placeholder="Search name, phone, location, notes…" className="pl-8" />
        </div>
        <Button type="submit">Apply</Button>
        {filtered && (
          <Button variant="ghost" asChild>
            <Link href="/dashboard/follow-ups">Clear</Link>
          </Button>
        )}
      </form>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {counts.map((g) => (
          <a key={g.key} href={`#${g.key}`} className="block">
            <Card className={`gap-1 border-l-4 py-4 ${g.tone}`}>
              <CardContent className="px-4">
                <p className="text-xs text-muted-foreground">{g.title}</p>
                <p className={`mt-1 text-xl font-semibold tabular-nums ${g.key === "overdue" && g.n ? "text-red-600" : ""}`}>{g.n}</p>
              </CardContent>
            </Card>
          </a>
        ))}
      </section>

      {items.length === 0 ? (
        <Card className="py-6">
          <CardContent className="text-sm text-muted-foreground">
            {scheduled.length === 0 ? "No customer has a follow-up date yet. Add one in the sheet's “Follow-up date” column." : "No follow-ups match."}
          </CardContent>
        </Card>
      ) : (
        counts
          .filter((g) => g.n > 0)
          .map((g) => <Group key={g.key} id={g.key} title={g.title} hint={g.hint} tone={g.tone} items={items.filter((x) => g.test(x.d))} />)
      )}

      <p className="text-center text-xs text-muted-foreground">
        {noDate > 0 && `${noDate} open hot or warm customer${noDate === 1 ? " has" : "s have"} no follow-up date yet. `}
        {closedWithDate > 0 && `${closedWithDate} closed or lost customer${closedWithDate === 1 ? " is" : "s are"} left out. `}
        Add the time in the sheet&apos;s “Follow-up time” column. Updates every few seconds.
      </p>
    </>
  );
}

const COLUMNS = ["Follow-up", "Time", "Call type", "Customer", "Phone", "Location", "Looking for", "Budget", "Sq ft", "Status", "Site visit", "Handled by", "Notes", "Entered on", ""];

function Group({ id, title, hint, tone, items }: { id: string; title: string; hint: string; tone: string; items: Item[] }) {
  return (
    <section id={id} className="scroll-mt-4 space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 className="font-serif text-xl font-semibold">
          {title} <span className="text-base font-normal text-muted-foreground tabular-nums">({items.length})</span>
        </h2>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>

      {/* Phones, tablets and small laptops: one card per follow-up. */}
      <div className="grid gap-3 sm:grid-cols-2 xl:hidden">
        {items.map((x) => (
          <FollowUpCard key={x.c.sno} item={x} tone={tone} />
        ))}
      </div>

      {/* Wide screens: one row per follow-up. */}
      <Card className={`hidden border-l-4 py-0 xl:block ${tone}`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/60">
              <tr className="text-left text-muted-foreground">
                {COLUMNS.map((h, i) => (
                  <th key={i} className="px-1.5 py-2 font-medium whitespace-nowrap first:pl-4">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map(({ c, d }) => (
                <tr key={c.sno} className="border-t align-top">
                  <td className="py-2 pr-1.5 pl-4 whitespace-nowrap">
                    <span className={d < 0 ? "font-medium text-red-600" : "font-medium"}>{fmtDate(c.followUp!)}</span>
                    <span className={`block text-xs ${d < 0 ? "text-red-600" : "text-muted-foreground"}`}>{relDay(d)}</span>
                  </td>
                  <td className="px-1.5 py-2 whitespace-nowrap">{c.followUpTime ? fmtTime(c.followUpTime) : <span className="text-muted-foreground">Not set</span>}</td>
                  <td className="px-1.5 py-2">
                    <CallBadge call={c.call} />
                  </td>
                  <td className="min-w-28 px-1.5 py-2 font-medium">{c.name}</td>
                  <td className="px-1.5 py-2 whitespace-nowrap">{c.phone || "—"}</td>
                  <td className="px-1.5 py-2">{c.location || "—"}</td>
                  <td className="min-w-24 px-1.5 py-2">{wants(c) || "—"}</td>
                  <td className="px-1.5 py-2 text-right whitespace-nowrap tabular-nums">{c.budget ? lakhs(c.budget) : "—"}</td>
                  <td className="px-1.5 py-2 text-right tabular-nums">{c.sqft ? c.sqft.toLocaleString("en-IN") : "—"}</td>
                  <td className="px-1.5 py-2 whitespace-nowrap">{c.status || "—"}</td>
                  <td className="px-1.5 py-2">
                    <SiteVisitBadge c={c} empty="—" />
                  </td>
                  <td className="px-1.5 py-2 whitespace-nowrap">{c.agent || "—"}</td>
                  <td className="max-w-52 min-w-28 px-1.5 py-2 text-muted-foreground">{c.notes}</td>
                  <td className="px-1.5 py-2 text-muted-foreground">{c.date ? fmtDate(c.date) : "—"}</td>
                  <td className="py-2 pr-4 pl-1.5">
                    <Contact c={c} d={d} compact />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </section>
  );
}

function FollowUpCard({ item: { c, d }, tone }: { item: Item; tone: string }) {
  const rows: [string, string][] = [
    ["Location", c.location],
    ["Looking for", wants(c)],
    ["Budget", c.budget ? lakhs(c.budget) : ""],
    ["Sq ft", c.sqft ? c.sqft.toLocaleString("en-IN") : ""],
    ["Status", c.status],
    ["Site visit", [c.siteVisit, c.siteVisit !== "Not yet" && c.siteVisitDate ? fmtDate(c.siteVisitDate) : ""].filter(Boolean).join(" · ")],
    ["Visit feedback", c.visitFeedback],
    ["Handled by", c.agent],
    ["Phone", c.phone],
    ["Entered on", c.date ? fmtDate(c.date) : ""],
  ];
  return (
    <Card className={`gap-3 border-l-4 py-4 ${tone}`}>
      <CardContent className="space-y-3 px-4 text-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className={`font-semibold ${d < 0 ? "text-red-600" : ""}`}>
              {fmtDate(c.followUp!)} · {c.followUpTime ? fmtTime(c.followUpTime) : "No time set"}
            </p>
            <p className={`text-xs ${d < 0 ? "text-red-600" : "text-muted-foreground"}`}>{relDay(d)}</p>
          </div>
          <CallBadge call={c.call} />
        </div>
        <p className="text-base font-medium">{c.name}</p>
        <dl className="grid grid-cols-[6.5rem_1fr] gap-x-2 gap-y-1">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd>{v || "—"}</dd>
            </div>
          ))}
        </dl>
        {c.notes && <p className="text-muted-foreground italic">{c.notes}</p>}
        <Contact c={c} d={d} />
      </CardContent>
    </Card>
  );
}

function Contact({ c, d, compact = false }: { c: Customer; d: number; compact?: boolean }) {
  const wa = waNumber(c.phone);
  if (!wa) return <p className="text-xs text-muted-foreground">No phone number</p>;
  const size = compact ? "icon" : "sm";
  return (
    <div className="flex gap-2">
      <Button size={size} variant="outline" asChild>
        <a href={`tel:+${wa}`} title={`Call ${c.name}`} aria-label={`Call ${c.name}`}>
          <Phone /> {!compact && "Call"}
        </a>
      </Button>
      <Button size={size} variant="outline" asChild>
        <a
          href={`https://wa.me/${wa}?text=${encodeURIComponent(followUpText(c, d))}`}
          target="_blank"
          rel="noreferrer"
          title={`WhatsApp ${c.name}`}
          aria-label={`WhatsApp ${c.name}`}
        >
          <MessageCircle /> {!compact && "WhatsApp"}
        </a>
      </Button>
    </div>
  );
}
