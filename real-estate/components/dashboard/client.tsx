"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LockKeyhole, RefreshCw } from "lucide-react";

import { dashboardSignIn, type DashLoginState } from "@/app/dashboard/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function DashboardLogin({ next = "/dashboard" }: { next?: string }) {
  const [state, action, pending] = useActionState<DashLoginState, FormData>(dashboardSignIn, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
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

/** How often an open dashboard re-reads the Google Sheet while the tab is visible. */
const LIVE_EVERY_MS = 5_000;

/**
 * Keeps the dashboard live: re-reads the Google Sheet every few seconds while the tab is
 * visible, at once when the tab or window comes back into view, and on demand.
 * Background updates are silent; only the Refresh button shows a spinner.
 */
export function AutoRefresh({ fetchedAt }: { fetchedAt: string }) {
  const router = useRouter();
  const [pending, start] = useTransition(); // silent background updates
  const [manualPending, startManual] = useTransition(); // the Refresh button
  const busy = useRef(false);

  useEffect(() => {
    busy.current = pending || manualPending;
  }, [pending, manualPending]);

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== "visible" || busy.current) return;
      busy.current = true;
      start(() => router.refresh());
    };
    const id = setInterval(tick, LIVE_EVERY_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    window.addEventListener("online", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
      window.removeEventListener("online", tick);
    };
  }, [router]);

  const time = new Date(fetchedAt).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
  return (
    <div className="flex items-center gap-3">
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground" suppressHydrationWarning>
        <span className="size-2 rounded-full bg-emerald-500" aria-hidden />
        Live · updated {time}
      </span>
      <Button
        variant="outline"
        size="sm"
        onClick={() => startManual(() => router.refresh())}
        disabled={manualPending}
      >
        <RefreshCw className={manualPending ? "animate-spin" : undefined} /> Refresh
      </Button>
    </div>
  );
}
