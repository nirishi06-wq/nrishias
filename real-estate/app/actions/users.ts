"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

import { staffForAction } from "@/lib/auth";
import { ROLES, type ActionResult } from "@/lib/crm";
import { friendlyError, text } from "@/lib/form";
import { supabaseEnv } from "@/lib/supabase/env";

async function masterOnly() {
  const session = await staffForAction();
  if ("error" in session) return session;
  if (session.profile.role !== "master_admin") return { error: "Only the master admin can manage users." };
  return session;
}

export async function updateUser(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const session = await masterOnly();
  if ("error" in session) return { ok: false, error: session.error };

  const parsed = z
    .object({
      id: z.uuid(),
      full_name: z.string().max(120).nullable(),
      role: z.enum(ROLES),
      active: z.boolean(),
    })
    .safeParse({
      id: text(formData, "id"),
      full_name: text(formData, "full_name"),
      role: text(formData, "role"),
      active: formData.get("active") === "on",
    });
  if (!parsed.success) return { ok: false, error: "Invalid user details." };

  const { id, ...changes } = parsed.data;
  const { error, count } = await session.supabase
    .from("profiles")
    .update(changes, { count: "exact" })
    .eq("id", id);
  if (error) {
    return {
      ok: false,
      error: /master admin is required/i.test(error.message)
        ? "Keep at least one active master admin."
        : friendlyError(error),
    };
  }
  if (!count) return { ok: false, error: "User not found." };

  revalidatePath("/admin", "layout");
  return { ok: true, message: "User updated." };
}

/** Creates a login directly. Needs SUPABASE_SERVICE_ROLE_KEY on the server. */
export async function createUser(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const session = await masterOnly();
  if ("error" in session) return { ok: false, error: session.error };

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    return { ok: false, error: "Add SUPABASE_SERVICE_ROLE_KEY to the server settings to create users here." };
  }

  const parsed = z
    .object({
      full_name: z.string().min(1, "Name is required.").max(120),
      email: z.email("Enter a valid email."),
      password: z.string().min(8, "Password needs at least 8 characters.").max(72),
      role: z.enum(ROLES),
    })
    .safeParse({
      full_name: text(formData, "full_name") ?? "",
      email: text(formData, "email") ?? "",
      password: String(formData.get("password") ?? ""),
      role: text(formData, "role") ?? "agent",
    });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { url } = supabaseEnv();
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    app_metadata: { role: parsed.data.role },
    user_metadata: { full_name: parsed.data.full_name },
  });
  if (error) {
    return {
      ok: false,
      error: /already/i.test(error.message) ? "A user with that email already exists." : friendlyError(error),
    };
  }

  revalidatePath("/admin/users");
  return { ok: true, message: `${parsed.data.full_name} can now sign in.` };
}
