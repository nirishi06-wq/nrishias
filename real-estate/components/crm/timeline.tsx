import { CalendarCheck, Check, History, ListTodo, NotebookPen, PhoneCall, RotateCcw, Trash, Undo2 } from "lucide-react";

import { deleteActivity, revertChange, setActivityDone } from "@/app/actions/leads";
import {
  displayName,
  FIELD_LABELS,
  type Activity,
  type HistoryEntry,
  type Profile,
} from "@/lib/crm";
import { formatDate, formatDateTime } from "@/lib/leads";
import { cn } from "@/lib/utils";

import { ActionButton, ConfirmAction } from "./forms";

type Item = { kind: "activity"; at: string; a: Activity } | { kind: "history"; at: string; h: HistoryEntry };

const ICONS = { call: PhoneCall, note: NotebookPen, site_visit: CalendarCheck, task: ListTodo };

export function Timeline({
  activities,
  history,
  people,
  meId,
  isMaster,
  isAdmin,
}: {
  activities: Activity[];
  history: HistoryEntry[];
  people: Map<string, Profile>;
  meId: string;
  isMaster: boolean;
  isAdmin: boolean;
}) {
  const items: Item[] = [
    ...activities.map((a) => ({ kind: "activity" as const, at: a.created_at, a })),
    ...history.map((h) => ({ kind: "history" as const, at: h.changed_at, h })),
  ].sort((x, y) => (x.at < y.at ? 1 : -1));

  if (items.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Nothing logged yet. Start with a call.</p>;
  }

  const who = (id: string | null) => (id ? displayName(people.get(id)) : "Website");

  const show = (field: string, value: unknown) => {
    if (value === null || value === undefined || value === "") return "empty";
    if (field === "owner_id") return displayName(people.get(String(value)));
    if (field === "next_follow_up") return formatDate(String(value), true);
    const s = String(value);
    return s.length > 60 ? `${s.slice(0, 60)}…` : s;
  };

  return (
    <ol className="relative space-y-4 before:absolute before:top-2 before:bottom-2 before:left-[15px] before:w-px before:bg-border">
      {items.map((item) => {
        if (item.kind === "history") {
          const { h } = item;
          return (
            <li key={`h${h.id}`} className="relative flex gap-3">
              <span className="z-10 grid size-8 shrink-0 place-items-center rounded-full border bg-background text-muted-foreground">
                <History className="size-3.5" />
              </span>
              <div className="min-w-0 flex-1 pt-1">
                <p className="text-sm">
                  <span className="font-medium">{who(h.changed_by)}</span>{" "}
                  <span className="text-muted-foreground">changed</span>
                </p>
                <ul className="mt-1 space-y-0.5 text-sm text-muted-foreground">
                  {Object.entries(h.changes).map(([field, c]) => (
                    <li key={field} className="break-words">
                      {FIELD_LABELS[field] ?? field}: <s className="opacity-70">{show(field, c.from)}</s> →{" "}
                      <span className="text-foreground">{show(field, c.to)}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                  {formatDateTime(h.changed_at)}
                  {isMaster && (
                    <ConfirmAction
                      run={revertChange.bind(null, h.id)}
                      title="Undo this change?"
                      description="The fields above go back to their earlier values. The undo is recorded too."
                      confirmLabel="Undo change"
                      variant="ghost"
                      className="h-6 px-1.5 text-xs"
                    >
                      <Undo2 className="size-3" /> Undo
                    </ConfirmAction>
                  )}
                </div>
              </div>
            </li>
          );
        }

        const { a } = item;
        const Icon = ICONS[a.type];
        const scheduled = a.type === "site_visit" || a.type === "task";
        const canToggle = a.created_by === meId || isAdmin;
        return (
          <li key={a.id} className="relative flex gap-3">
            <span
              className={cn(
                "z-10 grid size-8 shrink-0 place-items-center rounded-full border",
                a.type === "call" && "border-primary/30 bg-primary/10 text-primary",
                a.type === "site_visit" && "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300",
                a.type === "task" && "border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-900 dark:bg-violet-950 dark:text-violet-300",
                a.type === "note" && "bg-background text-muted-foreground"
              )}
            >
              <Icon className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1 rounded-lg border bg-card p-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <p className="text-sm">
                  <span className="font-medium">{who(a.created_by)}</span>{" "}
                  <span className="text-muted-foreground">
                    {a.type === "call" ? "logged a call" : a.type === "note" ? "added a note" : a.type === "site_visit" ? "scheduled a site visit" : "added a task"}
                  </span>
                </p>
                <span className="text-xs text-muted-foreground">{formatDateTime(a.created_at)}</span>
              </div>
              {a.outcome && (
                <span className="mt-2 inline-block rounded-md bg-muted px-2 py-0.5 text-xs font-medium">{a.outcome}</span>
              )}
              {scheduled && a.due_at && (
                <p className={cn("mt-2 text-sm font-medium", a.done && "text-muted-foreground line-through")}>
                  {a.type === "site_visit" ? "Visit" : "Due"} {formatDateTime(a.due_at)}
                </p>
              )}
              {a.body && <p className="mt-1.5 text-sm whitespace-pre-wrap text-muted-foreground">{a.body}</p>}
              {(scheduled && canToggle) || isMaster ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {scheduled && canToggle && (
                    <ActionButton
                      run={setActivityDone.bind(null, a.id, !a.done, undefined)}
                      size="sm"
                      variant={a.done ? "ghost" : "outline"}
                      className="h-7 text-xs"
                    >
                      {a.done ? (
                        <>
                          <RotateCcw className="size-3" /> Reopen
                        </>
                      ) : (
                        <>
                          <Check className="size-3" /> Mark done
                        </>
                      )}
                    </ActionButton>
                  )}
                  {isMaster && (
                    <ConfirmAction
                      run={deleteActivity.bind(null, a.id)}
                      title="Delete this entry?"
                      description="It will be removed from the timeline for everyone."
                      variant="ghost"
                      className="h-7 text-xs text-muted-foreground"
                    >
                      <Trash className="size-3" /> Delete
                    </ConfirmAction>
                  )}
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
