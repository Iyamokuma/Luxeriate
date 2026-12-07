"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeftRight, Check, Gift } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { naira, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { changePackageAction } from "@/app/dashboard/actions";

export type PackageChoice = {
  id: string;
  name: string;
  tagline: string | null;
  monthly_amount_kobo: number;
  duration_months: number;
  savings_return_kobo: number;
  items: number;
};

/**
 * For a plan with no months paid yet: move to a different package without
 * paying the registration fee again.
 */
export function ChangePackageButton({
  enrollmentId,
  currentName,
  currentMonthlyKobo,
  choices,
  variant = "outline-light",
  size = "md",
}: {
  enrollmentId: string;
  currentName: string;
  currentMonthlyKobo: number;
  choices: PackageChoice[];
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!choices.length) return null;
  const choice = choices.find((c) => c.id === picked);

  const confirm = () =>
    start(async () => {
      if (!picked) return;
      const r = await changePackageAction(enrollmentId, picked);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(`You're now on ${r.packageName}`, { description: "Your registration carried over. Your new schedule is below." });
      setOpen(false);
      setPicked(null);
      router.refresh();
    });

  return (
    <>
      <Button variant={variant} size={size} onClick={() => setOpen(true)}>
        <ArrowLeftRight /> Change package
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Choose a different package</DialogTitle>
            <DialogDescription>
              You haven&apos;t paid a month on {currentName} yet, so you can switch freely. Your registration fee carries over and your customer ID
              stays the same.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div role="radiogroup" aria-label="Packages" className="grid gap-2.5 sm:grid-cols-2">
              {choices.map((c) => {
                const active = picked === c.id;
                const diff = c.monthly_amount_kobo - currentMonthlyKobo;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setPicked(c.id)}
                    className={cn(
                      "relative flex flex-col items-start rounded-2xl border p-4 text-left transition-all",
                      active ? "border-forest-600 bg-forest-50 ring-4 ring-forest-500/10" : "border-line-strong bg-white hover:border-ink-300",
                    )}
                  >
                    {active && (
                      <span className="absolute right-3 top-3 flex size-5 items-center justify-center rounded-full bg-forest-600 text-cream">
                        <Check className="size-3" strokeWidth={3.5} />
                      </span>
                    )}
                    <span className="pr-6 font-semibold text-ink-900">{c.name}</span>
                    <span className="tnum mt-1 text-lg font-semibold tracking-[-0.02em] text-ink-900">
                      {naira(c.monthly_amount_kobo)}
                      <span className="text-sm font-medium text-ink-500"> / month</span>
                    </span>
                    <span className="tnum mt-0.5 text-xs text-ink-500">
                      {diff === 0 ? "Same monthly amount" : `${diff > 0 ? "+" : "−"}${naira(Math.abs(diff))} a month vs ${currentName}`}
                    </span>
                    <span className="mt-2 text-xs text-ink-500">
                      {plural(c.items, "item")} · {plural(c.duration_months, "month")}
                    </span>
                    {c.savings_return_kobo > 0 && (
                      <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-accent-700">
                        <Gift className="size-3" /> {naira(c.savings_return_kobo)} back at the end
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Keep {currentName}
            </Button>
            <Button onClick={confirm} loading={pending} disabled={!choice}>
              {choice ? `Move to ${choice.name}` : "Choose a package"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
