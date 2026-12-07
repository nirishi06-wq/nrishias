"use client";

import { useRouter } from "next/navigation";

import { saveReport } from "@/app/actions/reports";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { DailyReport } from "@/lib/crm";

import { ActionForm, Field, SubmitButton } from "./forms";

export function ReportForm({
  date,
  today,
  report,
  crmCalls,
  crmVisits,
}: {
  date: string;
  today: string;
  report: DailyReport | null;
  crmCalls: number;
  crmVisits: number;
}) {
  const router = useRouter();
  return (
    <ActionForm key={`${date}-${report?.updated_at ?? "new"}`} action={saveReport} className="grid gap-4">
      <Field label="Date" htmlFor="report_date">
        <Input
          id="report_date"
          name="report_date"
          type="date"
          max={today}
          defaultValue={date}
          onChange={(e) => {
            if (e.target.value) router.replace(`/admin/reports?date=${e.target.value}`, { scroll: false });
          }}
        />
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Calls" htmlFor="calls_made">
          <Input id="calls_made" name="calls_made" type="number" min={0} defaultValue={report?.calls_made ?? crmCalls} />
        </Field>
        <Field label="Site visits" htmlFor="site_visits">
          <Input id="site_visits" name="site_visits" type="number" min={0} defaultValue={report?.site_visits ?? crmVisits} />
        </Field>
        <Field label="Deals closed" htmlFor="deals_closed">
          <Input id="deals_closed" name="deals_closed" type="number" min={0} defaultValue={report?.deals_closed ?? 0} />
        </Field>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">
        The CRM shows {crmCalls} call{crmCalls === 1 ? "" : "s"} and {crmVisits} site visit{crmVisits === 1 ? "" : "s"} logged by you on this day.
      </p>
      <Field label="Summary" htmlFor="summary">
        <Textarea
          id="summary"
          name="summary"
          rows={4}
          defaultValue={report?.summary ?? ""}
          placeholder="Who you met, what moved forward, what's blocked…"
        />
      </Field>
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">{report ? "You already filed this day. Saving updates it." : ""}</span>
        <SubmitButton>{report ? "Update report" : "Submit report"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
