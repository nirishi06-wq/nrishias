import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarClock, Mail, Phone, Trash } from "lucide-react";
import { z } from "zod";

import { deleteLead } from "@/app/actions/leads";
import { ActivityComposer } from "@/components/crm/activity-composer";
import { Avatar, PriorityBadge } from "@/components/crm/badges";
import { CallPlanForm } from "@/components/crm/call-plan";
import { ConfirmAction } from "@/components/crm/forms";
import { LeadForm } from "@/components/crm/lead-form";
import { StatusBadge } from "@/components/crm/status-badge";
import { Timeline } from "@/components/crm/timeline";
import { requireStaff } from "@/lib/auth";
import { can, displayName, type Activity, type HistoryEntry, type Profile } from "@/lib/crm";
import { formatDate, formatDateTime, isFollowUpDue, type Lead } from "@/lib/leads";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Lead" };

export default async function LeadPage({ params }: PageProps<"/admin/leads/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const { supabase, profile } = await requireStaff();
  const rules = can(profile.role);

  const [{ data: lead }, { data: activities }, { data: history }, { data: people }, { data: properties }] =
    await Promise.all([
      supabase.from("leads").select("*").eq("id", id).maybeSingle<Lead>(),
      supabase.from("activities").select("*").eq("lead_id", id).order("created_at", { ascending: false }),
      supabase.from("lead_history").select("*").eq("lead_id", id).order("changed_at", { ascending: false }),
      supabase.from("profiles").select("*"),
      supabase.from("properties").select("title").order("title"),
    ]);

  // RLS hides leads that belong to other agents, so this also covers "not yours".
  if (!lead) notFound();

  const peopleList = (people ?? []) as Profile[];
  const peopleById = new Map(peopleList.map((p) => [p.id, p]));
  const owner = lead.owner_id ? peopleById.get(lead.owner_id) : null;
  const creator = lead.created_by ? peopleById.get(lead.created_by) : null;

  return (
    <>
      <Link href="/admin/leads" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Leads
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-2">
          <h1 className="font-serif text-2xl font-semibold tracking-tight break-words">{lead.name}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={lead.status} />
            <PriorityBadge priority={lead.priority} />
            <span className="text-xs text-muted-foreground">
              {lead.source} · added {formatDate(lead.created_at, true)}
              {creator ? ` by ${displayName(creator)}` : ""}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {lead.phone && (
            <a
              href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`}
              className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground shadow-xs hover:bg-primary/90"
            >
              <Phone className="size-4" /> Call
            </a>
          )}
          {lead.email && (
            <a
              href={`mailto:${lead.email}`}
              className="inline-flex h-9 items-center gap-2 rounded-md border bg-background px-3 text-sm font-medium shadow-xs hover:bg-accent"
            >
              <Mail className="size-4" /> Email
            </a>
          )}
          {rules.deleteAnything && (
            <ConfirmAction
              run={deleteLead.bind(null, lead.id)}
              title="Delete this lead?"
              description={`${lead.name} and their whole timeline will be removed for everyone. This can't be undone.`}
              confirmLabel="Delete lead"
              redirectTo="/admin/leads"
              size="default"
            >
              <Trash /> Delete
            </ConfirmAction>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <ActivityComposer leadId={lead.id} />
          <section aria-labelledby="timeline" className="space-y-3">
            <h2 id="timeline" className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
              Timeline
            </h2>
            <Timeline
              activities={(activities ?? []) as Activity[]}
              history={(history ?? []) as HistoryEntry[]}
              people={peopleById}
              meId={profile.id}
              isMaster={rules.revertChanges}
              isAdmin={profile.role !== "agent"}
            />
          </section>
        </div>

        <aside className="space-y-6">
          <section className="rounded-xl border bg-card p-4 shadow-xs">
            <h2 className="mb-3 font-medium">Assignment &amp; call plan</h2>
            {rules.setCallPlan ? (
              <CallPlanForm key={lead.updated_at ?? lead.id} lead={lead} people={peopleList} />
            ) : (
              <dl className="grid gap-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Owner</dt>
                  <dd className="flex items-center gap-2">
                    <Avatar profile={owner} /> {displayName(owner)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Priority</dt>
                  <dd>{lead.priority ? <PriorityBadge priority={lead.priority} /> : "—"}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Next call</dt>
                  <dd
                    className={cn(
                      "flex items-center gap-1",
                      isFollowUpDue(lead.next_follow_up) && "font-medium text-destructive"
                    )}
                  >
                    <CalendarClock className="size-4" /> {formatDate(lead.next_follow_up, true)}
                  </dd>
                </div>
                <p className="text-xs text-muted-foreground">Only the master admin assigns leads and plans calls.</p>
              </dl>
            )}
          </section>

          <section className="rounded-xl border bg-card p-4 shadow-xs">
            <h2 className="mb-1 font-medium">Contact details</h2>
            <p className="mb-4 text-xs text-muted-foreground">
              Every change is recorded in the timeline{rules.revertChanges ? " and can be undone." : "."}
              {lead.updated_at ? ` Last edited ${formatDateTime(lead.updated_at)}.` : ""}
            </p>
            <LeadForm key={lead.updated_at ?? lead.id} compact lead={lead} propertyTitles={(properties ?? []).map((p) => p.title as string)} />
          </section>
        </aside>
      </div>
    </>
  );
}
