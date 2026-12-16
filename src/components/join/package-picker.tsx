"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowRight, ChevronLeft, ChevronRight, Play, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { PackageCard } from "@/components/marketing/package-card";
import { FOOD } from "@/lib/food-photos";
import { isFeatured } from "@/lib/packages";
import { naira } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PackageWithItems } from "@/types/db";

/**
 * The packages as pricing cards in a swipeable row: one card at a time on a
 * phone (the next one peeking in), two on larger screens. Tap a card to take
 * it, tap it again to put it back; any number of them can be chosen.
 */
export function PackagePicker({
  packages,
  value,
  onToggle,
  feeKobo,
  error,
  onGuide,
  onSkip,
}: {
  packages: PackageWithItems[];
  /** the ids of the chosen packages */
  value: string[];
  onToggle: (id: string) => void;
  feeKobo: number;
  error?: string;
  /** plays the animated walk-through */
  onGuide?: () => void;
  /** shows a quiet "not now, register only" link */
  onSkip?: () => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  // Start on the chosen package (e.g. arriving from its page)
  useEffect(() => {
    if (!value.length) return;
    const el = scroller.current?.querySelector<HTMLElement>(`[data-id="${value[0]}"]`);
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
      {onGuide && (
        <button
          type="button"
          onClick={onGuide}
          className="group mb-4 inline-flex items-center gap-2.5 rounded-full border border-line-strong bg-white py-1.5 pl-1.5 pr-4 text-sm font-semibold text-ink-900 outline-none transition hover:border-ink-300 focus-visible:ring-4 focus-visible:ring-forest-500/25"
        >
          <span className="flex size-7 items-center justify-center rounded-full bg-forest-700 text-cream transition-transform group-hover:scale-105">
            <Play className="ml-0.5 size-3 fill-current" />
          </span>
          Show me how it works
        </button>
      )}
      <div className="flex items-center justify-between gap-3">
        <p className="text-[0.8125rem] text-ink-500">
          <span className="tnum font-semibold text-ink-900">{index + 1}</span> of {packages.length}
          {value.length ? (
            <span className="font-semibold text-forest-700" aria-live="polite">
              {" "}
              · {value.length} chosen
            </span>
          ) : (
            <span> · tap the ones you like</span>
          )}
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
        role="group"
        aria-label="Packages: choose one or more"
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
              selected={value.includes(p.id)}
              onSelect={() => onToggle(p.id)}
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
              i === index ? cn("w-5", value.includes(p.id) ? "bg-forest-700" : "bg-ink-900") : value.includes(p.id) ? "w-1.5 bg-forest-600" : "w-1.5 bg-ink-200",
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
 * Two equal choices, side by side on larger screens and as rows on a phone.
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
    <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
      <Choice
        onClick={onYes}
        visual={
          <span className="absolute inset-0" style={{ backgroundColor: FOOD.luxBox.bg }}>
            <Image src={FOOD.luxBox.src} alt="" fill sizes="(min-width: 640px) 320px, 64px" className="object-cover" />
          </span>
        }
        title="Yes, add a package"
        body="Start saving for your foodstuff today, in monthly payments."
        price={`From ${naira(feeKobo + fromKobo)}`}
        priceNote="Today, with your registration"
        cta="See the packages"
        primary
      />
      <Choice
        onClick={onNo}
        visual={
          <span className="absolute inset-0 bg-night">
            <span className="absolute inset-0 bg-[radial-gradient(70%_90%_at_85%_0%,rgb(194_232_108/0.25),transparent)]" />
            <span className="absolute left-2.5 top-2.5 h-2.5 w-3.5 rounded-[3px] bg-leaf-300 sm:left-5 sm:top-5 sm:h-5 sm:w-7 sm:rounded-[5px]" />
            <span className="absolute bottom-2 left-2.5 font-mono text-[0.4375rem] font-semibold tracking-[0.16em] text-cream/80 sm:bottom-5 sm:left-5 sm:text-[0.6875rem]">
              MEMBER
            </span>
            <span className="absolute bottom-5 right-5 hidden font-mono text-[0.6875rem] tracking-[0.2em] text-cream/50 sm:block">LUX-•••</span>
          </span>
        }
        title="Not yet"
        body="Open your account now; pick a package from your dashboard later."
        price={naira(feeKobo)}
        priceNote="Today, registration only"
        cta="Register only"
      />
    </div>
  );
}

function Choice({
  onClick,
  visual,
  title,
  body,
  price,
  priceNote,
  cta,
  primary,
}: {
  onClick: () => void;
  visual: React.ReactNode;
  title: string;
  body: string;
  price: string;
  priceNote: string;
  cta: string;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group flex w-full items-center gap-3.5 rounded-2xl border border-ink-900/[0.1] bg-white p-3 text-left outline-none",
        "shadow-[0_1px_2px_rgb(20_15_10/0.06),0_10px_24px_-16px_rgb(40_25_10/0.3)] transition-[transform,box-shadow,border-color] duration-200",
        "hover:-translate-y-0.5 hover:border-forest-600/40 hover:shadow-[0_24px_48px_-22px_rgb(40_25_10/0.45)] focus-visible:ring-4 focus-visible:ring-forest-500/25 active:scale-[0.99]",
        "sm:h-full sm:flex-col sm:items-stretch sm:gap-0 sm:overflow-hidden sm:p-0",
      )}
    >
      <span aria-hidden className="relative size-16 shrink-0 overflow-hidden rounded-xl sm:h-36 sm:w-full sm:rounded-none">
        {visual}
      </span>
      <span className="min-w-0 flex-1 sm:flex sm:flex-col sm:p-5 sm:pt-4">
        <span className="block text-[1.0625rem] font-bold tracking-[-0.02em] text-ink-950 sm:text-[1.1875rem]">{title}</span>
        <span className="mt-0.5 block text-[0.8125rem] leading-snug text-ink-600 sm:mt-1 sm:min-h-[2.5rem] sm:text-[0.875rem]">{body}</span>
        <span className="mt-1.5 block sm:mb-4 sm:mt-3">
          <span className="tnum text-[0.9375rem] font-bold text-ink-950 sm:text-[1.375rem] sm:tracking-[-0.03em]">
            {price}
            <span className="text-[0.75rem] font-medium text-ink-500 sm:hidden"> today</span>
          </span>
          <span className="hidden text-[0.75rem] font-medium text-ink-500 sm:block">{priceNote}</span>
        </span>
        <span
          className={cn(
            "hidden h-11 items-center justify-center gap-2 rounded-xl text-[0.9375rem] font-semibold transition-colors sm:mt-auto sm:flex",
            primary
              ? "bg-forest-700 text-cream shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_6px_16px_-8px_rgb(20_44_34/0.55)] group-hover:bg-forest-800"
              : "border border-line-strong bg-white text-ink-900 group-hover:border-ink-300",
          )}
        >
          {cta} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </span>
      <span
        aria-hidden
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-full sm:hidden",
          primary ? "bg-forest-700 text-cream" : "bg-sand text-ink-800 ring-1 ring-inset ring-line",
        )}
      >
        <ChevronRight className="size-4" strokeWidth={2.5} />
      </span>
    </button>
  );
}

/** "Would you like to add a package?": the popup when the package step opens. */
export function PackageQuestionDialog({
  open,
  onOpenChange,
  name,
  feeKobo,
  fromKobo,
  onYes,
  onNo,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  feeKobo: number;
  fromKobo: number;
  onYes: () => void;
  onNo: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* nothing is focused (or looks chosen) until they pick */}
      <DialogContent size="lg" className="overflow-hidden bg-paper p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="px-5 pb-5 pt-4 sm:px-7 sm:pb-6 sm:pt-7">
          <div className="flex items-center gap-3">
            <span aria-hidden className="flex -space-x-2.5">
              {[FOOD.luxBox, FOOD.luxYams, FOOD.luxPalmOil].map((ph) => (
                <span
                  key={ph.label}
                  className="relative size-9 overflow-hidden rounded-full shadow-[0_2px_6px_rgb(40_25_10/0.18)] ring-[2.5px] ring-paper sm:size-10"
                  style={{ backgroundColor: ph.bg }}
                >
                  <Image src={ph.src} alt="" fill sizes="40px" className="object-cover" />
                </span>
              ))}
            </span>
            <p className="text-[0.8125rem] font-semibold text-forest-700">Almost there{name ? `, ${name}` : ""}</p>
          </div>
          <DialogTitle className="mt-4 font-sans text-[1.5rem] font-bold leading-tight tracking-[-0.03em] text-ink-950 sm:text-[1.875rem]">
            Would you like to add a package?
          </DialogTitle>
          <DialogDescription className="mt-1.5 max-w-lg text-[0.9375rem] leading-relaxed text-ink-600">
            Your one-time {naira(feeKobo)} registration opens your account. Add a package to start saving today, or choose one later from your
            dashboard.
          </DialogDescription>
        </div>
        <div className="px-5 pb-5 sm:px-7 sm:pb-7">
          <PackageQuestion feeKobo={feeKobo} fromKobo={fromKobo} onYes={onYes} onNo={onNo} />
        </div>
        <p className="flex items-center gap-2 border-t border-ink-900/[0.07] bg-white/60 px-5 py-3.5 text-[0.8125rem] font-medium text-ink-600 sm:px-7">
          <ShieldCheck className="size-4 shrink-0 text-forest-600" />
          One registration fee, ever. Your customer ID stays the same either way.
        </p>
      </DialogContent>
    </Dialog>
  );
}
