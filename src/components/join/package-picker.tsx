"use client";

import { Check, UserRoundPlus } from "lucide-react";
import { PackageCard } from "@/components/marketing/package-card";
import { isFeatured } from "@/lib/packages";
import { naira } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PackageWithItems } from "@/types/db";

/** "No package for now": register only, choose from the dashboard later. */
export const REGISTER_ONLY = null;

/**
 * The "Add a package" step of Join us: the packages as pricing cards to pick
 * from, and, for someone not yet registered, a quieter "register only" choice
 * underneath.
 */
export function PackagePicker({
  packages,
  value,
  onChange,
  allowRegisterOnly,
  feeKobo,
  error,
}: {
  packages: PackageWithItems[];
  /** a package id, REGISTER_ONLY (null), or undefined while nothing is chosen */
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  allowRegisterOnly: boolean;
  feeKobo: number;
  error?: string;
}) {
  return (
    <div>
      <div role="radiogroup" aria-label="Package" id="package" tabIndex={-1} className="grid gap-x-5 gap-y-4 outline-none sm:grid-cols-2">
        {packages.map((p) => (
          <PackageCard
            key={p.id}
            pkg={p}
            featured={isFeatured(p)}
            itemsShown={4}
            priceNote={feeKobo > 0 ? `Today: ${naira(feeKobo + Number(p.monthly_amount_kobo))} with registration` : "Today: the first month"}
            selected={value === p.id}
            onSelect={() => onChange(p.id)}
            className="lg:translate-y-0"
          />
        ))}
      </div>

      {allowRegisterOnly && (
        <div className="mt-8">
          <div className="mb-3 flex items-center gap-3 text-[0.6875rem] font-semibold uppercase tracking-[0.16em] text-ink-400">
            <span className="h-px flex-1 bg-line" /> Not ready to choose? <span className="h-px flex-1 bg-line" />
          </div>
          <button
            type="button"
            role="radio"
            aria-checked={value === REGISTER_ONLY}
            onClick={() => onChange(REGISTER_ONLY)}
            className={cn(
              "grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-2xl border px-5 py-4 text-left transition-colors",
              value === REGISTER_ONLY ? "border-forest-700 bg-white ring-2 ring-forest-700" : "border-dashed border-line-strong hover:border-ink-300 hover:bg-white",
            )}
          >
            <span
              className={cn(
                "flex size-9 items-center justify-center rounded-full",
                value === REGISTER_ONLY ? "bg-forest-700 text-cream" : "bg-forest-50 text-forest-700",
              )}
            >
              {value === REGISTER_ONLY ? <Check className="size-4" strokeWidth={3} /> : <UserRoundPlus className="size-4" />}
            </span>
            <span className="min-w-0">
              <span className="block text-[0.9375rem] font-semibold text-ink-900">Register only</span>
              <span className="block text-[0.8125rem] text-ink-500">Open your account and get your customer ID now. Add a package from your dashboard later.</span>
            </span>
            <span className="text-right">
              <span className="tnum block text-[0.9375rem] font-semibold text-ink-900">{naira(feeKobo)}</span>
              <span className="block text-[0.6875rem] text-ink-400">today, once</span>
            </span>
          </button>
        </div>
      )}

      {error && (
        <p className="mt-4 text-[0.8125rem] font-medium text-danger-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
