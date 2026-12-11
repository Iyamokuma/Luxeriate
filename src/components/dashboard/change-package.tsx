"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowDown, ArrowRight, ArrowUp, ArrowUpDown, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDate, naira, plural } from "@/lib/format";
import { monthsDueBy } from "@/lib/schedule";
import { cn } from "@/lib/utils";
import { changePackageAction } from "@/app/dashboard/actions";

export type PackageChoice = {
  id: string;
  name: string;
  tagline: string | null;
  monthly_amount_kobo: number;
  duration_months: number;
  savings_return_kobo: number;
  start_month: string;
  due_day: number;
  items: number;
};

type Current = { name: string; monthlyKobo: number; paidKobo: number; creditKobo: number };

/** What moving to `c` does with the money already paid (mirrors change_enrollment_package). */
function preview(c: PackageChoice, cur: Current, today: string) {
  const pot = cur.paidKobo + cur.creditKobo;
  const monthly = Number(c.monthly_amount_kobo);
  const covered = Math.floor(pot / monthly);
  const credit = pot - covered * monthly;
  const dueSoFar = monthsDueBy(c.start_month, c.duration_months, c.due_day, today);
  const owedNow = Math.max(0, (dueSoFar - covered) * monthly - credit);
  return { pot, covered, credit, owedNow, blocked: covered >= c.duration_months };
}

/**
 * Upgrade or downgrade (terms 8.1–8.2): within the first six months of the
 * cycle, move to another package. Everything paid so far moves with you.
 */
export function ChangePackageButton({
  enrollmentId,
  current,
  choices,
  today,
  lastDay,
  variant = "outline-light",
  size = "md",
}: {
  enrollmentId: string;
  current: Current;
  choices: PackageChoice[];
  /** today in Lagos, YYYY-MM-DD */
  today: string;
  /** the last day a change is allowed */
  lastDay: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!choices.length) return null;

  const up = choices.filter((c) => c.monthly_amount_kobo > current.monthlyKobo).sort((a, b) => a.monthly_amount_kobo - b.monthly_amount_kobo);
  const down = choices.filter((c) => c.monthly_amount_kobo <= current.monthlyKobo).sort((a, b) => b.monthly_amount_kobo - a.monthly_amount_kobo);
  const choice = choices.find((c) => c.id === picked) ?? null;
  const p = choice ? preview(choice, current, today) : null;
  const isUp = choice ? choice.monthly_amount_kobo > current.monthlyKobo : false;

  const close = (o: boolean) => {
    setOpen(o);
    if (!o) setPicked(null);
  };

  const confirm = () =>
    start(async () => {
      if (!choice) return;
      const r = await changePackageAction(enrollmentId, choice.id);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(`You're now on ${r.packageName}`, {
        description:
          r.monthsCovered > 0
            ? `Your payments cover ${plural(r.monthsCovered, "month")}${r.creditKobo > 0 ? `, with ${naira(r.creditKobo)} carried forward` : ""}.`
            : r.creditKobo > 0
              ? `${naira(r.creditKobo)} is carried forward to your next payment.`
              : "Your new schedule is below.",
      });
      close(false);
      router.refresh();
    });

  const group = (title: string, icon: React.ReactNode, list: PackageChoice[]) =>
    list.length > 0 && (
      <div>
        <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-ink-500">
          {icon} {title}
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {list.map((c) => {
            const active = picked === c.id;
            const diff = c.monthly_amount_kobo - current.monthlyKobo;
            const blocked = preview(c, current, today).blocked;
            return (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={blocked}
                onClick={() => setPicked(c.id)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-2xl border bg-white p-3.5 text-left transition-all",
                  active ? "border-forest-600 ring-4 ring-forest-500/10" : "border-line-strong hover:border-ink-300",
                  blocked && "cursor-not-allowed opacity-50 hover:border-line-strong",
                )}
              >
                <span
                  className={cn(
                    "grid size-5 shrink-0 place-items-center rounded-full border-2 transition",
                    active ? "border-forest-600 bg-forest-600 text-cream" : "border-ink-300",
                  )}
                >
                  {active && <Check className="size-3" strokeWidth={3.5} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-ink-950">{c.name}</span>
                  <span className="mt-0.5 block text-[0.8125rem] text-ink-500">
                    {blocked ? "Already paid in full" : plural(c.items, "item")}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="tnum block text-[1.0625rem] font-bold tracking-[-0.02em] text-ink-950">
                    {naira(c.monthly_amount_kobo)}
                    <span className="text-xs font-semibold text-ink-500">/mo</span>
                  </span>
                  <span className={cn("tnum mt-0.5 block text-xs font-semibold", diff > 0 ? "text-forest-700" : "text-ink-500")}>
                    {diff === 0 ? "Same amount" : `${diff > 0 ? "+" : "−"}${naira(Math.abs(diff))}/mo`}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );

  return (
    <>
      <Button variant={variant} size={size} onClick={() => setOpen(true)}>
        <ArrowUpDown /> Change package
      </Button>
      <Dialog open={open} onOpenChange={close}>
        {/* nothing is focused (or looks chosen) until the customer picks */}
        <DialogContent size="lg" onOpenAutoFocus={(ev) => ev.preventDefault()}>
          <DialogHeader>
            <DialogTitle>Change your package</DialogTitle>
            <DialogDescription>
              Move up or down until {formatDate(lastDay, "medium")}. Everything you&apos;ve paid moves with you, and your customer ID stays the same.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-5">
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-sand px-4 py-3 ring-1 ring-inset ring-line">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-500">You&apos;re on</p>
                <p className="mt-0.5 truncate font-bold text-ink-950">
                  {current.name} · <span className="tnum">{naira(current.monthlyKobo)}/mo</span>
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-500">Paid so far</p>
                <p className="tnum mt-0.5 font-bold text-ink-950">{naira(current.paidKobo + current.creditKobo)}</p>
              </div>
            </div>

            <div role="radiogroup" aria-label="Packages" className="space-y-5">
              {group("Upgrade", <ArrowUp className="size-3.5" strokeWidth={2.5} />, up)}
              {group("Downgrade", <ArrowDown className="size-3.5" strokeWidth={2.5} />, down)}
            </div>

          </DialogBody>
          {/* what the change does, always in view next to the button */}
          <div className="sticky bottom-0 z-10 border-t border-line bg-cream/95 backdrop-blur">
            {choice && p && (
              <div key={choice.id} className="animate-fade-up px-6 pt-4">
                <p className="flex items-center gap-2 text-sm font-bold text-ink-950">
                  {current.name} <ArrowRight className="size-3.5 text-forest-700" strokeWidth={2.5} /> {choice.name}
                </p>
                <dl className="mt-2.5 grid grid-cols-3 gap-2">
                  <Stat label="Monthly" value={naira(choice.monthly_amount_kobo)} />
                  <Stat
                    label="Covered"
                    value={p.covered ? plural(p.covered, "month") : "0 months"}
                    sub={p.credit > 0 ? `+ ${naira(p.credit)} credit` : undefined}
                  />
                  <Stat label="Pay now" value={p.owedNow > 0 ? naira(p.owedNow) : "₦0"} sub={p.owedNow > 0 ? "months already due" : "nothing due yet"} strong />
                </dl>
              </div>
            )}
            <DialogFooter className="border-t-0 bg-transparent">
              <Button variant="ghost" onClick={() => close(false)}>
                Keep {current.name}
              </Button>
              <Button onClick={confirm} loading={pending} loadingLabel="Changing your package…" disabled={!choice || p?.blocked}>
                {choice ? `${isUp ? "Upgrade" : "Move"} to ${choice.name}` : "Choose a package"}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Stat({ label, value, sub, strong }: { label: string; value: string; sub?: string; strong?: boolean }) {
  return (
    <div className={cn("min-w-0 rounded-xl px-3 py-2.5 ring-1 ring-inset", strong ? "bg-forest-50 ring-forest-100" : "bg-white ring-line")}>
      <dt className="truncate text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-ink-500">{label}</dt>
      <dd className="tnum mt-0.5 truncate text-[0.9375rem] font-bold text-ink-950">{value}</dd>
      {sub && <dd className="tnum truncate text-[0.6875rem] font-medium text-ink-500">{sub}</dd>}
    </div>
  );
}
