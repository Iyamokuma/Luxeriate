"use client";

import { useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * − 5 + : a small whole-number picker. The number can be typed too. With
 * `onRemove`, stepping below the minimum takes the thing out altogether.
 */
export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max,
  label,
  onRemove,
  className,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max: number;
  /** what is being counted, for screen readers: "Student packages" */
  label: string;
  onRemove?: () => void;
  className?: string;
}) {
  // what is in the box while typing (it may be empty for a moment)
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (n: number) => Math.max(min, Math.min(max, n));
  const set = (n: number) => {
    setDraft(null);
    onChange(clamp(n));
  };
  const button = "flex size-10 items-center justify-center rounded-full text-ink-800 transition hover:bg-sand disabled:opacity-30 disabled:hover:bg-transparent [&_svg]:size-4";
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("inline-flex items-center rounded-full border border-line-strong bg-white p-1 focus-within:border-forest-600 focus-within:ring-4 focus-within:ring-forest-500/10", className)}
    >
      {onRemove && value <= min ? (
        <button type="button" onClick={onRemove} aria-label={`Remove ${label}`} className={button}>
          <Trash2 />
        </button>
      ) : (
        <button type="button" onClick={() => set(value - 1)} disabled={value <= min} aria-label={`Fewer ${label}`} className={button}>
          <Minus />
        </button>
      )}
      <input
        value={draft ?? value}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "").slice(0, 2);
          setDraft(digits);
          if (digits) onChange(clamp(Number(digits)));
        }}
        onBlur={() => setDraft(null)}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            set(value + (e.key === "ArrowUp" ? 1 : -1));
          }
        }}
        inputMode="numeric"
        autoComplete="off"
        aria-label={`How many ${label}`}
        className="tnum w-8 bg-transparent text-center text-lg font-bold text-ink-950 outline-none"
      />
      <button type="button" onClick={() => set(value + 1)} disabled={value >= max} aria-label={`More ${label}`} className={button}>
        <Plus />
      </button>
    </div>
  );
}
