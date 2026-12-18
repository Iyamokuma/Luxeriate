"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getSession, isRegistered, isStaff } from "@/lib/auth";
import { STATES } from "@/lib/data/nigeria";
import { packageChangeReady } from "@/lib/db-features";
import { createAdminClient } from "@/lib/supabase/admin";
import { confirmPayment, startPlansPayment, startRegistrationPayment, type StartPaymentResult } from "@/lib/payments";
import { checkBasket, openPlans, resolvePlace } from "@/lib/plans";
import type { BasketItem } from "@/lib/basket";
import { fieldErrors, profileUpdateSchema } from "@/lib/validation";
import { normalisePhone } from "@/lib/phone";

const plansToPay = z.array(z.object({ enrollmentId: z.uuid(), months: z.number().int().min(1).max(24) })).min(1).max(50);

/** Pay for one plan or several in one go, each for its own number of months. */
export async function startPaymentAction(plans: { enrollmentId: string; months: number }[]): Promise<StartPaymentResult> {
  const session = await getSession("customer");
  if (!session) return { ok: false, error: "Please sign in again." };
  const parsed = plansToPay.safeParse(plans);
  if (!parsed.success || new Set(parsed.data.map((p) => p.enrollmentId)).size !== parsed.data.length) {
    return { ok: false, error: "Please choose what to pay for." };
  }
  return startPlansPayment({ userId: session.userId, plans: parsed.data });
}

/** "Add a package" on the dashboard: one or more new plans, paid for together. */
export async function addPackagesAction(input: {
  packages: BasketItem[];
  months: number;
  collectionPointId: string;
  deliveryState?: string | null;
}): Promise<StartPaymentResult> {
  const session = await getSession("customer");
  if (!session || isStaff(session.profile)) return { ok: false, error: "Please sign in again." };
  if (!isRegistered(session.profile)) return { ok: false, error: "Please pay your registration fee first." };
  const basket = await checkBasket(input.packages);
  if (!basket.ok) return basket;
  if (!z.number().int().min(1).max(24).safeParse(input.months).success) return { ok: false, error: "Please choose how many months to pay for." };
  if (!z.uuid().safeParse(input.collectionPointId).success) return { ok: false, error: "Please choose where your package should go." };
  if (input.deliveryState && !STATES.includes(input.deliveryState)) return { ok: false, error: "Choose the state we should deliver to." };
  const place = await resolvePlace(input.collectionPointId, input.deliveryState);
  if (!place.ok) return { ok: false, error: place.error };
  const opened = await openPlans({ userId: session.userId, items: basket.items, place });
  if (!opened.ok) return { ok: false, error: opened.error };
  return startPlansPayment({ userId: session.userId, plans: opened.enrollmentIds.map((enrollmentId) => ({ enrollmentId, months: input.months })) });
}

/**
 * Drop a package that was chosen but never paid for. A payment may still be on
 * its way (a bank transfer can take a while), so Paystack is asked first.
 */
export async function removeUnpaidPlanAction(enrollmentId: string): Promise<{ ok: true; paid?: boolean } | { ok: false; error: string }> {
  const session = await getSession("customer");
  if (!session) return { ok: false, error: "Please sign in again." };
  if (!z.uuid().safeParse(enrollmentId).success) return { ok: false, error: "We couldn't find that package." };
  const admin = createAdminClient();
  const { data: started } = await admin
    .from("payments")
    .select("reference")
    .eq("enrollment_id", enrollmentId)
    .eq("user_id", session.userId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(5);
  for (const { reference } of started ?? []) {
    const r = await confirmPayment(reference, { userId: session.userId });
    if (r.ok && r.status === "success") {
      refresh();
      return { ok: true, paid: true };
    }
    // Paystack is still working on it, or couldn't be asked just now
    if (!r.ok || r.status === "pending") {
      return { ok: false, error: "A payment for this package is still being checked. Please try again in a few minutes." };
    }
  }
  const { data, error } = await admin
    .from("enrollments")
    .update({ status: "cancelled", cancelled_at: new Date().toISOString(), cancel_reason: "Removed by the customer before paying" })
    .eq("id", enrollmentId)
    .eq("user_id", session.userId)
    .eq("status", "pending_payment")
    .select("id");
  if (error || !data?.length) return { ok: false, error: "We couldn't remove that package. Please refresh and try again." };
  refresh();
  return { ok: true };
}

/** Pay the registration fee on its own, for an account that hasn't yet. */
export async function startRegistrationAction(): Promise<StartPaymentResult> {
  const session = await getSession("customer");
  if (!session) return { ok: false, error: "Please sign in again." };
  return startRegistrationPayment({ userId: session.userId });
}

const CHANGE_ERRORS: Record<string, string> = {
  CHANGE_WINDOW_CLOSED: "Packages can only be changed in the first six months of the cycle.",
  PAID_TOO_MUCH: "You've already paid more than that whole package costs, so you can't move down to it.",
  PACKAGE_CLOSED: "That package isn't open for changes right now.",
  PACKAGE_NOT_FOUND: "That package isn't available.",
  ALREADY_ENROLLED: "You're already on that package.",
  DIFFERENT_CYCLE: "You can only move to a package in the same year.",
  SAME_PACKAGE: "You're already on that package.",
  ENROLLMENT_CLOSED: "This plan can no longer be changed.",
  ENROLLMENT_NOT_FOUND: "We couldn't find that plan.",
};

/**
 * Upgrade or downgrade a plan (terms 8.1–8.2): within the first six months of
 * the cycle, everything paid so far moves to the new package's monthly amount.
 */
export async function changePackageAction(
  enrollmentId: string,
  packageId: string,
): Promise<{ ok: true; packageName: string; direction: "upgrade" | "downgrade"; monthsCovered: number; creditKobo: number } | { ok: false; error: string }> {
  const session = await getSession("customer");
  if (!session || isStaff(session.profile)) return { ok: false, error: "Please sign in again." };
  if (!isRegistered(session.profile)) return { ok: false, error: "Please pay your registration fee first." };
  if (!(await packageChangeReady())) return { ok: false, error: "Changing packages isn't available yet. Please try again soon." };
  if (!z.uuid().safeParse(enrollmentId).success || !z.uuid().safeParse(packageId).success) {
    return { ok: false, error: "Please choose a package." };
  }
  const { data, error } = await createAdminClient().rpc("change_enrollment_package", {
    p_enrollment_id: enrollmentId,
    p_user_id: session.userId,
    p_package_id: packageId,
  });
  if (error) {
    const code = Object.keys(CHANGE_ERRORS).find((k) => error.message.includes(k));
    return { ok: false, error: code ? CHANGE_ERRORS[code] : "We couldn't change your package. Please try again." };
  }
  const r = data as { to_package: string; direction: "upgrade" | "downgrade"; months_covered: number; credit_kobo: number };
  refresh();
  return { ok: true, packageName: r.to_package, direction: r.direction, monthsCovered: Number(r.months_covered), creditKobo: Number(r.credit_kobo) };
}

export type ProfileState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string> } | undefined;

export async function updateProfile(_: ProfileState, formData: FormData): Promise<ProfileState> {
  const session = await getSession("customer");
  if (!session) return { error: "Please sign in again." };
  const parsed = profileUpdateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Please check the highlighted fields.", fieldErrors: fieldErrors(parsed.error) };
  const d = parsed.data;
  const { error } = await session.supabase
    .from("profiles")
    .update({
      full_name: d.full_name,
      phone: normalisePhone(d.phone),
      whatsapp: normalisePhone(d.whatsapp),
      address: d.address,
      state: d.state,
      lga: d.lga,
      emergency_contact_name: d.emergency_contact_name,
      emergency_contact_phone: normalisePhone(d.emergency_contact_phone),
    })
    .eq("id", session.userId);
  if (error) return { error: "We couldn't save your changes. Please try again." };
  refresh();
  return { ok: true };
}

export async function changePassword(_: ProfileState, formData: FormData): Promise<ProfileState> {
  const session = await getSession("customer");
  if (!session) return { error: "Please sign in again." };
  const current = String(formData.get("current") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) return { fieldErrors: { password: "Use at least 8 characters" } };
  if (password !== confirm) return { fieldErrors: { confirm: "The passwords don't match" } };
  const { error: signInError } = await session.supabase.auth.signInWithPassword({ email: session.email, password: current });
  if (signInError) return { fieldErrors: { current: "That's not your current password" } };
  const { error } = await session.supabase.auth.updateUser({ password });
  if (error) return { error: "We couldn't change your password. Please try again." };
  return { ok: true };
}
