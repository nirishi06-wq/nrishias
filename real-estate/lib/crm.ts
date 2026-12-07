// Shared CRM types and role rules (safe to import from client components).

export const ROLES = ["master_admin", "admin", "agent"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  master_admin: "Master admin",
  admin: "Admin",
  agent: "Agent",
};

export const ROLE_STYLES: Record<Role, string> = {
  master_admin: "bg-primary text-primary-foreground border-transparent",
  admin: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-900",
  agent: "bg-muted text-muted-foreground",
};

export type Profile = {
  id: string;
  email: string | null;
  full_name: string | null;
  role: Role;
  active: boolean;
  created_at: string;
};

/** What each role may do. The database enforces the same rules with RLS and triggers. */
export function can(role: Role) {
  const master = role === "master_admin";
  return {
    seeAllLeads: role !== "agent",
    assignLeads: master,
    setCallPlan: master, // call priority (Hot/Warm/Cold) and the next call date
    deleteAnything: master,
    manageUsers: master,
    seeTeamReports: master,
    revertChanges: master,
    editAnyProperty: role !== "agent",
  };
}

export function displayName(p: Pick<Profile, "full_name" | "email"> | null | undefined) {
  if (!p) return "Unassigned";
  return p.full_name || p.email?.split("@")[0] || "Unknown";
}

export function initials(p: Pick<Profile, "full_name" | "email"> | null | undefined) {
  const name = displayName(p);
  const parts = name.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

export const ACTIVITY_TYPES = ["call", "note", "site_visit", "task"] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const ACTIVITY_LABELS: Record<ActivityType, string> = {
  call: "Call",
  note: "Note",
  site_visit: "Site visit",
  task: "Task",
};

export type Activity = {
  id: string;
  lead_id: string;
  type: ActivityType;
  body: string | null;
  outcome: string | null;
  due_at: string | null;
  done: boolean;
  created_by: string | null;
  created_at: string;
};

export type HistoryEntry = {
  id: number;
  lead_id: string;
  changed_by: string | null;
  changed_at: string;
  changes: Record<string, { from: unknown; to: unknown }>;
};

export const FIELD_LABELS: Record<string, string> = {
  name: "name",
  phone: "phone",
  email: "email",
  budget: "budget",
  property_interest: "property",
  status: "status",
  notes: "notes",
  next_follow_up: "next call date",
  owner_id: "owner",
  source: "source",
  priority: "call priority",
};

export const PROPERTY_STATUSES = ["Available", "Under Offer", "Sold"] as const;
export type PropertyStatus = (typeof PROPERTY_STATUSES)[number];

export type PropertyRow = {
  id: string;
  slug: string;
  title: string;
  location: string | null;
  price: string | null;
  beds: number | null;
  baths: number | null;
  area: string | null;
  type: string | null;
  summary: string | null;
  description: string | null;
  features: string[];
  status: PropertyStatus;
  published: boolean;
  tone: string;
  created_by: string | null;
  created_at: string;
  updated_at: string | null;
};

export const PROPERTY_TONES = [
  { label: "Forest", value: "from-emerald-900 via-emerald-700 to-stone-400" },
  { label: "Harbour", value: "from-sky-900 via-sky-700 to-stone-300" },
  { label: "Brick", value: "from-amber-900 via-orange-700 to-stone-300" },
  { label: "Meadow", value: "from-lime-900 via-green-700 to-stone-300" },
  { label: "Stone", value: "from-stone-900 via-stone-600 to-stone-300" },
  { label: "Lake", value: "from-teal-900 via-cyan-700 to-stone-300" },
] as const;

export type DailyReport = {
  id: string;
  user_id: string;
  report_date: string;
  calls_made: number;
  site_visits: number;
  deals_closed: number;
  summary: string | null;
  created_at: string;
  updated_at: string | null;
};

/** Result shape every CRM Server Action returns. */
export type ActionResult = { ok: true; message?: string; id?: string } | { ok: false; error: string };
