import Link from "next/link";
import { CalendarClock, Phone } from "lucide-react";

import { displayName, type Profile } from "@/lib/crm";
import { formatDate, isFollowUpDue, STATUS_STYLES, type Lead, type LeadStatus } from "@/lib/leads";
import { cn } from "@/lib/utils";

import { Avatar, PriorityBadge } from "./badges";

type Props = {
  leads: Lead[];
  statuses: readonly LeadStatus[];
  people: Map<string, Profile>;
  showOwner: boolean;
};

export function KanbanBoard({ leads, statuses, people, showOwner }: Props) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
      <div
        className={cn(
          "grid snap-x snap-mandatory auto-cols-[minmax(17rem,1fr)] grid-flow-col gap-4",
          statuses.length === 1 && "auto-cols-[minmax(17rem,28rem)]"
        )}
      >
        {statuses.map((status) => {
          const items = leads.filter((l) => l.status === status);
          return (
            <section key={status} aria-label={status} className="flex snap-start flex-col rounded-xl border bg-muted/50">
              <header className="flex items-center justify-between px-3 py-2.5">
                <h3 className="flex items-center gap-2 text-sm font-medium">
                  <span className={cn("size-2 rounded-full", STATUS_STYLES[status].dot)} />
                  {status}
                </h3>
                <span className="rounded-full bg-background px-2 text-xs text-muted-foreground tabular-nums">
                  {items.length}
                </span>
              </header>
              <div className="flex min-h-24 flex-col gap-2 px-2 pb-2">
                {items.length === 0 && <p className="px-2 py-6 text-center text-xs text-muted-foreground">No leads</p>}
                {items.map((lead) => {
                  const owner = lead.owner_id ? people.get(lead.owner_id) : null;
                  return (
                    <Link
                      key={lead.id}
                      href={`/admin/leads/${lead.id}`}
                      className="rounded-lg border bg-card p-3 text-left shadow-xs transition hover:border-ring/60 hover:shadow-sm focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate font-medium">{lead.name}</p>
                        <PriorityBadge priority={lead.priority} />
                      </div>
                      {lead.property_interest && (
                        <p className="mt-0.5 truncate text-sm text-muted-foreground">{lead.property_interest}</p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        {lead.phone && (
                          <span className="flex items-center gap-1">
                            <Phone className="size-3" /> {lead.phone}
                          </span>
                        )}
                        {lead.budget && <span>{lead.budget}</span>}
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        {lead.next_follow_up ? (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs",
                              isFollowUpDue(lead.next_follow_up)
                                ? "bg-destructive/10 text-destructive"
                                : "bg-muted text-muted-foreground"
                            )}
                          >
                            <CalendarClock className="size-3" />
                            Call {formatDate(lead.next_follow_up)}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">{formatDate(lead.created_at)}</span>
                        )}
                        {showOwner && (
                          <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                            <Avatar profile={owner} className="size-5" />
                            <span className="truncate">{displayName(owner)}</span>
                          </span>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
