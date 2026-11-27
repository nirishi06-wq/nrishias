"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { LEAD_STATUSES } from "@/lib/leads";
import { createClient } from "@/lib/supabase/server";

type Result = { ok: true } | { ok: false; error: string };

const UpdateSchema = z.object({
  id: z.uuid(),
  status: z.enum(LEAD_STATUSES),
  next_follow_up: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  notes: z
    .string()
    .max(10000)
    .nullable()
    .transform((v) => (v && v.trim() ? v : null)),
});

async function requireAdmin() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims ? supabase : null;
}

export async function updateLead(input: z.input<typeof UpdateSchema>): Promise<Result> {
  const parsed = UpdateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid lead data." };

  const supabase = await requireAdmin();
  if (!supabase) return { ok: false, error: "Your session expired. Please sign in again." };

  const { id, ...changes } = parsed.data;
  const { error, count } = await supabase
    .from("leads")
    .update(changes, { count: "exact" })
    .eq("id", id);

  if (error) return { ok: false, error: error.message };
  if (count === 0) return { ok: false, error: "Lead not found or not allowed." };

  revalidatePath("/admin/crm");
  return { ok: true };
}

export async function deleteLead(id: string): Promise<Result> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid lead id." };

  const supabase = await requireAdmin();
  if (!supabase) return { ok: false, error: "Your session expired. Please sign in again." };

  const { error, count } = await supabase
    .from("leads")
    .delete({ count: "exact" })
    .eq("id", id);

  if (error) return { ok: false, error: error.message };
  if (count === 0) return { ok: false, error: "Lead not found or not allowed." };

  revalidatePath("/admin/crm");
  return { ok: true };
}
