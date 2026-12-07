import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Trash } from "lucide-react";
import { z } from "zod";

import { deleteProperty } from "@/app/actions/properties";
import { ConfirmAction } from "@/components/crm/forms";
import { PageHeader } from "@/components/crm/page-header";
import { PropertyForm } from "@/components/crm/property-form";
import { Button } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth";
import { can, type PropertyRow } from "@/lib/crm";

export const metadata: Metadata = { title: "Edit property" };

export default async function PropertyPage({ params }: PageProps<"/admin/properties/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const { supabase, profile } = await requireStaff();
  const { data } = await supabase.from("properties").select("*").eq("id", id).maybeSingle<PropertyRow>();
  if (!data) notFound();

  const rules = can(profile.role);
  const editable = rules.editAnyProperty || data.created_by === profile.id;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href="/admin/properties" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Properties
      </Link>
      <PageHeader
        title={data.title}
        description={editable ? "Changes appear on the website as soon as you save." : "View only. Agents can edit the properties they added."}
        actions={
          <>
            {data.published && (
              <Button asChild variant="outline">
                <Link href={`/properties/${data.slug}`} target="_blank">
                  <ExternalLink /> View on site
                </Link>
              </Button>
            )}
            {rules.deleteAnything && (
              <ConfirmAction
                run={deleteProperty.bind(null, data.id)}
                title="Delete this property?"
                description="It will disappear from the website. Leads that mention it are kept."
                confirmLabel="Delete property"
                redirectTo="/admin/properties"
                size="default"
              >
                <Trash /> Delete
              </ConfirmAction>
            )}
          </>
        }
      />
      <div className="rounded-xl border bg-card p-5 shadow-xs">
        <PropertyForm key={data.updated_at ?? data.id} property={data} readOnly={!editable} />
      </div>
    </div>
  );
}
