"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";

import { submitInquiry, type InquiryState } from "@/app/actions/inquiry";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { BUDGET_OPTIONS } from "@/lib/leads";
import { cn } from "@/lib/utils";

const initialState: InquiryState = { status: "idle" };

type Props = {
  /** Prefills (and hides) the property field, e.g. on a listing page. */
  property?: string;
  submitLabel?: string;
  className?: string;
};

export function InquiryForm({ property, submitLabel = "Send inquiry", className }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const [budget, setBudget] = useState("");

  const [state, formAction, pending] = useActionState(
    async (prev: InquiryState, data: FormData) => {
      const result = await submitInquiry(prev, data);
      if (result.status === "success") {
        toast.success("Inquiry sent", { description: result.message });
        formRef.current?.reset();
        setBudget("");
      } else if (result.status === "error") {
        toast.error("Couldn't send your inquiry", { description: result.message });
      }
      return result;
    },
    initialState
  );

  const errors = state.status === "error" ? state.fieldErrors : undefined;

  return (
    <form
      ref={formRef}
      // Submit in a transition (not via the action prop) so React doesn't
      // clear the fields when validation fails.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
      className={cn("grid gap-4", className)}
      noValidate
    >
      {/* Honeypot for bots */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Company
          <input type="text" name="company" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <Field label="Full name" htmlFor="name" error={errors?.name}>
        <Input
          id="name"
          name="name"
          autoComplete="name"
          placeholder="Your name"
          required
          aria-invalid={!!errors?.name}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Phone" htmlFor="phone" error={errors?.phone}>
          <Input
            id="phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="+91 98765 43210"
            aria-invalid={!!errors?.phone}
          />
        </Field>
        <Field label="Email" htmlFor="email" error={errors?.email}>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            aria-invalid={!!errors?.email}
          />
        </Field>
      </div>

      <div className={cn("grid gap-4", !property && "sm:grid-cols-2")}>
        <Field label="Budget" htmlFor="budget">
          <Select name="budget" value={budget} onValueChange={setBudget}>
            <SelectTrigger id="budget">
              <SelectValue placeholder="Select a range" />
            </SelectTrigger>
            <SelectContent>
              {BUDGET_OPTIONS.map((b) => (
                <SelectItem key={b} value={b}>
                  {b}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {property ? (
          <input type="hidden" name="property_interest" value={property} />
        ) : (
          <Field label="Property of interest" htmlFor="property_interest">
            <Input
              id="property_interest"
              name="property_interest"
              placeholder="e.g. 3 bed house, Riverside"
            />
          </Field>
        )}
      </div>

      <Field label="Message" htmlFor="message" hint="Optional">
        <Textarea
          id="message"
          name="message"
          rows={4}
          placeholder="Tell us what you're looking for, or when you'd like a site visit."
        />
      </Field>

      <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
        {pending && <LoaderCircle className="animate-spin" />}
        {pending ? "Sending…" : submitLabel}
      </Button>
    </form>
  );
}

function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={htmlFor}>
        {label}
        {hint && <span className="font-normal text-muted-foreground">({hint})</span>}
      </Label>
      {children}
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
