import type { PackageWithItems } from "@/types/db";

/** Which package to raise in a row of cards: the "popular" one, if any. */
export function isFeatured(pkg: Pick<PackageWithItems, "badge">) {
  return Boolean(pkg.badge?.toLowerCase().includes("popular"));
}
