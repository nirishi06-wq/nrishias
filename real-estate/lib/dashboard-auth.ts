import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/** The master dashboard is protected by one password, DASHBOARD_PASSWORD in Vercel. */
export const DASH_COOKIE = "5star_dash";

export function dashboardPassword() {
  return process.env.DASHBOARD_PASSWORD ?? "";
}

/** A cookie value derived from the password: changing the password signs everyone out. */
export function sessionToken(password = dashboardPassword()) {
  return createHmac("sha256", password).update("5-star-master-dashboard").digest("hex");
}

export function passwordMatches(input: string) {
  const expected = dashboardPassword();
  if (!expected) return false;
  const a = Buffer.from(sessionToken(input));
  const b = Buffer.from(sessionToken(expected));
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function isSignedIn() {
  // Read the cookie first: it marks this render as per-request, so it is never prerendered at build time.
  const value = (await cookies()).get(DASH_COOKIE)?.value ?? "";
  if (!dashboardPassword()) return false;
  const a = Buffer.from(value);
  const b = Buffer.from(sessionToken());
  return a.length === b.length && timingSafeEqual(a, b);
}
