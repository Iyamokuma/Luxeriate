import "server-only";
import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";

const NIL = "00000000-0000-0000-0000-000000000000";

/**
 * Are migrations 20261206000100 and 20261207000100 in the database yet?
 * Together they bring registration as its own payment ("Join us → Registration
 * only"), one registration fee in Settings, the members list and the
 * procurement filters. The website can go live before them: those options stay
 * hidden until the database has them, then appear by themselves.
 *
 * The check asks to prepare a registration payment for an account that can't
 * exist: a ready database refuses with ACCOUNT_NOT_FOUND before writing
 * anything; an older one answers PGRST202 (no such function).
 */
async function probe(): Promise<boolean> {
  try {
    const { error } = await createAdminClient().rpc("prepare_registration_payment", { p_user_id: NIL });
    return !error || error.code !== "PGRST202";
  } catch {
    return false;
  }
}

/** For signed-in pages, actions and exports: asked once per request. */
export const membershipReady = cache(probe);

/** For the prerendered public pages: refreshed with the package catalogue. */
export async function membershipReadyForSite(): Promise<boolean> {
  "use cache";
  cacheTag("packages");
  cacheLife("hours");
  return probe();
}

/**
 * Is migration 20261209000100 (upgrade or downgrade within the first six
 * months, money moving with you) in the database? Until it is, the dashboard
 * hides "Change package"; it appears by itself once the migration is applied.
 */
export const packageChangeReady = cache(async (): Promise<boolean> => {
  try {
    const { error } = await createAdminClient().rpc("package_change_window_months");
    return !error;
  } catch {
    return false;
  }
});

/**
 * The most of one package a single plan can hold, from migration
 * 20261215000100 (plan quantities, and any number of plans per customer).
 * Until the database has it, the answer is 1: the quantity picker stays hidden
 * and a package the customer already has can't be picked again.
 */
async function probeMaxQuantity(): Promise<number> {
  try {
    const { data, error } = await createAdminClient().rpc("max_plan_quantity");
    return error ? 1 : Math.max(1, Number(data) || 1);
  } catch {
    return 1;
  }
}

export const maxPlanQuantity = cache(probeMaxQuantity);

/** For the prerendered public pages: refreshed with the package catalogue. */
export async function severalPackagesForSite(): Promise<boolean> {
  "use cache";
  cacheTag("packages");
  cacheLife("hours");
  return (await probeMaxQuantity()) > 1;
}
