import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { MAX_BASKET_LINES, type BasketItem } from "@/lib/basket";
import { maxPlanQuantity } from "@/lib/db-features";
import type { CollectionPoint } from "@/types/db";

/**
 * The chosen collection point, and the state to deliver to when it is
 * nationwide delivery. An error when the point can't be chosen.
 */
export type Place =
  | { ok: true; pointId: string; columns: { delivery_state?: string | null } }
  | { ok: false; error: string; fieldErrors: Record<string, string> };

export async function resolvePlace(pointId: string, deliveryState: string | null | undefined): Promise<Place> {
  const { data: point } = await createAdminClient().from("collection_points").select("*").eq("id", pointId).eq("is_active", true).maybeSingle<CollectionPoint>();
  if (!point) return { ok: false, fieldErrors: { collection_point_id: "Please choose a collection point." }, error: "Please choose a collection point." };
  // before migration 20261210000100 there is no delivery (and no column to save a state in)
  if (point.kind === undefined) return { ok: true, pointId, columns: {} };
  if (point.kind !== "delivery") return { ok: true, pointId, columns: { delivery_state: null } };
  if (!deliveryState) {
    return { ok: false, fieldErrors: { delivery_state: "Choose the state we should deliver to" }, error: "Choose the state we should deliver to." };
  }
  return { ok: true, pointId, columns: { delivery_state: deliveryState } };
}

export type PlanProblem = { ok: false; error: string; reason?: "basket" | "place" | "referral" };

const ENROLL_ERRORS: Record<string, { error: string; reason?: PlanProblem["reason"] }> = {
  PACKAGE_CLOSED: { error: "Registration for one of these packages has closed. Please choose another.", reason: "basket" },
  PACKAGE_NOT_FOUND: { error: "We couldn't find one of those packages. Please choose again.", reason: "basket" },
  INVALID_QUANTITY: { error: "Please choose how many of each package you'd like.", reason: "basket" },
  COLLECTION_POINT_INVALID: { error: "Please choose a collection point.", reason: "place" },
  REFERRAL_INVALID: { error: "That referral code isn't valid.", reason: "referral" },
};

/** The basket as the browser sent it, checked: each package once, whole quantities in range. */
export async function checkBasket(items: unknown): Promise<{ ok: true; items: BasketItem[] } | PlanProblem> {
  const max = await maxPlanQuantity();
  const parsed = z
    .array(z.object({ packageId: z.uuid(), quantity: z.number().int().min(1).max(max) }))
    .min(1)
    .max(MAX_BASKET_LINES)
    .safeParse(items);
  if (!parsed.success) return { ok: false, reason: "basket", error: "Please choose at least one package, and how many of each." };
  if (new Set(parsed.data.map((i) => i.packageId)).size !== parsed.data.length) {
    return { ok: false, reason: "basket", error: "Each package can only be in your order once. Change how many instead." };
  }
  return { ok: true, items: parsed.data };
}

/**
 * One plan for each package in the basket, waiting for its first payment. A
 * package they started joining before but never paid for is picked up again.
 * If one can't be opened, none are: the ones made so far are taken back.
 */
export async function openPlans(input: {
  userId: string;
  items: BasketItem[];
  place: Extract<Place, { ok: true }>;
  /** counts once, on the first plan */
  referralCode?: string | null;
}): Promise<{ ok: true; enrollmentIds: string[] } | PlanProblem> {
  const admin = createAdminClient();
  const max = await maxPlanQuantity();
  const ids: string[] = [];
  const created: string[] = [];
  const giveUp = async (problem: PlanProblem) => {
    // never paid for, and no payment was started: safe to take back
    if (created.length) await admin.from("enrollments").delete().in("id", created).eq("status", "pending_payment");
    return problem;
  };

  for (const { packageId, quantity } of input.items) {
    const { data, error } = await admin.rpc("create_enrollment", {
      p_user_id: input.userId,
      p_package_id: packageId,
      p_collection_point_id: input.place.pointId,
      p_referral_code: ids.length ? null : (input.referralCode ?? null),
      // the argument exists only once the database supports quantities
      ...(max > 1 ? { p_quantity: quantity } : {}),
    });
    if (!error) {
      ids.push(data as string);
      created.push(data as string);
      continue;
    }
    if (!error.message.includes("ALREADY_ENROLLED")) {
      console.error("[plans] not opened", error);
      const known = Object.entries(ENROLL_ERRORS).find(([k]) => error.message.includes(k))?.[1];
      return giveUp({ ok: false, ...(known ?? { error: "We couldn't set up your packages. Please try again." }) });
    }
    const { data: unfinished } = await admin
      .from("enrollments")
      .select("id")
      .eq("user_id", input.userId)
      .eq("package_id", packageId)
      .eq("status", "pending_payment")
      .maybeSingle<{ id: string }>();
    if (!unfinished) {
      return giveUp({ ok: false, reason: "basket", error: "You're already on one of these packages. Pay for it from your dashboard, or choose another." });
    }
    if (max > 1) {
      // they may have come back for a different number of them
      const { error: e } = await admin.rpc("set_enrollment_quantity", { p_enrollment_id: unfinished.id, p_user_id: input.userId, p_quantity: quantity });
      if (e) {
        console.error("[plans] quantity not saved", e);
        return giveUp({ ok: false, reason: "basket", error: "We couldn't update how many you'd like. Please try again." });
      }
    }
    ids.push(unfinished.id);
  }

  // where the packages go: a collection point, or delivery to a state
  const { error } = await admin.from("enrollments").update({ collection_point_id: input.place.pointId, ...input.place.columns }).in("id", ids);
  if (error) console.error("[plans] collection point not saved", error);
  return { ok: true, enrollmentIds: ids };
}
