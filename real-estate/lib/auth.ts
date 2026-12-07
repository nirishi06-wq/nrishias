import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import type { Profile } from "@/lib/crm";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

/** The signed-in user and their CRM profile, read once per request. */
export const getSession = cache(async () => {
  // Always per request: the answer depends on the signed-in user.
  await connection();
  if (!hasSupabaseEnv) return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = typeof data?.claims?.sub === "string" ? data.claims.sub : null;
  if (!userId) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle<Profile>();

  return { supabase, userId, profile: profile ?? null };
});

export type StaffSession = NonNullable<Awaited<ReturnType<typeof getSession>>> & { profile: Profile };

/** For pages: signed-in, active staff only. */
export async function requireStaff(): Promise<StaffSession> {
  const session = await getSession();
  if (!session) redirect("/admin/login");
  if (!session.profile || !session.profile.active) redirect("/admin/no-access");
  return session as StaffSession;
}

/** For pages only the master admin may open. */
export async function requireMaster(): Promise<StaffSession> {
  const session = await requireStaff();
  if (session.profile.role !== "master_admin") redirect("/admin");
  return session;
}

/** For Server Actions: returns the session or an error message instead of redirecting. */
export async function staffForAction(): Promise<StaffSession | { error: string }> {
  const session = await getSession();
  if (!session) return { error: "Your session expired. Please sign in again." };
  if (!session.profile || !session.profile.active) {
    return { error: "Your account doesn't have CRM access." };
  }
  return session as StaffSession;
}
