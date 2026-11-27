"use client";

import { useMemo, useState } from "react";
import { Kanban, LogOut, Rows3, Search } from "lucide-react";

import { signOut } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LEAD_STATUSES, type Lead, type LeadStatus } from "@/lib/leads";
import { cn } from "@/lib/utils";

import { KanbanBoard } from "./kanban-board";
import { LeadSheet } from "./lead-sheet";
import { LeadsTable } from "./leads-table";
import { SummaryCards } from "./summary-cards";

type Filter = "All" | LeadStatus;
type View = "board" | "table";

type Props = {
  leads: Lead[];
  userEmail?: string;
  loadError?: string;
};

export function CrmDashboard({ leads, userEmail, loadError }: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("All");
  const [view, setView] = useState<View>("board");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");
    return leads.filter((l) => {
      if (filter !== "All" && l.status !== filter) return false;
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        (l.property_interest ?? "").toLowerCase().includes(q) ||
        (l.phone ?? "").toLowerCase().includes(q) ||
        (qDigits.length >= 3 && (l.phone ?? "").replace(/\D/g, "").includes(qDigits))
      );
    });
  }, [leads, query, filter]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { All: leads.length } as Record<Filter, number>;
    for (const s of LEAD_STATUSES) c[s] = leads.filter((l) => l.status === s).length;
    return c;
  }, [leads]);

  // Look the lead up from fresh props so the drawer reflects saved changes.
  const selected = leads.find((l) => l.id === selectedId) ?? null;

  return (
    <>
      <header className="border-b bg-background">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div>
            <h1 className="font-serif text-xl font-semibold">Leads CRM</h1>
          </div>
          <div className="flex items-center gap-3">
            {userEmail && (
              <span className="hidden text-sm text-muted-foreground sm:inline">{userEmail}</span>
            )}
            <form action={signOut}>
              <Button type="submit" variant="outline" size="sm">
                <LogOut /> Sign out
              </Button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {loadError && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Couldn&apos;t load leads: {loadError}
          </p>
        )}

        <SummaryCards leads={leads} />

        <div className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative sm:max-w-sm sm:flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, phone or property"
                aria-label="Search leads"
                className="bg-background pl-9"
              />
            </div>
            <div
              role="group"
              aria-label="View"
              className="inline-flex self-start rounded-lg border bg-background p-0.5 sm:self-auto"
            >
              {(
                [
                  { value: "board", label: "Pipeline", icon: Kanban },
                  { value: "table", label: "Table", icon: Rows3 },
                ] as const
              ).map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={view === value}
                  onClick={() => setView(value)}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                    view === value
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="size-4" /> {label}
                </button>
              ))}
            </div>
          </div>

          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            {(["All", ...LEAD_STATUSES] as Filter[]).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                  filter === f
                    ? "border-foreground bg-foreground text-background"
                    : "bg-background text-muted-foreground hover:text-foreground"
                )}
              >
                {f}
                <span className="text-xs tabular-nums opacity-70">{counts[f]}</span>
              </button>
            ))}
          </div>
        </div>

        {leads.length === 0 ? (
          <EmptyState title="No leads yet" text="Inquiries from your website forms will appear here." />
        ) : filtered.length === 0 && view === "table" ? (
          <EmptyState title="No matching leads" text="Try a different search or status filter." />
        ) : view === "board" ? (
          <KanbanBoard
            leads={filtered}
            statuses={filter === "All" ? LEAD_STATUSES : [filter]}
            onSelect={setSelectedId}
          />
        ) : (
          <LeadsTable leads={filtered} onSelect={setSelectedId} />
        )}
      </main>

      <LeadSheet lead={selected} onClose={() => setSelectedId(null)} />
    </>
  );
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-xl border border-dashed bg-background px-6 py-16 text-center">
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{text}</p>
    </div>
  );
}
