"use client";

import { createLead, updateLeadDetails } from "@/app/actions/leads";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { Profile } from "@/lib/crm";
import { BUDGET_OPTIONS, LEAD_SOURCES, LEAD_STATUSES, type Lead } from "@/lib/leads";

import { CallPlanFields } from "./call-plan";
import { ActionForm, Field, SubmitButton } from "./forms";

type Props = {
  lead?: Lead;
  propertyTitles: string[];
  /** Master admin only: lets the form set owner, priority and call date. */
  planPeople?: Profile[];
  readOnly?: boolean;
  /** Single column, for the narrow side panel. */
  compact?: boolean;
};

export function LeadForm({ lead, propertyTitles, planPeople, readOnly, compact }: Props) {
  const creating = !lead;
  const budgets: string[] = [...BUDGET_OPTIONS];
  if (lead?.budget && !budgets.includes(lead.budget)) budgets.push(lead.budget);
  const sources: string[] = [...LEAD_SOURCES];
  if (lead?.source && !sources.includes(lead.source)) sources.push(lead.source);

  return (
    <ActionForm action={creating ? createLead : updateLeadDetails} className="grid gap-4">
      {lead && <input type="hidden" name="id" value={lead.id} />}
      <fieldset disabled={readOnly} className={compact ? "grid gap-4" : "grid gap-4 sm:grid-cols-2"}>
        <Field label="Full name" htmlFor="name" className="sm:col-span-2">
          <Input id="name" name="name" defaultValue={lead?.name} required maxLength={200} autoComplete="off" />
        </Field>
        <Field label="Phone" htmlFor="phone">
          <Input id="phone" name="phone" type="tel" defaultValue={lead?.phone ?? ""} placeholder="+91 98765 43210" />
        </Field>
        <Field label="Email" htmlFor="email">
          <Input id="email" name="email" type="email" defaultValue={lead?.email ?? ""} placeholder="name@example.com" />
        </Field>
        <Field label="Budget" htmlFor="budget">
          <NativeSelect id="budget" name="budget" defaultValue={lead?.budget ?? ""}>
            <option value="">Not given</option>
            {budgets.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Property of interest" htmlFor="property_interest">
          <Input
            id="property_interest"
            name="property_interest"
            list="property-titles"
            defaultValue={lead?.property_interest ?? ""}
            placeholder="Pick a listing or type"
          />
          <datalist id="property-titles">
            {propertyTitles.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </Field>
        <Field label="Source" htmlFor="source">
          <NativeSelect id="source" name="source" defaultValue={lead?.source ?? "Phone call"}>
            {sources.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Status" htmlFor="status">
          <NativeSelect id="status" name="status" defaultValue={lead?.status ?? "New Lead"}>
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Notes" htmlFor="notes" className="sm:col-span-2">
          <Textarea
            id="notes"
            name="notes"
            rows={4}
            defaultValue={lead?.notes ?? ""}
            placeholder="Requirements, preferred areas, family size…"
          />
        </Field>
      </fieldset>

      {creating && planPeople && (
        <div className="grid gap-4 rounded-lg border bg-muted/40 p-4">
          <p className="text-sm font-medium">Assignment &amp; call plan</p>
          <CallPlanFields people={planPeople} />
        </div>
      )}

      {!readOnly && (
        <div className="flex justify-end">
          <SubmitButton className={compact ? "w-full" : undefined}>{creating ? "Add lead" : "Save details"}</SubmitButton>
        </div>
      )}
    </ActionForm>
  );
}
