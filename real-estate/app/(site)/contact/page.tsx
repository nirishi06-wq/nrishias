import type { Metadata } from "next";
import { Mail, MapPin, Phone } from "lucide-react";

import { InquiryForm } from "@/components/site/inquiry-form";

export const metadata: Metadata = {
  title: "Contact",
  description: "Get in touch about buying, selling or booking a site visit.",
};

export default function ContactPage() {
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[0.8fr_1.2fr]">
      <div className="space-y-6">
        <div className="space-y-3">
          <h1 className="font-serif text-4xl font-semibold tracking-tight">Get in touch</h1>
          <p className="text-muted-foreground">
            Looking for something specific, or want to see a home in person? Send us a note and an
            agent will get back to you.
          </p>
        </div>
        <ul className="space-y-3 text-sm">
          <li className="flex items-center gap-3">
            <Phone className="size-4 text-primary" /> +91 98765 43210
          </li>
          <li className="flex items-center gap-3">
            <Mail className="size-4 text-primary" /> hello@evergreen-estates.example
          </li>
          <li className="flex items-center gap-3">
            <MapPin className="size-4 text-primary" /> 12 Market Street, Riverside Quarter
          </li>
        </ul>
      </div>
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <InquiryForm />
      </div>
    </div>
  );
}
