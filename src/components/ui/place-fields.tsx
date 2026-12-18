"use client";

import { CountrySelect } from "@/components/ui/country-picker";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { STATES, lgasFor } from "@/lib/data/nigeria";
import { NIGERIA_ISO } from "@/lib/phone";
import { joinPlace, splitPlace } from "@/lib/place";

/**
 * Country, then state and LGA in Nigeria, or region and city anywhere else.
 * Meant for a two-column grid. See lib/place for how the values are kept.
 */
export function PlaceFields({
  state,
  lga,
  onChange,
  errors,
  idPrefix = "",
  named,
  inputClass,
}: {
  state: string;
  lga: string;
  onChange: (next: { state?: string; lga?: string }) => void;
  errors: Record<string, string | undefined>;
  idPrefix?: string;
  /** also send the values with a plain form */
  named?: boolean;
  inputClass?: string;
}) {
  const { iso, region } = splitPlace(state);
  const ids = { country: `${idPrefix}country`, state: `${idPrefix}state`, lga: `${idPrefix}lga` };
  return (
    <>
      <Field label="Country" htmlFor={ids.country} className="sm:col-span-2">
        <CountrySelect id={ids.country} iso={iso} onChange={(next) => onChange({ state: joinPlace(next, ""), lga: "" })} className={inputClass} />
      </Field>
      {iso === NIGERIA_ISO ? (
        <>
          <Field label="State" htmlFor={ids.state} error={errors.state}>
            <NativeSelect id={ids.state} value={state} onChange={(e) => onChange({ state: e.target.value, lga: "" })} aria-invalid={!!errors.state} className={inputClass}>
              <option value="">Select state</option>
              {STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="LGA" htmlFor={ids.lga} error={errors.lga}>
            <NativeSelect id={ids.lga} value={lga} onChange={(e) => onChange({ lga: e.target.value })} disabled={!state} aria-invalid={!!errors.lga} className={inputClass}>
              <option value="">{state ? "Select LGA" : "Choose a state first"}</option>
              {lgasFor(state).map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </>
      ) : (
        <>
          <Field label="City or town" htmlFor={ids.lga} error={errors.lga}>
            <Input id={ids.lga} autoComplete="address-level2" maxLength={80} value={lga} onChange={(e) => onChange({ lga: e.target.value })} aria-invalid={!!errors.lga} className={inputClass} />
          </Field>
          <Field label="State, region or county" htmlFor={ids.state} error={errors.state} optional>
            <Input
              id={ids.state}
              autoComplete="address-level1"
              maxLength={80}
              value={region}
              onChange={(e) => onChange({ state: joinPlace(iso, e.target.value) })}
              aria-invalid={!!errors.state}
              className={inputClass}
            />
          </Field>
        </>
      )}
      {named && (
        <>
          <input type="hidden" name="state" value={state} />
          <input type="hidden" name="lga" value={lga} />
        </>
      )}
    </>
  );
}
