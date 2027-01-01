import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CheckCircle2, LogOut, MessageCircle, Pencil, Phone, Search } from "lucide-react";

import { agentSignOut } from "@/app/agent/actions";
import { AgentSignIn } from "@/components/agent/sign-in";
import { AutoRefresh } from "@/components/dashboard/client";
import { CallBadge, SiteVisitBadge, fmtDate, fmtWhen, followUpText, lakhs, relDay, waNumber, wants } from "@/components/dashboard/parts";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { currentAgent, isAgent, type Agent } from "@/lib/agent-auth";
import { sheetWritable } from "@/lib/crm-write";
import { daysFromToday, isOpen, loadCustomers, todayIST, type Customer } from "@/lib/customer-sheet";

export const metadata: Metadata = {
  title: "Employee dashboard",
  robots: { index: false, follow: false },
};

const VIEWS = [
  { value: "", label: "All" },
  { value: "due", label: "Follow-ups due" },
  { value: "visits", label: "Site visits" },
  { value: "hot", label: "Hot" },
] as const;

export default function AgentPage({ searchParams }: PageProps<"/agent">) {
  return (
    <main className="min-h-dvh bg-muted/40">
      <Suspense fallback={<p className="p-8 text-sm text-muted-foreground">Loading…</p>}>
        <Gate searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Gate({ searchParams }: { searchParams: PageProps<"/agent">["searchParams"] }) {
  const agent = await currentAgent();
  if (!agent) return <AgentSignIn />;

  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v ?? "").trim();
  const view = one(sp.view);
  const q = one(sp.q);
  const saved = one(sp.saved);
  const result = await loadCustomers();

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold">Hi, {agent.name}</h1>
          <p className="text-sm text-muted-foreground">Your customers, follow-ups and site visits.</p>
        </div>
        <div className="flex items-center gap-2">
          {result.ok && <AutoRefresh fetchedAt={result.fetchedAt.toISOString()} />}
          <form action={agentSignOut}>
            <Button variant="ghost" size="sm" type="submit">
              <LogOut /> Sign out
            </Button>
          </form>
        </div>
      </header>

      {saved && (
        <p role="status" className="flex items-center gap-2 rounded-md border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800">
          <CheckCircle2 className="size-4 shrink-0" /> Saved {saved} to the Google Sheet. The master dashboard shows it too.
        </p>
      )}
      {!sheetWritable() && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Saving from this page isn&apos;t switched on yet. Until it is, update customers in the Google Sheet.
        </p>
      )}

      {result.ok ? (
        <Work agent={agent} all={result.customers} view={view} q={q} />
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

function Work({ agent, all, view, q }: { agent: Agent; all: Customer[]; view: string; q: string }) {
  const today = todayIST();
  const mine = all.filter((c) => !c.agent || isAgent(c.agent, agent));
  const dayOf = (c: Customer) => (c.followUp ? daysFromToday(c.followUp, today) : null);

  const due = mine
    .filter((c) => isOpen(c) && c.followUp && dayOf(c)! <= 1)
    .sort((a, b) => dayOf(a)! - dayOf(b)! || (a.followUpTime ?? "99").localeCompare(b.followUpTime ?? "99"));
  const upcomingVisits = mine
    .filter((c) => c.siteVisit === "Scheduled" && isOpen(c))
    .sort((a, b) => (a.siteVisitDate ?? "9999").localeCompare(b.siteVisitDate ?? "9999"));
  const visited = mine.filter((c) => c.siteVisit === "Visited");

  const needle = q.toLowerCase();
  const list = mine
    .filter((c) =>
      view === "due" ? due.includes(c) : view === "visits" ? c.siteVisit === "Scheduled" || c.siteVisit === "Visited" : view === "hot" ? c.call === "Hot" : true,
    )
    .filter((c) => !needle || [c.name, c.phone, c.location, c.notes, c.visitFeedback].some((s) => s.toLowerCase().includes(needle)))
    .sort(
      (a, b) =>
        Number(!isOpen(a)) - Number(!isOpen(b)) ||
        (a.followUp ?? "9999").localeCompare(b.followUp ?? "9999") ||
        (a.call === b.call ? 0 : a.call === "Hot" ? -1 : b.call === "Hot" ? 1 : a.call === "Warm" ? -1 : 1) ||
        b.row - a.row,
    );
  const SHOW = 60;

  const kpis = [
    { label: "Overdue follow-ups", value: due.filter((c) => dayOf(c)! < 0).length, tone: "text-red-600", href: "?view=due" },
    { label: "Follow up today", value: due.filter((c) => dayOf(c) === 0).length, tone: "text-orange-600", href: "?view=due" },
    { label: "Site visits coming up", value: upcomingVisits.length, tone: "text-sky-700", href: "?view=visits" },
    { label: "Visited", value: visited.length, tone: "text-emerald-700", href: "?view=visits" },
  ];

  return (
    <>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {kpis.map((k) => (
          <Link key={k.label} href={k.href} className="rounded-xl border bg-card p-3 shadow-xs hover:bg-muted/50">
            <p className="text-xs text-muted-foreground">{k.label}</p>
            <p className={`mt-1 text-2xl font-semibold tabular-nums ${k.value ? k.tone : ""}`}>{k.value}</p>
          </Link>
        ))}
      </section>

      {due.length > 0 && (
        <Section title="Follow-ups due" hint="Overdue, today and tomorrow">
          {due.map((c) => (
            <CustomerCard key={c.row} c={c} d={dayOf(c)} />
          ))}
        </Section>
      )}

      {upcomingVisits.length > 0 && (
        <Section title="Upcoming site visits" hint="After the visit, tap Update and mark it Visited">
          {upcomingVisits.map((c) => (
            <CustomerCard key={c.row} c={c} d={dayOf(c)} />
          ))}
        </Section>
      )}

      <section className="space-y-3">
        <h2 className="font-serif text-xl font-semibold">My customers</h2>
        <form method="get" className="flex gap-2">
          {view && <input type="hidden" name="view" value={view} />}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" defaultValue={q} placeholder="Search name, phone, area, notes…" className="h-10 pl-8" />
          </div>
          <Button type="submit" className="h-10">
            Search
          </Button>
        </form>
        <nav aria-label="Show" className="flex gap-2 overflow-x-auto pb-1">
          {VIEWS.map((v) => {
            const on = view === v.value;
            const href = `/agent?${new URLSearchParams({ ...(v.value && { view: v.value }), ...(q && { q }) })}`;
            return (
              <Link
                key={v.value}
                href={href}
                aria-current={on ? "page" : undefined}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted"}`}
              >
                {v.label}
              </Link>
            );
          })}
        </nav>
        {list.length === 0 ? (
          <p className="rounded-md border bg-background p-4 text-sm text-muted-foreground">No customers match.</p>
        ) : (
          <div className="space-y-3">
            {list.slice(0, SHOW).map((c) => (
              <CustomerCard key={c.row} c={c} d={dayOf(c)} />
            ))}
            {list.length > SHOW && (
              <p className="text-center text-xs text-muted-foreground">
                Showing {SHOW} of {list.length}. Search to find the others.
              </p>
            )}
          </div>
        )}
      </section>
    </>
  );
}

function Section({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-serif text-xl font-semibold">{title}</h2>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function CustomerCard({ c, d }: { c: Customer; d: number | null }) {
  const wa = waNumber(c.phone);
  const details = [wants(c), c.location, c.budget ? lakhs(c.budget) : ""].filter(Boolean);
  return (
    <article className="rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-medium">{c.name}</p>
          <p className="text-sm text-muted-foreground">{details.join(" · ") || "No requirements filled in"}</p>
        </div>
        <CallBadge call={c.call} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <SiteVisitBadge c={c} />
        {c.followUp ? (
          <span className={d !== null && d < 0 && isOpen(c) ? "font-medium text-red-600" : d === 0 ? "font-medium text-orange-600" : ""}>
            Follow-up {fmtWhen(c)}
            {isOpen(c) && d !== null && d <= 1 ? ` · ${relDay(d)}` : ""}
          </span>
        ) : (
          <span className="text-muted-foreground">No follow-up set</span>
        )}
        {c.status && <span className="text-muted-foreground">{c.status}</span>}
      </div>
      {(c.visitFeedback || c.notes) && (
        <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
          {c.visitFeedback ? `Visit: ${c.visitFeedback}` : c.notes}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <Button size="sm" asChild className="flex-1">
          <Link href={`/agent/customer/${c.row}`}>
            <Pencil /> Update
          </Link>
        </Button>
        {wa && (
          <>
            <Button size="sm" variant="outline" asChild aria-label={`Call ${c.name}`}>
              <a href={`tel:+${wa}`}>
                <Phone /> Call
              </a>
            </Button>
            <Button size="sm" variant="outline" asChild aria-label={`WhatsApp ${c.name}`}>
              <a href={`https://wa.me/${wa}?text=${encodeURIComponent(followUpText(c, d ?? 0))}`} target="_blank" rel="noreferrer">
                <MessageCircle /> WhatsApp
              </a>
            </Button>
          </>
        )}
      </div>
      {c.lastUpdated && <p className="mt-2 text-[11px] text-muted-foreground">Last updated {c.lastUpdated}</p>}
      {!c.lastUpdated && c.date && <p className="mt-2 text-[11px] text-muted-foreground">Entered {fmtDate(c.date)}</p>}
    </article>
  );
}
