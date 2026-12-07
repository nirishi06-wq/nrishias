import { createClient } from "@supabase/supabase-js";

import { hasSupabaseEnv, supabaseEnv } from "@/lib/supabase/env";
import { leadsTable, reportsTable, toCsv, type LeadExportRow, type ReportExportRow } from "@/lib/spreadsheet";

/**
 * Live CSV for Google Sheets (=IMPORTDATA) and Excel (Data → From Web).
 * The secret token is checked in the database by sheet_link_rows(), which
 * only answers while the link exists and its creator is an active master admin.
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/sheets/[token]">) {
  const { token } = await ctx.params;
  const clean = token.replace(/\.csv$/, "");
  if (!hasSupabaseEnv || !/^[0-9a-f]{64}$/.test(clean)) return notFound();

  const { url, key } = supabaseEnv();
  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase.rpc("sheet_link_rows", { p_token: clean });
  const result = data as { dataset: string; rows: unknown[] } | null;
  if (error || !result || !Array.isArray(result.rows)) return notFound();

  const table =
    result.dataset === "leads"
      ? leadsTable(result.rows as LeadExportRow[])
      : reportsTable(result.rows as ReportExportRow[]);

  return new Response(toCsv(table, { bom: false }), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

function notFound() {
  return new Response("This link doesn't exist or was revoked.", {
    status: 404,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
