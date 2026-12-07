import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Bath, Bed, Check, MapPin, Ruler } from "lucide-react";

import { InquiryForm } from "@/components/site/inquiry-form";
import { PropertyImage } from "@/components/site/property-image";
import { getProperty, getPublishedProperties, SAMPLE_PROPERTIES } from "@/lib/properties";

export async function generateStaticParams() {
  const list = await getPublishedProperties();
  // At least one path is required at build time.
  return (list.length ? list : SAMPLE_PROPERTIES).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/properties/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const property = await getProperty(slug);
  return property ? { title: property.title, description: property.summary } : {};
}

// Listings added after the build have no prerendered page yet. Reading the slug
// inside <Suspense> lets Next.js serve the page shell for them straight away and
// stream the listing in (it is then cached for the next visitor).
export default function PropertyPage({ params }: PageProps<"/properties/[slug]">) {
  return (
    <Suspense fallback={<PropertySkeleton />}>
      <PropertyDetails params={params} />
    </Suspense>
  );
}

function PropertySkeleton() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse px-4 py-8 sm:px-6 sm:py-12" aria-busy="true">
      <div className="mb-6 h-4 w-24 rounded bg-muted" />
      <div className="aspect-[16/9] rounded-2xl bg-muted sm:aspect-[21/9]" />
      <div className="mt-8 space-y-3">
        <div className="h-4 w-28 rounded bg-muted" />
        <div className="h-9 w-2/3 rounded bg-muted" />
        <div className="h-4 w-40 rounded bg-muted" />
      </div>
    </div>
  );
}

async function PropertyDetails({ params }: Pick<PageProps<"/properties/[slug]">, "params">) {
  const { slug } = await params;
  const property = await getProperty(slug);
  if (!property) notFound();

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <Link
        href="/#listings"
        className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> All listings
      </Link>

      <PropertyImage tone={property.tone} className="aspect-[16/9] rounded-2xl sm:aspect-[21/9]" />

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px]">
        <div className="space-y-8">
          <div className="space-y-3">
            <p className="text-sm font-medium text-primary">{property.type}</p>
            <h1 className="font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
              {property.title}
            </h1>
            <p className="flex items-center gap-1 text-muted-foreground">
              <MapPin className="size-4" /> {property.location}
            </p>
            <p className="text-2xl font-semibold">{property.price}</p>
          </div>

          <dl className="grid grid-cols-3 gap-3">
            {[
              { icon: Bed, label: "Bedrooms", value: property.beds },
              { icon: Bath, label: "Bathrooms", value: property.baths },
              { icon: Ruler, label: "Area", value: property.area },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="rounded-xl border bg-card p-4">
                <Icon className="mb-2 size-5 text-muted-foreground" />
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="space-y-3">
            <h2 className="font-serif text-xl font-semibold">About this home</h2>
            <p className="leading-relaxed text-muted-foreground">{property.description}</p>
          </div>

          <div className="space-y-3">
            <h2 className="font-serif text-xl font-semibold">Highlights</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {property.features.map((f) => (
                <li key={f} className="flex items-center gap-2 text-sm">
                  <Check className="size-4 text-primary" /> {f}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-xl border bg-card p-6 shadow-sm">
            <h2 className="font-serif text-xl font-semibold">Interested in this home?</h2>
            <p className="mt-1 mb-5 text-sm text-muted-foreground">
              Ask a question or request a site visit.
            </p>
            <InquiryForm property={property.title} submitLabel="Request a visit" />
          </div>
        </aside>
      </div>
    </div>
  );
}
