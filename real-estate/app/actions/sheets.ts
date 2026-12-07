"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { staffForAction, type StaffSession } from "@/lib/auth";
import { can, type ActionResult } from "@/lib/crm";
import { friendlyError, text } from "@/lib/form";
import { LEAD_STATUSES, PRIORITIES } from "@/lib/leads";
import {
  contactKeys,
  FIELD_NAMES,
  mapLeadRows,
  parseCsv,
  parseXlsx,
  type ImportField,
  type ImportLead,
} from "@/lib/spreadsheet";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 2000;

export type ImportPreview =
  | { ok: false; error: string }
  | {
      ok: true;
      sourceName: string;
      leads: ImportLead[];
      duplicates: number[]; // indexes into leads
      skipped: { row: number; reason: string }[];
      matched: { field: string; column: string }[];
      ignored: string[];
    };

/** Google Sheets "share" link → its CSV export URL (first tab, or the tab in #gid=). */
function googleCsvUrl(link: string) {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.hostname !== "docs.google.com") return null;
  const id = url.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/)?.[1];
  if (!id) return null;
  const gid = (url.hash.match(/gid=(\d+)/) ?? url.search.match(/gid=(\d+)/))?.[1];
  return `https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gid ? `&gid=${gid}` : ""}`;
}

async function readSource(formData: FormData): Promise<{ rows: string[][]; name: string } | { error: string }> {
  const link = text(formData, "sheet_url");
  if (link) {
    const csvUrl = googleCsvUrl(link);
    if (!csvUrl) return { error: "Paste a Google Sheets link (it starts with https://docs.google.com/spreadsheets/)." };
    let res: Response;
    try {
      res = await fetch(csvUrl, { redirect: "follow", cache: "no-store", signal: AbortSignal.timeout(15000) });
    } catch {
      return { error: "Couldn't reach Google Sheets. Try again, or download the sheet as .xlsx and upload it." };
    }
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.includes("text/csv")) {
      return { error: "Google wouldn't share that sheet. In Google Sheets, click Share → General access → “Anyone with the link”, then try again." };
    }
    const body = await res.text();
    if (body.length > MAX_BYTES) return { error: "That sheet is too large (5 MB max)." };
    return { rows: parseCsv(body), name: "Google Sheet" };
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose an Excel (.xlsx) or CSV file, or paste a Google Sheets link." };
  if (file.size > MAX_BYTES) return { error: "That file is too large (5 MB max)." };
  const lower = file.name.toLowerCase();
  try {
    if (lower.endsWith(".xlsx")) return { rows: await parseXlsx(await file.arrayBuffer()), name: file.name };
    if (lower.endsWith(".csv")) return { rows: parseCsv(await file.text()), name: file.name };
  } catch {
    return { error: "Couldn't read that file. Save it as .xlsx or .csv and try again." };
  }
  return { error: "Old .xls files aren't supported. In Excel choose File → Save As → Excel Workbook (.xlsx)." };
}

/** Reads the spreadsheet and shows what would be imported. Nothing is saved yet. */
export async function previewImport(_prev: ImportPreview | null, formData: FormData): Promise<ImportPreview> {
  const session = await staffForAction();
  if ("error" in session) return { ok: false, error: session.error };

  const source = await readSource(formData);
  if ("error" in source) return { ok: false, error: source.error };
  if (source.rows.length < 2) return { ok: false, error: "The sheet needs a header row and at least one lead." };
  if (source.rows.length - 1 > MAX_ROWS) return { ok: false, error: `Import up to ${MAX_ROWS} rows at a time.` };

  const withCallPlan = can(session.profile.role).setCallPlan;
  const { columns, leads, skipped, missingName } = mapLeadRows(source.rows, { withCallPlan });
  if (missingName) {
    return { ok: false, error: "No “Name” column found. Add a header row with at least Name and Phone (or Email)." };
  }

  const header = source.rows[0];
  const used = new Set(Object.values(columns));
  const matched = (Object.entries(columns) as [ImportField, number][]).map(([field, idx]) => ({
    field: FIELD_NAMES[field],
    column: header[idx],
  }));
  const ignored = header.filter((h, i) => h.trim() && !used.has(i));

  return {
    ok: true,
    sourceName: source.name,
    leads,
    duplicates: await findDuplicates(session.supabase, leads),
    skipped,
    matched,
    ignored,
  };
}

/** Indexes of leads already in the CRM (same phone or email), or repeated within the file. */
async function findDuplicates(supabase: StaffSession["supabase"], leads: ImportLead[]) {
  const { data } = await supabase.from("leads").select("phone,email");
  const seen = new Set((data ?? []).flatMap((l) => contactKeys(l as { phone: string | null; email: string | null })));
  const dupes: number[] = [];
  leads.forEach((l, i) => {
    const keys = contactKeys(l);
    if (keys.some((k) => seen.has(k))) dupes.push(i);
    keys.forEach((k) => seen.add(k));
  });
  return dupes;
}

const ImportLeadSchema = z.object({
  name: z.string().trim().min(1).max(200),
  phone: z.string().max(40).nullable(),
  email: z.email().nullable(),
  budget: z.string().max(60).nullable(),
  property_interest: z.string().max(200).nullable(),
  source: z.string().trim().min(1).max(60),
  status: z.enum(LEAD_STATUSES),
  notes: z.string().max(10000).nullable(),
  priority: z.enum(PRIORITIES).nullable(),
  next_follow_up: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
});

export async function commitImport(input: {
  leads: ImportLead[];
  skipDuplicates: boolean;
  ownerId: string | null;
}): Promise<ActionResult> {
  const session = await staffForAction();
  if ("error" in session) return { ok: false, error: session.error };

  const parsed = z
    .object({
      leads: z.array(ImportLeadSchema).min(1).max(MAX_ROWS),
      skipDuplicates: z.boolean(),
      ownerId: z.uuid().nullable(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Some rows are invalid. Preview the file again." };

  const { skipDuplicates, ownerId } = parsed.data;
  const isMaster = can(session.profile.role).setCallPlan;
  let leads = parsed.data.leads.filter((l) => l.phone || l.email);

  if (skipDuplicates) {
    const dupes = new Set(await findDuplicates(session.supabase, leads));
    leads = leads.filter((_, i) => !dupes.has(i));
  }
  if (leads.length === 0) return { ok: true, message: "Nothing new to import: every row is already in the CRM." };

  // The database applies the same role rules as for leads added by hand:
  // agents own what they import, and only the master admin assigns or plans calls.
  const rows = leads.map((l) => ({
    ...l,
    priority: isMaster ? l.priority : null,
    next_follow_up: isMaster ? l.next_follow_up : null,
    ...(isMaster && ownerId ? { owner_id: ownerId } : {}),
  }));

  let saved = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await session.supabase.from("leads").insert(rows.slice(i, i + 500));
    if (error) {
      revalidatePath("/admin", "layout");
      return {
        ok: false,
        error: `${saved ? `Imported ${saved} leads, then stopped: ` : ""}${friendlyError(error)}`,
      };
    }
    saved += Math.min(500, rows.length - i);
  }

  revalidatePath("/admin", "layout");
  return { ok: true, message: `Imported ${saved} lead${saved === 1 ? "" : "s"}.` };
}

// ─── Live links (master admin) ─────────────────────────────────────────────────

export async function createSheetLink(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const session = await staffForAction();
  if ("error" in session) return { ok: false, error: session.error };
  if (session.profile.role !== "master_admin") return { ok: false, error: "Only the master admin can create live links." };

  const dataset = text(formData, "dataset");
  if (dataset !== "leads" && dataset !== "reports") return { ok: false, error: "Pick what the link shares." };

  const { error } = await session.supabase.from("sheet_links").insert({
    dataset,
    label: text(formData, "label")?.slice(0, 80) ?? null,
    created_by: session.userId,
  });
  if (error) return { ok: false, error: friendlyError(error) };

  revalidatePath("/admin/sheets");
  return { ok: true, message: "Live link created." };
}

export async function revokeSheetLink(id: string): Promise<ActionResult> {
  const session = await staffForAction();
  if ("error" in session) return { ok: false, error: session.error };
  if (session.profile.role !== "master_admin") return { ok: false, error: "Only the master admin can revoke links." };
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid link." };

  const { error } = await session.supabase.from("sheet_links").delete().eq("id", id);
  if (error) return { ok: false, error: friendlyError(error) };

  revalidatePath("/admin/sheets");
  return { ok: true, message: "Link revoked. Sheets using it stop updating." };
}
