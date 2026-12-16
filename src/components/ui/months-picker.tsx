"use client";

import { cn } from "@/lib/utils";

/**
 * How many months to pay for: one tile per month still to pay, numbered 1, 2,
 * 3… Tapping 5 covers the next five, and those tiles fill in. Months are
 * always paid in order, so the number is all there is to choose.
 */
export function MonthsPicker({
  value,
  onChange,
  months,
  className,
}: {
  value: number;
  onChange: (n: number) => void;
  /** the months still to pay, in order: ["Jan 2027", "Feb 2027", …] */
  months: string[];
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label="How many months to pay for" className={cn("grid grid-cols-6 gap-1.5", className)}>
      {months.map((m, i) => {
        const n = i + 1;
        const chosen = n === value;
        const covered = n < value;
        return (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={chosen}
            aria-label={`${n} month${n === 1 ? "" : "s"}${n === months.length && n > 1 ? " (all of them)" : ""}, up to ${m}`}
            onClick={() => onChange(n)}
            className={cn(
              "flex min-w-0 flex-col items-center justify-center rounded-xl border py-2 leading-none outline-none transition-colors focus-visible:ring-4 focus-visible:ring-forest-500/25",
              chosen && "border-forest-700 bg-forest-700 text-cream",
              covered && "border-forest-100 bg-forest-50 text-forest-800 hover:border-forest-600",
              !chosen && !covered && "border-line-strong bg-white text-ink-900 hover:border-ink-300",
            )}
          >
            <span className="tnum text-lg font-bold">{n}</span>
            <span className={cn("mt-1 text-[0.6875rem] font-medium", chosen ? "text-forest-100" : covered ? "text-forest-700" : "text-ink-500")}>
              {m.split(" ")[0]}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** "January 2027", "Jan & Feb 2027", "Jan – May 2027" for the months a payment covers. */
export function monthsCovered(months: string[]) {
  const first = months[0];
  const last = months[months.length - 1];
  if (!first || first === last) return first ?? "";
  const [a, ay] = first.split(" ");
  const from = ay && last.endsWith(ay) ? a : first;
  return `${from} ${months.length === 2 ? "&" : "–"} ${last}`;
}
