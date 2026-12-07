"use client";

import { createUser, updateUser } from "@/app/actions/users";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { ROLE_LABELS, ROLES, type Profile } from "@/lib/crm";

import { Avatar } from "./badges";
import { ActionForm, Field, SubmitButton } from "./forms";

export function UserRow({ person, isMe }: { person: Profile; isMe: boolean }) {
  return (
    <ActionForm
      action={updateUser}
      aria-label={`Access for ${person.email}`}
      className="grid items-center gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_11rem_7rem_auto]"
    >
      <input type="hidden" name="id" value={person.id} />
      <div className="flex min-w-0 items-center gap-3">
        <Avatar profile={person} className="size-8 text-xs" />
        <div className="grid min-w-0 flex-1 gap-1">
          <Input
            name="full_name"
            defaultValue={person.full_name ?? ""}
            aria-label="Name"
            placeholder="Name"
            className="h-8"
          />
          <p className="truncate text-xs text-muted-foreground">
            {person.email}
            {isMe && " · you"}
          </p>
        </div>
      </div>
      <NativeSelect name="role" defaultValue={person.role} aria-label="Role">
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {ROLE_LABELS[r]}
          </option>
        ))}
      </NativeSelect>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={person.active} className="size-4 accent-[var(--primary)]" />
        Active
      </label>
      <SubmitButton size="sm" variant="outline">
        Save
      </SubmitButton>
    </ActionForm>
  );
}

export function NewUserForm() {
  return (
    <ActionForm action={createUser} resetOnSuccess className="grid gap-4 sm:grid-cols-2">
      <Field label="Name" htmlFor="new_full_name">
        <Input id="new_full_name" name="full_name" required />
      </Field>
      <Field label="Email" htmlFor="new_email">
        <Input id="new_email" name="email" type="email" required autoComplete="off" />
      </Field>
      <Field label="Temporary password" htmlFor="new_password" hint="At least 8 characters. Share it privately.">
        <Input id="new_password" name="password" type="text" minLength={8} required autoComplete="new-password" />
      </Field>
      <Field label="Role" htmlFor="new_role">
        <NativeSelect id="new_role" name="role" defaultValue="agent">
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <div className="flex justify-end sm:col-span-2">
        <SubmitButton>Create login</SubmitButton>
      </div>
    </ActionForm>
  );
}
