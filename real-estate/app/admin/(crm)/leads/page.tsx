import type { Metadata } from "next";
import Link from "next/link";
import { FileSpreadsheet, Plus } from "lucide-react";

import { LeadsView } from "@/components/crm/leads-view";
import { PageHeader } from "@/components/crm/page-header";
import { Button } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth";
import { can, type Profile } from "@/lib/crm";
import type { Lead } from "@/lib/leads";

export const metadata: Metadata = { title: "Leads" };

export default async function LeadsPage() {
  const { supabase, profile } = await requireStaff();
  const seeAll = can(profile.role).seeAllLeads;

  const [{ data: leads, error }, { data: people }] = await Promise.all([
    supabase.from("leads").select("*").order("created_at", { ascending: false }),
    supabase.from("profiles").select("*").order("full_name"),
  ]);

  return (
    <>
      <PageHeader
        title="Leads"
        description={seeAll ? "Every lead in the business." : "Leads assigned to you."}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/admin/sheets">
                <FileSpreadsheet /> Import / export
              </Link>
            </Button>
            <Button asChild>
              <Link href="/admin/leads/new">
                <Plus /> New lead
              </Link>
            </Button>
          </>
        }
      />
      {error && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          Couldn&apos;t load leads: {error.message}
        </p>
      )}
      <LeadsView
        leads={(leads ?? []) as Lead[]}
        people={(people ?? []) as Profile[]}
        meId={profile.id}
        showOwner={seeAll}
      />
    </>
  );
}
