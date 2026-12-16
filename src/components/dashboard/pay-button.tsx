"use client";

import { useState, useTransition } from "react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MonthsPicker, monthsCovered } from "@/components/ui/months-picker";
import { useCheckout } from "@/components/payments/checkout";
import { naira, plural } from "@/lib/format";
import { startPaymentAction } from "@/app/dashboard/actions";

export function PayButton({
  enrollmentId,
  monthlyKobo,
  remainingMonths,
  durationMonths,
  registrationKobo = 0,
  creditKobo = 0,
  defaultMonths = 1,
  nextMonths,
  label,
  size = "lg",
  variant = "primary",
  block,
  autoOpen,
}: {
  enrollmentId: string;
  monthlyKobo: number;
  remainingMonths: number;
  /** the plan's length, to call paying every month "the whole year" */
  durationMonths?: number;
  /** registration fee still owed (a member's plans have none) */
  registrationKobo?: number;
  creditKobo?: number;
  defaultMonths?: number;
  nextMonths: string[];
  label?: string;
  size?: React.ComponentProps<typeof Button>["size"];
  variant?: React.ComponentProps<typeof Button>["variant"];
  block?: boolean;
  autoOpen?: boolean;
}) {
  const [open, setOpen] = useState(Boolean(autoOpen));
  const [months, setMonths] = useState(Math.max(1, Math.min(defaultMonths, remainingMonths)));
  const [pending, startTransition] = useTransition();
  const { checkout, dialog } = useCheckout();
  const covered = nextMonths.slice(0, months);
  const total = Math.max(100, monthlyKobo * months + registrationKobo - creditKobo);

  const pay = () =>
    startTransition(async () => {
      const res = await startPaymentAction(enrollmentId, months);
      if (res.ok) setOpen(false);
      await checkout(res);
    });

  return (
    <>
      {dialog}
      <Button size={size} variant={variant} block={block} onClick={() => setOpen(true)}>
        <Lock /> {label ?? `Pay ${naira(total)}`}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{registrationKobo ? "Activate your account" : "Make a payment"}</DialogTitle>
            <DialogDescription>
              {remainingMonths > 1
                ? `Pay for as many months as you like, from one to ${remainingMonths === durationMonths ? "the whole year" : `all ${remainingMonths} left`}.`
                : "Pay your final month."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-5">
            {remainingMonths > 1 && (
              <div>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-ink-800">How many months?</p>
                  <button
                    type="button"
                    onClick={() => setMonths(remainingMonths)}
                    disabled={months === remainingMonths}
                    className="shrink-0 rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-ink-700 transition hover:border-ink-300 disabled:opacity-40"
                  >
                    {remainingMonths === durationMonths ? "Whole year" : `All ${remainingMonths} left`}
                  </button>
                </div>
                <MonthsPicker value={months} onChange={setMonths} months={nextMonths.slice(0, remainingMonths)} />
              </div>
            )}
            <div className="space-y-2.5 rounded-2xl bg-sand/70 p-4 text-sm">
              {registrationKobo > 0 && (
                <div className="flex justify-between">
                  <span className="text-ink-500">Registration fee</span>
                  <span className="tnum font-semibold text-ink-900">{naira(registrationKobo)}</span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-ink-500">
                  {plural(months, "month")} · {monthsCovered(covered)}
                </span>
                <span className="tnum font-semibold text-ink-900">{naira(monthlyKobo * months)}</span>
              </div>
              {creditKobo > 0 && (
                <div className="flex justify-between">
                  <span className="text-ink-500">Credit on your account</span>
                  <span className="tnum font-semibold text-forest-700">−{naira(creditKobo)}</span>
                </div>
              )}
              <div className="h-px bg-line" />
              <div className="flex items-baseline justify-between">
                <span className="font-semibold text-ink-900">Total</span>
                <span className="tnum font-display text-2xl font-semibold text-ink-900">{naira(total)}</span>
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={pay} loading={pending} loadingLabel="Opening secure checkout…">
              <Lock /> Pay {naira(total)}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
