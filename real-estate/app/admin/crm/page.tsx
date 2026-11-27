import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { CrmDashboard } from "@/components/crm/crm-dashboard";
import type { Lead } from "@/lib/leads";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "CRM" };

export default async function CrmPage() {
  // Always render per request: this page depends on the signed-in user.
  await connection();
  if (!hasSupabaseEnv) redirect("/admin/login");

  const supabase = await createClient();

  // Second check after the proxy: never render leads without a verified session.
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/admin/login");

  const { data, error } = await supabase
    .from("leads")
    .select("*")
    .order("created_at", { ascending: false });

  return (
    <CrmDashboard
      leads={(data ?? []) as Lead[]}
      userEmail={typeof auth.claims.email === "string" ? auth.claims.email : undefined}
      loadError={error?.message}
    />
  );
}
