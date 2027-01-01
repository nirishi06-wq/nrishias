import "server-only";

import { createSign } from "node:crypto";

import { parseCsv } from "@/lib/spreadsheet";

/**
 * Reads the "Customers" Google Sheet for the master dashboard.
 *
 * Two ways to connect, set in Vercel's environment variables:
 *  - GOOGLE_SERVICE_ACCOUNT_JSON + CUSTOMER_SHEET_ID: reads the sheet through the
 *    Google Sheets API. Changes show at once. The sheet stays private: share it
 *    (Viewer) with the service account's email.
 *  - CUSTOMER_SHEET_CSV_URL: the sheet's "Publish to web" CSV link (Customers tab).
 *    Simpler to set up; Google refreshes a published copy every few minutes.
 */

export type Customer = {
  sno: number;
  row: number; // the row in the Google Sheet (1 is the header row)
  date: string | null; // yyyy-mm-dd
  name: string;
  phone: string;
  type: string;
  bhk: string;
  location: string;
  budget: number | null; // lakhs
  sqft: number | null;
  status: string;
  call: string;
  followUp: string | null; // yyyy-mm-dd
  followUpTime: string | null; // "HH:MM", 24-hour
  agent: string;
  notes: string;
  remark: string; // the "Reminder" column, where short remarks like "visited" get typed
  siteVisit: string; // "Not yet" | "Scheduled" | "Visited" | ""
  siteVisitDate: string | null; // yyyy-mm-dd
  visitFeedback: string;
  lastUpdated: string; // "02-Jan-27 6:30 PM · Jansi", written when the employee dashboard saves
};

export type SheetResult =
  | { ok: true; customers: Customer[]; via: "api" | "csv" | "published"; fetchedAt: Date }
  | { ok: false; reason: "not_configured" | "error"; message: string };

const RANGE = "Customers!A:Z";

export function sheetConfigured() {
  return Boolean(
    (process.env.GOOGLE_SERVICE_ACCOUNT_JSON && process.env.CUSTOMER_SHEET_ID) || process.env.CUSTOMER_SHEET_CSV_URL,
  );
}

export async function loadCustomers(): Promise<SheetResult> {
  try {
    if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON && process.env.CUSTOMER_SHEET_ID) {
      const grid = await viaApi(process.env.GOOGLE_SERVICE_ACCOUNT_JSON, process.env.CUSTOMER_SHEET_ID);
      return { ok: true, customers: toCustomers(grid), via: "api", fetchedAt: new Date() };
    }
    const url = process.env.CUSTOMER_SHEET_CSV_URL;
    if (url) {
      if (!/^https:\/\/docs\.google\.com\/spreadsheets\//.test(url)) {
        return { ok: false, reason: "error", message: "CUSTOMER_SHEET_CSV_URL must be a docs.google.com spreadsheet link." };
      }
      const res = await fetch(url, { cache: "no-store", redirect: "follow" });
      if (!res.ok) throw new Error(`Google answered ${res.status} for the published CSV link.`);
      const text = await res.text();
      if (text.trimStart().startsWith("<")) throw new Error("The link gave a web page, not CSV. Publish the Customers tab as CSV.");
      // A "Publish to web" link (…/pub) lags a few minutes; an /export link is live.
      const via = /\/pub(html)?$/.test(new URL(url).pathname) ? "published" : "csv";
      // Keep blank rows so each customer's position still matches its row in the sheet.
      return { ok: true, customers: toCustomers(parseCsv(text, { keepBlankRows: true })), via, fetchedAt: new Date() };
    }
    return { ok: false, reason: "not_configured", message: "The Google Sheet is not connected yet." };
  } catch (e) {
    return { ok: false, reason: "error", message: e instanceof Error ? e.message : "Could not read the Google Sheet." };
  }
}

// ── Google Sheets API with a service account ──────────────────────────────────
let token: { value: string; expires: number } | null = null;

async function accessToken(json: string) {
  if (token && token.expires > Date.now() + 60_000) return token.value;
  const key = JSON.parse(json) as { client_email: string; private_key: string };
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
    iss: key.client_email,
    scope: "https://www.googleapis.com/auth/spreadsheets.readonly",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(key.private_key, "base64url");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
    cache: "no-store",
  });
  const body = (await res.json()) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!res.ok || !body.access_token) throw new Error(`Google sign-in failed: ${body.error_description ?? res.status}`);
  token = { value: body.access_token, expires: Date.now() + (body.expires_in ?? 3600) * 1000 };
  return token.value;
}

async function viaApi(json: string, sheetId: string): Promise<string[][]> {
  const t = await accessToken(json);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/${encodeURIComponent(RANGE)}`,
    { headers: { authorization: `Bearer ${t}` }, cache: "no-store" },
  );
  const body = (await res.json()) as { values?: string[][]; error?: { message?: string } };
  if (!res.ok) {
    throw new Error(
      res.status === 403
        ? "Google refused access. Share the sheet (Viewer) with the service account's email."
        : `Google Sheets error: ${body.error?.message ?? res.status}`,
    );
  }
  return body.values ?? [];
}

// ── Turning the grid into customers ───────────────────────────────────────────
const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const p2 = (n: number | string) => String(n).padStart(2, "0");
const year = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y));

export function toISODate(raw: string | undefined): string | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${p2(m[2])}-${p2(m[3])}`;
  m = s.match(/^(\d{1,2})[-/ ]([A-Za-z]{3})[A-Za-z]*[-/ ,]+(\d{2,4})$/);
  if (m && MONTHS[m[2].toLowerCase()]) return `${year(m[3])}-${p2(MONTHS[m[2].toLowerCase()])}-${p2(m[1])}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/); // day/month/year
  if (m) return `${year(m[3])}-${p2(m[2])}-${p2(m[1])}`;
  return null;
}

/** "6:30 PM", "6 pm", "6.30pm", "18:30" or "18:30:00" → "18:30". Anything else → null. */
export function toTime(raw: string | undefined): string | null {
  const m = (raw ?? "").trim().toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*(a\.?m\.?|p\.?m\.?)?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (m[3]?.startsWith("p") && h < 12) h += 12;
  if (m[3]?.startsWith("a") && h === 12) h = 0;
  return h < 24 && min < 60 ? `${p2(h)}:${p2(min)}` : null;
}

/** "18:30" → "6:30 pm". */
export function fmtTime(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${p2(m)} ${h < 12 ? "am" : "pm"}`;
}

function toNumber(raw: string | undefined): number | null {
  const s = (raw ?? "").trim();
  if (!/\d/.test(s)) return null;
  const n = Number(s.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Budgets are in lakhs; "1.6 Cr" or "1.6 crore" typed as text becomes 160. */
function toLakhs(raw: string | undefined): number | null {
  const n = toNumber(raw);
  return n !== null && /\bcr|crore/i.test(raw ?? "") ? n * 100 : n;
}

export function toCustomers(grid: string[][]): Customer[] {
  const [head = [], ...rows] = grid;
  const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, "");
  const idx = new Map(head.map((h, i) => [norm(String(h)), i]));
  const col = (row: string[], ...names: string[]) => {
    for (const n of names) {
      const i = idx.get(n);
      if (i !== undefined) return String(row[i] ?? "").trim();
    }
    return "";
  };
  const out: Customer[] = [];
  rows.forEach((r, i) => {
    const name = col(r, "customername", "name");
    if (!name) return;
    out.push({
      sno: i + 1,
      row: i + 2,
      date: toISODate(col(r, "date")),
      name,
      phone: col(r, "phone"),
      type: typeName(col(r, "propertytype")),
      bhk: col(r, "bhk"),
      location: col(r, "location"),
      budget: toLakhs(col(r, "budgetlakhs", "budget")),
      sqft: toNumber(col(r, "sqft")),
      status: col(r, "status"),
      call: col(r, "calltype"),
      followUp: toISODate(col(r, "followupdate", "followup", "nextfollowup")),
      followUpTime: toTime(col(r, "followuptime", "time")),
      agent: col(r, "handledby", "agent"),
      notes: col(r, "notes"),
      remark: col(r, "reminder"),
      siteVisit: siteVisitName(col(r, "sitevisit")),
      siteVisitDate: toISODate(col(r, "sitevisitdate")),
      visitFeedback: col(r, "visitfeedback"),
      lastUpdated: col(r, "lastupdated"),
    });
  });
  return out;
}

// ── Summaries ────────────────────────────────────────────────────────────────
export const TYPES = ["Flat", "Individual house", "Plot", "Lease", "Rent"];

/** "RENT", "rent " or "flat" typed by hand reads as the dropdown's own spelling. */
const typeName = (raw: string) => TYPES.find((t) => t.toLowerCase() === raw.trim().toLowerCase()) ?? raw;
export const BHKS = ["1 BHK", "2 BHK", "3 BHK", "4 BHK", "5+ BHK"];
export const CALLS = ["Hot", "Warm", "Cold"];
export const STATUSES = ["New", "Contacted", "Site visit", "Negotiation", "Closed", "Lost"];
export const SITE_VISITS = ["Not yet", "Scheduled", "Visited"];

/** "visited" or "SCHEDULED" typed by hand reads as the dropdown's own spelling. */
const siteVisitName = (raw: string) => SITE_VISITS.find((t) => t.toLowerCase() === raw.trim().toLowerCase()) ?? raw.trim();

/** "02-Jan-27 6:30 PM · Jansi" → { at: "2027-01-02T18:30", by: "Jansi" }, for sorting the latest updates. */
export function parseLastUpdated(raw: string): { at: string; by: string } | null {
  const m = raw.match(/^(.+?)\s+(\d{1,2}:\d{2}\s*[ap]\.?m\.?)\s*(?:·\s*(.*))?$/i);
  const date = m && toISODate(m[1]);
  const time = m && toTime(m[2]);
  return date && time ? { at: `${date}T${time}`, by: (m![3] ?? "").trim() } : null;
}
export const BUDGETS = ["Under ₹30 L", "₹30 – 50 L", "₹50 – 75 L", "₹75 L – 1 Cr", "₹1 – 1.5 Cr", "₹1.5 – 2 Cr", "₹2 Cr +"];
export const SIZES = ["Under 800", "800 – 1,200", "1,200 – 1,800", "1,800 – 2,400", "2,400 +"];

export function budgetBand(b: number | null) {
  if (!b) return null;
  if (b < 30) return BUDGETS[0];
  if (b < 50) return BUDGETS[1];
  if (b < 75) return BUDGETS[2];
  if (b < 100) return BUDGETS[3];
  if (b < 150) return BUDGETS[4];
  if (b < 200) return BUDGETS[5];
  return BUDGETS[6];
}

export function sizeBand(s: number | null) {
  if (!s) return null;
  if (s < 800) return SIZES[0];
  if (s < 1200) return SIZES[1];
  if (s < 1800) return SIZES[2];
  if (s < 2400) return SIZES[3];
  return SIZES[4];
}

export type Count = { label: string; n: number };

/** Counts per key, listing `order` first (even at 0), then anything else typed in, then blanks. */
export function countBy(items: Customer[], key: (c: Customer) => string | null | undefined, order: string[] = [], top?: number): Count[] {
  const m = new Map<string, number>(order.map((k) => [k, 0]));
  let blank = 0;
  for (const c of items) {
    const k = key(c);
    if (k === undefined) continue; // not counted at all
    if (!k) blank++;
    else m.set(k, (m.get(k) ?? 0) + 1);
  }
  let out = [...m].map(([label, n]) => ({ label, n }));
  if (top) out = out.filter((d) => d.n > 0).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)).slice(0, top);
  if (blank) out.push({ label: "Not filled in", n: blank });
  return out;
}

export const isOpen = (c: Customer) => c.status !== "Closed" && c.status !== "Lost";

/** Today's date in Chennai (the server runs on UTC), as yyyy-mm-dd. */
export function todayIST(now = new Date()) {
  return new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

/** Whole days from today (IST) to an ISO date: 0 = today, 1 = tomorrow, -2 = two days ago. */
export function daysFromToday(iso: string, today = todayIST()) {
  return Math.round((Date.parse(iso) - Date.parse(today)) / 86_400_000);
}

export type DueItem = { c: Customer; d: number };

/** Open hot and warm customers with a follow-up date, grouped the way the dashboard and the morning reminder show them. */
export function followUpGroups(customers: Customer[], today = todayIST()) {
  const due = customers
    .filter((c) => c.call !== "Cold" && isOpen(c) && c.followUp)
    .map((c) => ({ c, d: daysFromToday(c.followUp!, today) }))
    .sort((a, b) => a.d - b.d || (a.c.followUpTime ?? "99").localeCompare(b.c.followUpTime ?? "99") || (a.c.call === "Hot" ? -1 : 1));
  return {
    overdue: due.filter((x) => x.d < 0),
    today: due.filter((x) => x.d === 0),
    tomorrow: due.filter((x) => x.d === 1),
    thisWeek: due.filter((x) => x.d >= 2 && x.d <= 7),
    noDate: customers.filter((c) => c.call !== "Cold" && isOpen(c) && !c.followUp).length,
  };
}
