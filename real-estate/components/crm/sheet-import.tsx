"use client";

import { startTransition, useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileSpreadsheet, Link2, LoaderCircle, TriangleAlert, Upload } from "lucide-react";
import { toast } from "sonner";

import { commitImport, previewImport, type ImportPreview } from "@/app/actions/sheets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { displayName, ROLE_LABELS, type Profile, type Role } from "@/lib/crm";
import { cn } from "@/lib/utils";

import { PriorityBadge } from "./badges";
import { Field } from "./forms";
import { StatusBadge } from "./status-badge";

export function SheetImport({ role, people }: { role: Role; people: Profile[] }) {
  const router = useRouter();
  const [mode, setMode] = useState<"file" | "link">("file");
  const [preview, formAction, reading] = useActionState<ImportPreview | null, FormData>(async (prev, fd) => {
    const result = await previewImport(prev, fd);
    if (!result.ok) toast.error(result.error);
    return result;
  }, null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [ownerId, setOwnerId] = useState("");
  const [saving, startSaving] = useTransition();
  const isMaster = role === "master_admin";

  const ready = preview?.ok ? preview : null;
  const dupes = new Set(ready?.duplicates ?? []);
  const toImport = ready ? ready.leads.length - (skipDuplicates ? dupes.size : 0) : 0;

  return (
    <div className="space-y-5">
      <form
        action={formAction}
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          startTransition(() => formAction(fd));
        }}
        className="space-y-4"
      >
        <div role="tablist" aria-label="Import from" className="inline-flex rounded-lg border bg-background p-0.5">
          {(
            [
              { value: "file", label: "Excel / CSV file", icon: FileSpreadsheet },
              { value: "link", label: "Google Sheets", icon: Link2 },
            ] as const
          ).map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              onClick={() => setMode(value)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors",
                mode === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>

        {mode === "file" ? (
          <Field label="Spreadsheet" htmlFor="file" hint=".xlsx or .csv, up to 5 MB and 2,000 rows. The first row must be the column names. In an Excel file with several sheets, the sheet named “Leads” is used.">
            <Input
              id="file"
              name="file"
              type="file"
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              required
              className="h-auto py-1.5"
            />
          </Field>
        ) : (
          <Field
            label="Google Sheets link"
            htmlFor="sheet_url"
            hint="In Google Sheets click Share → General access → “Anyone with the link” (Viewer), then copy the link. The tab open in the link is imported."
          >
            <Input id="sheet_url" name="sheet_url" type="url" required placeholder="https://docs.google.com/spreadsheets/d/…" />
          </Field>
        )}

        <Button type="submit" variant="outline" disabled={reading}>
          {reading ? <LoaderCircle className="animate-spin" /> : <Upload />}
          Preview import
        </Button>
      </form>

      {ready && (
        <div className="space-y-4 rounded-lg border bg-muted/30 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-medium">
              {ready.sourceName}: {ready.leads.length} lead{ready.leads.length === 1 ? "" : "s"} found
            </p>
            <p className="text-xs text-muted-foreground">
              Columns used: {ready.matched.map((m) => `${m.column} → ${m.field}`).join(", ")}
              {ready.ignored.length > 0 && ` · ignored: ${ready.ignored.join(", ")}`}
            </p>
          </div>

          {(ready.skipped.length > 0 || dupes.size > 0) && (
            <div className="space-y-1 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              {dupes.size > 0 && (
                <p className="flex items-center gap-1.5">
                  <TriangleAlert className="size-4" /> {dupes.size} already in the CRM (same phone or email).
                </p>
              )}
              {ready.skipped.length > 0 && (
                <p>
                  {ready.skipped.length} row{ready.skipped.length === 1 ? "" : "s"} can&apos;t be imported:{" "}
                  {ready.skipped
                    .slice(0, 6)
                    .map((s) => `row ${s.row} (${s.reason.toLowerCase()})`)
                    .join(", ")}
                  {ready.skipped.length > 6 && "…"}
                </p>
              )}
            </div>
          )}

          <div className="overflow-x-auto rounded-md border bg-background">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Name</th>
                  <th className="px-3 py-2 font-medium">Phone</th>
                  <th className="px-3 py-2 font-medium">Email</th>
                  <th className="px-3 py-2 font-medium">Property</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  {isMaster && <th className="px-3 py-2 font-medium">Priority</th>}
                  <th className="px-3 py-2 font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {ready.leads.slice(0, 10).map((l, i) => (
                  <tr key={i} className={cn(dupes.has(i) && skipDuplicates && "opacity-50")}>
                    <td className="px-3 py-2 font-medium">{l.name}</td>
                    <td className="px-3 py-2 text-muted-foreground">{l.phone ?? "—"}</td>
                    <td className="max-w-48 truncate px-3 py-2 text-muted-foreground">{l.email ?? "—"}</td>
                    <td className="max-w-48 truncate px-3 py-2">{l.property_interest ?? "—"}</td>
                    <td className="px-3 py-2">
                      <StatusBadge status={l.status} />
                    </td>
                    {isMaster && (
                      <td className="px-3 py-2">
                        <PriorityBadge priority={l.priority} />
                      </td>
                    )}
                    <td className="px-3 py-2 text-xs text-amber-700 dark:text-amber-300">{dupes.has(i) ? "Duplicate" : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {ready.leads.length > 10 && (
              <p className="border-t px-3 py-2 text-xs text-muted-foreground">…and {ready.leads.length - 10} more</p>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              {dupes.size > 0 && (
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={skipDuplicates}
                    onChange={(e) => setSkipDuplicates(e.target.checked)}
                    className="size-4 accent-[var(--primary)]"
                  />
                  Skip duplicates
                </label>
              )}
              {isMaster && (
                <Field label="Assign all to" htmlFor="import_owner" className="sm:w-56">
                  <NativeSelect id="import_owner" value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
                    <option value="">Leave unassigned</option>
                    {people
                      .filter((p) => p.active)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {displayName(p)} · {ROLE_LABELS[p.role]}
                        </option>
                      ))}
                  </NativeSelect>
                </Field>
              )}
            </div>
            <Button
              disabled={saving || toImport === 0}
              onClick={() =>
                startSaving(async () => {
                  const result = await commitImport({
                    leads: ready.leads,
                    skipDuplicates,
                    ownerId: isMaster && ownerId ? ownerId : null,
                  });
                  if (!result.ok) {
                    toast.error(result.error);
                    return;
                  }
                  toast.success(result.message ?? "Imported.");
                  router.push("/admin/leads");
                })
              }
            >
              {saving && <LoaderCircle className="animate-spin" />}
              Import {toImport} lead{toImport === 1 ? "" : "s"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {role === "agent"
              ? "Imported leads are assigned to you."
              : isMaster
                ? "Priority and next call date are imported only for you as master admin."
                : "Imported leads stay unassigned until the master admin assigns them."}
          </p>
        </div>
      )}
    </div>
  );
}
