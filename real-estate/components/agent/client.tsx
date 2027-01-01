"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { Loader2, LockKeyhole, Save } from "lucide-react";

import { agentSignIn, saveVisit, type FormState } from "@/app/agent/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";

/**
 * Submits through the action without React's automatic form reset, so a failed
 * sign-in or save keeps everything that was typed.
 */
function keepFields(dispatch: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => dispatch(fd));
  };
}

export function AgentLogin() {
  const [state, action, pending] = useActionState<FormState, FormData>(agentSignIn, {});
  return (
    <form onSubmit={keepFields(action)} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="username">Username</Label>
        <Input id="username" name="username" autoComplete="username" autoCapitalize="none" required autoFocus />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" className="h-11 w-full" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <LockKeyhole />} Sign in
      </Button>
    </form>
  );
}

export type VisitDefaults = {
  row: number;
  name: string;
  phone: string;
  siteVisit: string;
  siteVisitDate: string;
  visitFeedback: string;
  call: string;
  status: string;
  followUp: string;
  followUpTime: string;
};

/** A row of big buttons that acts as one choice (radio buttons underneath). */
function Choice({ name, options, value, onChange, tones }: { name: string; options: string[]; value: string; onChange: (v: string) => void; tones?: Record<string, string> }) {
  return (
    <div className="grid grid-flow-col auto-cols-fr gap-2" role="radiogroup">
      {options.map((o) => {
        const on = value === o;
        return (
          <label
            key={o}
            className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md border px-2 text-sm font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${
              on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted"
            }`}
          >
            <input type="radio" name={name} value={o} checked={on} onChange={() => onChange(o)} className="sr-only" />
            {tones?.[o] && <span className={`size-2 rounded-full ${tones[o]}`} aria-hidden />}
            {o}
          </label>
        );
      })}
    </div>
  );
}

export function VisitForm({ d, today, statuses }: { d: VisitDefaults; today: string; statuses: string[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveVisit, {});
  const [siteVisit, setSiteVisit] = useState(d.siteVisit);
  const [call, setCall] = useState(d.call);
  const [status, setStatus] = useState(d.status);

  return (
    <form onSubmit={keepFields(action)} className="space-y-6">
      <input type="hidden" name="row" value={d.row} />
      <input type="hidden" name="name" value={d.name} />
      <input type="hidden" name="phone" value={d.phone} />

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">Site visit</legend>
        <Choice
          name="siteVisit"
          options={["Not yet", "Scheduled", "Visited"]}
          value={siteVisit}
          onChange={(v) => {
            setSiteVisit(v);
            if (v === "Visited" && (!status || status === "New" || status === "Contacted")) setStatus("Site visit");
          }}
        />
        {(siteVisit === "Scheduled" || siteVisit === "Visited") && (
          <div className="space-y-2">
            <Label htmlFor="siteVisitDate">{siteVisit === "Scheduled" ? "Visit on" : "Visited on"}</Label>
            <Input
              id="siteVisitDate"
              name="siteVisitDate"
              type="date"
              defaultValue={d.siteVisitDate || (siteVisit === "Visited" ? today : "")}
              required={siteVisit === "Scheduled"}
              className="h-11"
            />
          </div>
        )}
        {siteVisit === "Visited" && (
          <div className="space-y-2">
            <Label htmlFor="visitFeedback">How did the visit go?</Label>
            <Textarea
              id="visitFeedback"
              name="visitFeedback"
              defaultValue={d.visitFeedback}
              rows={3}
              maxLength={1000}
              placeholder="Liked the 2 BHK, wants east facing, will discuss with family…"
            />
          </div>
        )}
        {siteVisit !== "Visited" && <input type="hidden" name="visitFeedback" value={d.visitFeedback} />}
        {siteVisit === "Not yet" || !siteVisit ? <input type="hidden" name="siteVisitDate" value={d.siteVisitDate} /> : null}
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">Type of call</legend>
        <Choice name="call" options={["Hot", "Warm", "Cold"]} value={call} onChange={setCall} tones={{ Hot: "bg-red-500", Warm: "bg-amber-500", Cold: "bg-sky-500" }} />
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor="status" className="font-semibold">
          Status
        </Label>
        <NativeSelect id="status" name="status" value={status} onChange={(e) => setStatus(e.target.value)} className="h-11">
          <option value="">Not set</option>
          {statuses.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </NativeSelect>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">Next follow-up</legend>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="followUp">Date</Label>
            <Input id="followUp" name="followUp" type="date" defaultValue={d.followUp} className="h-11" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="followUpTime">Time</Label>
            <Input id="followUpTime" name="followUpTime" type="time" defaultValue={d.followUpTime} className="h-11" />
          </div>
        </div>
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor="note" className="font-semibold">
          Add a note
        </Label>
        <Textarea id="note" name="note" rows={2} maxLength={500} placeholder="Added after the old notes, with today's date." />
      </div>

      {state.error && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {state.error}
        </p>
      )}

      <Button type="submit" className="h-12 w-full text-base" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Save />} {pending ? "Saving to the sheet…" : "Save"}
      </Button>
    </form>
  );
}
