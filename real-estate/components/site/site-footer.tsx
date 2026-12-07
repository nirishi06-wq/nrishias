import Link from "next/link";

// Module scope: evaluated once at build/start, which is fine for a copyright year.
const YEAR = new Date().getFullYear();

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>© {YEAR} 5 Star Real Estate. All rights reserved.</p>
        <div className="flex gap-4">
          <Link href="/contact" className="hover:text-foreground">
            Contact
          </Link>
          <Link href="/admin/login" className="hover:text-foreground">
            Agent login
          </Link>
        </div>
      </div>
    </footer>
  );
}
