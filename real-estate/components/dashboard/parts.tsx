import { Badge } from "@/components/ui/badge";
import { fmtTime, type Customer } from "@/lib/customer-sheet";

/** Shared by the dashboard's pages. */
export const lakhs = (n: number) => (n >= 100 ? `₹${(n / 100).toFixed(2).replace(/\.?0+$/, "")} Cr` : `₹${Math.round(n)} L`);

export const fmtDate = (iso: string) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** "Tue, 22 Dec · 6:30 pm", or just the date when no time is set. */
export const fmtWhen = (c: Customer) => (c.followUp ? [fmtDate(c.followUp), c.followUpTime && fmtTime(c.followUpTime)].filter(Boolean).join(" · ") : "");

export const relDay = (d: number) =>
  d < 0 ? `${-d} day${d === -1 ? "" : "s"} overdue` : d === 0 ? "Today" : d === 1 ? "Tomorrow" : `In ${d} days`;

/** "Flat · 2 BHK" — what the customer is looking for. */
export const wants = (c: Customer) => [c.type, ["Flat", "Rent", "Lease"].includes(c.type) ? c.bhk : ""].filter(Boolean).join(" · ");

/** The phone number as WhatsApp wants it: 91 + the 10 digits. */
export const waNumber = (phone: string) => {
  const d = phone.replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
};

/** The WhatsApp message for a follow-up: a reminder the day before, a check-in on the day or after. */
export function followUpText(c: Customer, d: number) {
  const first = c.name.split(/\s+/)[0];
  const who = c.agent ? `${c.agent} from 5 Star Real Estate` : "5 Star Real Estate";
  const about = [wants(c), c.location && `in ${c.location}`].filter(Boolean).join(" ") || "property";
  const at = c.followUpTime ? ` at ${fmtTime(c.followUpTime)}` : "";
  return d === 1
    ? `Hi ${first}, this is ${who}. Just a reminder that I'll call you tomorrow${at} about the ${about} you're looking for.`
    : `Hi ${first}, this is ${who}, following up as promised about the ${about} you're looking for. Is now a good time to talk?`;
}

export const CALL_COLOURS: Record<string, string> = { Hot: "bg-red-500", Warm: "bg-amber-500", Cold: "bg-sky-500" };

export function CallBadge({ call }: { call: string }) {
  if (!call) return <span className="text-xs text-muted-foreground">Not set</span>;
  return (
    <Badge variant="outline" className="gap-1.5">
      <span className={`size-2 rounded-full ${CALL_COLOURS[call] ?? "bg-muted-foreground"}`} />
      {call}
    </Badge>
  );
}

const VISIT_TONES: Record<string, string> = {
  Visited: "border-emerald-300 bg-emerald-50 text-emerald-800",
  Scheduled: "border-sky-300 bg-sky-50 text-sky-800",
  "Not yet": "text-muted-foreground",
};

/** "Visited · 2 Jan", "Scheduled · Sat, 4 Jan" or "Not yet". Shows nothing when the column is empty. */
export function SiteVisitBadge({ c, empty = null }: { c: Customer; empty?: React.ReactNode }) {
  if (!c.siteVisit) return <>{empty}</>;
  return (
    <Badge variant="outline" className={`whitespace-nowrap ${VISIT_TONES[c.siteVisit] ?? ""}`}>
      {c.siteVisit}
      {c.siteVisitDate && c.siteVisit !== "Not yet" ? ` · ${fmtDate(c.siteVisitDate)}` : ""}
    </Badge>
  );
}
