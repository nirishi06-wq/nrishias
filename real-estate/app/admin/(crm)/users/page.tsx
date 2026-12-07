import type { Metadata } from "next";
import { Check, Minus } from "lucide-react";

import { PageHeader } from "@/components/crm/page-header";
import { NewUserForm, UserRow } from "@/components/crm/user-forms";
import { requireMaster } from "@/lib/auth";
import { ROLE_LABELS, ROLES, type Profile } from "@/lib/crm";

export const metadata: Metadata = { title: "Team & access" };

const MATRIX: { label: string; roles: Record<(typeof ROLES)[number], boolean | string> }[] = [
  { label: "See leads", roles: { master_admin: "All", admin: "All", agent: "Own only" } },
  { label: "Add leads, contacts & properties", roles: { master_admin: true, admin: true, agent: true } },
  { label: "Edit contact details (every edit is recorded)", roles: { master_admin: true, admin: true, agent: "Own leads" } },
  { label: "Log calls, notes, site visits, tasks", roles: { master_admin: true, admin: true, agent: true } },
  { label: "Set call priority (Hot/Warm/Cold) & next call date", roles: { master_admin: true, admin: false, agent: false } },
  { label: "Assign / reassign leads", roles: { master_admin: true, admin: false, agent: false } },
  { label: "Undo changes", roles: { master_admin: true, admin: false, agent: false } },
  { label: "Delete anything", roles: { master_admin: true, admin: false, agent: false } },
  { label: "Daily reports", roles: { master_admin: "Own + full team report", admin: "Own", agent: "Own" } },
  { label: "Manage users", roles: { master_admin: true, admin: false, agent: false } },
];

export default async function UsersPage() {
  const { supabase, profile } = await requireMaster();
  const { data } = await supabase.from("profiles").select("*").order("created_at");
  const people = (data ?? []) as Profile[];
  const canCreate = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

  return (
    <>
      <PageHeader title="Team & access" description="Change roles, switch people off, and add new logins." />

      <section className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <h2 className="border-b px-4 py-3 font-medium">People ({people.length})</h2>
        <div className="divide-y">
          {people.map((p) => (
            <UserRow key={p.id} person={p} isMe={p.id === profile.id} />
          ))}
        </div>
        <p className="border-t bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground">
          Switching someone off signs them out of the CRM at their next click. Their leads stay; reassign them from the Leads page.
        </p>
      </section>

      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="font-medium">Add a team member</h2>
        {canCreate ? (
          <>
            <p className="mt-1 mb-4 text-sm text-muted-foreground">They can sign in straight away with this email and password.</p>
            <NewUserForm />
          </>
        ) : (
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
            <li>
              In Supabase, open <span className="font-medium text-foreground">Authentication → Users → Add user</span>, enter
              their email and a password, and tick <span className="font-medium text-foreground">Auto confirm</span>.
            </li>
            <li>They appear in the list above as an Agent. Change the role there if needed.</li>
            <li>
              To add people from this page instead, set <code className="rounded bg-muted px-1">SUPABASE_SERVICE_ROLE_KEY</code> in
              the server settings (never in the browser).
            </li>
          </ol>
        )}
      </section>

      <section className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <h2 className="border-b px-4 py-3 font-medium">Who can do what</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 font-medium" />
                {ROLES.map((r) => (
                  <th key={r} className="px-4 py-2 text-center font-medium">
                    {ROLE_LABELS[r]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {MATRIX.map((row) => (
                <tr key={row.label}>
                  <td className="px-4 py-2.5">{row.label}</td>
                  {ROLES.map((r) => {
                    const v = row.roles[r];
                    return (
                      <td key={r} className="px-4 py-2.5 text-center">
                        {v === true ? (
                          <Check className="mx-auto size-4 text-primary" aria-label="Yes" />
                        ) : v === false ? (
                          <Minus className="mx-auto size-4 text-muted-foreground" aria-label="No" />
                        ) : (
                          <span className="text-xs text-muted-foreground">{v}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
