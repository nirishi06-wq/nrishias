import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { LeadForm } from "@/components/crm/lead-form";
import { PageHeader } from "@/components/crm/page-header";
import { requireStaff } from "@/lib/auth";
import { can, type Profile } from "@/lib/crm";

export const metadata: Metadata = { title: "New lead" };

export default async function NewLeadPage() {
  const { supabase, profile } = await requireStaff();
  const rules = can(profile.role);

  const [{ data: properties }, { data: people }] = await Promise.all([
    supabase.from("properties").select("title").order("title"),
    rules.assignLeads ? supabase.from("profiles").select("*").order("full_name") : Promise.resolve({ data: null }),
  ]);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href="/admin/leads" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Leads
      </Link>
      <PageHeader
        title="New lead"
        description={
          profile.role === "agent"
            ? "Leads you add are assigned to you."
            : rules.assignLeads
              ? "Add the details, then assign it and plan the first call."
              : "The master admin will assign it to an agent."
        }
      />
      <div className="rounded-xl border bg-card p-5 shadow-xs">
        <LeadForm
          propertyTitles={(properties ?? []).map((p) => p.title as string)}
          planPeople={rules.assignLeads ? ((people ?? []) as Profile[]) : undefined}
        />
      </div>
    </div>
  );
}
