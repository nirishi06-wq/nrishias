import type { Metadata } from "next";
import Link from "next/link";
import { Bath, Bed, EyeOff, MapPin, Plus } from "lucide-react";

import { EmptyState, PageHeader } from "@/components/crm/page-header";
import { PropertyImage } from "@/components/site/property-image";
import { Button } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth";
import { displayName, type Profile, type PropertyRow } from "@/lib/crm";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Properties" };

export default async function PropertiesPage() {
  const { supabase, profile } = await requireStaff();
  const [{ data, error }, { data: people }] = await Promise.all([
    supabase.from("properties").select("*").order("created_at", { ascending: false }),
    supabase.from("profiles").select("*"),
  ]);
  const properties = (data ?? []) as PropertyRow[];
  const peopleById = new Map(((people ?? []) as Profile[]).map((p) => [p.id, p]));

  return (
    <>
      <PageHeader
        title="Properties"
        description="Listings on the website. Changes appear on the site straight away."
        actions={
          <Button asChild>
            <Link href="/admin/properties/new">
              <Plus /> Add property
            </Link>
          </Button>
        }
      />
      {error && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          Couldn&apos;t load properties: {error.message}
        </p>
      )}
      {properties.length === 0 ? (
        <EmptyState title="No properties yet" text="Add your first listing to show it on the website." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {properties.map((p) => {
            const mine = p.created_by === profile.id;
            const editable = profile.role !== "agent" || mine;
            return (
              <Link
                key={p.id}
                href={`/admin/properties/${p.id}`}
                className="group overflow-hidden rounded-xl border bg-card shadow-xs transition hover:shadow-sm focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <div className="relative">
                  <PropertyImage tone={p.tone} className="aspect-[16/9]" />
                  <div className="absolute top-2 left-2 flex gap-1.5">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-semibold shadow-sm",
                        p.status === "Available" && "bg-emerald-600 text-white",
                        p.status === "Under Offer" && "bg-amber-500 text-white",
                        p.status === "Sold" && "bg-stone-800 text-white"
                      )}
                    >
                      {p.status}
                    </span>
                    {!p.published && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-background/90 px-2 py-0.5 text-xs font-medium">
                        <EyeOff className="size-3" /> Hidden
                      </span>
                    )}
                  </div>
                </div>
                <div className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-medium group-hover:underline">{p.title}</h2>
                    <span className="shrink-0 text-sm font-semibold">{p.price ?? "—"}</span>
                  </div>
                  <p className="flex items-center gap-1 text-sm text-muted-foreground">
                    <MapPin className="size-3.5" /> {p.location ?? "—"}
                  </p>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="flex gap-3">
                      <span className="flex items-center gap-1">
                        <Bed className="size-3.5" /> {p.beds ?? "—"}
                      </span>
                      <span className="flex items-center gap-1">
                        <Bath className="size-3.5" /> {p.baths ?? "—"}
                      </span>
                    </span>
                    <span>
                      {p.created_by ? `Added by ${mine ? "you" : displayName(peopleById.get(p.created_by))}` : "Sample listing"}
                      {!editable && " · view only"}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
