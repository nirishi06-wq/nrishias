export const LEAD_STATUSES = [
  "New Lead",
  "Contacted",
  "Site Visit Scheduled",
  "Negotiation",
  "Closed",
  "Lost",
] as const;

/** Statuses that count as "still being worked". */
export const OPEN_STATUSES: readonly LeadStatus[] = [
  "New Lead",
  "Contacted",
  "Site Visit Scheduled",
  "Negotiation",
];

export const PRIORITIES = ["Hot", "Warm", "Cold"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const LEAD_SOURCES = [
  "Website",
  "Phone call",
  "Walk-in",
  "Referral",
  "Property portal",
  "Social media",
  "Other",
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export type Lead = {
  id: string;
  created_at: string;
  name: string;
  phone: string | null;
  email: string | null;
  budget: string | null;
  property_interest: string | null;
  status: LeadStatus;
  notes: string | null;
  next_follow_up: string | null; // YYYY-MM-DD — the next call date (set by the master admin)
  owner_id: string | null;
  created_by: string | null;
  source: string;
  priority: Priority | null;
  updated_at: string | null;
};

export const BUDGET_OPTIONS = [
  "Under ₹50 L",
  "₹50 L – ₹1 Cr",
  "₹1 Cr – ₹2 Cr",
  "₹2 Cr – ₹5 Cr",
  "₹5 Cr+",
] as const;

/** Tailwind classes for the small coloured dot / badge per status. */
export const STATUS_STYLES: Record<LeadStatus, { dot: string; badge: string }> = {
  "New Lead": {
    dot: "bg-sky-500",
    badge: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-900",
  },
  Contacted: {
    dot: "bg-indigo-500",
    badge:
      "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-900",
  },
  "Site Visit Scheduled": {
    dot: "bg-amber-500",
    badge:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900",
  },
  Negotiation: {
    dot: "bg-violet-500",
    badge:
      "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-900",
  },
  Closed: {
    dot: "bg-emerald-500",
    badge:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900",
  },
  Lost: {
    dot: "bg-stone-400",
    badge:
      "bg-stone-100 text-stone-600 border-stone-200 dark:bg-stone-900 dark:text-stone-400 dark:border-stone-800",
  },
};

export const PRIORITY_STYLES: Record<Priority, string> = {
  Hot: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900",
  Warm: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-900",
  Cold: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900",
};

export const CALL_OUTCOMES = [
  "Connected",
  "No answer",
  "Busy",
  "Call back later",
  "Not interested",
  "Wrong number",
] as const;

/**
 * Dates are always shown in one fixed locale and time zone, so the server
 * render and the browser agree (no hydration mismatches). Change here if needed.
 */
export const APP_LOCALE = "en-IN";
export const APP_TIME_ZONE = "Asia/Kolkata";

export function formatDate(value: string | null, withYear = false) {
  if (!value) return "—";
  const opts: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
  };
  // Date-only values (YYYY-MM-DD) are calendar dates: format them without shifting time zones.
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00Z`).toLocaleDateString(APP_LOCALE, { ...opts, timeZone: "UTC" });
  }
  return new Date(value).toLocaleDateString(APP_LOCALE, { ...opts, timeZone: APP_TIME_ZONE });
}

/** Today's date as YYYY-MM-DD in the app time zone. */
export function todayISO() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIME_ZONE }).format(new Date());
}

/** True when a follow-up date is today or already past. */
export function isFollowUpDue(value: string | null) {
  return Boolean(value && value <= todayISO());
}

/** Adds days to a YYYY-MM-DD date. */
export function addDaysISO(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatDateTime(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString(APP_LOCALE, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: APP_TIME_ZONE,
  });
}

/** Start of today in the app time zone, as an ISO timestamp. */
export function startOfTodayISO() {
  return new Date(`${todayISO()}T00:00:00+05:30`).toISOString();
}

/** The moment `days` days ago, as an ISO timestamp. */
export function isoDaysAgo(days: number) {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}
