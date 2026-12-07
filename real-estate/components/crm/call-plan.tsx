"use client";

import { useState } from "react";

import { updateCallPlan } from "@/app/actions/leads";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { displayName, ROLE_LABELS, type Profile } from "@/lib/crm";
import { addDaysISO, PRIORITIES, todayISO, type Lead } from "@/lib/leads";
import { cn } from "@/lib/utils";

import { ActionForm, Field, SubmitButton } from "./forms";

/** Owner, call priority and next call date. Rendered for the master admin only. */
export function CallPlanFields({ lead, people }: { lead?: Lead; people: Profile[] }) {
  const [date, setDate] = useState(lead?.next_follow_up ?? "");
  const [priority, setPriority] = useState(lead?.priority ?? "");
  const today = todayISO();
  const quick = [
    { label: "Today", value: today },
    { label: "Tomorrow", value: addDaysISO(today, 1) },
    { label: "In a week", value: addDaysISO(today, 7) },
  ];

  return (
    <div className="grid gap-4">
      <Field label="Owner" htmlFor="owner_id">
        <NativeSelect id="owner_id" name="owner_id" defaultValue={lead?.owner_id ?? ""}>
          <option value="">Unassigned</option>
          {people
            .filter((p) => p.active || p.id === lead?.owner_id)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {displayName(p)} · {ROLE_LABELS[p.role]}
              </option>
            ))}
        </NativeSelect>
      </Field>

      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Call priority</legend>
        <input type="hidden" name="priority" value={priority} />
        <div className="flex flex-wrap gap-2">
          {(["", ...PRIORITIES] as const).map((p) => (
            <button
              key={p || "none"}
              type="button"
              aria-pressed={priority === p}
              onClick={() => setPriority(p)}
              className={cn(
                "rounded-full border px-3 py-1 text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                priority === p
                  ? p === "Hot"
                    ? "border-red-600 bg-red-600 text-white"
                    : p === "Warm"
                      ? "border-orange-500 bg-orange-500 text-white"
                      : p === "Cold"
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-foreground bg-foreground text-background"
                  : "bg-background text-muted-foreground hover:text-foreground"
              )}
            >
              {p || "None"}
            </button>
          ))}
        </div>
      </fieldset>

      <Field label="Next call" htmlFor="next_follow_up">
        <Input id="next_follow_up" name="next_follow_up" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <div className="flex flex-wrap gap-1.5">
          {quick.map((q) => (
            <button
              key={q.label}
              type="button"
              onClick={() => setDate(q.value)}
              className="rounded-md border bg-background px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground"
            >
              {q.label}
            </button>
          ))}
          {date && (
            <button
              type="button"
              onClick={() => setDate("")}
              className="rounded-md px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground"
            >
              Clear
            </button>
          )}
        </div>
      </Field>
    </div>
  );
}

export function CallPlanForm({ lead, people }: { lead: Lead; people: Profile[] }) {
  return (
    <ActionForm action={updateCallPlan} className="grid gap-4">
      <input type="hidden" name="id" value={lead.id} />
      <CallPlanFields lead={lead} people={people} />
      <SubmitButton className="w-full">Save call plan</SubmitButton>
    </ActionForm>
  );
}
