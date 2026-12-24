"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { DASH_COOKIE, dashboardPassword, passwordMatches, sessionToken } from "@/lib/dashboard-auth";

export type DashLoginState = { error?: string };

export async function dashboardSignIn(_prev: DashLoginState, formData: FormData): Promise<DashLoginState> {
  if (!dashboardPassword()) {
    return { error: "No password is set yet. In Vercel, add DASHBOARD_PASSWORD (Settings → Environment Variables), then redeploy." };
  }
  const password = String(formData.get("password") ?? "");
  if (!passwordMatches(password)) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return { error: "Wrong password." };
  }
  (await cookies()).set(DASH_COOKIE, sessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/dashboard",
    maxAge: 60 * 60 * 24 * 30,
  });
  // Back to the dashboard page the sign-in started from, never anywhere else.
  const next = String(formData.get("next") ?? "");
  redirect(/^\/dashboard(\/[a-z-]+)?$/.test(next) ? next : "/dashboard");
}

export async function dashboardSignOut() {
  (await cookies()).delete({ name: DASH_COOKIE, path: "/dashboard" });
  redirect("/dashboard");
}
