"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { staffForAction } from "@/lib/auth";
import { ACTIVITY_TYPES, can, type ActionResult, type HistoryEntry } from "@/lib/crm";
import { friendlyError, isISODate, localDateTimeToISO, text } from "@/lib/form";
import { LEAD_SOURCES, LEAD_STATUSES, PRIORITIES, type Lead } from "@/lib/leads";

const refresh = () => revalidatePath("/admin", "layout");
const uuid = z.uuid();

const DetailsSchema = z
  .object({
    name: z.string().min(1, "Name is required.").max(200),
    phone: z.string().max(40).nullable(),
    email: z.email("Enter a valid email.").nullable(),
    budget: z.string().max(60).nullable(),
    property_interest: z.string().max(200).nullable(),
    source: z.enum(LEAD_SOURCES),
    status: z.enum(LEAD_STATUSES),
    notes: z.string().max(10000).nullable(),
  })
  .refine((v) => v.phone || v.email, { message: "Add a phone number or an email." });

function readDetails(formData: FormData) {
  return DetailsSchema.safeParse({
    name: text(formData, "name") ?? "",
    phone: text(formData, "phone"),
    email: text(formData, "email"),
    budget: text(formData, "budget"),
    property_interest: text(formData, "property_interest"),
    source: text(formData, "source") ?? "Other",
    status: text(formData, "status") ?? "New Lead",
    notes: text(formData, "notes"),
  });
}

function readCallPlan(formData: FormData) {
  const owner = text(formData, "owner_id");
  const priority = text(formData, "priority");
  const next = text(formData, "next_follow_up");
  if (owner && !uuid.safeParse(owner).success) return null;
  if (priority && !(PRIORITIES as readonly string[]).includes(priority)) return null;
  if (!isISODate(next)) return null;
  return {
    owner_id: owner,
    priority: priority as Lead["priority"],
    next_follow_up: next,
  };
}

export async function createLead(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const session = await staffForAction();
  if ("error" in session) return { ok: false, error: session.error };

  const parsed = readDetails(formData);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const row: Record<string, unknown> = { ...parsed.data };
  if (can(session.profile.role).setCallPlan) {
    const plan = readCallPlan(formData);
    if (!plan) return { ok: false, error: "Invalid owner, priority or call date." };
    Object.assign(row, plan);
  }

  const { data, error } = await session.supabase.from("leads").insert(row).select("id").single();
  if (error) return { ok: false, error: friendlyError(error) };

  refresh();
  redirect(`/admin/leads/${data.id}`);
}

export async function updateLeadDetails(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const session = await staffForAction();
  if ("error" in session) return { ok: false, error: session.error };

  const id = text(formData, "id");
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid lead." };
  const parsed = readDetails(formData);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { error, count } = await session.supabase
    .from("leads")
    .update(parsed.data, { count: "exact" })
    .eq("id", id!);
  if (error) return { ok: false, error: friendlyError(error) };
  if (!count) return { ok: false, error: "Lead not found or not yours." };

  refresh();
  return { ok: true, message: "Lead saved." };
}

/** Owner, call priority and next call date. Master admin only. */
export async function updateCallPlan(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const session = await staffForAction();
  if ("error" in session) return { ok: false, error: session.error };
  if (!can(session.profile.role).setCallPlan) {
    return { ok: false, error: "Only the master admin can assign leads and plan calls." };
  }

  const id = text(formData, "id");
  const plan = readCallPlan(formData);
  if (!uuid.safeParse(id).success || !plan) return { ok: false, error: "Invalid call plan." };

  const { error, count } = await session.supabase
    .from("leads")
    .update(plan, { count: "exact" })
    .eq("id", id!);
  if (error) return { ok: false, error: friendlyError(error) };
  if (!count) return { ok: false, error: "Lead not found." };

  refresh();
  return { ok: true, message: "Call plan saved." };
}

export async function deleteLead(id: string): Promise<ActionResult> {
  const session = await staffForAction();
  if ("error" in session) return { ok: false, error: session.error };
  if (!can(session.profile.role).deleteAnything) {
    return { ok: false, error: "Only the master admin can delete leads." };
  }
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid lead." };

  const { error, count } = await session.supabase.from("leads").delete({ count: "exact" }).eq("id", id);
  if (error) return { ok: false, error: friendlyError(error) };
  if (!count) return { ok: false, error: "Lead not found." };

  refresh();
  return { ok: true, message: "Lead deleted." };
}

/** Puts the fields of one history entry back to their earlier values. Master admin only. */
export async function revertChange(historyId: number): Promise<ActionResult> {
  const session = await staffForAction();
  if ("error" in session) return { ok: false, error: session.error };
  if (!can(session.profile.role).revertChanges) {
    return { ok: false, error: "Only the master admin can undo changes." };
  }

  const { data: entry, error: readError } = await session.supabase
    .from("lead_history")
    .select("*")
    .eq("id", historyId)
    .maybeSingle<HistoryEntry>();
  if (readError) return { ok: false, error: friendlyError(readError) };
  if (!entry) return { ok: false, error: "Change not found." };

  const restore = Object.fromEntries(Object.entries(entry.changes).map(([field, c]) => [field, c.from]));
  const { error } = await session.supabase.from("leads").update(restore).eq("id", entry.lead_id);
  if (error) return { ok: false, error: friendlyError(error) };

  refresh();
  return { ok: true, message: "Change undone." };
}

// ─── Activities: calls, notes, site visits, tasks ─────────────────────────────

export async function addActivity(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const session = await staffForAction();
  if ("error" in session) return { ok: false, error: session.error };

  const leadId = text(formData, "lead_id");
  const type = text(formData, "type");
  const body = text(formData, "body");
  const outcome = text(formData, "outcome");
  const dueAt = localDateTimeToISO(text(formData, "due_at"));

  if (!uuid.safeParse(leadId).success) return { ok: false, error: "Invalid lead." };
  if (!(ACTIVITY_TYPES as readonly string[]).includes(type ?? "")) {
    return { ok: false, error: "Pick what you're logging." };
  }
  if (dueAt === undefined) return { ok: false, error: "Invalid date." };
  if (type === "call" && !outcome) return { ok: false, error: "Pick the call outcome." };
  if ((type === "note" || type === "task") && !body) return { ok: false, error: "Write something first." };
  if ((type === "site_visit" || type === "task") && !dueAt) return { ok: false, error: "Pick a date and time." };

  const { error } = await session.supabase.from("activities").insert({
    lead_id: leadId,
    type,
    body: body?.slice(0, 5000) ?? null,
    outcome: type === "call" ? outcome : null,
    due_at: type === "site_visit" || type === "task" ? dueAt : null,
    created_by: session.userId,
  });
  if (error) return { ok: false, error: friendlyError(error) };

  // Move the pipeline forward automatically, like Zoho's workflow rules.
  const { data: lead } = await session.supabase
    .from("leads")
    .select("status")
    .eq("id", leadId!)
    .maybeSingle<Pick<Lead, "status">>();
  const next =
    type === "site_visit" && (lead?.status === "New Lead" || lead?.status === "Contacted")
      ? "Site Visit Scheduled"
      : type === "call" && lead?.status === "New Lead"
        ? "Contacted"
        : null;
  if (next) await session.supabase.from("leads").update({ status: next }).eq("id", leadId!);

  refresh();
  const labels = { call: "Call logged.", note: "Note added.", site_visit: "Site visit scheduled.", task: "Task added." };
  return { ok: true, message: labels[type as keyof typeof labels] };
}

export async function setActivityDone(id: string, done: boolean, feedback?: string): Promise<ActionResult> {
  const session = await staffForAction();
  if ("error" in session) return { ok: false, error: session.error };
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid activity." };

  const changes: Record<string, unknown> = { done };
  if (feedback?.trim()) changes.body = feedback.trim().slice(0, 5000);

  const { error, count } = await session.supabase
    .from("activities")
    .update(changes, { count: "exact" })
    .eq("id", id);
  if (error) return { ok: false, error: friendlyError(error) };
  if (!count) return { ok: false, error: "Only the person who added it (or an admin) can change it." };

  refresh();
  return { ok: true, message: done ? "Marked as done." : "Reopened." };
}

export async function deleteActivity(id: string): Promise<ActionResult> {
  const session = await staffForAction();
  if ("error" in session) return { ok: false, error: session.error };
  if (!can(session.profile.role).deleteAnything) {
    return { ok: false, error: "Only the master admin can delete entries." };
  }
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid activity." };

  const { error } = await session.supabase.from("activities").delete().eq("id", id);
  if (error) return { ok: false, error: friendlyError(error) };

  refresh();
  return { ok: true, message: "Entry deleted." };
}
