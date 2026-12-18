/**
 * Phone numbers from any country. Client-safe.
 *
 * In forms a number is one string: Nigerian ones as people write them
 * ("0803 123 4567"), everyone else's as "+<dial code> <number>".
 * Saved, they are "08031234567" for Nigeria and "+447400123456" for the rest.
 */
import { isSupportedCountry, parsePhoneNumberFromString } from "libphonenumber-js/min";
import { COUNTRY_ROWS } from "@/lib/data/countries";

export type Country = { iso: string; name: string; dial: string; example: string };

export const COUNTRIES: Country[] = COUNTRY_ROWS.map(([iso, name, dial, example]) => ({ iso, name, dial, example }));
const BY_ISO = new Map(COUNTRIES.map((c) => [c.iso, c]));
export const NIGERIA_ISO = "NG";
export const countryByIso = (iso: string): Country => BY_ISO.get(iso) ?? BY_ISO.get(NIGERIA_ISO)!;

/** Whose flag to show for a dial code several places share. */
const MAIN: Record<string, string> = { "1": "US", "7": "RU", "39": "IT", "44": "GB", "47": "NO", "61": "AU", "212": "MA", "262": "RE", "290": "SH", "358": "FI", "590": "GP", "599": "CW" };
const isoForDial = (dial: string) => MAIN[dial] ?? COUNTRIES.find((c) => c.dial === dial)?.iso;

/** "GB" → the flag emoji */
export const flagOf = (iso: string) => String.fromCodePoint(...[...iso].map((c) => 0x1f1a5 + c.charCodeAt(0)));

// "0044 …" is the same as "+44 …"
const clean = (v: string) => v.replace(/[\s\-().]/g, "").replace(/^00/, "+");
const NIGERIAN_MOBILE = /^(?:\+?234)?0?([789][01]\d{8})$/;

/** The form a number is saved in, or null when it isn't a real, complete number. */
export function canonicalPhone(raw: string): string | null {
  const v = clean(raw);
  const ng = v.match(NIGERIAN_MOBILE);
  if (ng) return `0${ng[1]}`;
  if (!v.startsWith("+") || v.startsWith("+234")) return null;
  const p = parsePhoneNumberFromString(v);
  return p?.isValid() ? p.number : null;
}

/** For saving. Validate first; anything unrecognised keeps its digits. */
export const normalisePhone = (raw: string) => canonicalPhone(raw) ?? raw.replace(/\D/g, "");

/** Tidy spacing: "0803 123 4567", "+44 7400 123456". Leaves anything incomplete alone. */
export function prettyPhone(raw: string) {
  const v = canonicalPhone(raw);
  if (!v) return raw;
  if (v.startsWith("+")) return parsePhoneNumberFromString(v)?.formatInternational() ?? raw;
  return `${v.slice(0, 4)} ${v.slice(4, 7)} ${v.slice(7)}`;
}

export const samePhone = (a: string, b: string) => {
  const x = canonicalPhone(a);
  return x !== null && x === canonicalPhone(b);
};

/** Only a country code, nothing after it: the same as empty. */
export const isBlankPhone = (raw: string) => splitPhone(raw).national.trim() === "";

/** What's wrong with a number, in words, or null. */
export function phoneProblem(raw: string): string | null {
  if (canonicalPhone(raw)) return null;
  if (isBlankPhone(raw)) return "Enter a phone number";
  const { dial } = splitPhone(raw);
  if (dial === "234") return "Enter a valid Nigerian number, e.g. 0803 123 4567, or pick your country";
  return dial ? `That isn't a complete +${dial} number. Check the digits, or pick another country` : "Pick your country, then enter your number";
}

/** A form value taken apart for the country button and the box beside it. */
export function splitPhone(value: string): { iso: string | null; dial: string | null; national: string } {
  if (!value.startsWith("+")) return { iso: NIGERIA_ISO, dial: "234", national: value };
  const m = value.match(/^\+(\d{1,3}) (.*)$/);
  const known = m ? isoForDial(m[1]) : undefined;
  const found = parsePhoneNumberFromString(value);
  const iso = found?.country && isSupportedCountry(found.country) ? found.country : null;
  if (m && known) return { iso: iso ?? known, dial: m[1], national: m[2] };
  return { iso, dial: found?.countryCallingCode ?? null, national: value };
}

export function joinPhone(iso: string, national: string) {
  if (/^\s*(\+|00)/.test(national)) return national.trimStart().replace(/^00/, "+"); // pasted with its own code
  return iso === NIGERIA_ISO ? national : `+${countryByIso(iso).dial} ${national}`;
}
