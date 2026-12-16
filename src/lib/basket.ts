/**
 * A basket: the packages someone is about to join, each with how many of it.
 * Every line becomes its own plan (own schedule, customer ID and receipt), and
 * one payment covers them all. Shared by sign-up and the dashboard, so both
 * always show the same total.
 */
import type { Package } from "@/types/db";
import { planLabel } from "@/lib/plan";

/** What the browser sends: the server looks the prices up itself. */
export type BasketItem = { packageId: string; quantity: number };

/** The most different packages in one order. */
export const MAX_BASKET_LINES = 20;

export type BasketLine<P extends Package = Package> = { pkg: P; quantity: number };

/** The items whose package is still on offer, in the order they were chosen. */
export function basketLines<P extends Package>(items: BasketItem[], packages: P[]): BasketLine<P>[] {
  return items.flatMap(({ packageId, quantity }) => {
    const pkg = packages.find((p) => p.id === packageId);
    return pkg ? [{ pkg, quantity }] : [];
  });
}

export const lineName = (l: BasketLine) => planLabel(l.pkg.name, l.quantity);
export const lineMonthly = (l: BasketLine) => Number(l.pkg.monthly_amount_kobo) * l.quantity;

/** One month of everything in the basket. */
export const basketMonthly = (lines: BasketLine[]) => lines.reduce((t, l) => t + lineMonthly(l), 0);

/** The next `months` months of everything; a shorter package stops at its last month. */
export const basketTotal = (lines: BasketLine[], months: number) =>
  lines.reduce((t, l) => t + lineMonthly(l) * Math.min(months, l.pkg.duration_months), 0);

/** The line whose calendar the basket is shown by: the one that runs longest. */
export function longestLine<P extends Package>(lines: BasketLine<P>[]): BasketLine<P> | null {
  return lines.reduce<BasketLine<P> | null>((best, l) => (!best || l.pkg.duration_months > best.pkg.duration_months ? l : best), null);
}

/** "Gold", "Gold and Student", "Gold, Silver and 2 × Student". */
export function listNames(names: string[]) {
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** On the account card, where there is room for one name: "Gold", or "3 packages". */
export const cardName = (names: string[]) => (names.length > 1 ? `${names.length} packages` : (names[0] ?? ""));

/** The same for tight spots: "Gold and Student", then "Gold + 2 more". */
export function shortNames(names: string[]) {
  return names.length < 3 ? listNames(names) : `${names[0]} + ${names.length - 1} more`;
}
