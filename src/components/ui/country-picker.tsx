"use client";

import { useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { inputBase } from "@/components/ui/input";
import { COUNTRIES, countryByIso, flagOf, joinPhone, prettyPhone, splitPhone, type Country } from "@/lib/phone";
import { cn } from "@/lib/utils";

const COMMON = ["NG", "GB", "US", "CA", "GH", "ZA", "AE", "IE", "DE"].map(countryByIso);
/** other names people type */
const ALSO: Record<string, string> = {
  GB: "uk england scotland wales northern ireland great britain",
  US: "usa america",
  AE: "uae dubai abu dhabi",
  CI: "ivory coast",
  NL: "holland",
  CD: "congo kinshasa drc",
  CG: "congo brazzaville",
  CZ: "czech republic",
  TR: "turkey",
  SZ: "swaziland",
  CV: "cape verde",
};
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function search(q: string): Country[] {
  const text = plain(q.trim());
  const digits = /^\+?\d+$/.test(text) ? text.replace("+", "") : "";
  if (digits) return COUNTRIES.filter((c) => c.dial.startsWith(digits)).sort((a, b) => a.dial.length - b.dial.length);
  const rank = (c: Country) => {
    const name = plain(c.name);
    if (name.startsWith(text) || c.iso.toLowerCase() === text) return 0;
    if (` ${ALSO[c.iso] ?? ""}`.includes(` ${text}`)) return 1;
    return name.includes(text) ? 2 : 3;
  };
  return COUNTRIES.map((c) => ({ c, r: rank(c) }))
    .filter((x) => x.r < 3)
    .sort((a, b) => a.r - b.r)
    .map((x) => x.c);
}

/** A searchable list of every country: a sheet on phones, a card on larger screens. */
function CountryDialog({ open, onOpenChange, iso, onPick, showDial }: { open: boolean; onOpenChange: (o: boolean) => void; iso: string; onPick: (iso: string) => void; showDial?: boolean }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="sm"
        aria-describedby={undefined}
        className="flex h-[88dvh] flex-col overflow-hidden sm:h-[min(36rem,85dvh)]"
        onOpenAutoFocus={(e) => {
          // on a touch screen the keyboard would cover the list before it's been seen
          if (window.matchMedia("(pointer: coarse)").matches) e.preventDefault();
        }}
      >
        <CountryList iso={iso} showDial={showDial} onPick={onPick} />
      </DialogContent>
    </Dialog>
  );
}

function CountryList({ iso, onPick, showDial }: { iso: string; onPick: (iso: string) => void; showDial?: boolean }) {
  const [q, setQ] = useState("");
  const found = useMemo(() => (q.trim() ? search(q) : null), [q]);
  const row = (c: Country, key = c.iso) => (
    <li key={key}>
      <button
        type="button"
        onClick={() => onPick(c.iso)}
        aria-current={c.iso === iso || undefined}
        className={cn(
          "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[0.9375rem] text-ink-900 outline-none transition hover:bg-sand focus-visible:bg-sand focus-visible:ring-2 focus-visible:ring-forest-500",
          c.iso === iso && "bg-forest-50 font-semibold",
        )}
      >
        <span aria-hidden className="w-6 shrink-0 text-center text-xl leading-none">
          {flagOf(c.iso)}
        </span>
        <span className="min-w-0 flex-1">{c.name}</span>
        {showDial && <span className="tnum shrink-0 text-sm font-normal text-ink-500">+{c.dial}</span>}
        {c.iso === iso && <Check className="size-4 shrink-0 text-forest-700" />}
      </button>
    </li>
  );
  const heading = "px-3 pb-1 pt-3 text-xs font-semibold text-ink-400";
  return (
    <>
      <div className="shrink-0 px-5 pb-3 pt-5">
        <DialogTitle>Choose a country</DialogTitle>
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              e.stopPropagation();
              if (found?.[0]) onPick(found[0].iso);
            }}
            aria-label="Search countries"
            placeholder={showDial ? "Search by country or code" : "Search countries"}
            autoComplete="off"
            className={cn(inputBase, "h-12 pl-10 pr-3.5 text-base")}
          />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-line px-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {found ? (
          found.length ? (
            <ul className="pt-2">{found.map((c) => row(c))}</ul>
          ) : (
            <p className="px-3 py-8 text-center text-sm text-ink-500">No country matches “{q.trim()}”.</p>
          )
        ) : (
          <>
            <p className={heading}>Common</p>
            <ul>{COMMON.map((c) => row(c, `common-${c.iso}`))}</ul>
            <p className={heading}>All countries</p>
            <ul>{COUNTRIES.map((c) => row(c))}</ul>
          </>
        )}
      </div>
    </>
  );
}

/** A country, shown like the other boxes in a form. */
export function CountrySelect({ id, iso, onChange, className }: { id?: string; iso: string; onChange: (iso: string) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const c = countryByIso(iso);
  return (
    <>
      <button
        type="button"
        id={id}
        aria-haspopup="dialog"
        aria-label={`Country: ${c.name}. Change`}
        onClick={() => setOpen(true)}
        className={cn(inputBase, "flex h-11 items-center gap-2.5 px-3.5 text-left", className)}
      >
        <span aria-hidden className="text-lg leading-none">
          {flagOf(iso)}
        </span>
        <span className="min-w-0 flex-1 truncate">{c.name}</span>
        <ChevronDown className="size-4 shrink-0 text-ink-400" />
      </button>
      <CountryDialog
        open={open}
        onOpenChange={setOpen}
        iso={iso}
        onPick={(next) => {
          setOpen(false);
          if (next !== iso) onChange(next);
        }}
      />
    </>
  );
}

/**
 * A phone number with its country. `value` is the whole number as a string (see
 * lib/phone); pass `name` to send it with a plain form.
 */
export function PhoneInput({
  id,
  name,
  value,
  onChange,
  defaultCountry = "NG",
  autoComplete,
  disabled,
  invalid,
  className,
}: {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  /** the country to start from while the box is empty */
  defaultCountry?: string;
  autoComplete?: string;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const parts = splitPhone(value);
  // several places share a code (+1, +44), so what they picked wins while it still fits
  const iso = value === "" ? picked ?? defaultCountry : picked && countryByIso(picked).dial === parts.dial ? picked : parts.iso;
  const c = iso ? countryByIso(iso) : null;

  return (
    <div className="flex">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-label={c ? `Country code: ${c.name}, +${c.dial}. Change` : "Choose a country code"}
        onClick={() => setOpen(true)}
        className={cn(inputBase, "flex h-11 w-auto shrink-0 items-center gap-1.5 rounded-r-none border-r-0 bg-sand/50 px-3 hover:bg-sand focus:z-10", className)}
      >
        <span aria-hidden className="text-lg leading-none">
          {c ? flagOf(c.iso) : "🌍"}
        </span>
        {c && <span className="tnum text-ink-700">+{c.dial}</span>}
        <ChevronDown className="size-3.5 text-ink-400" />
      </button>
      <input
        ref={input}
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete={autoComplete}
        disabled={disabled}
        aria-invalid={invalid}
        value={parts.national}
        placeholder={c?.iso === "NG" ? "0803 123 4567" : c?.example}
        onChange={(e) => onChange(e.target.value === "" && iso === defaultCountry && !picked ? "" : joinPhone(iso ?? "NG", e.target.value))}
        onBlur={() => {
          const tidy = prettyPhone(value);
          if (tidy !== value) onChange(tidy);
        }}
        className={cn(inputBase, "h-11 min-w-0 flex-1 rounded-l-none px-3.5", className)}
      />
      {name && <input type="hidden" name={name} value={value} />}
      <CountryDialog
        open={open}
        onOpenChange={setOpen}
        iso={iso ?? ""}
        showDial
        onPick={(next) => {
          setOpen(false);
          setPicked(next);
          // keep the digits already typed, under the new code
          const digits = parts.national.startsWith("+") ? "" : parts.national;
          onChange(joinPhone(next, digits));
          setTimeout(() => input.current?.focus(), 0);
        }}
      />
    </div>
  );
}
