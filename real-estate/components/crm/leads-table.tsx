import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, isFollowUpDue, type Lead } from "@/lib/leads";
import { cn } from "@/lib/utils";

import { StatusBadge } from "./status-badge";

export function LeadsTable({ leads, onSelect }: { leads: Lead[]; onSelect: (id: string) => void }) {
  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50 hover:bg-muted/50">
            <TableHead className="pl-4">Name</TableHead>
            <TableHead>Phone</TableHead>
            <TableHead className="hidden md:table-cell">Property</TableHead>
            <TableHead className="hidden lg:table-cell">Budget</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="hidden sm:table-cell">Follow-up</TableHead>
            <TableHead className="hidden pr-4 xl:table-cell">Received</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {leads.map((lead) => (
            <TableRow
              key={lead.id}
              tabIndex={0}
              onClick={() => onSelect(lead.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(lead.id);
                }
              }}
              className="cursor-pointer focus-visible:bg-muted focus-visible:outline-none"
            >
              <TableCell className="max-w-48 truncate pl-4 font-medium">
                {lead.name}
                {lead.email && (
                  <span className="block truncate text-xs font-normal text-muted-foreground">
                    {lead.email}
                  </span>
                )}
              </TableCell>
              <TableCell className="text-muted-foreground">{lead.phone ?? "—"}</TableCell>
              <TableCell className="hidden max-w-56 truncate md:table-cell">
                {lead.property_interest ?? "—"}
              </TableCell>
              <TableCell className="hidden text-muted-foreground lg:table-cell">
                {lead.budget ?? "—"}
              </TableCell>
              <TableCell>
                <StatusBadge status={lead.status} />
              </TableCell>
              <TableCell
                className={cn(
                  "hidden sm:table-cell",
                  isFollowUpDue(lead.next_follow_up) ? "font-medium text-destructive" : "text-muted-foreground"
                )}
              >
                {formatDate(lead.next_follow_up)}
              </TableCell>
              <TableCell className="hidden pr-4 text-muted-foreground xl:table-cell">
                {formatDate(lead.created_at, true)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
