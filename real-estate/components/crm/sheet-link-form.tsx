"use client";

import { createSheetLink } from "@/app/actions/sheets";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";

import { ActionForm, Field, SubmitButton } from "./forms";

export function SheetLinkForm() {
  return (
    <ActionForm action={createSheetLink} resetOnSuccess className="grid gap-3 sm:grid-cols-[12rem_1fr_auto] sm:items-end">
      <Field label="Share" htmlFor="dataset">
        <NativeSelect id="dataset" name="dataset" defaultValue="leads">
          <option value="leads">All leads</option>
          <option value="reports">Daily reports</option>
        </NativeSelect>
      </Field>
      <Field label="Name (optional)" htmlFor="label">
        <Input id="label" name="label" maxLength={80} placeholder="e.g. Weekly review sheet" />
      </Field>
      <SubmitButton>Create live link</SubmitButton>
    </ActionForm>
  );
}
