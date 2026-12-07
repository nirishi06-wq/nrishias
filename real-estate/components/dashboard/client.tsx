"use client";

import { useActionState, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LockKeyhole, RefreshCw } from "lucide-react";

import { dashboardSignIn, type DashLoginState } from "@/app/dashboard/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function DashboardLogin() {
  const [state, action, pending] = useActionState<DashLoginState, FormData>(dashboardSignIn, {});
  return (
    <form action={action} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required autoFocus />
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <LockKeyhole />} Open dashboard
      </Button>
    </form>
  );
}

/** Re-reads the Google Sheet every minute while the tab is visible, and on demand. */
export function AutoRefresh({ fetchedAt }: { fetchedAt: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") start(() => router.refresh());
    };
    const id = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [router]);

  const time = new Date(fetchedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs text-muted-foreground" suppressHydrationWarning>
        {pending ? "Updating…" : `Updated ${time}`}
      </span>
      <Button variant="outline" size="sm" onClick={() => start(() => router.refresh())} disabled={pending}>
        <RefreshCw className={pending ? "animate-spin" : undefined} /> Refresh
      </Button>
    </div>
  );
}
