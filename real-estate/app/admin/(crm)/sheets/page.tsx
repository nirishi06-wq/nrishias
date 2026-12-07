import type { Metadata } from "next";
import { headers } from "next/headers";
import { Download, FileSpreadsheet, Link2, Trash } from "lucide-react";

import { revokeSheetLink } from "@/app/actions/sheets";
import { CopyField } from "@/components/crm/copy-field";
import { ConfirmAction } from "@/components/crm/forms";
import { PageHeader } from "@/components/crm/page-header";
import { SheetImport } from "@/components/crm/sheet-import";
import { SheetLinkForm } from "@/components/crm/sheet-link-form";
import { Button } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth";
import { type Profile } from "@/lib/crm";
import { formatDateTime } from "@/lib/leads";

export const metadata: Metadata = { title: "Excel & Google Sheets" };

type SheetLink = {
  id: string;
  token: string;
  dataset: "leads" | "reports";
  label: string | null;
  created_at: string;
  last_used_at: string | null;
};

export default async function SheetsPage() {
  const { supabase, profile } = await requireStaff();
  const isMaster = profile.role === "master_admin";

  const [{ data: people }, { data: links }] = await Promise.all([
    supabase.from("profiles").select("*").order("full_name"),
    isMaster
      ? supabase.from("sheet_links").select("*").order("created_at", { ascending: false })
      : Promise.resolve({ data: null }),
  ]);

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;

  const downloads = [
    { label: "Leads", href: "/api/export/leads" },
    { label: "Daily reports", href: "/api/export/reports" },
  ];

  return (
    <>
      <PageHeader
        title="Excel & Google Sheets"
        description="Download your data, bring leads in from a spreadsheet, or keep a sheet updated automatically."
      />

      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="flex items-center gap-2 font-medium">
          <Download className="size-4 text-muted-foreground" /> Download
        </h2>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">
          {profile.role === "agent"
            ? "Includes your leads and your own daily reports."
            : isMaster
              ? "Includes every lead and everyone's daily reports."
              : "Includes every lead and your own daily reports."}{" "}
          Excel files open in Google Sheets too (File → Import).
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {downloads.map((d) => (
            <div key={d.href} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
              <span className="flex items-center gap-2 text-sm font-medium">
                <FileSpreadsheet className="size-4 text-primary" /> {d.label}
              </span>
              <span className="flex gap-2">
                <Button asChild size="sm">
                  <a href={`${d.href}?format=xlsx`} download>
                    Excel
                  </a>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <a href={`${d.href}?format=csv`} download>
                    CSV
                  </a>
                </Button>
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-medium">
              <FileSpreadsheet className="size-4 text-muted-foreground" /> Import leads
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Columns are matched by name: Name, Phone, Email, Budget, Property, Source, Status, Notes
              {isMaster ? ", Priority, Next call" : ""}. You&apos;ll see a preview before anything is saved.
            </p>
          </div>
          <Button asChild size="sm" variant="ghost">
            <a href="/api/export/template?format=xlsx" download>
              <Download /> Template
            </a>
          </Button>
        </div>
        <SheetImport role={profile.role} people={(people ?? []) as Profile[]} />
      </section>

      {isMaster && (
        <section className="rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="flex items-center gap-2 font-medium">
            <Link2 className="size-4 text-muted-foreground" /> Live links
          </h2>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            A live link keeps a Google Sheet or Excel workbook in sync with the CRM (read-only). Anyone who has the link
            can see the data, so share it carefully and revoke it when it&apos;s no longer needed. Only you can see this
            section.
          </p>

          <SheetLinkForm />

          <div className="mt-5 space-y-3">
            {((links ?? []) as SheetLink[]).length === 0 && (
              <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                No live links yet.
              </p>
            )}
            {((links ?? []) as SheetLink[]).map((l) => {
              const url = `${origin}/api/sheets/${l.token}`;
              return (
                <div key={l.id} className="space-y-3 rounded-lg border p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">
                        {l.label || (l.dataset === "leads" ? "All leads" : "Daily reports")}
                        <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-normal text-muted-foreground">
                          {l.dataset === "leads" ? "Leads" : "Daily reports"}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Created {formatDateTime(l.created_at)} ·{" "}
                        {l.last_used_at ? `last read ${formatDateTime(l.last_used_at)}` : "not used yet"}
                      </p>
                    </div>
                    <ConfirmAction
                      run={revokeSheetLink.bind(null, l.id)}
                      title="Revoke this live link?"
                      description="Sheets that use it stop updating straight away. This can't be undone."
                      confirmLabel="Revoke link"
                      variant="ghost"
                      className="text-muted-foreground"
                    >
                      <Trash /> Revoke
                    </ConfirmAction>
                  </div>
                  <div className="grid gap-3 lg:grid-cols-2">
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium">Google Sheets: paste into cell A1</p>
                      <CopyField value={`=IMPORTDATA("${url}")`} label="Google Sheets formula" />
                      <p className="text-xs text-muted-foreground">Google refreshes it about once an hour.</p>
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium">Excel: Data → Get Data → From Web</p>
                      <CopyField value={url} label="Link" />
                      <p className="text-xs text-muted-foreground">
                        Paste the link, click Load. Use Data → Refresh All to update (or set auto-refresh in Query
                        Properties).
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
