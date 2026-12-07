"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Clock3, ShoppingBasket } from "lucide-react";
import { PackageCard } from "@/components/marketing/package-card";
import { isFeatured } from "@/lib/packages";
import { naira } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PackageWithItems } from "@/types/db";

/**
 * The packages as pricing cards in a swipeable row: one card at a time on a
 * phone (the next one peeking in), two on larger screens. Tap a card to
 * choose it.
 */
export function PackagePicker({
  packages,
  value,
  onChange,
  feeKobo,
  error,
  onSkip,
}: {
  packages: PackageWithItems[];
  value: string | null | undefined;
  onChange: (id: string) => void;
  feeKobo: number;
  error?: string;
  /** shows a quiet "not now, register only" link */
  onSkip?: () => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  // Start on the chosen package (e.g. arriving from its page)
  useEffect(() => {
    if (!value) return;
    const el = scroller.current?.querySelector<HTMLElement>(`[data-id="${value}"]`);
    if (el && scroller.current) scroller.current.scrollLeft = el.offsetLeft - scroller.current.offsetLeft - 16;
    // only on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const step = () => {
    const first = scroller.current?.querySelector<HTMLElement>("[data-id]");
    return first ? first.offsetWidth + 16 : 300;
  };
  const onScroll = () => {
    const s = scroller.current;
    if (!s) return;
    setIndex(Math.max(0, Math.min(packages.length - 1, Math.round(s.scrollLeft / step()))));
  };
  const go = (dir: -1 | 1) => scroller.current?.scrollBy({ left: dir * step(), behavior: "smooth" });

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[0.8125rem] text-ink-500">
          <span className="tnum font-semibold text-ink-900">{index + 1}</span> of {packages.length} packages
          <span className="hidden sm:inline"> · tap a card to choose it</span>
          <span className="sm:hidden"> · swipe to compare</span>
        </p>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => go(-1)}
            disabled={index === 0}
            aria-label="Previous package"
            className="flex size-9 items-center justify-center rounded-full border border-line bg-white text-ink-700 transition hover:border-ink-300 disabled:opacity-35"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => go(1)}
            disabled={index >= packages.length - 1}
            aria-label="Next package"
            className="flex size-9 items-center justify-center rounded-full border border-line bg-white text-ink-700 transition hover:border-ink-300 disabled:opacity-35"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>

      <div
        ref={scroller}
        onScroll={onScroll}
        role="radiogroup"
        aria-label="Package"
        id="package"
        tabIndex={-1}
        className="scrollbar-none -mx-4 mt-1 flex snap-x snap-mandatory scroll-px-4 items-start gap-4 overflow-x-auto px-4 pb-6 outline-none sm:-mx-2 sm:scroll-px-2 sm:px-2"
      >
        {packages.map((p) => (
          <div key={p.id} data-id={p.id} className="flex w-[84%] shrink-0 snap-start sm:w-[calc(50%-0.5rem)]">
            <PackageCard
              pkg={p}
              featured={isFeatured(p)}
              itemsShown={4}
              priceNote={feeKobo > 0 ? `Today ${naira(feeKobo + Number(p.monthly_amount_kobo))} with registration` : "Today: the first month"}
              selected={value === p.id}
              onSelect={() => onChange(p.id)}
              className="w-full lg:translate-y-0"
            />
          </div>
        ))}
      </div>

      <div className="flex items-center justify-center gap-1.5" aria-hidden>
        {packages.map((p, i) => (
          <span
            key={p.id}
            className={cn(
              "h-1.5 rounded-full transition-all duration-300",
              i === index ? "w-5 bg-ink-900" : value === p.id ? "w-1.5 bg-forest-600" : "w-1.5 bg-ink-200",
            )}
          />
        ))}
      </div>

      {error && (
        <p className="mt-4 text-center text-[0.8125rem] font-medium text-danger-600" role="alert">
          {error}
        </p>
      )}

      {onSkip && (
        <p className="mt-5 text-center text-[0.8125rem] text-ink-500">
          Not ready yet?{" "}
          <button type="button" onClick={onSkip} className="font-semibold text-forest-700 underline-offset-4 hover:underline">
            Register only for now
          </button>
        </p>
      )}
    </div>
  );
}

/**
 * The question on reaching the package step: join a package now, or not yet.
 * Shown in a popup when the step opens, and inline if the popup is closed.
 */
export function PackageQuestion({
  feeKobo,
  fromKobo,
  onYes,
  onNo,
}: {
  feeKobo: number;
  /** the smallest monthly amount, for "from ₦…" */
  fromKobo: number;
  onYes: () => void;
  onNo: () => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <button
        type="button"
        onClick={onYes}
        autoFocus
        className="group relative flex flex-col items-start overflow-hidden rounded-2xl bg-forest-800 p-5 text-left text-cream shadow-[0_24px_48px_-28px_rgb(1_40_18/0.8)] outline-none transition hover:bg-forest-900 focus-visible:ring-4 focus-visible:ring-forest-500/30 sm:p-6"
      >
        <span aria-hidden className="pointer-events-none absolute -right-12 -top-12 size-40 rounded-full bg-leaf-300/10" />
        <span className="flex size-11 items-center justify-center rounded-xl bg-white/10 text-leaf-300">
          <ShoppingBasket className="size-5" />
        </span>
        <span className="mt-5 text-[1.125rem] font-semibold tracking-[-0.02em]">Join a package</span>
        <span className="mt-1.5 text-[0.875rem] leading-relaxed text-forest-100/85">
          Start saving for your foodstuff today. Registration and your first month go together, from{" "}
          <span className="tnum font-semibold text-cream">{naira(feeKobo + fromKobo)}</span>.
        </span>
        <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-leaf-200">
          See the packages <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </button>
      <button
        type="button"
        onClick={onNo}
        className="group flex flex-col items-start rounded-2xl border border-line bg-white p-5 text-left outline-none transition hover:border-ink-300 focus-visible:ring-4 focus-visible:ring-forest-500/25 sm:p-6"
      >
        <span className="flex size-11 items-center justify-center rounded-xl bg-sand text-ink-700">
          <Clock3 className="size-5" />
        </span>
        <span className="mt-5 text-[1.125rem] font-semibold tracking-[-0.02em] text-ink-900">Not yet</span>
        <span className="mt-1.5 text-[0.875rem] leading-relaxed text-ink-500">
          Just register for <span className="tnum font-semibold text-ink-900">{naira(feeKobo)}</span> today and choose a package from your
          dashboard whenever you&apos;re ready.
        </span>
        <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-700">
          Register only <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </button>
    </div>
  );
}
