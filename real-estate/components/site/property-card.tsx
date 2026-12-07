import Link from "next/link";
import { Bath, Bed, MapPin, Ruler } from "lucide-react";

import type { Property } from "@/lib/properties";
import { PropertyImage } from "./property-image";

export function PropertyCard({ property }: { property: Property }) {
  return (
    <Link
      href={`/properties/${property.slug}`}
      className="group overflow-hidden rounded-xl border bg-card shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <div className="relative">
        <PropertyImage tone={property.tone} className="aspect-[4/3]" />
        {property.status && property.status !== "Available" && (
          <span className="absolute top-3 left-3 rounded-full bg-background/90 px-2.5 py-0.5 text-xs font-semibold shadow-sm">
            {property.status}
          </span>
        )}
      </div>
      <div className="space-y-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-serif text-lg leading-tight font-semibold group-hover:underline">
              {property.title}
            </h3>
            <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="size-3.5" />
              {property.location}
            </p>
          </div>
          <p className="shrink-0 font-semibold">{property.price}</p>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="flex items-center gap-1">
            <Bed className="size-4" /> {property.beds} bd
          </span>
          <span className="flex items-center gap-1">
            <Bath className="size-4" /> {property.baths} ba
          </span>
          <span className="flex items-center gap-1">
            <Ruler className="size-4" /> {property.area}
          </span>
        </div>
      </div>
    </Link>
  );
}
