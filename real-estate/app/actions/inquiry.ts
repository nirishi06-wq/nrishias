"use server";

import { z } from "zod";

import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export type InquiryState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Partial<Record<"name" | "phone" | "email", string>>;
};

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));

const InquirySchema = z
  .object({
    name: z.string().trim().min(2, "Please enter your name.").max(120),
    phone: z
      .string()
      .trim()
      .max(30)
      .refine((v) => v === "" || /^[+()\-\s\d]{7,}$/.test(v), "Please enter a valid phone number.")
      .optional()
      .transform((v) => (v ? v : null)),
    email: z
      .string()
      .trim()
      .max(200)
      .refine((v) => v === "" || z.email().safeParse(v).success, "Please enter a valid email.")
      .optional()
      .transform((v) => (v ? v.toLowerCase() : null)),
    budget: optionalText(60),
    property_interest: optionalText(200),
    message: optionalText(2000),
  })
  .refine((d) => d.phone || d.email, {
    message: "Add a phone number or email so we can reach you.",
    path: ["phone"],
  });

export async function submitInquiry(
  _prev: InquiryState,
  formData: FormData
): Promise<InquiryState> {
  // Honeypot: real visitors never see or fill this field.
  if (formData.get("company")) {
    return { status: "success", message: "Thanks! We'll be in touch shortly." };
  }

  const parsed = InquirySchema.safeParse({
    name: formData.get("name") ?? "",
    phone: formData.get("phone") ?? "",
    email: formData.get("email") ?? "",
    budget: formData.get("budget") ?? "",
    property_interest: formData.get("property_interest") ?? "",
    message: formData.get("message") ?? "",
  });

  if (!parsed.success) {
    const fieldErrors: InquiryState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if ((key === "name" || key === "phone" || key === "email") && !fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return { status: "error", message: "Please check the highlighted fields.", fieldErrors };
  }

  if (!hasSupabaseEnv) {
    console.error("submitInquiry: Supabase env vars are not set.");
    return { status: "error", message: "Inquiries are temporarily unavailable. Please call us." };
  }

  const { message, ...lead } = parsed.data;
  const supabase = await createClient();

  // No .select() here: visitors may insert but not read the table (RLS).
  const { error } = await supabase.from("leads").insert({
    ...lead,
    notes: message ? `Message from website: ${message}` : null,
  });

  if (error) {
    console.error("submitInquiry insert failed:", error.message);
    return { status: "error", message: "Something went wrong. Please try again." };
  }

  return { status: "success", message: "Thanks! We'll be in touch shortly." };
}
