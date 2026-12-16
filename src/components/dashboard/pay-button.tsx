"use client";

import { useState, useTransition } from "react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MonthsPicker } from "@/components/ui/months-picker";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { useCheckout } from "@/components/payments/checkout";
import { defaultMonths, planCost, type PayablePlan } from "@/lib/customer-insights";
import { monthsCovered, naira, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { startPaymentAction } from "@/app/dashboard/actions";

/**
 * The pay window. With one plan the customer picks how many months; with
 * several, each plan has its own number of months and one payment covers them.
 */
export function PayButton({
  plans,
  registrationKobo = 0,
  label,
  size = "lg",
  variant = "primary",
  block,
  className,
  autoOpen,
}: {
  plans: PayablePlan[];
  /** registration fee still owed, paid once whatever the number of plans */
  registrationKobo?: number;
  label?: string;
  size?: React.ComponentProps<typeof Button>["size"];
  variant?: React.ComponentProps<typeof Button>["variant"];
  block?: boolean;
  className?: string;
  autoOpen?: boolean;
}) {
  const [open, setOpen] = useState(Boolean(autoOpen));
  // what they changed; anything else follows the plans, which move on after each payment
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [pending, startTransition] = useTransition();
  const { checkout, dialog } = useCheckout();
  const start = defaultMonths(plans);
  const monthsOf = (p: PayablePlan) => Math.min(picked[p.id] ?? start[p.id] ?? 0, p.unpaid.length);
  const paying = plans.filter((p) => monthsOf(p) > 0);
  const totalOf = (counts: (p: PayablePlan) => number) => plans.reduce((t, p) => t + planCost(p, counts(p)), 0) + registrationKobo;
  const total = totalOf(monthsOf);
  const credit = paying.reduce((t, p) => t + Math.min(p.creditKobo, p.monthlyKobo * monthsOf(p)), 0);
  const one = plans.length === 1 ? plans[0] : null;

  const toggle = (o: boolean) => {
    setOpen(o);
    if (!o) setPicked({});
  };
  const pay = () =>
    startTransition(async () => {
      const res = await startPaymentAction(paying.map((p) => ({ enrollmentId: p.id, months: monthsOf(p) })));
      if (res.ok) toggle(false);
      await checkout(res);
    });

  const presets = one
    ? []
    : [
        ...(plans.some((p) => p.due > 0) ? [{ label: "What's due", counts: start }] : []),
        { label: "1 month each", counts: Object.fromEntries(plans.map((p) => [p.id, 1])) },
        { label: plans.every((p) => p.unpaid.length === p.durationMonths) ? "Whole year" : "Everything left", counts: Object.fromEntries(plans.map((p) => [p.id, p.unpaid.length])) },
      ];

  return (
    <>
      {dialog}
      <Button size={size} variant={variant} block={block} className={className} onClick={() => setOpen(true)}>
        <Lock /> {label ?? `Pay ${naira(totalOf((p) => start[p.id]))}`}
      </Button>
      <Dialog open={open} onOpenChange={toggle}>
        <DialogContent size={one ? "sm" : "md"} onOpenAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>{registrationKobo ? "Open your account" : "Make a payment"}</DialogTitle>
            <DialogDescription>
              {!one
                ? "Choose how many months to pay for on each package. It's all one payment."
                : one.unpaid.length > 1
                  ? `Pay for as many months as you like, from one to ${one.unpaid.length === one.durationMonths ? "the whole year" : `all ${one.unpaid.length} left`}.`
                  : "Pay your final month."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-5">
            {one && one.unpaid.length > 1 && (
              <div>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-ink-800">How many months?</p>
                  <button
                    type="button"
                    onClick={() => setPicked({ [one.id]: one.unpaid.length })}
                    disabled={monthsOf(one) === one.unpaid.length}
                    className="shrink-0 rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-ink-700 transition hover:border-ink-300 disabled:opacity-40"
                  >
                    {one.unpaid.length === one.durationMonths ? "Whole year" : `All ${one.unpaid.length} left`}
                  </button>
                </div>
                <MonthsPicker value={monthsOf(one)} onChange={(n) => setPicked({ [one.id]: n })} months={one.unpaid} />
              </div>
            )}

            {!one && (
              <div>
                <div className="flex flex-wrap gap-2">
                  {presets.map((x) => {
                    const on = plans.every((p) => monthsOf(p) === Math.min(x.counts[p.id], p.unpaid.length));
                    return (
                      <button
                        key={x.label}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setPicked(x.counts)}
                        className={cn(
                          "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                          on ? "border-forest-700 bg-forest-700 text-cream" : "border-line-strong text-ink-700 hover:border-ink-300",
                        )}
                      >
                        {x.label}
                      </button>
                    );
                  })}
                </div>
                <ul className="mt-3 divide-y divide-line rounded-2xl border border-line">
                  {plans.map((p) => {
                    const n = monthsOf(p);
                    return (
                      <li key={p.id} className="flex items-center justify-between gap-3 py-3 pl-4 pr-3">
                        <div className="min-w-0">
                          <p className="text-[0.9375rem] font-semibold leading-snug text-ink-900">{p.name}</p>
                          <p className="tnum mt-0.5 text-[0.8125rem] text-ink-500">
                            {n > 0 ? (
                              <>
                                <span className="font-semibold text-ink-800">{naira(planCost(p, n))}</span>
                                <span className="max-[359px]:hidden"> · </span>
                                <span className="whitespace-nowrap max-[359px]:block">{monthsCovered(p.unpaid.slice(0, n))}</span>
                              </>
                            ) : (
                              "Not paying now"
                            )}
                          </p>
                        </div>
                        <QuantityStepper value={n} onChange={(v) => setPicked((c) => ({ ...c, [p.id]: v }))} min={0} max={p.unpaid.length} label={`${p.name} months`} className="shrink-0" />
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <div className="space-y-2.5 rounded-2xl bg-sand/70 p-4 text-sm">
              {registrationKobo > 0 && (
                <div className="flex justify-between">
                  <span className="text-ink-500">Registration fee</span>
                  <span className="tnum font-semibold text-ink-900">{naira(registrationKobo)}</span>
                </div>
              )}
              {one ? (
                <div className="flex justify-between gap-4">
                  <span className="text-ink-500">
                    {plural(monthsOf(one), "month")} · {monthsCovered(one.unpaid.slice(0, monthsOf(one)))}
                  </span>
                  <span className="tnum font-semibold text-ink-900">{naira(one.monthlyKobo * monthsOf(one))}</span>
                </div>
              ) : (
                (registrationKobo > 0 || credit > 0) && (
                  <div className="flex justify-between gap-4">
                    <span className="text-ink-500">{plural(paying.length, "package")}</span>
                    <span className="tnum font-semibold text-ink-900">{naira(paying.reduce((t, p) => t + p.monthlyKobo * monthsOf(p), 0))}</span>
                  </div>
                )
              )}
              {credit > 0 && (
                <div className="flex justify-between">
                  <span className="text-ink-500">Credit on your account</span>
                  <span className="tnum font-semibold text-forest-700">−{naira(credit)}</span>
                </div>
              )}
              {(one || registrationKobo > 0 || credit > 0) && <div className="h-px bg-line" />}
              <div className="flex items-baseline justify-between" aria-live="polite">
                <span className="font-semibold text-ink-900">Total</span>
                <span className="tnum font-display text-2xl font-semibold text-ink-900">{naira(paying.length ? total : 0)}</span>
              </div>
            </div>
          </DialogBody>
          <DialogFooter className="sticky bottom-0 bg-cream">
            <Button variant="ghost" onClick={() => toggle(false)} className="max-sm:hidden">
              Cancel
            </Button>
            <Button onClick={pay} loading={pending} loadingLabel="Opening secure checkout…" disabled={!paying.length}>
              <Lock /> {paying.length ? `Pay ${naira(total)}` : "Choose a month to pay"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
