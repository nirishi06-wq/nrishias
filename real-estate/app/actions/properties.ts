"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { staffForAction } from "@/lib/auth";
import { can, PROPERTY_STATUSES, PROPERTY_TONES, type ActionResult } from "@/lib/crm";
import { friendlyError, int, text } from "@/lib/form";

const slugify = (v: string) =>
  v
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

const PropertySchema = z.object({
  title: z.string().min(1, "Title is required.").max(200),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Web address can use a–z, 0–9 and dashes."),
  location: z.string().max(200).nullable(),
  price: z.string().max(60).nullable(),
  type: z.string().max(80).nullable(),
  beds: z.number().int().min(0).max(100).nullable(),
  baths: z.number().int().min(0).max(100).nullable(),
  area: z.string().max(60).nullable(),
  summary: z.string().max(300).nullable(),
  description: z.string().max(10000).nullable(),
  features: z.array(z.string().max(80)).max(30),
  status: z.enum(PROPERTY_STATUSES),
  published: z.boolean(),
  tone: z.enum(PROPERTY_TONES.map((t) => t.value) as [string, ...string[]]),
});

function readProperty(formData: FormData) {
  const title = text(formData, "title") ?? "";
  return PropertySchema.safeParse({
    title,
    slug: slugify(text(formData, "slug") ?? title),
    location: text(formData, "location"),
    price: text(formData, "price"),
    type: text(formData, "type"),
    beds: int(formData, "beds"),
    baths: int(formData, "baths"),
    area: text(formData, "area"),
    summary: text(formData, "summary"),
    description: text(formData, "description"),
    features: (text(formData, "features") ?? "")
      .split(/\n|,/)
      .map((f) => f.trim())
      .filter(Boolean),
    status: text(formData, "status") ?? "Available",
    published: formData.get("published") === "on",
    tone: text(formData, "tone") ?? PROPERTY_TONES[4].value,
  });
}

function refresh() {
  // Public listings: expire the cached data and the pre-rendered pages.
  // The listing pages live in the (site) route group, so the pattern must name it.
  updateTag("properties");
  revalidatePath("/");
  revalidatePath("/(site)/properties/[slug]", "page");
  revalidatePath("/admin", "layout");
}

export async function createProperty(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const session = await staffForAction();
  if ("error" in session) return { ok: false, error: session.error };

  const parsed = readProperty(formData);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { error } = await session.supabase
    .from("properties")
    .insert({ ...parsed.data, created_by: session.userId });
  if (error) {
    return {
      ok: false,
      error: error.code === "23505" ? "Another property already uses that web address." : friendlyError(error),
    };
  }

  refresh();
  redirect("/admin/properties");
}

export async function updateProperty(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const session = await staffForAction();
  if ("error" in session) return { ok: false, error: session.error };

  const id = text(formData, "id");
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid property." };
  const parsed = readProperty(formData);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const { error, count } = await session.supabase
    .from("properties")
    .update({ ...parsed.data, updated_at: new Date().toISOString() }, { count: "exact" })
    .eq("id", id!);
  if (error) {
    return {
      ok: false,
      error: error.code === "23505" ? "Another property already uses that web address." : friendlyError(error),
    };
  }
  if (!count) return { ok: false, error: "Agents can only edit properties they added." };

  refresh();
  return { ok: true, message: "Property saved." };
}

export async function deleteProperty(id: string): Promise<ActionResult> {
  const session = await staffForAction();
  if ("error" in session) return { ok: false, error: session.error };
  if (!can(session.profile.role).deleteAnything) {
    return { ok: false, error: "Only the master admin can delete properties." };
  }
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid property." };

  const { error } = await session.supabase.from("properties").delete().eq("id", id);
  if (error) return { ok: false, error: friendlyError(error) };

  refresh();
  return { ok: true, message: "Property deleted." };
}
