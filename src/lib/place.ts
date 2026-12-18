/**
 * Where a customer lives. Client-safe.
 *
 * `state` holds a Nigerian state ("Lagos"), or for everywhere else the region
 * and country ("California, United States", or just "Singapore"). `lga` holds
 * the LGA, or the town or city abroad. Read in order they make a normal address.
 */
import { NIGERIA } from "@/lib/data/nigeria";
import { COUNTRIES, NIGERIA_ISO, countryByIso } from "@/lib/phone";

const ABROAD = new Map(COUNTRIES.filter((c) => c.iso !== NIGERIA_ISO).map((c) => [c.name, c.iso]));

export const isNigerianState = (state: string | null | undefined): state is string => !!state && Object.hasOwn(NIGERIA, state);

export function splitPlace(state: string | null | undefined): { iso: string; region: string } {
  const s = state ?? "";
  if (Object.hasOwn(NIGERIA, s)) return { iso: NIGERIA_ISO, region: s };
  const cut = s.lastIndexOf(", ");
  const iso = ABROAD.get(cut < 0 ? s : s.slice(cut + 2));
  return iso ? { iso, region: cut < 0 ? "" : s.slice(0, cut) } : { iso: NIGERIA_ISO, region: s };
}

export function joinPlace(iso: string, region: string) {
  if (iso === NIGERIA_ISO) return region;
  return region ? `${region}, ${countryByIso(iso).name}` : countryByIso(iso).name;
}

export const isAbroad = (state: string | null | undefined) => splitPlace(state).iso !== NIGERIA_ISO;

/** Trim what was typed for the region. */
export const tidyPlace = (state: string) => {
  const { iso, region } = splitPlace(state);
  return joinPlace(iso, region.trim());
};

/** A Nigerian state as it is, or the country for someone abroad. */
export const placeGroup = (state: string) => {
  const { iso } = splitPlace(state);
  return iso === NIGERIA_ISO ? state : countryByIso(iso).name;
};
