import "server-only";

import { followUpGroups, todayIST, type Customer, type DueItem } from "@/lib/customer-sheet";

const lakhs = (n: number) => (n >= 100 ? `₹${(n / 100).toFixed(2).replace(/\.?0+$/, "")} Cr` : `₹${Math.round(n)} L`);
const dayLabel = (iso: string) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

function line({ c, d }: DueItem) {
  const wants = [c.type, c.type === "Flat" ? c.bhk : "", c.location, c.budget ? lakhs(c.budget) : ""].filter(Boolean).join(", ");
  const when = d < 0 ? ` (due ${dayLabel(c.followUp!)})` : "";
  return `• ${c.name} (${c.call || "no call type"})${c.phone ? ` ${c.phone}` : ""}${wants ? ` – ${wants}` : ""}${c.agent ? ` – ${c.agent}` : ""}${when}`;
}

/** The master admin's morning WhatsApp message. Cold calls, closed and lost customers are left out. */
export function morningDigest(customers: Customer[], today = todayIST()) {
  const g = followUpGroups(customers, today);
  const parts = [`*5 Star – follow-ups for ${dayLabel(today)}*`];
  const section = (title: string, items: DueItem[]) => {
    if (items.length) parts.push("", `*${title} (${items.length})*`, ...items.map(line));
  };
  section("Overdue – call now", g.overdue);
  section("Today – call as promised", g.today);
  section("Tomorrow – text them a reminder today", g.tomorrow);
  if (g.overdue.length + g.today.length + g.tomorrow.length === 0) parts.push("", "No follow-ups due today or tomorrow.");
  if (g.thisWeek.length) parts.push("", `Later this week: ${g.thisWeek.length}`);
  if (g.noDate) parts.push(`No follow-up date yet: ${g.noDate} hot/warm customer${g.noDate === 1 ? "" : "s"}`);
  parts.push("", "https://crm.5starchennai.com/dashboard");
  return { text: parts.join("\n"), counts: { overdue: g.overdue.length, today: g.today.length, tomorrow: g.tomorrow.length } };
}

/** Sends a WhatsApp message to the admin's own number through CallMeBot (https://www.callmebot.com). */
export async function sendWhatsApp(text: string) {
  const phone = process.env.ADMIN_WHATSAPP_NUMBER;
  const apikey = process.env.CALLMEBOT_APIKEY;
  if (!phone || !apikey) throw new Error("Set ADMIN_WHATSAPP_NUMBER and CALLMEBOT_APIKEY in Vercel.");
  const url = new URL("https://api.callmebot.com/whatsapp.php");
  url.search = new URLSearchParams({ phone, text, apikey }).toString();
  const res = await fetch(url, { cache: "no-store" });
  const body = (await res.text()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (!res.ok || !/queued|sent/i.test(body)) throw new Error(`CallMeBot: ${body.slice(0, 200) || res.status}`);
}
