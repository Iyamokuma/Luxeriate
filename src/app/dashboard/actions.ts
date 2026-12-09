"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getSession, isRegistered, isStaff } from "@/lib/auth";
import { packageChangeReady } from "@/lib/db-features";
import { createAdminClient } from "@/lib/supabase/admin";
import { startPayment, startRegistrationPayment, type StartPaymentResult } from "@/lib/payments";
import { fieldErrors, normalisePhone, profileUpdateSchema } from "@/lib/validation";

export async function startPaymentAction(enrollmentId: string, months: number): Promise<StartPaymentResult> {
  const session = await getSession("customer");
  if (!session) return { ok: false, error: "Please sign in again." };
  return startPayment({ enrollmentId, userId: session.userId, months });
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
