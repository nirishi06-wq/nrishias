"use client";

import { useState } from "react";

import { createProperty, updateProperty } from "@/app/actions/properties";
import { PropertyImage } from "@/components/site/property-image";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { PROPERTY_STATUSES, PROPERTY_TONES, type PropertyRow } from "@/lib/crm";
import { cn } from "@/lib/utils";

import { ActionForm, Field, SubmitButton } from "./forms";

export function PropertyForm({ property, readOnly }: { property?: PropertyRow; readOnly?: boolean }) {
  const [tone, setTone] = useState(property?.tone ?? PROPERTY_TONES[0].value);

  return (
    <ActionForm action={property ? updateProperty : createProperty} className="grid gap-5">
      {property && <input type="hidden" name="id" value={property.id} />}
      <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" htmlFor="title" className="sm:col-span-2">
          <Input id="title" name="title" defaultValue={property?.title} required maxLength={200} placeholder="e.g. Palm Grove Villa" />
        </Field>
        <Field label="Location" htmlFor="location">
          <Input id="location" name="location" defaultValue={property?.location ?? ""} placeholder="e.g. Whitefield, Bengaluru" />
        </Field>
        <Field label="Price" htmlFor="price">
          <Input id="price" name="price" defaultValue={property?.price ?? ""} placeholder="e.g. ₹1.2 Cr" />
        </Field>
        <Field label="Type" htmlFor="type">
          <Input id="type" name="type" list="property-types" defaultValue={property?.type ?? ""} placeholder="Apartment, Villa, Plot…" />
          <datalist id="property-types">
            {["Apartment", "Villa", "Independent house", "Penthouse", "Plot", "Townhouse", "Commercial"].map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </Field>
        <Field label="Area" htmlFor="area">
          <Input id="area" name="area" defaultValue={property?.area ?? ""} placeholder="e.g. 1,850 sq ft" />
        </Field>
        <Field label="Bedrooms" htmlFor="beds">
          <Input id="beds" name="beds" type="number" min={0} max={100} defaultValue={property?.beds ?? ""} />
        </Field>
        <Field label="Bathrooms" htmlFor="baths">
          <Input id="baths" name="baths" type="number" min={0} max={100} defaultValue={property?.baths ?? ""} />
        </Field>
        <Field label="Short summary" htmlFor="summary" className="sm:col-span-2" hint="One line shown on the listing card.">
          <Input id="summary" name="summary" defaultValue={property?.summary ?? ""} maxLength={300} />
        </Field>
        <Field label="Description" htmlFor="description" className="sm:col-span-2">
          <Textarea id="description" name="description" rows={5} defaultValue={property?.description ?? ""} />
        </Field>
        <Field label="Features" htmlFor="features" className="sm:col-span-2" hint="One per line, or separated by commas.">
          <Textarea id="features" name="features" rows={3} defaultValue={property?.features.join("\n") ?? ""} placeholder={"Covered parking\nClubhouse\n24×7 security"} />
        </Field>
        <Field label="Availability" htmlFor="status">
          <NativeSelect id="status" name="status" defaultValue={property?.status ?? "Available"}>
            {PROPERTY_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Web address" htmlFor="slug" hint="Leave blank to make one from the title.">
          <Input id="slug" name="slug" defaultValue={property?.slug ?? ""} placeholder="palm-grove-villa" />
        </Field>
        <fieldset className="grid gap-2 sm:col-span-2">
          <legend className="mb-1 text-sm font-medium">Cover colour</legend>
          <input type="hidden" name="tone" value={tone} />
          <div className="flex flex-wrap gap-2">
            {PROPERTY_TONES.map((t) => (
              <button
                key={t.value}
                type="button"
                aria-pressed={tone === t.value}
                aria-label={t.label}
                onClick={() => setTone(t.value)}
                className={cn(
                  "w-20 overflow-hidden rounded-md border-2 transition focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                  tone === t.value ? "border-primary" : "border-transparent opacity-70 hover:opacity-100"
                )}
              >
                <PropertyImage tone={t.value} className="aspect-[4/3]" />
              </button>
            ))}
          </div>
        </fieldset>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            name="published"
            defaultChecked={property?.published ?? true}
            className="size-4 rounded border-input accent-[var(--primary)]"
          />
          Show on the public website
        </label>
      </fieldset>
      {!readOnly && (
        <div className="flex justify-end">
          <SubmitButton>{property ? "Save property" : "Add property"}</SubmitButton>
        </div>
      )}
    </ActionForm>
  );
}
