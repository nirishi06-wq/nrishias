"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { staffForAction } from "@/lib/auth";
import { can, type ActionResult } from "@/lib/crm";
import { friendlyError, int, isISODate, text } from "@/lib/form";
import { todayISO } from "@/lib/leads";

const count = z.number().int().min(0).max(10000);

/** Adds or updates the signed-in person's report for one day. */
export async function saveReport(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const session = await staffForAction();
  if ("error" in session) return { ok: false, error: session.error };

  const date = text(formData, "report_date") ?? todayISO();
  if (!isISODate(date) || date > todayISO()) return { ok: false, error: "Pick today or an earlier date." };

  const parsed = z
    .object({ calls_made: count, site_visits: count, deals_closed: count })
    .safeParse({
      calls_made: int(formData, "calls_made") ?? 0,
      site_visits: int(formData, "site_visits") ?? 0,
      deals_closed: int(formData, "deals_closed") ?? 0,
    });
  if (!parsed.success) return { ok: false, error: "Numbers must be 0 or more." };

  const { error } = await session.supabase.from("daily_reports").upsert(
    {
      user_id: session.userId,
      report_date: date,
      ...parsed.data,
      summary: text(formData, "summary")?.slice(0, 5000) ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,report_date" }
  );
  if (error) return { ok: false, error: friendlyError(error) };

  revalidatePath("/admin/reports");
  return { ok: true, message: "Report saved." };
}

export async function deleteReport(id: string): Promise<ActionResult> {
  const session = await staffForAction();
  if ("error" in session) return { ok: false, error: session.error };
  if (!can(session.profile.role).deleteAnything) {
    return { ok: false, error: "Only the master admin can delete reports." };
  }
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid report." };

  const { error } = await session.supabase.from("daily_reports").delete().eq("id", id);
  if (error) return { ok: false, error: friendlyError(error) };

  revalidatePath("/admin/reports");
  return { ok: true, message: "Report deleted." };
}
