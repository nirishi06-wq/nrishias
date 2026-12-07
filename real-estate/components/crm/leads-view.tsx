"use client";

import { useMemo, useState } from "react";
import { Kanban, Rows3, Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { displayName, type Profile } from "@/lib/crm";
import { isFollowUpDue, LEAD_STATUSES, PRIORITIES, type Lead, type LeadStatus } from "@/lib/leads";
import { cn } from "@/lib/utils";

import { KanbanBoard } from "./kanban-board";
import { LeadsTable } from "./leads-table";
import { EmptyState } from "./page-header";
import { SummaryCards } from "./summary-cards";

type Filter = "All" | LeadStatus;
type View = "board" | "table";

type Props = {
  leads: Lead[];
  people: Profile[];
  meId: string;
  showOwner: boolean;
};

export function LeadsView({ leads, people, meId, showOwner }: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("All");
  const [owner, setOwner] = useState("all");
  const [priority, setPriority] = useState("all");
  const [view, setView] = useState<View>("board");

  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);

  // Search, owner and priority narrow the list; the status pills count within that.
  const base = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");
    return leads.filter((l) => {
      if (owner === "mine" && l.owner_id !== meId) return false;
      if (owner === "none" && l.owner_id) return false;
      if (owner !== "all" && owner !== "mine" && owner !== "none" && l.owner_id !== owner) return false;
      if (priority === "due" && !isFollowUpDue(l.next_follow_up)) return false;
      if (priority !== "all" && priority !== "due" && l.priority !== priority) return false;
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        (l.email ?? "").toLowerCase().includes(q) ||
        (l.property_interest ?? "").toLowerCase().includes(q) ||
        (l.phone ?? "").toLowerCase().includes(q) ||
        (qDigits.length >= 3 && (l.phone ?? "").replace(/\D/g, "").includes(qDigits))
      );
    });
  }, [leads, query, owner, priority, meId]);

  const filtered = filter === "All" ? base : base.filter((l) => l.status === filter);

  const counts = useMemo(() => {
    const c = { All: base.length } as Record<Filter, number>;
    for (const s of LEAD_STATUSES) c[s] = base.filter((l) => l.status === s).length;
    return c;
  }, [base]);

  return (
    <>
      <SummaryCards leads={leads} />

      <div className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, phone, email or property"
                aria-label="Search leads"
                className="bg-background pl-9"
              />
            </div>
            <div className="flex gap-2">
              {showOwner && (
                <NativeSelect value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="Owner" className="w-40">
                  <option value="all">All owners</option>
                  <option value="mine">My leads</option>
                  <option value="none">Unassigned</option>
                  {people
                    .filter((p) => p.active)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {displayName(p)}
                      </option>
                    ))}
                </NativeSelect>
              )}
              <NativeSelect value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Priority" className="w-40">
                <option value="all">Any priority</option>
                <option value="due">Calls due</option>
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p} calls
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
          <div role="group" aria-label="View" className="inline-flex self-start rounded-lg border bg-background p-0.5">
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
                  view === value ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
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
        <EmptyState title="No leads yet" text="Website inquiries and leads your team adds will appear here." />
      ) : filtered.length === 0 && view === "table" ? (
        <EmptyState title="No matching leads" text="Try a different search or filter." />
      ) : view === "board" ? (
        <KanbanBoard
          leads={filtered}
          statuses={filter === "All" ? LEAD_STATUSES : [filter]}
          people={peopleById}
          showOwner={showOwner}
        />
      ) : (
        <LeadsTable leads={filtered} people={peopleById} showOwner={showOwner} />
      )}
    </>
  );
}
