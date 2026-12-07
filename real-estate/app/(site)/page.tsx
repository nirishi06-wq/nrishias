import Link from "next/link";
import { ArrowRight, CalendarCheck, Handshake, Sparkles } from "lucide-react";

import { InquiryForm } from "@/components/site/inquiry-form";
import { PropertyCard } from "@/components/site/property-card";
import { Button } from "@/components/ui/button";
import { getPublishedProperties } from "@/lib/properties";

const perks = [
  { icon: Sparkles, title: "Hand-picked listings", text: "Every home is visited and vetted by our team." },
  { icon: CalendarCheck, title: "Site visits that suit you", text: "Evenings and weekends, on your schedule." },
  { icon: Handshake, title: "Straight-talking advice", text: "Clear pricing and help through every step." },
];

export default async function HomePage() {
  const properties = await getPublishedProperties();
  return (
    <>
      <section className="relative overflow-hidden border-b bg-gradient-to-b from-accent/60 to-background">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
          <div className="space-y-6">
            <p className="text-sm font-medium tracking-wide text-primary uppercase">
              Residential real estate
            </p>
            <h1 className="font-serif text-4xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-5xl">
              Homes worth coming home to.
            </h1>
            <p className="max-w-xl text-lg text-muted-foreground text-pretty">
              Explore a small, carefully chosen set of homes — then tell us what you need and
              we&apos;ll set up a site visit within 24 hours.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="#listings">
                  Browse listings <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="#inquire">Talk to an agent</Link>
              </Button>
            </div>
          </div>
          <ul className="grid gap-3">
            {perks.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4 rounded-xl border bg-card p-4 shadow-sm">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </span>
                <div>
                  <p className="font-medium">{title}</p>
                  <p className="text-sm text-muted-foreground">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="listings" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div>
            <h2 className="font-serif text-3xl font-semibold tracking-tight">Featured listings</h2>
            <p className="mt-2 text-muted-foreground">Currently available and ready to view.</p>
          </div>
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {properties.map((p) => (
            <PropertyCard key={p.slug} property={p} />
          ))}
          {properties.length === 0 && (
            <p className="text-muted-foreground">New listings are coming soon. Tell us what you&apos;re after below.</p>
          )}
        </div>
      </section>

      <section id="inquire" className="scroll-mt-20 border-t bg-accent/40">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="space-y-3">
            <h2 className="font-serif text-3xl font-semibold tracking-tight">Tell us what you&apos;re after</h2>
            <p className="text-muted-foreground">
              Share a few details and an agent will call you back — usually the same day.
            </p>
          </div>
          <div className="rounded-xl border bg-card p-6 shadow-sm">
            <InquiryForm />
          </div>
        </div>
      </section>
    </>
  );
}
