"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog as D } from "radix-ui";
import { ArrowLeft, ArrowRight, CalendarCheck2, ChevronRight, Gift, ShoppingBasket, UserRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FOOD } from "@/lib/food-photos";
import { contributionPeriod, lagosToday, monthName, naira } from "@/lib/format";
import { ordinal } from "@/lib/onboarding";
import { qtyLabel } from "@/lib/quantity";
import { monthAt, monthsDueBy, paymentSlots, slotLabel, type PaymentSlot } from "@/lib/schedule";
import { cn } from "@/lib/utils";
import type { PackageWithItems } from "@/types/db";

/**
 * "Our packages": one window for the whole site. A plain list of packages on
 * the left; pick one and the right side shows its price, what's in the box
 * and how the payments run. Nothing is picked for the visitor: until they
 * choose, the right side explains how every package works.
 *
 * Open it from anywhere with `openPackages(slug?)`, a <PackagesButton>, or a
 * link to `/#choose` (or `/#choose-gold` to open a package directly).
 */

const EVENT = "lux:packages";
const HASH = "#choose";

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

export function PackageBrowser({
  packages,
  hubNames,
  registrationOnly = false,
}: {
  packages: PackageWithItems[];
  /** collection point names, e.g. ["Port Harcourt", "Benin City"] */
  hubNames: string[];
  /** the registration fee can be paid on its own (see lib/db-features) */
  registrationOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [slug, setSlug] = useState<string | null>(null);
  // which way the phone view slides: into a package, or back to the list
  const [direction, setDirection] = useState<"in" | "back">("in");
  const pkg = packages.find((p) => p.slug === slug) ?? null;
  const contentRef = useRef<HTMLDivElement>(null);

  const show = useCallback(
    (s?: string) => {
      setSlug(s && packages.some((p) => p.slug === s) ? s : null);
      setDirection("in");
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
    if (!o && window.location.hash.startsWith(HASH)) {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
  };

  const pick = (s: string) => {
    setDirection("in");
    setSlug(s);
  };
  const back = () => {
    setDirection("back");
    setSlug(null);
  };

  if (!packages.length) return null;
  const fee = packages[0].registration_fee_kobo;
  const year = packages[0].cycle_year;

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
          className={cn(
            "fixed inset-0 z-50 flex flex-col overflow-hidden bg-white outline-none data-[state=open]:animate-scale-in",
            "lg:inset-auto lg:left-1/2 lg:top-1/2 lg:grid lg:h-[min(46rem,calc(100dvh-4rem))] lg:w-[min(68rem,calc(100%-4rem))] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:grid-cols-[19rem_minmax(0,1fr)] lg:rounded-[1.75rem] lg:shadow-[0_40px_100px_-30px_rgb(20_15_10/0.5)]",
          )}
        >
          {/* ── the list (on phones: until a package is picked) ── */}
          <aside
            className={cn(
              "min-h-0 flex-1 flex-col bg-paper lg:flex lg:border-r lg:border-ink-900/[0.07]",
              pkg ? "hidden" : "flex",
              direction === "back" && "max-lg:animate-step-back",
            )}
          >
            <div className="flex items-start justify-between gap-4 px-5 pb-4 pt-5 lg:px-6 lg:pt-7">
              <div>
                <D.Title className="text-[1.375rem] font-semibold tracking-[-0.03em] text-ink-950">Our packages</D.Title>
                <p className="mt-1 text-[0.8125rem] text-ink-500">
                  {year} · prices are per month
                </p>
              </div>
              <D.Close
                className="-mr-1 flex size-10 shrink-0 items-center justify-center rounded-full text-ink-500 transition hover:bg-ink-900/5 hover:text-ink-900 lg:hidden"
                aria-label="Close"
              >
                <X className="size-5" />
              </D.Close>
            </div>

            <div role="listbox" aria-label="Packages" className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 lg:px-3">
              {packages.map((p) => {
                const active = p.slug === pkg?.slug;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => pick(p.slug)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl px-3 py-3.5 text-left transition-[background-color,box-shadow] duration-150",
                      active
                        ? "bg-white shadow-[0_1px_2px_rgb(20_15_10/0.06),0_0_0_1px_rgb(20_15_10/0.09)]"
                        : "hover:bg-ink-900/[0.04] focus-visible:bg-ink-900/[0.04]",
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.9375rem] font-semibold tracking-[-0.01em] text-ink-900">{p.name}</span>
                      <span className="mt-0.5 block truncate text-[0.75rem] text-ink-400">
                        {p.package_items.length} items{p.badge ? ` · ${p.badge}` : ""}
                      </span>
                    </span>
                    <span className="tnum text-[0.9375rem] font-medium tracking-[-0.01em] text-ink-800">{naira(p.monthly_amount_kobo)}</span>
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-300 lg:hidden" />
                  </button>
                );
              })}
              <HowItWorksCompact fee={fee} hubNames={hubNames} sample={packages[0]} />
            </div>

            <p className="hidden border-t border-ink-900/[0.07] px-6 py-4 text-[0.75rem] leading-relaxed text-ink-500 lg:block">
              One {naira(fee)} registration, paid once, then your monthly contributions.
            </p>
          </aside>

          {/* ── the chosen package, or how every package works ── */}
          <div
            className={cn(
              "relative min-h-0 flex-1 flex-col lg:flex",
              pkg ? "flex" : "hidden",
              pkg && direction === "in" && "max-lg:animate-step-in",
            )}
          >
            {pkg ? (
              <PackagePanel key={pkg.slug} pkg={pkg} hubNames={hubNames} registrationOnly={registrationOnly} onBack={back} onClose={() => onOpenChange(false)} />
            ) : (
              <HowItWorks fee={fee} hubNames={hubNames} sample={packages[0]} />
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
      className="flex size-10 items-center justify-center rounded-full bg-white/90 text-ink-500 backdrop-blur transition hover:bg-ink-100 hover:text-ink-900"
      aria-label="Close"
    >
      <X className="size-5" />
    </D.Close>
  );
}

function commonSteps(fee: number, hubNames: string[], sample: PackageWithItems) {
  const slots = paymentSlots(sample.start_month, sample.duration_months, sample.due_day);
  const merged = slots.some((s) => s.months.length > 1);
  const first = monthName(sample.start_month, "long");
  return [
    {
      icon: UserRound,
      title: "Register once",
      body: `${naira(fee)} opens your account and gives you a customer ID. You never pay it again.`,
    },
    {
      icon: CalendarCheck2,
      title: "Pay monthly",
      body: merged
        ? `From ${first}. There's no payment in December: November and December are paid together.`
        : `From ${first}, by card, transfer or USSD. Pay ahead whenever you like.`,
    },
    {
      icon: ShoppingBasket,
      title: "Collect your foodstuff",
      body: hubNames.length ? `At the end of the year, in ${hubNames.join(" or ")}.` : "At the end of the year, at your collection point.",
    },
  ];
}

/** Phones: the same three steps, under the list. */
function HowItWorksCompact({ fee, hubNames, sample }: { fee: number; hubNames: string[]; sample: PackageWithItems }) {
  return (
    <div className="mx-2 mb-2 mt-5 rounded-2xl bg-white p-4 ring-1 ring-inset ring-ink-900/[0.06] lg:hidden">
      <p className="text-[0.875rem] font-semibold text-ink-900">Every package works the same way</p>
      <ol className="mt-3 space-y-3">
        {commonSteps(fee, hubNames, sample).map((s) => (
          <li key={s.title} className="flex gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
              <s.icon className="size-4" />
            </span>
            <p className="text-[0.8125rem] leading-relaxed text-ink-500">
              <span className="font-semibold text-ink-900">{s.title}.</span> {s.body}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Desktop, before anything is picked: the three things every package has in common. */
function HowItWorks({ fee, hubNames, sample }: { fee: number; hubNames: string[]; sample: PackageWithItems }) {
  const steps = commonSteps(fee, hubNames, sample);
  const photos = [FOOD.luxBox, FOOD.luxYams, FOOD.luxPalmOil];

  return (
    <div className="relative hidden min-h-0 flex-1 flex-col lg:flex">
      <div className="absolute right-4 top-4 z-10">
        <CloseButton />
      </div>
      <div className="flex min-h-0 flex-1 flex-col justify-center overflow-y-auto px-12 py-10">
        <div className="flex gap-3" aria-hidden>
          {photos.map((ph, i) => (
            <div
              key={ph.label}
              className={cn("relative size-32 overflow-hidden rounded-2xl bg-sand", i === 1 && "translate-y-3")}
              style={ph.bg ? { backgroundColor: ph.bg } : undefined}
            >
              <Image src={ph.src} alt="" fill sizes="128px" className="object-cover" placeholder="blur" />
            </div>
          ))}
        </div>
        <h3 className="mt-10 max-w-md text-[1.75rem] font-semibold leading-[1.15] tracking-[-0.035em] text-ink-950">
          Pick a package to see what&apos;s inside.
        </h3>
        <p className="mt-2 text-[0.9375rem] text-ink-500">Every package works the same way.</p>
        <ol className="mt-8 grid max-w-2xl grid-cols-3 gap-6">
          {steps.map((s) => (
            <li key={s.title}>
              <span className="flex size-10 items-center justify-center rounded-xl bg-forest-50 text-forest-700">
                <s.icon className="size-[1.125rem]" />
              </span>
              <p className="mt-3 text-[0.9375rem] font-semibold text-ink-900">{s.title}</p>
              <p className="mt-1 text-[0.8125rem] leading-relaxed text-ink-500">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

type PlanRow = { when: string; what: string; note?: string; tone?: "start" | "together" | "end" };

/** The year at a glance: runs of ordinary months, November with December, then collection. */
function planRows(pkg: PackageWithItems, hubNames: string[]): PlanRow[] {
  const monthly = pkg.monthly_amount_kobo;
  const slots = paymentSlots(pkg.start_month, pkg.duration_months, pkg.due_day);
  const rows: PlanRow[] = [];
  let run: PaymentSlot[] = [];
  const flush = () => {
    if (!run.length) return;
    const a = run[0].months[0];
    const b = run[run.length - 1].months[0];
    const day = Number(run[0].due.slice(8, 10));
    rows.push({
      when: run.length > 1 ? `${monthName(a)} – ${monthName(b)}` : monthName(a, "long"),
      what: run.length > 1 ? `${naira(monthly)} a month` : naira(monthly),
      note: `by the ${ordinal(day)}`,
    });
    run = [];
  };
  for (const s of slots) {
    if (s.months.length > 1) {
      flush();
      rows.push({
        when: slotLabel(s),
        what: `${naira(monthly * s.months.length)} together`,
        note: `by ${Number(s.due.slice(8, 10))} ${monthName(s.due, "long")}`,
        tone: "together",
      });
    } else if (run.length && run[run.length - 1].due.slice(8, 10) !== s.due.slice(8, 10)) {
      flush();
      run.push(s);
    } else {
      run.push(s);
    }
  }
  flush();
  const end = monthAt(pkg.start_month, pkg.duration_months - 1);
  rows.push({
    when: end.slice(5, 7) === "12" ? "December" : `After ${monthName(end)}`,
    what: "Collect your foodstuff",
    note: hubNames.length ? hubNames.join(" or ") : "at your collection point",
    tone: "end",
  });
  return rows;
}

function PackagePanel({
  pkg,
  hubNames,
  registrationOnly,
  onBack,
  onClose,
}: {
  pkg: PackageWithItems;
  hubNames: string[];
  registrationOnly: boolean;
  onBack: () => void;
  onClose: () => void;
}) {
  const n = pkg.duration_months;
  const monthly = pkg.monthly_amount_kobo;
  const fee = pkg.registration_fee_kobo;
  const end = monthAt(pkg.start_month, n - 1);

  // Joining after the cycle has started means catching up on the months already
  // due (in November that includes December). This panel only renders once
  // someone opens it, so reading today's date here is fine.
  const today = lagosToday();
  const firstMonths = Math.max(1, Math.min(n, monthsDueBy(pkg.start_month, n, pkg.due_day, today)));
  const firstPayment = fee + monthly * firstMonths;
  const remaining = n - firstMonths;
  const closed = !pkg.is_open || today.slice(0, 7) > end.slice(0, 7);
  // the registration fee can be paid on its own, with the months started later
  const regOnly = registrationOnly && fee > 0 && remaining > 0;
  const firstLabel =
    firstMonths === 1 ? monthName(pkg.start_month, "long") : `${monthName(pkg.start_month)} – ${monthName(monthAt(pkg.start_month, firstMonths - 1))}`;

  const rows: PlanRow[] = [
    regOnly
      ? { when: "Today", what: `${naira(fee)} to register`, note: `Add ${firstLabel} now (${naira(monthly * firstMonths)}) or later`, tone: "start" }
      : { when: "Today", what: naira(firstPayment), note: `Registration and ${firstLabel}`, tone: "start" },
    ...planRows(pkg, hubNames),
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* top bar: back to the list on phones, close everywhere */}
      <div className="flex shrink-0 items-center justify-between px-3 pt-3 lg:absolute lg:right-4 lg:top-4 lg:z-10 lg:p-0">
        <button
          type="button"
          onClick={onBack}
          className="flex h-10 items-center gap-1.5 rounded-full px-3 text-[0.875rem] font-medium text-ink-700 transition hover:bg-ink-900/5 lg:hidden"
        >
          <ArrowLeft className="size-4" /> All packages
        </button>
        <CloseButton />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="animate-fade-in px-5 pb-10 pt-3 sm:px-8 lg:px-11 lg:pt-10">
          {/* name and price */}
          {pkg.badge && <p className="text-[0.8125rem] font-medium text-honey-700">{pkg.badge}</p>}
          <h3 className="text-[2rem] font-semibold leading-tight tracking-[-0.04em] text-ink-950 sm:text-[2.25rem]">{pkg.name}</h3>
          {pkg.tagline && <p className="mt-1.5 max-w-xl text-[0.9375rem] leading-relaxed text-ink-500">{pkg.tagline}</p>}

          <p className="mt-6 flex items-baseline gap-2">
            <span className="tnum text-[2.5rem] font-semibold leading-none tracking-[-0.045em] text-ink-950">{naira(monthly)}</span>
            <span className="text-[0.9375rem] text-ink-500">a month</span>
          </p>
          <p className="mt-3 text-[0.875rem] text-ink-500">
            {n} payments, {contributionPeriod(pkg.start_month, n)} · {naira(monthly * n)} in all
            {pkg.savings_return_kobo > 0 && <> · {naira(pkg.savings_return_kobo)} back to you</>}
          </p>

          {/* what's in the box */}
          <section aria-labelledby="in-the-box" className="mt-9">
            <h4 id="in-the-box" className="text-[1rem] font-semibold tracking-[-0.015em] text-ink-950">
              What&apos;s in the box <span className="font-normal text-ink-400">· {pkg.package_items.length} items</span>
            </h4>
            <ul className="mt-3 grid sm:grid-cols-2 sm:gap-x-10">
              {pkg.package_items.map((item) => (
                <li key={item.id} className="flex items-baseline justify-between gap-4 border-b border-ink-900/[0.06] py-2.5 text-[0.875rem]">
                  <span className="min-w-0 text-ink-800">{item.name}</span>
                  <span className="tnum shrink-0 text-ink-500">{qtyLabel(item.quantity, item.unit)}</span>
                </li>
              ))}
            </ul>
            {pkg.savings_return_kobo > 0 && (
              <p className="mt-4 flex items-start gap-2.5 text-[0.8125rem] leading-relaxed text-ink-600">
                <Gift className="mt-0.5 size-4 shrink-0 text-honey-600" />
                Plus {naira(pkg.savings_return_kobo)} paid back to you once your contributions are complete.
              </p>
            )}
          </section>

          {/* how the payments run */}
          <section aria-labelledby="how-you-pay" className="mt-10 rounded-2xl bg-paper p-5 ring-1 ring-inset ring-ink-900/[0.05] sm:p-6">
            <h4 id="how-you-pay" className="text-[1rem] font-semibold tracking-[-0.015em] text-ink-950">
              How you&apos;ll pay
            </h4>
            <ol className="mt-5 lg:grid lg:auto-cols-fr lg:grid-flow-col lg:gap-5">
              {rows.map((r, i) => (
                <li key={`${r.when}-${i}`} className="relative flex gap-3.5 pb-5 last:pb-0 lg:block lg:pb-0">
                  {i < rows.length - 1 && (
                    <>
                      <span aria-hidden className="absolute left-[0.3125rem] top-4 h-[calc(100%-0.75rem)] w-px bg-ink-900/10 lg:hidden" />
                      <span aria-hidden className="absolute -right-5 left-5 top-[0.59rem] hidden h-px bg-ink-900/10 lg:block" />
                    </>
                  )}
                  <span
                    aria-hidden
                    className={cn(
                      "relative mt-[0.3125rem] block size-[0.6875rem] shrink-0 rounded-full lg:mt-1",
                      r.tone === "start" ? "bg-forest-600" : r.tone === "together" ? "bg-honey-500" : r.tone === "end" ? "bg-ink-900" : "bg-ink-300",
                    )}
                  />
                  <div className="min-w-0 lg:mt-3">
                    <p className="text-[0.75rem] font-medium text-ink-400">{r.when}</p>
                    <p className="tnum mt-0.5 text-[0.9375rem] font-semibold leading-snug text-ink-900">{r.what}</p>
                    {r.note && <p className="mt-0.5 text-[0.8125rem] leading-snug text-ink-500">{r.note}</p>}
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-5 border-t border-ink-900/[0.07] pt-4 text-[0.8125rem] leading-relaxed text-ink-500">
              Pay by card, bank transfer or USSD. We email you before each due date, and you can pay ahead any time.
            </p>
          </section>
        </div>
      </div>

      {/* action */}
      <div className="flex shrink-0 items-center gap-4 border-t border-ink-900/[0.07] bg-white px-5 py-3.5 sm:px-8 lg:px-11 lg:py-4">
        <div className="min-w-0 flex-1">
          {closed ? (
            <p className="text-[0.875rem] text-ink-500">Sign-ups for {pkg.name} are closed for {pkg.cycle_year}.</p>
          ) : (
            <>
              <p className="text-[0.75rem] text-ink-500">Start today with</p>
              <p className="tnum text-[1.125rem] font-semibold tracking-[-0.02em] text-ink-950">
                {naira(regOnly ? fee : firstPayment)}
                {regOnly && <span className="ml-1.5 text-[0.8125rem] font-normal tracking-normal text-ink-500">registration</span>}
              </p>
            </>
          )}
        </div>
        <Link
          href={`/packages/${pkg.slug}`}
          onClick={onClose}
          className="hidden text-[0.875rem] font-medium text-ink-600 underline-offset-4 transition hover:text-ink-950 hover:underline sm:block"
        >
          Full details
        </Link>
        {closed ? (
          <Button asChild variant="secondary" size="lg" className="h-12 rounded-xl px-5 sm:hidden">
            <Link href={`/packages/${pkg.slug}`} onClick={onClose}>
              Full details
            </Link>
          </Button>
        ) : (
          <Button asChild variant="ink" size="lg" className="h-12 rounded-xl px-5 sm:px-6">
            <Link href={`/join/${pkg.slug}`} onClick={onClose}>
              Join {pkg.name} <ArrowRight />
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
