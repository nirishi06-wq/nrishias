import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LogOut, Search } from "lucide-react";

import { dashboardSignOut } from "@/app/dashboard/actions";
import { AutoRefresh, DashboardLogin } from "@/components/dashboard/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  BHKS,
  BUDGETS,
  CALLS,
  SIZES,
  STATUSES,
  TYPES,
  budgetBand,
  countBy,
  isOpen,
  loadCustomers,
  sizeBand,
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
          <p className="text-sm text-muted-foreground">Live from the “Customers” Google Sheet.</p>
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
const lakhs = (n: number) => (n >= 100 ? `₹${(n / 100).toFixed(2).replace(/\.?0+$/, "")} Cr` : `₹${Math.round(n)} L`);
const avg = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const daysAgo = (iso: string | null) => (iso ? (Date.now() - new Date(iso + "T00:00:00+05:30").getTime()) / 86_400_000 : Infinity);

function Dashboard({ all, filters, via }: { all: Customer[]; filters: Filters; via: "api" | "csv" | "published" }) {
  const q = filters.q.toLowerCase();
  const rows = all.filter(
    (c) =>
      (!filters.type || c.type === filters.type) &&
      (!filters.loc || c.location === filters.loc) &&
      (!filters.call || c.call === filters.call) &&
      (!q || [c.name, c.phone, c.email, c.location, c.agent, c.notes].some((s) => s.toLowerCase().includes(q))),
  );
  const locations = [...new Set(all.map((c) => c.location).filter(Boolean))].sort();
  const types = [...new Set([...TYPES, ...all.map((c) => c.type).filter(Boolean)])];
  const avgBudget = avg(rows.map((c) => c.budget));
  const avgSqft = avg(rows.map((c) => c.sqft));
  const flats = rows.filter((c) => c.type === "Flat");
  const filtered = Boolean(filters.type || filters.loc || filters.call || filters.q);

  const kpis = [
    { label: "Customers", value: rows.length.toLocaleString("en-IN") },
    { label: "New in last 7 days", value: rows.filter((c) => daysAgo(c.date) < 7).length },
    { label: "Open", value: rows.filter(isOpen).length },
    { label: "Hot", value: rows.filter((c) => c.call === "Hot").length },
    { label: "Closed", value: rows.filter((c) => c.status === "Closed").length },
    { label: "Average budget", value: avgBudget ? lakhs(avgBudget) : "—" },
    { label: "Average size", value: avgSqft ? `${Math.round(avgSqft).toLocaleString("en-IN")} sq ft` : "—" },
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
          <option value="">Hot, warm and cold</option>
          {CALLS.map((c) => (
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
              <p className="mt-1 text-xl font-semibold tabular-nums">{k.value}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Bars title="Property type" data={countBy(rows, (c) => c.type, TYPES)} />
        <Bars title="Call type" data={countBy(rows, (c) => c.call, CALLS)} tone="call" />
        <Bars title="BHK (flats only)" data={countBy(flats, (c) => c.bhk, BHKS)} />
        <Bars title="Budget" data={countBy(rows, (c) => budgetBand(c.budget), BUDGETS)} />
        <Bars title="Size (sq ft)" data={countBy(rows, (c) => sizeBand(c.sqft), SIZES)} />
        <Bars title="Status" data={countBy(rows, (c) => c.status, STATUSES)} />
        <Bars title="Top locations" data={countBy(rows, (c) => c.location, [], 10)} />
        <Bars title="Handled by" data={countBy(rows, (c) => c.agent, [], 10)} />
        <Matrix rows={rows} />
      </section>

      <CustomerList rows={rows} total={all.length} />

      <p className="text-center text-xs text-muted-foreground">
        {via === "published"
          ? "Read from the published copy of the sheet; Google can take up to 5 minutes to publish an edit."
          : "Read straight from Google Sheets; updates every minute."}
      </p>
    </>
  );
}

const CALL_COLOURS: Record<string, string> = { Hot: "bg-red-500", Warm: "bg-amber-500", Cold: "bg-sky-500" };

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

function CustomerList({ rows, total }: { rows: Customer[]; total: number }) {
  const sorted = [...rows].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || b.sno - a.sno);
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="text-base">
          Customers <span className="font-normal text-muted-foreground">({rows.length === total ? total : `${rows.length} of ${total}`})</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        {sorted.length === 0 ? (
          <p className="text-sm text-muted-foreground">No customers match.</p>
        ) : (
          <table className="w-full min-w-[56rem] text-sm">
            <thead>
              <tr className="text-left text-muted-foreground">
                {["Date", "Customer", "Phone", "Wants", "Location", "Budget", "Sq ft", "Status", "Call", "Handled by", "Notes"].map((h) => (
                  <th key={h} className="px-2 py-1.5 font-medium whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((c) => (
                <tr key={c.sno} className="border-t align-top">
                  <td className="px-2 py-2 whitespace-nowrap tabular-nums">
                    {c.date ? new Date(c.date + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "—"}
                  </td>
                  <td className="px-2 py-2 font-medium">{c.name}</td>
                  <td className="px-2 py-2 whitespace-nowrap">{c.phone ? <a href={`tel:${c.phone.replace(/\s/g, "")}`}>{c.phone}</a> : "—"}</td>
                  <td className="px-2 py-2 whitespace-nowrap">{[c.type, c.type === "Flat" ? c.bhk : ""].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="px-2 py-2">{c.location || "—"}</td>
                  <td className="px-2 py-2 text-right whitespace-nowrap tabular-nums">{c.budget ? lakhs(c.budget) : "—"}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{c.sqft ? c.sqft.toLocaleString("en-IN") : "—"}</td>
                  <td className="px-2 py-2 whitespace-nowrap">{c.status || "—"}</td>
                  <td className="px-2 py-2">
                    {c.call ? (
                      <Badge variant="outline" className="gap-1.5">
                        <span className={`size-2 rounded-full ${CALL_COLOURS[c.call] ?? "bg-muted-foreground"}`} />
                        {c.call}
                      </Badge>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap">{c.agent || "—"}</td>
                  <td className="max-w-64 px-2 py-2 text-muted-foreground">{c.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
