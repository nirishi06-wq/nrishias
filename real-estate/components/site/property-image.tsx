import { House } from "lucide-react";

import { cn } from "@/lib/utils";

/** Gradient placeholder in place of a photo. Replace with next/image once you have photos. */
export function PropertyImage({ tone, className }: { tone: string; className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("relative overflow-hidden bg-gradient-to-br", tone, className)}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.25),transparent_55%)]" />
      <House className="absolute right-4 bottom-4 size-10 text-white/30" strokeWidth={1.25} />
    </div>
  );
}
