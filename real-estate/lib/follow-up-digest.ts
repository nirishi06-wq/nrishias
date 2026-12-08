import "server-only";

import { followUpGroups, todayIST, type Customer, type DueItem } from "@/lib/customer-sheet";

/**
 * The master admin's morning follow-up reminder.
 *
 * Sent by email through Resend (RESEND_API_KEY + ADMIN_EMAIL) or, if those are
 * not set, by WhatsApp through CallMeBot (CALLMEBOT_APIKEY + ADMIN_WHATSAPP_NUMBER).
 * Cold calls, closed and lost customers are left out.
 */

const DASHBOARD = "https://crm.5starchennai.com/dashboard";
const lakhs = (n: number) => (n >= 100 ? `₹${(n / 100).toFixed(2).replace(/\.?0+$/, "")} Cr` : `₹${Math.round(n)} L`);
const dayLabel = (iso: string) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const wantsOf = (c: Customer) =>
  [c.type, c.type === "Flat" ? c.bhk : "", c.location, c.budget ? lakhs(c.budget) : "", c.sqft ? `${c.sqft.toLocaleString("en-IN")} sq ft` : ""]
    .filter(Boolean)
    .join(", ");
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const waNumber = (phone: string) => {
  const d = phone.replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
};

export type Digest = {
  subject: string;
  text: string;
  html: string;
  counts: { overdue: number; today: number; tomorrow: number };
};

const SECTIONS = [
  { key: "overdue", title: "Overdue – call now", colour: "#b91c1c" },
  { key: "today", title: "Today – call as promised", colour: "#c2410c" },
  { key: "tomorrow", title: "Tomorrow – text them a reminder today", colour: "#a16207" },
] as const;

export function morningDigest(customers: Customer[], today = todayIST()): Digest {
  const g = followUpGroups(customers, today);
  const counts = { overdue: g.overdue.length, today: g.today.length, tomorrow: g.tomorrow.length };
  const none = counts.overdue + counts.today + counts.tomorrow === 0;

  const subject = none
    ? `5 Star follow-ups, ${dayLabel(today)}: nothing due today or tomorrow`
    : `5 Star follow-ups, ${dayLabel(today)}: ` +
      [
        counts.overdue && `${counts.overdue} overdue`,
        counts.today && `${counts.today} today`,
        counts.tomorrow && `${counts.tomorrow} tomorrow`,
      ]
        .filter(Boolean)
        .join(", ");

  const footer = [
    g.thisWeek.length ? `Later this week: ${plural(g.thisWeek.length, "follow-up")}.` : "",
    g.noDate ? `No follow-up date yet: ${plural(g.noDate, "hot or warm customer")}.` : "",
  ].filter(Boolean);

  // Plain text (WhatsApp, and the text part of the email). *bold* is WhatsApp formatting.
  const line = ({ c, d }: DueItem) => {
    const wants = wantsOf(c);
    return `• ${c.name} (${c.call || "no call type"})${c.phone ? ` ${c.phone}` : ""}${wants ? ` – ${wants}` : ""}${c.agent ? ` – ${c.agent}` : ""}${d < 0 ? ` (was due ${dayLabel(c.followUp!)})` : ""}`;
  };
  const text = [
    `*5 Star – follow-ups for ${dayLabel(today)}*`,
    ...SECTIONS.flatMap((s) => (g[s.key].length ? ["", `*${s.title} (${g[s.key].length})*`, ...g[s.key].map(line)] : [])),
    ...(none ? ["", "No follow-ups due today or tomorrow."] : []),
    ...(footer.length ? ["", ...footer] : []),
    "",
    DASHBOARD,
  ].join("\n");

  // HTML email.
  const card = ({ c, d }: DueItem) => {
    const first = c.name.split(/\s+/)[0];
    const about = [c.type, c.type === "Flat" ? c.bhk : "", c.location && `in ${c.location}`].filter(Boolean).join(" ") || "property";
    const who = c.agent ? `${c.agent} from 5 Star Real Estate` : "5 Star Real Estate";
    const msg =
      d === 1
        ? `Hi ${first}, this is ${who}. Just a reminder that I'll call you tomorrow about the ${about} you're looking for.`
        : `Hi ${first}, this is ${who}, following up as promised about the ${about} you're looking for. Is now a good time to talk?`;
    const wa = c.phone ? waNumber(c.phone) : "";
    const links = wa
      ? `<a href="tel:+${wa}" style="color:#1f3d2b">Call ${esc(c.phone)}</a> &nbsp;·&nbsp; <a href="https://wa.me/${wa}?text=${encodeURIComponent(msg)}" style="color:#1f3d2b">${d === 1 ? "Send WhatsApp reminder" : "WhatsApp"}</a>`
      : `<span style="color:#888">No phone number in the sheet</span>`;
    return `<tr><td style="padding:10px 12px;border-top:1px solid #eee">
      <div style="font-weight:600">${esc(c.name)} <span style="font-weight:400;color:${c.call === "Hot" ? "#b91c1c" : "#a16207"}">· ${esc(c.call || "No call type")}</span></div>
      <div style="color:#444">${esc(wantsOf(c) || "No requirements filled in")}</div>
      <div style="color:#666;font-size:13px">${d < 0 ? `<b style="color:#b91c1c">Was due ${esc(dayLabel(c.followUp!))}</b> · ` : ""}${c.agent ? `Handled by ${esc(c.agent)}` : "No agent set"}${c.notes ? ` · <i>${esc(c.notes)}</i>` : ""}</div>
      <div style="margin-top:4px;font-size:13px">${links}</div>
    </td></tr>`;
  };
  const sectionHtml = SECTIONS.filter((s) => g[s.key].length)
    .map(
      (s) => `<h3 style="margin:20px 0 6px;font-size:15px;color:${s.colour}">${s.title} (${g[s.key].length})</h3>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #eee;border-left:4px solid ${s.colour};border-radius:6px">${g[s.key].map(card).join("")}</table>`,
    )
    .join("");
  const html = `<!doctype html><html><body style="margin:0;background:#f6f5f2">
  <div style="max-width:640px;margin:0 auto;padding:20px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1a1a1a;background:#fff">
    <h2 style="margin:0 0 4px;font-family:Georgia,serif;color:#1f3d2b">5 Star – follow-ups for ${esc(dayLabel(today))}</h2>
    <p style="margin:0;color:#666">Hot and warm customers from the Customers sheet.</p>
    ${none ? `<p style="margin:20px 0;font-size:15px">No follow-ups due today or tomorrow.</p>` : sectionHtml}
    ${footer.length ? `<p style="margin:20px 0 0;color:#444">${footer.map(esc).join("<br>")}</p>` : ""}
    <p style="margin:24px 0 0"><a href="${DASHBOARD}" style="display:inline-block;background:#1f3d2b;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Open the dashboard</a></p>
  </div></body></html>`;

  return { subject, text, html, counts };
}

/** Which way the reminder goes, from the environment variables set in Vercel. */
export function reminderChannel() {
  if (process.env.RESEND_API_KEY && process.env.ADMIN_EMAIL) return "email" as const;
  if (process.env.CALLMEBOT_APIKEY && process.env.ADMIN_WHATSAPP_NUMBER) return "whatsapp" as const;
  return null;
}

export async function sendReminder(d: Pick<Digest, "subject" | "text" | "html">) {
  const channel = reminderChannel();
  if (channel === "email") return sendEmail(d);
  if (channel === "whatsapp") return sendWhatsApp(d.text);
  throw new Error("No reminder channel set. Add RESEND_API_KEY and ADMIN_EMAIL in Vercel.");
}

/** Email through Resend (https://resend.com). Without a verified domain, Resend only delivers to the account's own email. */
async function sendEmail({ subject, text, html }: Pick<Digest, "subject" | "text" | "html">) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: process.env.REMINDER_FROM_EMAIL || "5 Star Reminders <onboarding@resend.dev>",
      to: process.env.ADMIN_EMAIL!.split(",").map((s) => s.trim()).filter(Boolean),
      subject,
      text: text.replace(/\*/g, ""),
      html,
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(`Resend: ${body.message ?? res.status}`);
  }
}

/** WhatsApp to the admin's own number through CallMeBot (https://www.callmebot.com). */
async function sendWhatsApp(text: string) {
  const url = new URL("https://api.callmebot.com/whatsapp.php");
  url.search = new URLSearchParams({
    phone: process.env.ADMIN_WHATSAPP_NUMBER!,
    text,
    apikey: process.env.CALLMEBOT_APIKEY!,
  }).toString();
  const res = await fetch(url, { cache: "no-store" });
  const body = (await res.text()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (!res.ok || !/queued|sent/i.test(body)) throw new Error(`CallMeBot: ${body.slice(0, 200) || res.status}`);
}
