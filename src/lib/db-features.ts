import "server-only";
import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";

const NIL = "00000000-0000-0000-0000-000000000000";

/**
 * Is migration 20261206000100 in the database yet? It brings paying the
 * registration fee on its own, changing package before the first month and
 * the procurement filters. The website can go live before that migration:
 * those options stay hidden until it lands, then appear by themselves.
 *
 * The check calls change_enrollment_package for an enrollment that can't
 * exist: a ready database refuses with ENROLLMENT_NOT_FOUND before touching
 * anything; an older one answers PGRST202 (no such function).
 */
async function probe(): Promise<boolean> {
  try {
    const { error } = await createAdminClient().rpc("change_enrollment_package", {
      p_enrollment_id: NIL,
      p_user_id: NIL,
      p_package_id: NIL,
    });
    return !error || error.code !== "PGRST202";
  } catch {
    return false;
  }
}

/** For signed-in pages, actions and exports: asked once per request. */
export const registrationOnlyReady = cache(probe);

/** For the prerendered public pages: refreshed with the package catalogue. */
export async function registrationOnlyReadyForSite(): Promise<boolean> {
  "use cache";
  cacheTag("packages");
  cacheLife("hours");
  return probe();
}
