import { cacheLife, cacheTag } from "next/cache";
import { createClient } from "@supabase/supabase-js";

import type { PropertyRow } from "@/lib/crm";
import { hasSupabaseEnv, supabaseEnv } from "@/lib/supabase/env";

// Listings shown on the public site. They come from the Supabase `properties` table
// (managed in the CRM). The samples below are used only until Supabase is set up.
export type Property = {
  slug: string;
  title: string;
  location: string;
  price: string;
  beds: number;
  baths: number;
  area: string;
  type: string;
  summary: string;
  description: string;
  features: string[];
  /** CSS gradient used as an image placeholder. Swap for real photos in /public. */
  tone: string;
  status?: string;
};

export const SAMPLE_PROPERTIES: Property[] = [
  {
    slug: "cedar-ridge-residence",
    title: "Cedar Ridge Residence",
    location: "Hillcrest Heights",
    price: "₹1.85 Cr",
    beds: 4,
    baths: 3,
    area: "3,200 sq ft",
    type: "Detached house",
    summary: "Timber-and-glass family home on a quiet ridge with valley views.",
    description:
      "A light-filled four-bedroom home set on a half-acre lot. Open living spaces flow onto a wraparound deck, the kitchen has a walk-in pantry, and the primary suite opens to a private terrace overlooking the valley.",
    features: ["Wraparound deck", "Double garage", "Home office", "Solar panels"],
    tone: "from-emerald-900 via-emerald-700 to-stone-400",
  },
  {
    slug: "harbour-view-penthouse",
    title: "Harbour View Penthouse",
    location: "Marina District",
    price: "₹2.4 Cr",
    beds: 3,
    baths: 2,
    area: "2,150 sq ft",
    type: "Penthouse",
    summary: "Top-floor apartment with a 270° terrace over the harbour.",
    description:
      "Occupying the entire top floor, this penthouse pairs floor-to-ceiling glass with a generous terrace. Includes two parking bays, concierge, and access to the building's pool and gym.",
    features: ["Private terrace", "Concierge", "2 parking bays", "Pool & gym"],
    tone: "from-sky-900 via-sky-700 to-stone-300",
  },
  {
    slug: "old-mill-townhouse",
    title: "Old Mill Townhouse",
    location: "Riverside Quarter",
    price: "₹98 L",
    beds: 3,
    baths: 2,
    area: "1,780 sq ft",
    type: "Townhouse",
    summary: "Restored brick townhouse steps from the river walk.",
    description:
      "A carefully restored end-of-terrace townhouse with exposed brick, oak floors and a sunny courtyard garden. Walk to cafés, the market and the river path.",
    features: ["Courtyard garden", "Original brickwork", "Loft storage", "Walk to transit"],
    tone: "from-amber-900 via-orange-700 to-stone-300",
  },
  {
    slug: "meadow-lane-cottage",
    title: "Meadow Lane Cottage",
    location: "Willow Creek",
    price: "₹64 L",
    beds: 2,
    baths: 1,
    area: "1,100 sq ft",
    type: "Cottage",
    summary: "Updated two-bed cottage with a large garden and studio.",
    description:
      "A charming cottage with a new kitchen and bathroom, wood-burning stove and a detached garden studio — ideal as a starter home or weekend retreat.",
    features: ["Garden studio", "Wood stove", "New kitchen", "Large garden"],
    tone: "from-lime-900 via-green-700 to-stone-300",
  },
  {
    slug: "the-atrium-loft",
    title: "The Atrium Loft",
    location: "Arts District",
    price: "₹1.12 Cr",
    beds: 2,
    baths: 2,
    area: "1,650 sq ft",
    type: "Loft apartment",
    summary: "Double-height warehouse loft with a mezzanine bedroom.",
    description:
      "Converted from a 1920s print works, this loft features 18-foot ceilings, steel-framed windows and a mezzanine primary suite. Secure parking and a shared roof garden.",
    features: ["18 ft ceilings", "Mezzanine", "Roof garden", "Secure parking"],
    tone: "from-stone-900 via-stone-600 to-stone-300",
  },
  {
    slug: "lakeside-estate",
    title: "Lakeside Estate",
    location: "Silver Lake",
    price: "₹4.75 Cr",
    beds: 6,
    baths: 5,
    area: "6,400 sq ft",
    type: "Estate",
    summary: "Waterfront estate with private dock and guest house.",
    description:
      "Set on two acres of landscaped grounds with 200 feet of lake frontage. The main house is complemented by a guest cottage, boathouse with private dock, and a heated pool.",
    features: ["Private dock", "Guest house", "Heated pool", "2 acres"],
    tone: "from-teal-900 via-cyan-700 to-stone-300",
  },
];

function fromRow(r: PropertyRow): Property {
  return {
    slug: r.slug,
    title: r.title,
    location: r.location ?? "",
    price: r.price ?? "Price on request",
    beds: r.beds ?? 0,
    baths: r.baths ?? 0,
    area: r.area ?? "—",
    type: r.type ?? "Property",
    summary: r.summary ?? "",
    description: r.description ?? r.summary ?? "",
    features: r.features ?? [],
    tone: r.tone,
    status: r.status,
  };
}

/** Published listings, cached and refreshed whenever a property is saved in the CRM. */
export async function getPublishedProperties(): Promise<Property[]> {
  "use cache";
  cacheTag("properties");
  cacheLife("hours");

  if (!hasSupabaseEnv) return SAMPLE_PROPERTIES;
  const { url, key } = supabaseEnv();
  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase
    .from("properties")
    .select("*")
    .eq("published", true)
    .order("created_at", { ascending: true });

  // Before the CRM migration has been run, keep showing the samples.
  if (error || !data) return SAMPLE_PROPERTIES;
  return (data as PropertyRow[]).map(fromRow);
}

/** One published listing by its web address (cached separately per listing). */
export async function getProperty(slug: string): Promise<Property | undefined> {
  "use cache";
  cacheTag("properties", `property:${slug}`);
  cacheLife("hours");

  const sample = SAMPLE_PROPERTIES.find((p) => p.slug === slug);
  if (!hasSupabaseEnv) return sample;
  const { url, key } = supabaseEnv();
  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase
    .from("properties")
    .select("*")
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle<PropertyRow>();

  if (error) return sample;
  return data ? fromRow(data) : undefined;
}
