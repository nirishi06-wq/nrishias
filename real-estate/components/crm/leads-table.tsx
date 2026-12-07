"use client";

import { useRouter } from "next/navigation";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { displayName, type Profile } from "@/lib/crm";
import { formatDate, isFollowUpDue, type Lead } from "@/lib/leads";
import { cn } from "@/lib/utils";

import { Avatar, PriorityBadge } from "./badges";
import { StatusBadge } from "./status-badge";

export function LeadsTable({
  leads,
  people,
  showOwner,
}: {
  leads: Lead[];
  people: Map<string, Profile>;
  showOwner: boolean;
}) {
  const router = useRouter();
  const open = (id: string) => router.push(`/admin/leads/${id}`);

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50 hover:bg-muted/50">
            <TableHead className="pl-4">Name</TableHead>
            <TableHead>Phone</TableHead>
            <TableHead className="hidden md:table-cell">Property</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="hidden sm:table-cell">Priority</TableHead>
            <TableHead className="hidden sm:table-cell">Next call</TableHead>
            {showOwner && <TableHead className="hidden lg:table-cell">Owner</TableHead>}
            <TableHead className="hidden pr-4 xl:table-cell">Source</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {leads.map((lead) => {
            const owner = lead.owner_id ? people.get(lead.owner_id) : null;
            return (
              <TableRow
                key={lead.id}
                tabIndex={0}
                role="link"
                onClick={() => open(lead.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") open(lead.id);
                }}
                className="cursor-pointer focus-visible:bg-muted focus-visible:outline-none"
              >
                <TableCell className="max-w-48 truncate pl-4 font-medium">
                  {lead.name}
                  {lead.email && (
                    <span className="block truncate text-xs font-normal text-muted-foreground">{lead.email}</span>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground">{lead.phone ?? "—"}</TableCell>
                <TableCell className="hidden max-w-56 truncate md:table-cell">{lead.property_interest ?? "—"}</TableCell>
                <TableCell>
                  <StatusBadge status={lead.status} />
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  {lead.priority ? <PriorityBadge priority={lead.priority} /> : <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell
                  className={cn(
                    "hidden sm:table-cell",
                    isFollowUpDue(lead.next_follow_up) ? "font-medium text-destructive" : "text-muted-foreground"
                  )}
                >
                  {formatDate(lead.next_follow_up)}
                </TableCell>
                {showOwner && (
                  <TableCell className="hidden lg:table-cell">
                    <span className="flex items-center gap-2 text-sm">
                      <Avatar profile={owner} />
                      <span className={cn("truncate", !owner && "text-muted-foreground")}>{displayName(owner)}</span>
                    </span>
                  </TableCell>
                )}
                <TableCell className="hidden pr-4 text-muted-foreground xl:table-cell">{lead.source}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
