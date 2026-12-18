import { z } from "zod";
import { lgasFor } from "@/lib/data/nigeria";
import { phoneProblem } from "@/lib/phone";
import { isAbroad, isNigerianState, tidyPlace } from "@/lib/place";

export const phoneSchema = z
  .string()
  .max(40)
  .superRefine((v, ctx) => {
    const message = phoneProblem(v);
    if (message) ctx.addIssue({ code: "custom", message });
  });

/** A Nigerian state, or "Region, Country" for someone abroad (see lib/place) */
const stateSchema = z
  .string()
  .max(140)
  .transform(tidyPlace)
  .refine((s) => isNigerianState(s) || isAbroad(s), "Choose your state");

const lgaSchema = z.string().trim().max(80);

function checkLga(d: { state: string; lga: string }, ctx: z.RefinementCtx) {
  const message = isAbroad(d.state)
    ? d.lga.length < 2 && "Enter your city or town"
    : !d.lga
      ? "Choose your LGA"
      : !lgasFor(d.state).includes(d.lga) && "Choose an LGA in your state";
  if (message) ctx.addIssue({ code: "custom", path: ["lga"], message });
}

export const detailsSchema = z
  .object({
    full_name: z
      .string()
      .trim()
      .min(3, "Enter your full name")
      .max(120)
      .refine((v) => v.split(/\s+/).length >= 2, "Enter your first and last name"),
    email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address")),
    phone: phoneSchema,
    whatsapp: phoneSchema,
    address: z.string().trim().min(6, "Enter your home address").max(300),
    state: stateSchema,
    lga: lgaSchema,
    collection_point_id: z.uuid("Choose where you'll collect your package"),
    // only used when the chosen point is nationwide delivery; the server checks that
    delivery_state: z
      .string()
      .optional()
      .transform((v) => v || undefined)
      .refine((v) => v === undefined || isNigerianState(v), "Choose the state we should deliver to"),
    emergency_contact_name: z.string().trim().min(2, "Enter an emergency contact's name").max(120),
    emergency_contact_phone: phoneSchema,
    referral_code: z
      .string()
      .trim()
      .toUpperCase()
      .max(20)
      .optional()
      .transform((v) => v || undefined),
  })
  .superRefine(checkLga);

export const accountSchema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters").max(72),
    confirm_password: z.string(),
  })
  .refine((d) => d.password === d.confirm_password, { path: ["confirm_password"], message: "The passwords don't match" });

export const termsSchema = z.object({
  accept_terms: z.literal(true, { error: "Please accept the terms and conditions to continue" }),
});

export type Details = z.infer<typeof detailsSchema>;

export const profileUpdateSchema = z
  .object({
    full_name: detailsSchema.shape.full_name,
    phone: phoneSchema,
    whatsapp: phoneSchema,
    address: z.string().trim().min(6, "Enter your home address").max(300),
    state: stateSchema,
    lga: lgaSchema,
    emergency_contact_name: z.string().trim().min(2, "Enter a name").max(120),
    emergency_contact_phone: phoneSchema,
  })
  .superRefine(checkLga);

export function fieldErrors(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const k = String(issue.path[0] ?? "_");
    if (!out[k]) out[k] = issue.message;
  }
  return out;
}
