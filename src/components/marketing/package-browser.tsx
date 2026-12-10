"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Dialog as D } from "radix-ui";
import { ArrowLeft, ArrowRight, CalendarCheck2, Check, ChevronRight, Gift, ShoppingBasket, UserRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FOOD } from "@/lib/food-photos";
import { contributionPeriod, lagosToday, monthName, naira } from "@/lib/format";
import { qtyLabel } from "@/lib/quantity";
import { contributionSchedule, dueDayShort, hasDecemberWithNovember, monthAt, monthsDueBy, novemberDueDay, type ScheduledMonth } from "@/lib/schedule";
import { cn } from "@/lib/utils";
import type { PackageWithItems } from "@/types/db";

/**
 * "Our packages": one window for the whole site. "Select a package" shows a
 * grid of packages, each with a clear "View package" button. Choosing one
 * grows that tile into a card with everything about the package: price,
 * what's in the box, how the year's payments run, and what is paid today
 * (the registration fee plus the first month), with a button into Join us.
 * Nothing is chosen for the visitor.
 *
 * Open it from anywhere with `openPackages(slug?)`, a <PackagesButton>, or a
 * link to `/#choose` (or `/#choose-gold` to open a package's card directly).
 */

const EVENT = "lux:packages";
const HASH = "#choose";
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const EASE_IN_OUT = "cubic-bezier(0.4, 0, 0.2, 1)";

export function openPackages(slug?: string) {
  window.dispatchEvent(new CustomEvent<string | undefined>(EVENT, { detail: slug }));
}

export function PackagesButton({
  slug,
  className,
  children,
  variant = "ink",
  size = "lg",
}: {
  slug?: string;
  className?: string;
  children: React.ReactNode;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
}) {
  return (
    <Button type="button" variant={variant} size={size} className={className} onClick={() => openPackages(slug)}>
      {children}
    </Button>
  );
}

/** Bare trigger for custom-styled rows and tiles. */
export function PackagesTrigger({ slug, className, children }: { slug?: string; className?: string; children: React.ReactNode }) {
  return (
    <button type="button" className={className} onClick={() => openPackages(slug)}>
      {children}
    </button>
  );
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The transform that makes `card` sit exactly over `from` (for the grow/shrink animation). */
function overlay(card: HTMLElement, from: DOMRect) {
  const to = card.getBoundingClientRect();
  const sx = from.width / to.width;
  const sy = from.height / to.height;
  return {
    transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${sx}, ${sy})`,
    // keep the tile's corners round while the card is squeezed to its size
    borderRadius: `${16 / sx}px / ${16 / sy}px`,
  };
}

export function PackageBrowser({
  packages,
  hubNames: hubs,
  delivers = false,
}: {
  packages: PackageWithItems[];
  /** collection point names, e.g. ["Port Harcourt", "Benin City"] */
  hubNames: string[];
  /** nationwide delivery is offered too */
  delivers?: boolean;
  /** kept for callers; the card always starts a package with its registration fee */
  registrationOnly?: boolean;
}) {
  // "Port Harcourt, Benin City or home delivery"
  const hubNames = delivers ? [...hubs, "home delivery"] : hubs;
  const [open, setOpen] = useState(false);
  const [slug, setSlug] = useState<string | null>(null);
  const pkg = packages.find((p) => p.slug === slug) ?? null;

  const contentRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  // where the card grows from: the tile that was clicked
  const originRef = useRef<DOMRect | null>(null);
  const closingRef = useRef(false);

  const show = useCallback(
    (s?: string) => {
      originRef.current = null;
      setSlug(s && packages.some((p) => p.slug === s) ? s : null);
      setOpen(true);
    },
    [packages],
  );

  // open from the URL (#choose or #choose-gold), from links and from buttons
  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash;
      if (h === HASH || h.startsWith(`${HASH}-`)) show(h.slice(HASH.length + 1) || undefined);
    };
    const onEvent = (e: Event) => show((e as CustomEvent<string | undefined>).detail);
    fromHash();
    window.addEventListener("hashchange", fromHash);
    window.addEventListener(EVENT, onEvent);
    return () => {
      window.removeEventListener("hashchange", fromHash);
      window.removeEventListener(EVENT, onEvent);
    };
  }, [show]);

  // keep the address bar in step, so a package can be shared
  useEffect(() => {
    if (!open) return;
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${pkg ? `${HASH}-${pkg.slug}` : HASH}`);
  }, [open, pkg]);

  const onOpenChange = (o: boolean) => {
    setOpen(o);
    if (!o) {
      setSlug(null);
      if (window.location.hash.startsWith(HASH)) window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
  };

  // the card grows out of the tile that was clicked (or rises in when opened from a link)
  useLayoutEffect(() => {
    if (!slug) return;
    const card = cardRef.current;
    const inner = innerRef.current;
    if (!card || !inner) return;
    const from = originRef.current;
    originRef.current = null;
    closingRef.current = false;
    card.focus({ preventScroll: true });
    if (reducedMotion()) {
      card.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
      return;
    }
    if (from) {
      card.animate([overlay(card, from), { transform: "none", borderRadius: getComputedStyle(card).borderRadius }], { duration: 560, easing: EASE_OUT });
      inner.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, delay: 170, easing: "ease-out", fill: "backwards" });
    } else {
      card.animate([{ opacity: 0, transform: "translateY(24px) scale(0.97)" }, { opacity: 1, transform: "none" }], { duration: 460, easing: EASE_OUT });
    }
    scrimRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: "ease-out" });
  }, [slug]);

  const viewPackage = (s: string, tile: HTMLElement) => {
    originRef.current = tile.getBoundingClientRect();
    setSlug(s);
  };

  // back to the grid: the card shrinks into its tile
  const closeCard = useCallback(() => {
    if (!slug || closingRef.current) return;
    closingRef.current = true;
    const tile = stageRef.current?.querySelector<HTMLElement>(`[data-slug="${slug}"]`);
    const done = () => {
      setSlug(null);
      requestAnimationFrame(() => tile?.focus({ preventScroll: true }));
    };
    const card = cardRef.current;
    const inner = innerRef.current;
    if (!card || !inner || reducedMotion()) return done();
    inner.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: "forwards" });
    scrimRef.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, fill: "forwards" });
    const anim = tile
      ? card.animate([{ transform: "none", borderRadius: getComputedStyle(card).borderRadius }, overlay(card, tile.getBoundingClientRect())], {
          duration: 400,
          easing: EASE_IN_OUT,
          fill: "forwards",
        })
      : card.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(24px) scale(0.97)" }], {
          duration: 260,
          easing: EASE_IN_OUT,
          fill: "forwards",
        });
    anim.onfinish = done;
  }, [slug]);

  if (!packages.length) return null;
  const fee = packages[0].registration_fee_kobo;
  const sample = packages[0];
  const merged = hasDecemberWithNovember(sample.start_month, sample.duration_months);

  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-ink-950/45 backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
        <D.Content
          ref={contentRef}
          tabIndex={-1}
          aria-describedby={undefined}
          // focus the window itself, not the first package, so nothing looks chosen
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            contentRef.current?.focus();
          }}
          // Escape closes an open card first, then the window
          onEscapeKeyDown={(e) => {
            if (slug) {
              e.preventDefault();
              closeCard();
            }
          }}
          className={cn(
            "fixed inset-0 z-50 flex flex-col overflow-hidden bg-paper outline-none data-[state=open]:animate-scale-in",
            "lg:inset-auto lg:left-1/2 lg:top-1/2 lg:h-[min(50rem,calc(100dvh-4rem))] lg:w-[min(66rem,calc(100%-4rem))] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[1.75rem] lg:shadow-[0_40px_100px_-30px_rgb(20_15_10/0.5)]",
          )}
        >
          <div ref={stageRef} className="relative flex min-h-0 flex-1 flex-col">
            {/* ── select a package ── */}
            <div inert={Boolean(pkg)} className="flex min-h-0 flex-1 flex-col">
              <div className="flex items-start justify-between gap-4 px-5 pb-5 pt-6 sm:px-8 sm:pt-8">
                <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                  <div aria-hidden className="flex shrink-0 -space-x-2.5 sm:-space-x-3">
                    {[FOOD.luxBox, FOOD.luxYams, FOOD.luxPalmOil].map((ph) => (
                      <span
                        key={ph.label}
                        className="relative size-10 overflow-hidden rounded-full shadow-[0_2px_6px_rgb(40_25_10/0.18)] ring-[3px] ring-paper sm:size-12"
                        style={{ backgroundColor: ph.bg }}
                      >
                        <Image src={ph.src} alt="" fill sizes="48px" className="object-cover" />
                      </span>
                    ))}
                  </div>
                  <div className="min-w-0">
                    <D.Title className="text-[1.5rem] font-bold leading-tight tracking-[-0.035em] text-ink-950 sm:text-[2rem]">Our packages</D.Title>
                    <p className="mt-0.5 text-[0.875rem] font-medium text-ink-500 sm:text-[0.9375rem]">Select a package</p>
                  </div>
                </div>
                <CloseButton />
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 sm:px-8 sm:pb-8">
                <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
                  {packages.map((p, i) => (
                    <li key={p.id} className="animate-fade-up" style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}>
                      <PackageTile pkg={p} onView={viewPackage} />
                    </li>
                  ))}
                </ul>

                <ul className="mt-6 grid gap-2.5 text-[0.8125rem] text-ink-500 sm:grid-cols-3 sm:gap-4">
                  <li className="flex items-start gap-2.5">
                    <UserRound className="mt-0.5 size-4 shrink-0 text-forest-600" />
                    {naira(fee)} registration, paid once, opens your account
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CalendarCheck2 className="mt-0.5 size-4 shrink-0 text-forest-600" />
                    {merged ? "Pay monthly; November and December are paid together" : "Pay monthly by card, transfer or USSD"}
                  </li>
                  <li className="flex items-start gap-2.5">
                    <ShoppingBasket className="mt-0.5 size-4 shrink-0 text-forest-600" />
                    {hubs.length
                      ? `Collect in ${orList(hubs)}${delivers ? ", or get it delivered to any state," : ""} at the end of the year`
                      : "Collect at the end of the year"}
                  </li>
                </ul>
              </div>
            </div>

            {/* ── the chosen package ── */}
            {pkg && (
              <>
                <div ref={scrimRef} aria-hidden onClick={closeCard} className="absolute inset-0 z-10 bg-ink-950/30 backdrop-blur-md" />
                <PackageCard key={pkg.slug} pkg={pkg} hubNames={hubNames} cardRef={cardRef} innerRef={innerRef} onBack={closeCard} onLeave={() => onOpenChange(false)} />
              </>
            )}
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

function CloseButton() {
  return (
    <D.Close
      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/90 text-ink-500 ring-1 ring-ink-900/[0.06] backdrop-blur transition hover:bg-white hover:text-ink-900"
      aria-label="Close"
    >
      <X className="size-5" />
    </D.Close>
  );
}

/** One package in the grid: the whole tile is the button, and it says so. */
function PackageTile({ pkg, onView }: { pkg: PackageWithItems; onView: (slug: string, tile: HTMLElement) => void }) {
  return (
    <button
      type="button"
      data-slug={pkg.slug}
      onClick={(e) => onView(pkg.slug, e.currentTarget)}
      aria-label={`View the ${pkg.name} package, ${naira(pkg.monthly_amount_kobo)} a month`}
      className={cn(
        "group flex h-full w-full items-center gap-4 rounded-[1.25rem] border border-ink-900/[0.1] bg-white p-4 text-left",
        "shadow-[0_1px_2px_rgb(20_15_10/0.06),0_10px_24px_-16px_rgb(40_25_10/0.3)] transition-[transform,box-shadow,border-color] duration-200 ease-out",
        "hover:-translate-y-0.5 hover:border-forest-600/40 hover:shadow-[0_24px_48px_-22px_rgb(40_25_10/0.45)] active:translate-y-0 active:scale-[0.99]",
        "sm:flex-col sm:items-stretch sm:gap-0 sm:p-5",
      )}
    >
      <span className="min-w-0 flex-1 sm:flex-none">
        <span className="flex items-center gap-2">
          <span className="truncate text-[1.125rem] font-bold tracking-[-0.02em] text-ink-950 sm:text-[1.25rem]">{pkg.name}</span>
          {pkg.badge && (
            <span className="hidden shrink-0 rounded-full bg-honey-50 px-2 py-0.5 text-[0.6875rem] font-semibold text-honey-700 ring-1 ring-inset ring-honey-200/70 sm:inline">
              {pkg.badge}
            </span>
          )}
        </span>
        <span className="mt-0.5 block truncate text-[0.8125rem] font-medium text-ink-600">
          {pkg.package_items.length} items
          {pkg.badge && <span className="sm:hidden"> · {pkg.badge}</span>}
          {pkg.savings_return_kobo > 0 && <span className="hidden sm:inline"> · {naira(pkg.savings_return_kobo)} back to you</span>}
        </span>
      </span>

      <span className="shrink-0 text-right sm:mt-5 sm:text-left">
        <span className="tnum block text-[1.1875rem] font-bold tracking-[-0.025em] text-ink-950 sm:text-[2rem] sm:leading-none sm:tracking-[-0.045em]">
          {naira(pkg.monthly_amount_kobo)}
        </span>
        <span className="block text-[0.75rem] font-medium text-ink-500 sm:mt-1.5 sm:text-[0.8125rem]">a month</span>
      </span>

      {/* phones: a round button; larger screens: a labelled one */}
      <span
        aria-hidden
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-forest-700 text-cream shadow-[0_4px_10px_-4px_rgb(20_44_34/0.6)] sm:hidden"
      >
        <ChevronRight className="size-5" strokeWidth={2.5} />
      </span>
      <span
        aria-hidden
        className="mt-5 hidden h-11 items-center justify-center gap-2 rounded-xl bg-forest-700 text-[0.9375rem] font-semibold text-cream shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_6px_16px_-8px_rgb(20_44_34/0.55)] transition-colors duration-200 group-hover:bg-forest-800 sm:flex"
      >
        View package
        <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
      </span>
    </button>
  );
}

/** "A or B", "A, B or C" */
function orList(list: string[]) {
  return list.length > 1 ? `${list.slice(0, -1).join(", ")} or ${list[list.length - 1]}` : (list[0] ?? "");
}

type PlanRow = { when: string; what: string; note?: string; tone?: "start" | "together" | "end" };

/**
 * The year at a glance, from the first month not paid today: runs of ordinary
 * months, November with December, then collection.
 */
function planRows(pkg: PackageWithItems, paidToday: number, hubNames: string[]): PlanRow[] {
  const monthly = pkg.monthly_amount_kobo;
  const rest = contributionSchedule(pkg.start_month, pkg.duration_months, pkg.due_day).slice(paidToday);
  // months that share a due date are one payment
  const slots: ScheduledMonth[][] = [];
  for (const m of rest) {
    const last = slots[slots.length - 1];
    if (last && last[0].due === m.due) last.push(m);
    else slots.push([m]);
  }
  const rows: PlanRow[] = [];
  let run: ScheduledMonth[] = [];
  const flush = () => {
    if (!run.length) return;
    rows.push({
      when: run.length > 1 ? `${monthName(run[0].month)} – ${monthName(run[run.length - 1].month)}` : monthName(run[0].month, "long"),
      what: run.length > 1 ? `${naira(monthly)} a month` : naira(monthly),
      note: dueDayShort(pkg.due_day) === "Month end" ? "by month end" : `by the ${dueDayShort(pkg.due_day)}`,
    });
    run = [];
  };
  for (const slot of slots) {
    if (slot.length > 1) {
      flush();
      rows.push({
        when: slot.map((m) => monthName(m.month)).join(" + "),
        what: `${naira(monthly * slot.length)} together`,
        note: `by ${Number(slot[0].due.slice(8, 10))} ${monthName(slot[0].due, "long")}`,
        tone: "together",
      });
    } else {
      run.push(slot[0]);
    }
  }
  flush();
  const end = monthAt(pkg.start_month, pkg.duration_months - 1);
  rows.push({
    when: end.slice(5, 7) === "12" ? "December" : `After ${monthName(end)}`,
    what: "Collect your foodstuff",
    note: hubNames.length ? orList(hubNames) : "at your collection point",
    tone: "end",
  });
  return rows;
}

/** Everything about one package, with what it costs to start today. */
function PackageCard({
  pkg,
  hubNames,
  cardRef,
  innerRef,
  onBack,
  onLeave,
}: {
  pkg: PackageWithItems;
  hubNames: string[];
  cardRef: React.RefObject<HTMLElement | null>;
  innerRef: React.RefObject<HTMLDivElement | null>;
  onBack: () => void;
  /** close the whole window (when following a link out of it) */
  onLeave: () => void;
}) {
  const n = pkg.duration_months;
  const monthly = pkg.monthly_amount_kobo;
  const fee = pkg.registration_fee_kobo;
  const end = monthAt(pkg.start_month, n - 1);

  // Joining after the cycle has started means catching up on the months already
  // due (in November that includes December). The card only renders once
  // someone opens it, so reading today's date here is fine.
  const today = lagosToday();
  const firstMonths = Math.max(1, Math.min(n, monthsDueBy(pkg.start_month, n, pkg.due_day, today)));
  const firstKobo = monthly * firstMonths;
  const payToday = fee + firstKobo;
  const remaining = n - firstMonths;
  const closed = !pkg.is_open || today.slice(0, 7) > end.slice(0, 7);
  const firstLabel =
    firstMonths === 1
      ? `${monthName(pkg.start_month, "long")} contribution`
      : `${monthName(pkg.start_month)} – ${monthName(monthAt(pkg.start_month, firstMonths - 1))} contributions`;
  const merged = hasDecemberWithNovember(pkg.start_month, n);

  const rows: PlanRow[] = [
    { when: "Today", what: naira(payToday), note: fee > 0 ? `Registration and ${firstLabel.replace(/ contributions?$/, "")}` : firstLabel, tone: "start" },
    ...(remaining > 0 ? planRows(pkg, firstMonths, hubNames) : planRows(pkg, n, hubNames)),
  ];

  const joinButton = (className?: string) => (
    <Button asChild variant="ink" size="lg" className={cn("h-12 rounded-xl", className)}>
      <Link href={`/join/${pkg.slug}`} onClick={onLeave}>
        Join {pkg.name} <ArrowRight />
      </Link>
    </Button>
  );

  return (
    <section
      ref={cardRef}
      tabIndex={-1}
      aria-label={`${pkg.name} package`}
      className={cn(
        "absolute inset-x-0 bottom-0 top-3 z-20 flex origin-top-left flex-col overflow-hidden rounded-t-[1.5rem] bg-white outline-none",
        "shadow-[0_-12px_40px_-12px_rgb(20_15_10/0.3)] will-change-transform",
        "sm:inset-3 sm:rounded-[1.5rem] sm:shadow-[0_30px_80px_-24px_rgb(20_15_10/0.5)] sm:ring-1 sm:ring-ink-900/[0.08]",
      )}
    >
      <div ref={innerRef} className="flex min-h-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center justify-between px-3 pt-3 sm:px-4 sm:pt-4">
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 items-center gap-1.5 rounded-full px-3 text-[0.875rem] font-medium text-ink-700 transition hover:bg-ink-900/5"
          >
            <ArrowLeft className="size-4" /> All packages
          </button>
          <CloseButton />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="grid gap-x-10 gap-y-7 px-5 pb-8 pt-1 sm:px-8 lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:grid-rows-[auto_1fr] lg:px-10 lg:pb-10">
            <div className="min-w-0 lg:col-start-1 lg:row-start-1">
              {/* name and price */}
              {pkg.badge && <p className="text-[0.8125rem] font-semibold text-honey-700">{pkg.badge}</p>}
              <h3 className="text-[2rem] font-bold leading-tight tracking-[-0.04em] text-ink-950 sm:text-[2.5rem]">{pkg.name}</h3>
              {pkg.tagline && <p className="mt-1.5 max-w-xl text-[0.9375rem] leading-relaxed text-ink-600">{pkg.tagline}</p>}
              <p className="mt-5 flex items-baseline gap-2">
                <span className="tnum text-[2.25rem] font-bold leading-none tracking-[-0.045em] text-ink-950 sm:text-[2.5rem]">{naira(monthly)}</span>
                <span className="text-[0.9375rem] font-medium text-ink-500">a month</span>
              </p>
              <p className="mt-2.5 text-[0.875rem] font-medium text-ink-600">
                {n} payments, {contributionPeriod(pkg.start_month, n)} · {naira(monthly * n)} in all
              </p>
            </div>

            {/* what it costs to start: after the price on phones, alongside everything on desktop */}
            <aside className="lg:sticky lg:top-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
              <div className="rounded-[1.25rem] bg-paper p-5 ring-1 ring-inset ring-ink-900/[0.06] sm:p-6">
                {closed ? (
                  <>
                    <p className="text-[1.0625rem] font-bold text-ink-950">Sign-ups are closed</p>
                    <p className="mt-1.5 text-[0.875rem] leading-relaxed text-ink-500">
                      {pkg.name} isn&apos;t taking new members for the {pkg.cycle_year} cycle. Choose another package, or ask us on WhatsApp.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-[1.0625rem] font-bold text-ink-950">Start {pkg.name} today</p>
                    <dl className="mt-4 space-y-3 text-[0.875rem]">
                      {fee > 0 && (
                        <div className="flex items-start justify-between gap-4">
                          <dt>
                            <span className="font-semibold text-ink-900">Registration fee</span>
                            <span className="block text-[0.75rem] text-ink-400">One time. Opens your account</span>
                          </dt>
                          <dd className="tnum font-semibold text-ink-900">{naira(fee)}</dd>
                        </div>
                      )}
                      <div className="flex items-start justify-between gap-4">
                        <dt>
                          <span className="font-semibold text-ink-900">{firstLabel}</span>
                          <span className="block text-[0.75rem] text-ink-400">Your first {firstMonths === 1 ? "month" : `${firstMonths} months`} of {pkg.name}</span>
                        </dt>
                        <dd className="tnum font-semibold text-ink-900">{naira(firstKobo)}</dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-4 border-t border-ink-900/10 pt-3">
                        <dt className="font-bold text-ink-950">Pay today</dt>
                        <dd className="tnum text-[1.5rem] font-bold tracking-[-0.035em] text-ink-950">{naira(payToday)}</dd>
                      </div>
                    </dl>
                    {joinButton("mt-5 hidden w-full lg:flex")}
                    <ul className="mt-5 space-y-2.5 text-[0.8125rem] leading-snug text-ink-600">
                      <li className="flex gap-2.5">
                        <Check className="mt-px size-4 shrink-0 text-forest-600" strokeWidth={2.5} />A short form, then pay securely on Paystack
                      </li>
                      <li className="flex gap-2.5">
                        <Check className="mt-px size-4 shrink-0 text-forest-600" strokeWidth={2.5} />
                        Your account and customer ID open as soon as you pay
                      </li>
                      {remaining > 0 && (
                        <li className="flex gap-2.5">
                          <Check className="mt-px size-4 shrink-0 text-forest-600" strokeWidth={2.5} />
                          Then {naira(monthly)} a month
                          {merged ? `, with November and December together by ${novemberDueDay(pkg.due_day)} November` : ""}
                        </li>
                      )}
                    </ul>
                    {fee > 0 && <p className="mt-4 text-[0.75rem] text-ink-400">Already registered? You won&apos;t pay the fee again.</p>}
                  </>
                )}
              </div>
              <Link
                href={`/packages/${pkg.slug}`}
                onClick={onLeave}
                className="mt-3 inline-flex items-center gap-1 px-1 text-[0.8125rem] font-medium text-ink-500 underline-offset-4 transition hover:text-ink-900 hover:underline"
              >
                Open the full {pkg.name} page <ArrowRight className="size-3.5" />
              </Link>
            </aside>

            <div className="min-w-0 lg:col-start-1 lg:row-start-2">
              {/* what's in the box */}
              <section aria-labelledby="card-box">
                <h4 id="card-box" className="text-[1.0625rem] font-bold tracking-[-0.015em] text-ink-950">
                  What&apos;s in the box <span className="font-medium text-ink-500">· {pkg.package_items.length} items</span>
                </h4>
                <ul className="mt-2 grid sm:grid-cols-2 sm:gap-x-8">
                  {pkg.package_items.map((item) => (
                    <li key={item.id} className="flex items-baseline justify-between gap-4 border-b border-ink-900/[0.06] py-2.5 text-[0.875rem]">
                      <span className="min-w-0 font-medium text-ink-900">{item.name}</span>
                      <span className="tnum shrink-0 font-medium text-ink-600">{qtyLabel(item.quantity, item.unit)}</span>
                    </li>
                  ))}
                </ul>
                {pkg.savings_return_kobo > 0 && (
                  <p className="mt-4 flex items-start gap-2.5 rounded-xl bg-honey-50 px-3.5 py-3 text-[0.8125rem] leading-relaxed text-honey-700 ring-1 ring-inset ring-honey-200/70">
                    <Gift className="mt-0.5 size-4 shrink-0 text-honey-600" />
                    Plus {naira(pkg.savings_return_kobo)} paid back to you once your contributions are complete.
                  </p>
                )}
              </section>

              {/* how the year runs */}
              <section aria-labelledby="card-pay" className="mt-8">
                <h4 id="card-pay" className="text-[1.0625rem] font-bold tracking-[-0.015em] text-ink-950">
                  How you&apos;ll pay
                </h4>
                <ol className="mt-4">
                  {rows.map((r, i) => (
                    <li key={`${r.when}-${i}`} className="relative flex gap-3.5 pb-4 last:pb-0">
                      {i < rows.length - 1 && <span aria-hidden className="absolute left-[0.3125rem] top-4 h-[calc(100%-0.75rem)] w-px bg-ink-900/10" />}
                      <span
                        aria-hidden
                        className={cn(
                          "relative mt-[0.3125rem] block size-[0.6875rem] shrink-0 rounded-full",
                          r.tone === "start" ? "bg-forest-600" : r.tone === "together" ? "bg-honey-500" : r.tone === "end" ? "bg-ink-900" : "bg-ink-300",
                        )}
                      />
                      <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4">
                        <div>
                          <p className="text-[0.75rem] font-semibold text-ink-500">{r.when}</p>
                          <p className="tnum text-[0.9375rem] font-bold text-ink-950">{r.what}</p>
                        </div>
                        {r.note && <p className="text-[0.8125rem] font-medium text-ink-600">{r.note}</p>}
                      </div>
                    </li>
                  ))}
                </ol>
                <p className="mt-4 text-[0.8125rem] leading-relaxed text-ink-500">
                  Pay by card, bank transfer or USSD. We email you before each due date, and you can pay ahead any time.
                </p>
              </section>
            </div>
          </div>
        </div>

        {/* phones and tablets: what to pay and the button, always in reach */}
        {!closed && (
          <div className="flex shrink-0 items-center gap-4 border-t border-ink-900/[0.07] bg-white px-5 py-3.5 sm:px-8 lg:hidden">
            <div className="min-w-0 flex-1">
              <p className="text-[0.75rem] font-medium text-ink-500">Pay today{fee > 0 ? `, incl. ${naira(fee)} registration` : ""}</p>
              <p className="tnum text-[1.25rem] font-bold tracking-[-0.025em] text-ink-950">{naira(payToday)}</p>
            </div>
            {joinButton("px-5")}
          </div>
        )}
      </div>
    </section>
  );
}
