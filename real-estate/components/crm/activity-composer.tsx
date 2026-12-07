"use client";

import { useState } from "react";
import { CalendarCheck, ListTodo, NotebookPen, PhoneCall } from "lucide-react";

import { addActivity } from "@/app/actions/leads";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { ActivityType } from "@/lib/crm";
import { CALL_OUTCOMES } from "@/lib/leads";
import { cn } from "@/lib/utils";

import { ActionForm, Field, SubmitButton } from "./forms";

const TABS = [
  { type: "call", label: "Log call", icon: PhoneCall },
  { type: "note", label: "Note", icon: NotebookPen },
  { type: "site_visit", label: "Site visit", icon: CalendarCheck },
  { type: "task", label: "Task", icon: ListTodo },
] as const;

export function ActivityComposer({ leadId }: { leadId: string }) {
  const [type, setType] = useState<ActivityType>("call");

  return (
    <div className="rounded-xl border bg-card shadow-xs">
      <div role="tablist" aria-label="Add to timeline" className="flex gap-1 overflow-x-auto border-b p-1.5">
        {TABS.map(({ type: t, label, icon: Icon }) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={type === t}
            onClick={() => setType(t)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
              type === t ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>
      <ActionForm key={type} action={addActivity} resetOnSuccess className="grid gap-3 p-4">
        <input type="hidden" name="lead_id" value={leadId} />
        <input type="hidden" name="type" value={type} />
        {type === "call" && (
          <Field label="Outcome" htmlFor="outcome">
            <NativeSelect id="outcome" name="outcome" defaultValue="" required>
              <option value="" disabled>
                How did the call go?
              </option>
              {CALL_OUTCOMES.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </NativeSelect>
          </Field>
        )}
        {(type === "site_visit" || type === "task") && (
          <Field label={type === "site_visit" ? "Visit date & time" : "Due"} htmlFor="due_at">
            <Input id="due_at" name="due_at" type="datetime-local" required />
          </Field>
        )}
        <Field
          label={type === "call" ? "Call notes" : type === "site_visit" ? "Property / meeting point" : type === "task" ? "What needs doing" : "Note"}
          htmlFor="body"
        >
          <Textarea
            id="body"
            name="body"
            rows={3}
            required={type === "note" || type === "task"}
            placeholder={
              type === "call"
                ? "What did they say? Any next steps?"
                : type === "site_visit"
                  ? "e.g. Cedar Ridge Residence, meet at the gate"
                  : type === "task"
                    ? "e.g. Send the floor plan on WhatsApp"
                    : "Anything the team should know"
            }
          />
        </Field>
        <div className="flex justify-end">
          <SubmitButton size="sm">{type === "call" ? "Log call" : type === "site_visit" ? "Schedule visit" : type === "task" ? "Add task" : "Add note"}</SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}
