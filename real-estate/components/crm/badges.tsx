import { Flame, Snowflake, Sun } from "lucide-react";

import { initials, ROLE_LABELS, ROLE_STYLES, type Profile, type Role } from "@/lib/crm";
import { PRIORITY_STYLES, type Priority } from "@/lib/leads";
import { cn } from "@/lib/utils";

export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap",
        ROLE_STYLES[role],
        className
      )}
    >
      {ROLE_LABELS[role]}
    </span>
  );
}

const PRIORITY_ICONS = { Hot: Flame, Warm: Sun, Cold: Snowflake } as const;

export function PriorityBadge({ priority, className }: { priority: Priority | null; className?: string }) {
  if (!priority) return null;
  const Icon = PRIORITY_ICONS[priority];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        PRIORITY_STYLES[priority],
        className
      )}
    >
      <Icon className="size-3" />
      {priority}
    </span>
  );
}

export function Avatar({
  profile,
  className,
}: {
  profile: Pick<Profile, "full_name" | "email"> | null | undefined;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-6 shrink-0 place-items-center rounded-full text-[10px] font-semibold",
        profile ? "bg-primary/15 text-primary" : "border border-dashed text-muted-foreground",
        className
      )}
    >
      {profile ? initials(profile) : "?"}
    </span>
  );
}
