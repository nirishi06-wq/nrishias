import { getSession } from "@/lib/auth";
import { displayName, type DailyReport, type Profile } from "@/lib/crm";
import type { Lead } from "@/lib/leads";
import { leadsTable, reportsTable, toCsv, toXlsx, type Table } from "@/lib/spreadsheet";

/**
 * Downloads leads or daily reports as Excel or CSV. Uses the signed-in user's
 * session, so Row Level Security decides what is included (agents get only
 * their own leads; only the master admin gets everyone's reports).
 */
export async function GET(request: Request, ctx: RouteContext<"/api/export/[dataset]">) {
  const { dataset } = await ctx.params;
  const format = new URL(request.url).searchParams.get("format") === "csv" ? "csv" : "xlsx";
  if (dataset === "template") return template(format);
  if (dataset !== "leads" && dataset !== "reports") return new Response("Not found", { status: 404 });

  const session = await getSession();
  if (!session?.profile?.active) return new Response("Sign in to download.", { status: 401 });
  const { supabase } = session;

  const { data: people } = await supabase.from("profiles").select("*");
  const byId = new Map(((people ?? []) as Profile[]).map((p) => [p.id, p]));
  const nameOf = (id: string | null) => (id && byId.has(id) ? displayName(byId.get(id)) : null);

  let table: Table;
  if (dataset === "leads") {
    const { data, error } = await supabase.from("leads").select("*").order("created_at", { ascending: false });
    if (error) return new Response(error.message, { status: 500 });
    table = leadsTable(((data ?? []) as Lead[]).map((l) => ({ ...l, owner: nameOf(l.owner_id) })));
  } else {
    const { data, error } = await supabase.from("daily_reports").select("*").order("report_date", { ascending: false });
    if (error) return new Response(error.message, { status: 500 });
    table = reportsTable(((data ?? []) as DailyReport[]).map((r) => ({ ...r, person: nameOf(r.user_id) })));
  }

  const day = new Date().toISOString().slice(0, 10);
  const filename = `evergreen-${dataset}-${day}.${format}`;
  const body = format === "csv" ? toCsv(table) : new Uint8Array(await toXlsx([table]));
  return new Response(body, {
    headers: {
      "Content-Type":
        format === "csv" ? "text/csv; charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

/** An example sheet showing the columns the importer understands. */
async function template(format: "csv" | "xlsx") {
  const session = await getSession();
  if (!session?.profile?.active) return new Response("Sign in to download.", { status: 401 });
  const master = session.profile.role === "master_admin";
  const headers = ["Name", "Phone", "Email", "Budget", "Property", "Source", "Status", "Notes", ...(master ? ["Priority", "Next call"] : [])];
  const example = ["Anita Rao", "+91 98450 12345", "anita@example.com", "₹1 Cr – ₹2 Cr", "Cedar Ridge Residence", "Referral", "New Lead", "Wants a 3 BHK near a school", ...(master ? ["Hot", "2026-12-15"] : [])];
  const table: Table = { name: "Leads", headers, widths: headers.map((h) => (h === "Notes" ? 40 : 20)), rows: [example] };
  const body = format === "csv" ? toCsv(table) : new Uint8Array(await toXlsx([table]));
  return new Response(body, {
    headers: {
      "Content-Type":
        format === "csv" ? "text/csv; charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="evergreen-import-template.${format}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
