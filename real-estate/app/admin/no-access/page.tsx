import type { Metadata } from "next";
import { ShieldOff } from "lucide-react";

import { signOut } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "No access" };

export default function NoAccessPage() {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm space-y-4 rounded-xl border bg-card p-6 text-center shadow-xs">
        <span className="mx-auto grid size-10 place-items-center rounded-full bg-muted">
          <ShieldOff className="size-5" />
        </span>
        <h1 className="font-serif text-xl font-semibold">No CRM access</h1>
        <p className="text-sm text-muted-foreground">
          Your account is switched off or hasn&apos;t been set up yet. Ask the master admin to turn on your access.
        </p>
        <form action={signOut}>
          <Button type="submit" variant="outline" className="w-full">
            Sign out
          </Button>
        </form>
      </div>
    </div>
  );
}
