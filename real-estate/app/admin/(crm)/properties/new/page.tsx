import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { PageHeader } from "@/components/crm/page-header";
import { PropertyForm } from "@/components/crm/property-form";
import { requireStaff } from "@/lib/auth";

export const metadata: Metadata = { title: "Add property" };

export default async function NewPropertyPage() {
  await requireStaff();
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href="/admin/properties" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Properties
      </Link>
      <PageHeader title="Add property" description="It goes live on the website as soon as you save (untick “Show on the public website” to keep it hidden)." />
      <div className="rounded-xl border bg-card p-5 shadow-xs">
        <PropertyForm />
      </div>
    </div>
  );
}
