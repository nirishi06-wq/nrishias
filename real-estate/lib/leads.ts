export const LEAD_STATUSES = [
  "New Lead",
  "Site Visit Scheduled",
  "Negotiation",
  "Closed",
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
  next_follow_up: string | null; // YYYY-MM-DD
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
};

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
