import type { Metadata } from "next";
import Link from "next/link";
import { Star } from "lucide-react";

import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm space-y-6">
        <Link href="/" className="flex items-center justify-center gap-2 font-serif text-lg font-semibold">
          <span className="grid size-8 place-items-center rounded-md bg-primary text-primary-foreground">
            <Star className="size-4 fill-current" />
          </span>
          5 Star Real Estate
        </Link>
        <LoginForm />
      </div>
    </div>
  );
}
