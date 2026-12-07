import { redirect } from "next/navigation";

// The CRM moved to /admin; keep old bookmarks working.
export default function OldCrmPage() {
  redirect("/admin/leads");
}
