"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createPublicClient } from "@/lib/supabase/public";
import { getSession, isStaff } from "@/lib/auth";
import { startPayment, startRegistrationPayment, type StartPaymentResult } from "@/lib/payments";
import { maxPlanQuantity, membershipReady } from "@/lib/db-features";
import { accountSchema, detailsSchema, fieldErrors, normalisePhone, termsSchema } from "@/lib/validation";
import type { CollectionPoint } from "@/types/db";

export async function checkReferral(code: string) {
  const c = code.trim().toUpperCase();
  if (c.length < 4) return { valid: false as const };
  const { data } = await createPublicClient().rpc("validate_referral_code", { p_code: c });
  const row = (data as { referrer_name: string; package_name: string }[] | null)?.[0];
  return row ? { valid: true as const, referrer: row.referrer_name, packageName: row.package_name } : { valid: false as const };
}

export type RegisterResult =
  | { ok: true; payment: StartPaymentResult }
  | { ok: false; error: string; fieldErrors?: Record<string, string>; step?: number; exists?: boolean };

const ENROLL_ERRORS: Record<string, { message: string; step?: number; field?: string }> = {
  PACKAGE_CLOSED: { message: "Registration for this package has closed." },
  PACKAGE_NOT_FOUND: { message: "We couldn't find that package." },
  COLLECTION_POINT_INVALID: { message: "Please choose a collection point.", step: 0, field: "collection_point_id" },
  REFERRAL_INVALID: { message: "That referral code isn't valid.", step: 0, field: "referral_code" },
  INVALID_QUANTITY: { message: "Please choose how many of this package you'd like.", step: 3 },
};

/**
 * The chosen collection point, and the state to deliver to when it is
 * nationwide delivery. Null when the point can't be chosen.
 */
type Place =
  | { ok: true; columns: { delivery_state?: string | null } }
  | { ok: false; error: string; fieldErrors: Record<string, string> };

async function resolvePlace(admin: ReturnType<typeof createAdminClient>, pointId: string, deliveryState: string | undefined): Promise<Place> {
  const { data: point } = await admin.from("collection_points").select("*").eq("id", pointId).eq("is_active", true).maybeSingle<CollectionPoint>();
  if (!point) return { ok: false, fieldErrors: { collection_point_id: "Please choose a collection point." }, error: "Please choose a collection point." };
  // before migration 20261210000100 there is no delivery (and no column to save a state in)
  if (point.kind === undefined) return { ok: true, columns: {} };
  if (point.kind !== "delivery") return { ok: true, columns: { delivery_state: null } };
  if (!deliveryState) {
    return { ok: false, fieldErrors: { delivery_state: "Choose the state we should deliver to" }, error: "Choose the state we should deliver to." };
  }
  return { ok: true, columns: { delivery_state: deliveryState } };
}

export async function registerAndPay(input: {
  packageId: string;
  details: Record<string, unknown>;
  account?: { password: string; confirm_password: string };
  acceptTerms: boolean;
  months: number;
  /** how many of the package, as one plan */
  quantity?: number;
}): Promise<RegisterResult> {
  const session = await getSession("customer");
  const quantity = input.quantity ?? 1;
  const maxQuantity = await maxPlanQuantity();
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > maxQuantity) {
    return { ok: false, error: ENROLL_ERRORS.INVALID_QUANTITY.message, step: 3 };
  }

  const details = detailsSchema.safeParse(
    session ? { ...input.details, email: session.email } : input.details,
  );
  if (!details.success) return { ok: false, error: "Please check your details.", fieldErrors: fieldErrors(details.error), step: 0 };

  const terms = termsSchema.safeParse({ accept_terms: input.acceptTerms });
  if (!terms.success) return { ok: false, error: "Please accept the terms and conditions.", fieldErrors: fieldErrors(terms.error), step: 2 };

  if (session && isStaff(session.profile)) {
    return { ok: false, error: "Staff accounts can't join a package. Please use a separate customer account." };
  }

  const d = details.data;
  if (d.referral_code) {
    const ref = await checkReferral(d.referral_code);
    if (!ref.valid) return { ok: false, error: "That referral code isn't valid.", fieldErrors: { referral_code: "We couldn't find that code" }, step: 0 };
  }

  const admin = createAdminClient();
  const place = await resolvePlace(admin, d.collection_point_id, d.delivery_state);
  if (!place.ok) return { ok: false, error: place.error, fieldErrors: place.fieldErrors, step: 0 };

  let userId = session?.userId;
  let createdNow = false;

  if (!userId) {
    const account = accountSchema.safeParse(input.account ?? {});
    if (!account.success) return { ok: false, error: "Please choose a password.", fieldErrors: fieldErrors(account.error), step: 2 };

    const { data, error } = await admin.auth.admin.createUser({
      email: d.email,
      password: account.data.password,
      email_confirm: true,
      user_metadata: { full_name: d.full_name, phone: normalisePhone(d.phone) },
    });
    if (error || !data.user) {
      const exists = /already|registered|exists/i.test(error?.message ?? "");
      return exists
        ? { ok: false, exists: true, error: "An account with this email already exists. Log in to join this package.", step: 0, fieldErrors: { email: "This email already has an account" } }
        : { ok: false, error: "We couldn't create your account. Please try again." };
    }
    userId = data.user.id;
    createdNow = true;
  }

  const { error: profileError } = await admin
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
    .eq("id", userId);
  if (profileError) console.error("[join] profile update failed", profileError);

  let enrollmentId: string | null = null;
  const { data: created, error: enrollError } = await admin.rpc("create_enrollment", {
    p_user_id: userId,
    p_package_id: input.packageId,
    p_collection_point_id: d.collection_point_id,
    p_referral_code: d.referral_code ?? null,
    // the argument exists only once the database supports quantities
    ...(maxQuantity > 1 ? { p_quantity: quantity } : {}),
  });

  if (enrollError) {
    if (enrollError.message.includes("ALREADY_ENROLLED")) {
      // Resume an unfinished registration instead of failing
      const { data: existing } = await admin
        .from("enrollments")
        .select("id, status")
        .eq("user_id", userId)
        .eq("package_id", input.packageId)
        .eq("status", "pending_payment")
        .maybeSingle();
      if (!existing) {
        return { ok: false, error: "You're already on this package. Visit your dashboard to make payments." };
      }
      if (maxQuantity > 1) {
        // they may have come back for a different number of them
        const { error } = await admin.rpc("set_enrollment_quantity", { p_enrollment_id: existing.id, p_user_id: userId, p_quantity: quantity });
        if (error) {
          console.error("[join] quantity not saved", error);
          return { ok: false, error: "We couldn't update how many you'd like. Please try again.", step: 3 };
        }
      }
      enrollmentId = existing.id;
    } else {
      if (createdNow) await admin.auth.admin.deleteUser(userId!).catch(() => {});
      const known = Object.entries(ENROLL_ERRORS).find(([k]) => enrollError.message.includes(k))?.[1];
      return {
        ok: false,
        error: known?.message ?? "We couldn't complete your registration. Please try again.",
        step: known?.step,
        fieldErrors: known?.field ? { [known.field]: known.message } : undefined,
      };
    }
  } else {
    enrollmentId = created as string;
  }

  // where the package goes: a collection point, or delivery to a state
  {
    const { error } = await admin
      .from("enrollments")
      .update({ collection_point_id: d.collection_point_id, ...place.columns })
      .eq("id", enrollmentId!);
    if (error) console.error("[join] collection point not saved", error);
  }

  if (createdNow) {
    const supabase = await createClient("customer");
    await supabase.auth.signInWithPassword({ email: d.email, password: input.account!.password });
  }

  const payment = await startPayment({ enrollmentId: enrollmentId!, userId: userId!, months: input.months });
  return { ok: true, payment };
}

/**
 * "Join us → Registration only": open the account, then pay the registration
 * fee on its own. The package is chosen later from the dashboard. The
 * collection point and referral code given here are kept on the profile and
 * used for the customer's first package.
 */
export async function registerMember(input: {
  details: Record<string, unknown>;
  account?: { password: string; confirm_password: string };
  acceptTerms: boolean;
}): Promise<RegisterResult> {
  if (!(await membershipReady())) {
    return { ok: false, error: "Registration on its own isn't available yet. Please choose a package to join." };
  }
  const session = await getSession("customer");

  const details = detailsSchema.safeParse(session ? { ...input.details, email: session.email } : input.details);
  if (!details.success) return { ok: false, error: "Please check your details.", fieldErrors: fieldErrors(details.error), step: 0 };

  const terms = termsSchema.safeParse({ accept_terms: input.acceptTerms });
  if (!terms.success) return { ok: false, error: "Please accept the terms and conditions.", fieldErrors: fieldErrors(terms.error), step: 2 };

  if (session && isStaff(session.profile)) {
    return { ok: false, error: "Staff accounts can't register as customers. Please use a separate customer account." };
  }
  if (session?.profile.registration_paid_at) {
    return { ok: false, error: "You're already registered. Choose your package from your dashboard." };
  }

  const d = details.data;
  const admin = createAdminClient();

  // A referral code is checked now and remembered for the first package.
  let referredBy: string | null = null;
  if (d.referral_code) {
    const { data: ref } = await admin
      .from("enrollments")
      .select("id, user_id")
      .eq("referral_code", d.referral_code.trim().toUpperCase())
      .in("status", ["active", "completed"])
      .limit(1)
      .maybeSingle();
    if (!ref || ref.user_id === session?.userId) {
      return { ok: false, error: "That referral code isn't valid.", fieldErrors: { referral_code: "We couldn't find that code" }, step: 0 };
    }
    referredBy = ref.id as string;
  }

  const place = await resolvePlace(admin, d.collection_point_id, d.delivery_state);
  if (!place.ok) return { ok: false, error: place.error, fieldErrors: place.fieldErrors, step: 0 };

  let userId = session?.userId;
  let createdNow = false;
  if (!userId) {
    const account = accountSchema.safeParse(input.account ?? {});
    if (!account.success) return { ok: false, error: "Please choose a password.", fieldErrors: fieldErrors(account.error), step: 2 };
    const { data, error } = await admin.auth.admin.createUser({
      email: d.email,
      password: account.data.password,
      email_confirm: true,
      user_metadata: { full_name: d.full_name, phone: normalisePhone(d.phone) },
    });
    if (error || !data.user) {
      const exists = /already|registered|exists/i.test(error?.message ?? "");
      return exists
        ? { ok: false, exists: true, error: "An account with this email already exists. Log in to finish registering.", step: 0, fieldErrors: { email: "This email already has an account" } }
        : { ok: false, error: "We couldn't create your account. Please try again." };
    }
    userId = data.user.id;
    createdNow = true;
  }

  const { error: profileError } = await admin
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
      preferred_collection_point_id: d.collection_point_id,
      ...("delivery_state" in place.columns ? { preferred_delivery_state: place.columns.delivery_state } : {}),
      ...(referredBy ? { referred_by_enrollment_id: referredBy } : {}),
    })
    .eq("id", userId);
  if (profileError) console.error("[join] member profile update failed", profileError);

  if (createdNow) {
    const supabase = await createClient("customer");
    await supabase.auth.signInWithPassword({ email: d.email, password: input.account!.password });
  }

  const payment = await startRegistrationPayment({ userId: userId! });
  return { ok: true, payment };
}
