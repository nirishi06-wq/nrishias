import "server-only";

import ExcelJS from "exceljs";
import JSZip from "jszip";

import { APP_TIME_ZONE, LEAD_SOURCES, LEAD_STATUSES, PRIORITIES, type LeadStatus, type Priority } from "@/lib/leads";

// ─── Tables we export ─────────────────────────────────────────────────────────

export type Cell = string | number | null;
export type Table = { name: string; headers: string[]; widths: number[]; rows: Cell[][] };

export type LeadExportRow = {
  name: string;
  phone: string | null;
  email: string | null;
  budget: string | null;
  property_interest: string | null;
  source: string | null;
  status: string;
  priority: string | null;
  next_follow_up: string | null;
  owner: string | null;
  created_at: string;
  updated_at: string | null;
  notes: string | null;
};

export type ReportExportRow = {
  report_date: string;
  person: string | null;
  calls_made: number;
  site_visits: number;
  deals_closed: number;
  summary: string | null;
};

/** "2026-12-07 10:54" in the app time zone: readable, and sorts correctly as text. */
function stamp(value: string | null) {
  if (!value) return null;
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function leadsTable(rows: LeadExportRow[]): Table {
  return {
    name: "Leads",
    headers: ["Name", "Phone", "Email", "Budget", "Property", "Source", "Status", "Priority", "Next call", "Owner", "Added", "Last updated", "Notes"],
    widths: [24, 18, 28, 16, 28, 14, 20, 10, 12, 18, 17, 17, 50],
    rows: rows.map((l) => [
      l.name,
      l.phone,
      l.email,
      l.budget,
      l.property_interest,
      l.source,
      l.status,
      l.priority,
      l.next_follow_up,
      l.owner ?? "Unassigned",
      stamp(l.created_at),
      stamp(l.updated_at),
      l.notes,
    ]),
  };
}

export function reportsTable(rows: ReportExportRow[]): Table {
  return {
    name: "Daily reports",
    headers: ["Date", "Person", "Calls", "Site visits", "Deals closed", "Summary"],
    widths: [12, 22, 8, 11, 13, 60],
    rows: rows.map((r) => [r.report_date, r.person, r.calls_made, r.site_visits, r.deals_closed, r.summary]),
  };
}

// ─── Writing ──────────────────────────────────────────────────────────────────

/**
 * Website visitors type some of this data, so a value like =HYPERLINK(...) must
 * never run as a formula when the file is opened. Phone numbers such as
 * "+91 98450 12345" are left alone.
 */
function defuse(value: string) {
  if (/^[=@\t\r]/.test(value)) return `'${value}`;
  if (/^[+-]/.test(value) && /[^\d\s()+.-]/.test(value)) return `'${value}`;
  return value;
}

/** `bom` (default on) makes Excel open a downloaded file as UTF-8, so ₹ and names display correctly. */
export function toCsv(table: Table, { bom = true } = {}) {
  const cell = (v: Cell) => {
    if (v === null || v === undefined) return "";
    if (typeof v === "number") return String(v);
    const s = defuse(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [table.headers, ...table.rows].map((r) => r.map(cell).join(","));
  return `${bom ? "\uFEFF" : ""}${lines.join("\r\n")}\r\n`;
}

export async function toXlsx(tables: Table[]) {
  const book = new ExcelJS.Workbook();
  book.creator = "5 Star CRM";
  for (const t of tables) {
    const sheet = book.addWorksheet(t.name, { views: [{ state: "frozen", ySplit: 1 }] });
    sheet.columns = t.headers.map((h, i) => ({ header: h, width: t.widths[i] ?? 16 }));
    // Plain values only: strings are stored as text, never as formulas.
    for (const r of t.rows) sheet.addRow(r.map((v) => (v === null ? null : v)));
    const head = sheet.getRow(1);
    head.font = { bold: true, color: { argb: "FFFFFFFF" } };
    head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F3D2B" } };
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: t.headers.length } };
  }
  return Buffer.from(await book.xlsx.writeBuffer());
}

// ─── Reading ──────────────────────────────────────────────────────────────────

/**
 * RFC 4180 CSV: quoted fields, escaped quotes, commas and newlines inside quotes.
 * Blank lines are dropped unless keepBlankRows is set (needed when the line number
 * must stay equal to the sheet's row number).
 */
export function parseCsv(text: string, { keepBlankRows = false } = {}): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return keepBlankRows ? rows : rows.filter((r) => r.some((v) => v.trim() !== ""));
}

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("text" in v && typeof v.text === "string") return v.text; // hyperlink
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue); // formula: use its value
    if ("error" in v) return "";
    return "";
  }
  return String(v);
}

// Parts of an .xlsx that hold cell data. Everything else (charts, pictures,
// notes, tables, pivot caches) is dropped before reading: ExcelJS fails to
// open many workbooks that contain them, and none of it is needed here.
const DATA_PARTS =
  /^(\[Content_Types\]\.xml|_rels\/\.rels|xl\/workbook\.xml|xl\/_rels\/workbook\.xml\.rels|xl\/styles\.xml|xl\/sharedStrings\.xml|xl\/worksheets\/[^/]+\.xml)$/;
const NON_DATA_TAGS =
  /<(drawing|legacyDrawing|legacyDrawingHF|picture|oleObjects|controls|tableParts)\b[\s\S]*?(\/>|<\/\1>)|<hyperlinks\b[\s\S]*?<\/hyperlinks>/g;

async function dataOnly(data: ArrayBuffer) {
  const zip = await JSZip.loadAsync(data);
  const out = new JSZip();
  for (const name of Object.keys(zip.files)) {
    if (!DATA_PARTS.test(name)) continue;
    const text = await zip.file(name)!.async("string");
    out.file(name, name.startsWith("xl/worksheets/") ? text.replace(NON_DATA_TAGS, "") : text);
  }
  return out.generateAsync({ type: "arraybuffer" });
}

/** Reads an .xlsx file as rows of text: the sheet named "Leads" if there is one, else the first visible sheet. */
export async function parseXlsx(data: ArrayBuffer): Promise<string[][]> {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await dataOnly(data));
  const visible = book.worksheets.filter((s) => s.state !== "hidden");
  const sheet = visible.find((s) => s.name.trim().toLowerCase() === "leads") ?? visible[0] ?? book.worksheets[0];
  if (!sheet) return [];
  const rows: string[][] = [];
  sheet.eachRow({ includeEmpty: false }, (r) => {
    const values: string[] = [];
    for (let c = 1; c <= sheet.columnCount; c++) values.push(cellText(r.getCell(c).value).trim());
    if (values.some(Boolean)) rows.push(values);
  });
  return rows;
}

// ─── Turning rows into leads ──────────────────────────────────────────────────

export type ImportLead = {
  name: string;
  phone: string | null;
  email: string | null;
  budget: string | null;
  property_interest: string | null;
  source: string;
  status: LeadStatus;
  notes: string | null;
  priority: Priority | null;
  next_follow_up: string | null;
};

export type ImportField = keyof ImportLead;

/** Column names people actually use, matched after lower-casing and removing spaces/punctuation. */
const SYNONYMS: Record<ImportField, string[]> = {
  name: ["name", "fullname", "leadname", "customer", "customername", "client", "clientname", "contactname", "buyer"],
  phone: ["phone", "phonenumber", "mobile", "mobilenumber", "mobileno", "phoneno", "contact", "contactnumber", "contactno", "whatsapp", "cell"],
  email: ["email", "emailaddress", "emailid", "mail"],
  budget: ["budget", "pricerange", "budgetrange"],
  property_interest: ["property", "propertyinterest", "interest", "interestedin", "requirement", "project", "listing"],
  source: ["source", "leadsource", "channel"],
  status: ["status", "stage", "leadstatus", "pipelinestage"],
  notes: ["notes", "note", "remarks", "remark", "comments", "comment", "message", "description"],
  priority: ["priority", "callpriority", "temperature", "rating"],
  next_follow_up: ["nextcall", "nextfollowup", "followup", "followupdate", "nextcalldate", "calldate"],
};

export const FIELD_NAMES: Record<ImportField, string> = {
  name: "Name",
  phone: "Phone",
  email: "Email",
  budget: "Budget",
  property_interest: "Property",
  source: "Source",
  status: "Status",
  notes: "Notes",
  priority: "Priority",
  next_follow_up: "Next call",
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function toDate(v: string): string | null {
  const s = v.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/); // Indian order: day/month/year
  if (m && Number(m[2]) <= 12 && Number(m[1]) <= 31) {
    return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  return null;
}

export function mapLeadRows(table: string[][], opts: { withCallPlan: boolean }) {
  const [header = [], ...body] = table;
  const columns: Partial<Record<ImportField, number>> = {};
  header.forEach((h, i) => {
    const key = norm(h);
    for (const [field, names] of Object.entries(SYNONYMS) as [ImportField, string[]][]) {
      if (columns[field] === undefined && names.includes(key)) columns[field] = i;
    }
  });
  if (!opts.withCallPlan) {
    delete columns.priority;
    delete columns.next_follow_up;
  }

  const leads: ImportLead[] = [];
  const skipped: { row: number; reason: string }[] = [];
  if (columns.name === undefined) return { columns, leads, skipped, missingName: true };

  body.forEach((r, i) => {
    const rowNo = i + 2; // as shown in the spreadsheet
    const get = (f: ImportField) => {
      const idx = columns[f];
      const v = idx === undefined ? "" : (r[idx] ?? "").trim();
      return v || null;
    };
    const name = get("name");
    const phone = get("phone");
    let email = get("email");
    if (!name) return skipped.push({ row: rowNo, reason: "No name" });
    if (email && !EMAIL.test(email)) email = null;
    if (!phone && !email) return skipped.push({ row: rowNo, reason: "No phone or valid email" });

    const statusRaw = norm(get("status") ?? "");
    const status = LEAD_STATUSES.find((s) => norm(s) === statusRaw) ?? "New Lead";
    const sourceRaw = get("source");
    const source = LEAD_SOURCES.find((s) => norm(s) === norm(sourceRaw ?? "")) ?? sourceRaw ?? "Other";
    const priorityRaw = norm(get("priority") ?? "");
    const priority = PRIORITIES.find((p) => norm(p) === priorityRaw) ?? null;
    const nextRaw = get("next_follow_up");

    leads.push({
      name: name.slice(0, 200),
      phone: phone?.slice(0, 40) ?? null,
      email: email?.slice(0, 200) ?? null,
      budget: get("budget")?.slice(0, 60) ?? null,
      property_interest: get("property_interest")?.slice(0, 200) ?? null,
      source: source.slice(0, 60),
      status,
      notes: get("notes")?.slice(0, 10000) ?? null,
      priority,
      next_follow_up: nextRaw ? toDate(nextRaw) : null,
    });
  });

  return { columns, leads, skipped, missingName: false };
}

/** Phone digits (last 10) and lower-cased email, for spotting duplicates. */
export function contactKeys(l: { phone: string | null; email: string | null }) {
  const keys: string[] = [];
  const digits = (l.phone ?? "").replace(/\D/g, "");
  if (digits.length >= 7) keys.push(`p:${digits.slice(-10)}`);
  if (l.email) keys.push(`e:${l.email.toLowerCase()}`);
  return keys;
}
