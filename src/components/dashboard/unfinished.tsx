"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { X } from "lucide-react";
import { PayButton } from "@/components/dashboard/pay-button";
import { Spinner } from "@/components/ui/spinner";
import type { PayablePlan } from "@/lib/customer-insights";
import { naira } from "@/lib/format";
import { removeUnpaidPlanAction } from "@/app/dashboard/actions";

/** Packages chosen but not paid for yet: pay for them together, or drop one. */
export function Unfinished({ plans }: { plans: PayablePlan[] }) {
  return (
    <section className="rounded-3xl border border-tide-200 bg-tide-50 p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-[0.9375rem] font-semibold text-ink-900">Finish adding {plans.length === 1 ? "your package" : "your packages"}</h2>
          <p className="mt-0.5 text-[0.8125rem] text-ink-600">{plans.length === 1 ? "It starts" : "They start"} as soon as the first payment is in.</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {plans.map((p) => (
              <li key={p.id} className="inline-flex max-w-full items-center gap-2 rounded-full bg-cream py-1 pl-3.5 pr-1 text-[0.8125rem] ring-1 ring-inset ring-line">
                <span className="truncate font-semibold text-ink-900">{p.name}</span>
                <span className="tnum text-ink-500">{naira(p.monthlyKobo)}</span>
                <RemoveButton plan={p} />
              </li>
            ))}
          </ul>
        </div>
        <PayButton plans={plans} size="md" className="shrink-0 max-sm:w-full" />
      </div>
    </section>
  );
}

export function RemoveButton({ plan }: { plan: PayablePlan }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={`Remove ${plan.name}`}
      onClick={() =>
        start(async () => {
          const r = await removeUnpaidPlanAction(plan.id);
          if (!r.ok) toast.error(r.error);
          else if (r.paid) toast.success(`${plan.name} is already paid for`, { description: "Your payment has just come through, so we kept it." });
          else toast.message(`${plan.name} removed`);
        })
      }
      className="flex size-7 shrink-0 items-center justify-center rounded-full text-ink-500 outline-none transition hover:bg-sand hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-forest-500/40 [&_svg]:size-3.5"
    >
      {pending ? <Spinner /> : <X />}
    </button>
  );
}
