"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { AGENT_COOKIE, AGENT_PATH, agentAccounts, checkLogin, currentAgent, isAgent, sessionValue } from "@/lib/agent-auth";
import { saveToSheet, type SheetChange } from "@/lib/crm-write";
import { CALLS, SITE_VISITS, STATUSES, loadCustomers, todayIST } from "@/lib/customer-sheet";

export type FormState = { error?: string };

export async function agentSignIn(_prev: FormState, formData: FormData): Promise<FormState> {
  if (agentAccounts().length === 0) {
    return { error: "No agent logins are set up yet. Ask the owner to add AGENT_ACCOUNTS in Vercel." };
  }
  const account = checkLogin(String(formData.get("username") ?? ""), String(formData.get("password") ?? ""));
  if (!account) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return { error: "Wrong username or password." };
  }
  (await cookies()).set(AGENT_COOKIE, sessionValue(account), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: AGENT_PATH,
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect(AGENT_PATH);
}

export async function agentSignOut() {
  (await cookies()).delete({ name: AGENT_COOKIE, path: AGENT_PATH });
  redirect(AGENT_PATH);
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HH_MM = /^\d{2}:\d{2}$/;
const shortDate = (iso: string) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** Saves a site visit and the follow-up after it into the Google Sheet. */
export async function saveVisit(_prev: FormState, formData: FormData): Promise<FormState> {
  const agent = await currentAgent();
  if (!agent) return { error: "You were signed out. Sign in again, then save." };

  const text = (k: string, max = 500) => String(formData.get(k) ?? "").trim().slice(0, max);
  const row = Number(formData.get("row"));

  // Read the sheet again so a save always matches what is in it now.
  const sheet = await loadCustomers();
  if (!sheet.ok) return { error: `Could not read the Google Sheet: ${sheet.message}` };
  const c = sheet.customers.find((x) => x.row === row);
  if (!c || c.name !== text("name", 200) || c.phone !== text("phone", 50)) {
    return { error: "This customer's row changed in the sheet while you were editing. Go back and open them again." };
  }
  if (c.agent && !isAgent(c.agent, agent)) return { error: `This customer is handled by ${c.agent}.` };

  // A field the form did not send (say, no call type picked) is left as it is in the sheet.
  const sent = (k: string, max = 500) => (formData.has(k) ? text(k, max) : null);
  const siteVisit = sent("siteVisit");
  let siteVisitDate = sent("siteVisitDate");
  const call = sent("call");
  const status = sent("status");
  const followUp = sent("followUp");
  const followUpTime = sent("followUpTime");
  const visitFeedback = sent("visitFeedback", 1000);
  const note = text("note", 500);

  if (siteVisit && !SITE_VISITS.includes(siteVisit)) return { error: "Pick whether the site visit happened." };
  if (call && !CALLS.includes(call)) return { error: "Pick Hot, Warm or Cold." };
  if (status && !STATUSES.includes(status) && status !== c.status) return { error: "Pick a status from the list." };
  for (const [label, v] of [["Site visit date", siteVisitDate], ["Follow-up date", followUp]] as const) {
    if (v && !ISO_DATE.test(v)) return { error: `${label} isn't a valid date.` };
  }
  if (followUpTime && !HH_MM.test(followUpTime)) return { error: "Follow-up time isn't a valid time." };
  if (siteVisit === "Scheduled" && !siteVisitDate) return { error: "Add the date the site visit is scheduled for." };
  if (siteVisit === "Visited" && !siteVisitDate) siteVisitDate = todayIST();
  if (followUpTime && !(followUp ?? c.followUp)) return { error: "Add the follow-up date for that time." };

  // Only send what changed, so nothing else in the row is touched.
  const fields: SheetChange["fields"] = {};
  const put = (col: keyof SheetChange["fields"], next: string | null, now: string | null) => {
    if (next !== null && next !== (now ?? "")) fields[col] = next;
  };
  put("Site visit", siteVisit, c.siteVisit);
  put("Site visit date", siteVisitDate, c.siteVisitDate);
  put("Visit feedback", visitFeedback, c.visitFeedback);
  put("Call type", call, c.call);
  put("Status", status, c.status);
  put("Follow-up date", followUp, c.followUp);
  put("Follow-up time", followUpTime, c.followUpTime);
  if (!c.agent) fields["Handled by"] = agent.name; // an unassigned customer becomes hers

  if (Object.keys(fields).length === 0 && !note) return { error: "Nothing changed, so there was nothing to save." };

  const saved = await saveToSheet({
    row: c.row,
    name: c.name,
    phone: c.phone,
    fields,
    note: note ? `${shortDate(todayIST())}: ${note}` : undefined,
    by: agent.name,
  });
  if (!saved.ok) return { error: saved.error };
  redirect(`${AGENT_PATH}?saved=${encodeURIComponent(c.name)}`);
}
