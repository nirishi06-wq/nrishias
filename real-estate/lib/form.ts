import { APP_TIME_ZONE } from "@/lib/leads";

/** Trimmed text from a form field, or null when empty. */
export function text(formData: FormData, key: string): string | null {
  const v = formData.get(key);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t : null;
}

export function int(formData: FormData, key: string): number | null {
  const v = text(formData, key);
  if (v === null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : NaN;
}

export const isISODate = (v: string | null) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v);

/** <input type="datetime-local"> values are entered in the app time zone (IST). */
export function localDateTimeToISO(v: string | null) {
  if (!v) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return undefined;
  return new Date(`${v}:00+05:30`).toISOString();
}

export function isoToLocalDateTime(v: string | null) {
  if (!v) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(v));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/** Turns a database error into a short, friendly sentence. */
export function friendlyError(error: { message: string; code?: string }) {
  if (error.code === "42501" || /row-level security/i.test(error.message)) {
    return "You don't have permission to do that.";
  }
  if (error.code === "23505") return "That already exists.";
  return error.message;
}
