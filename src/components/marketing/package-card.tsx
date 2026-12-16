"use client";

import Link from "next/link";
import { ArrowRight, Check, Gift, Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { contributionPeriod, naira } from "@/lib/format";
import { qtyLabel } from "@/lib/quantity";
import { cn } from "@/lib/utils";
import type { PackageWithItems } from "@/types/db";

/**
 * A package as a pricing card: the name on a tab across the top edge, the
 * monthly price, what's included, and one clear action. The featured package
 * sits a little higher with a solid button.
 *
 * Links to sign-up by default; with `onSelect` it can be ticked and unticked
 * (the "Add a package" step of Join us, where several can be chosen).
 */
export function PackageCard({
  pkg,
  featured = false,
  href,
  cta = "Get started",
  detailsHref,
  priceNote,
  itemsShown = 5,
  selected = false,
  onSelect,
  className,
}: {
  pkg: PackageWithItems;
  featured?: boolean;
  /** where the button goes (default: sign-up with this package) */
  href?: string;
  cta?: string;
  /** a quiet link under the button (default: the package's page; null hides it) */
  detailsHref?: string | null;
  /** a line under the price, e.g. what's paid today */
  priceNote?: string;
  itemsShown?: number;
  selected?: boolean;
  onSelect?: () => void;
  className?: string;
}) {
  const items = pkg.package_items.slice(0, itemsShown);
  const more = pkg.package_items.length - items.length;
  const selectable = Boolean(onSelect);
  const details = detailsHref === undefined ? `/packages/${pkg.slug}` : detailsHref;
  const solid = selectable ? selected : featured;

  const body = (
    <>
      <span
        className={cn(
          "absolute left-1/2 top-0 z-10 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border-2 px-5 py-1.5 text-[0.9375rem] font-bold tracking-[-0.01em] shadow-[0_6px_16px_-8px_rgb(1_40_18/0.35)]",
          selected || featured ? "border-forest-700 bg-forest-700 text-cream" : "border-forest-600/70 bg-forest-50 text-forest-800",
        )}
      >
        {pkg.name}
      </span>

      <div className="px-6 pb-6 pt-9 text-center">
        <p className={cn("h-4 text-[0.625rem] font-semibold uppercase tracking-[0.16em]", pkg.badge ? "text-honey-700" : "text-transparent")}>
          {pkg.badge ?? "·"}
        </p>
        <p className="mt-2 flex items-baseline justify-center gap-1">
          <span className="tnum text-[2.5rem] font-extrabold leading-none tracking-[-0.045em] text-ink-950">{naira(pkg.monthly_amount_kobo)}</span>
          <span className="text-sm font-medium text-ink-500">/month</span>
        </p>
        <p className="mt-2.5 text-[0.8125rem] text-ink-500">
          {pkg.duration_months} monthly payments ·{" "}
          <span className="font-semibold text-ink-700">{contributionPeriod(pkg.start_month, pkg.duration_months)}</span>
        </p>
        {priceNote && <p className="mt-1 text-[0.75rem] text-ink-400">{priceNote}</p>}
      </div>

      <div className="flex flex-1 flex-col rounded-b-[1.625rem] border-t border-ink-900/[0.07] bg-[#f4f7f2] px-6 pb-7 pt-6 sm:px-7">
        <p className="text-[1rem] font-bold tracking-[-0.015em] text-ink-950">What&apos;s included?</p>
        <ul className="mt-4 space-y-3">
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-3 text-[0.9375rem] leading-snug text-ink-700">
              <Check className="mt-0.5 size-4 shrink-0 text-forest-700" strokeWidth={3} />
              <span>
                <span className="tnum font-semibold text-ink-900">{qtyLabel(item.quantity, item.unit)}</span> {item.name}
              </span>
            </li>
          ))}
        </ul>
        {more > 0 && <p className="mt-3 pl-7 text-[0.8125rem] text-ink-400">+ {more} more item{more === 1 ? "" : "s"}</p>}
        {pkg.savings_return_kobo > 0 && (
          <p className="mt-5 flex items-center gap-2 rounded-xl bg-honey-100/80 px-3 py-2 text-[0.8125rem] font-semibold text-honey-800">
            <Gift className="size-4 shrink-0" /> {naira(pkg.savings_return_kobo)} savings return at the end
          </p>
        )}

        <div className="mt-auto flex flex-col items-center gap-3 pt-7">
          {selectable ? (
            <span
              aria-hidden
              className={cn(buttonVariants({ variant: solid ? "primary" : "secondary", size: "md" }), "min-w-40 pointer-events-none")}
            >
              {selected ? (
                <>
                  <Check strokeWidth={3} /> Added
                </>
              ) : (
                <>
                  <Plus /> Add
                </>
              )}
            </span>
          ) : (
            <Link
              href={href ?? `/join/${pkg.slug}`}
              className={cn(buttonVariants({ variant: solid ? "primary" : "secondary", size: "lg" }), "min-w-44")}
            >
              {cta} <ArrowRight />
            </Link>
          )}
          {details && !selectable && (
            <Link href={details} className="text-[0.8125rem] font-semibold text-ink-500 underline-offset-4 hover:text-ink-900 hover:underline">
              See everything inside
            </Link>
          )}
        </div>
      </div>
    </>
  );

  const shell = cn(
    "relative mt-5 flex h-full flex-col rounded-[1.75rem] border bg-white text-left transition-[transform,box-shadow,border-color] duration-300 ease-[var(--ease-out-soft)]",
    featured
      ? "border-forest-700/25 shadow-[0_40px_80px_-44px_rgb(1_40_18/0.55)] lg:-translate-y-3"
      : "border-ink-900/[0.08] shadow-[0_1px_2px_rgb(30_26_22/0.04),0_24px_48px_-36px_rgb(30_26_22/0.25)]",
    selected && "border-forest-700 ring-2 ring-forest-700",
    className,
  );

  if (!selectable) return <article className={shell}>{body}</article>;

  return (
    <div
      role="checkbox"
      aria-checked={selected}
      aria-label={`${pkg.name}, ${naira(pkg.monthly_amount_kobo)} a month`}
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect?.();
        }
      }}
      className={cn(shell, "cursor-pointer outline-none hover:border-ink-300 focus-visible:ring-4 focus-visible:ring-forest-500/25")}
    >
      {body}
    </div>
  );
}
