"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, Lock, MapPin, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/input";
import { MonthsPicker } from "@/components/ui/months-picker";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { useCheckout } from "@/components/payments/checkout";
import { basketLines, basketMonthly, basketTotal, longestLine, type BasketItem } from "@/lib/basket";
import { STATES } from "@/lib/data/nigeria";
import { formatMonth, monthsCovered, naira, plural } from "@/lib/format";
import { qtyLabel } from "@/lib/quantity";
import { monthAt, monthsDueBy } from "@/lib/schedule";
import { cn } from "@/lib/utils";
import type { CollectionPoint, PackageWithItems } from "@/types/db";
import { addPackagesAction } from "@/app/dashboard/actions";

export type AddPackageData = {
  packages: PackageWithItems[];
  points: CollectionPoint[];
  /** where their last package goes: the next one goes there too, unless changed */
  place: { pointId: string; deliveryState: string };
  maxQuantity: number;
  /** plans they already have, by package id: ["2 × Student"] */
  owned: Record<string, string[]>;
  /** today in Lagos, YYYY-MM-DD */
  today: string;
};

/** "Add a package": opens the sheet, without leaving the dashboard. */
export function AddPackageButton({
  data,
  variant = "secondary",
  size = "md",
  className,
}: {
  data: AddPackageData;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} size={size} className={className} onClick={() => setOpen(true)}>
        <Plus /> Add a package
      </Button>
      <AddPackageSheet data={data} open={open} onOpenChange={setOpen} />
    </>
  );
}

/** For someone with no package yet: the packages as a list, each opening the sheet with it chosen. */
export function PackageStarter({ data }: { data: AddPackageData }) {
  const [first, setFirst] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <ul className="divide-y divide-line">
        {data.packages.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => {
                setFirst(p.id);
                setOpen(true);
              }}
              className="flex w-full items-center gap-3.5 px-5 py-4 text-left outline-none transition hover:bg-sand/50 focus-visible:bg-sand/70"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[0.9375rem] font-semibold leading-snug text-ink-900">{p.name}</span>
                <span className="mt-0.5 block truncate text-[0.8125rem] text-ink-500">{plural(p.package_items.length, "item")}</span>
              </span>
              <span className="tnum shrink-0 text-right text-[0.9375rem] font-semibold text-ink-900">
                {naira(p.monthly_amount_kobo)}
                <span className="block text-[0.8125rem] font-normal text-ink-500">a month</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-ink-300" />
            </button>
          </li>
        ))}
      </ul>
      <AddPackageSheet key={first} data={data} open={open} onOpenChange={setOpen} first={first} />
    </>
  );
}

function AddPackageSheet({ data, open, onOpenChange, first = null }: { data: AddPackageData; open: boolean; onOpenChange: (o: boolean) => void; first?: string | null }) {
  const { checkout, dialog } = useCheckout({ onCancelHref: "/dashboard" });
  return (
    <>
      {dialog}
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent size="md" className="flex flex-col overflow-hidden" onOpenAutoFocus={(e) => e.preventDefault()}>
          {/* mounted with the sheet: every opening is a fresh order */}
          <Order data={data} first={first} checkout={checkout} onDone={() => onOpenChange(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function Order({
  data: { packages, points, place, maxQuantity, owned, today },
  first,
  checkout,
  onDone,
}: {
  data: AddPackageData;
  first: string | null;
  checkout: ReturnType<typeof useCheckout>["checkout"];
  onDone: () => void;
}) {
  const [items, setItems] = useState<BasketItem[]>(first ? [{ packageId: first, quantity: 1 }] : []);
  const [details, setDetails] = useState<string | null>(null);
  const [months, setMonths] = useState(1);
  const [pointId, setPointId] = useState(points.some((p) => p.id === place.pointId) ? place.pointId : points.length === 1 ? points[0].id : "");
  const [deliveryState, setDeliveryState] = useState(place.deliveryState);
  const [problem, setProblem] = useState("");
  const [pending, start] = useTransition();

  const lines = basketLines(items, packages);
  const main = longestLine(lines);
  const count = lines.reduce((t, l) => t + l.quantity, 0);
  const length = main?.pkg.duration_months ?? 1;
  const paying = Math.min(months, length);
  const monthNames = main ? Array.from({ length }, (_, i) => formatMonth(monthAt(main.pkg.start_month, i), "short")) : [];
  const dueNow = main ? monthsDueBy(main.pkg.start_month, length, main.pkg.due_day, today) : 0;
  const total = basketTotal(lines, paying);
  const delivering = points.find((p) => p.id === pointId)?.kind === "delivery";

  const setQuantity = (packageId: string, quantity: number) => setItems((list) => list.map((i) => (i.packageId === packageId ? { ...i, quantity } : i)));
  const add = (packageId: string) => setItems((list) => [...list, { packageId, quantity: 1 }]);
  const remove = (packageId: string) => setItems((list) => list.filter((i) => i.packageId !== packageId));

  const pay = () => {
    if (!pointId) return setProblem("Choose where your package should go.");
    if (delivering && !deliveryState) return setProblem("Choose the state we should deliver to.");
    setProblem("");
    start(async () => {
      const res = await addPackagesAction({
        packages: lines.map((l) => ({ packageId: l.pkg.id, quantity: l.quantity })),
        months: paying,
        collectionPointId: pointId,
        deliveryState: delivering ? deliveryState : null,
      });
      if (!res.ok) return setProblem(res.error);
      onDone();
      await checkout(res);
    });
  };

  return (
    <>
      <div className="px-5 pb-4 pr-14 pt-4 sm:px-6 sm:pt-6">
        <DialogTitle className="text-xl font-bold tracking-[-0.02em]">Add a package</DialogTitle>
        <DialogDescription className="mt-1">Choose one, or as many as you like. One payment covers them all.</DialogDescription>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-line">
        <ul className="divide-y divide-line">
          {packages.map((p) => {
            const item = items.find((i) => i.packageId === p.id);
            const shown = details === p.id;
            const has = owned[p.id] ?? [];
            return (
              <li key={p.id} className={cn("px-5 py-3.5 transition-colors sm:px-6", item && "bg-forest-50/70")}>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[0.9375rem] font-semibold leading-snug text-ink-900">{p.name}</p>
                    <p className="tnum mt-0.5 text-[0.8125rem] text-ink-500">
                      <span className="font-semibold text-ink-800">{naira(Number(p.monthly_amount_kobo) * (item?.quantity ?? 1))}</span> a month
                    </p>
                    <button
                      type="button"
                      onClick={() => setDetails(shown ? null : p.id)}
                      aria-expanded={shown}
                      className="mt-1 inline-flex items-center gap-1 rounded text-[0.8125rem] font-medium text-forest-700 outline-none hover:text-forest-900 focus-visible:ring-2 focus-visible:ring-forest-500/40"
                    >
                      {plural(p.package_items.length, "item")} inside <ChevronDown className={cn("size-3.5 transition-transform", shown && "rotate-180")} />
                    </button>
                  </div>
                  {item ? (
                    maxQuantity > 1 ? (
                      <QuantityStepper value={item.quantity} onChange={(n) => setQuantity(p.id, n)} max={maxQuantity} label={`${p.name} packages`} onRemove={() => remove(p.id)} className="shrink-0" />
                    ) : (
                      <Button type="button" variant="secondary" size="sm" pill onClick={() => remove(p.id)} aria-label={`Remove ${p.name}`}>
                        Remove
                      </Button>
                    )
                  ) : (
                    <Button type="button" variant="secondary" size="sm" pill onClick={() => add(p.id)} aria-label={`Add ${p.name}`} disabled={maxQuantity === 1 && has.length > 0}>
                      <Plus /> Add
                    </Button>
                  )}
                </div>
                {item && has.length > 0 && <p className="mt-1.5 text-[0.8125rem] text-ink-500">You already have {has.join(" and ")}. This adds a separate plan.</p>}
                {shown && (
                  <ul className="mt-2.5 grid animate-fade-in gap-x-6 gap-y-1.5 rounded-xl bg-sand/70 px-3.5 py-3 text-[0.8125rem] text-ink-700 sm:grid-cols-2">
                    {p.package_items.map((i) => (
                      <li key={i.id} className="flex justify-between gap-3">
                        <span className="min-w-0 truncate">{i.name}</span>
                        <span className="tnum shrink-0 font-semibold text-ink-900">{qtyLabel(Number(i.quantity) * (item?.quantity ?? 1), i.unit)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>

        {main && (
          <div className="animate-fade-in space-y-6 border-t border-line px-5 py-5 sm:px-6">
            {length > 1 && (
              <div>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-ink-900">How many months today?</p>
                  <button
                    type="button"
                    onClick={() => setMonths(length)}
                    disabled={paying === length}
                    className="shrink-0 rounded-full border border-line-strong px-3 py-1.5 text-xs font-semibold text-ink-700 transition hover:border-ink-300 disabled:opacity-40"
                  >
                    Whole year
                  </button>
                </div>
                <MonthsPicker value={paying} onChange={setMonths} months={monthNames} />
                {dueNow > paying && (
                  <p className="mt-2.5 text-[0.8125rem] text-ink-500">This cycle has started: {plural(dueNow, "month is", "months are")} already due.</p>
                )}
              </div>
            )}
            <div>
              <label htmlFor="add-place" className="flex items-center gap-1.5 text-sm font-semibold text-ink-900">
                <MapPin className="size-4 text-ink-400" /> Where should it go?
              </label>
              <div className={cn("mt-2.5 grid gap-2.5", delivering && "sm:grid-cols-2")}>
                <NativeSelect
                  id="add-place"
                  value={pointId}
                  onChange={(e) => {
                    setPointId(e.target.value);
                    setProblem("");
                  }}
                >
                  <option value="">Choose a place</option>
                  {points.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.kind === "delivery" ? p.name : `Collect at ${p.name}`}
                    </option>
                  ))}
                </NativeSelect>
                {delivering && (
                  <NativeSelect
                    aria-label="Deliver to which state?"
                    value={deliveryState}
                    onChange={(e) => {
                      setDeliveryState(e.target.value);
                      setProblem("");
                    }}
                  >
                    <option value="">Pick your state</option>
                    {STATES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* the total and the button, always in view */}
      <div className="border-t border-line bg-cream px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3.5 sm:px-6">
        {problem && (
          <p className="mb-3 text-[0.8125rem] font-medium text-danger-600" role="alert">
            {problem}
          </p>
        )}
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0" aria-live="polite">
            <p className="tnum text-xl font-bold leading-tight tracking-[-0.02em] text-ink-950">{naira(total)}</p>
            <p className="tnum text-[0.8125rem] leading-snug text-ink-500">
              {count ? (
                <>
                  {plural(count, "package")}
                  <span className="max-[359px]:hidden"> · </span>
                  <span className="whitespace-nowrap max-[359px]:block">{monthsCovered(monthNames.slice(0, paying))}</span>
                </>
              ) : (
                "Nothing added yet"
              )}
            </p>
          </div>
          <Button size="lg" onClick={pay} loading={pending} loadingLabel="Opening secure checkout…" disabled={!count} className="px-6">
            <Lock /> Pay now
          </Button>
        </div>
        <p className="mt-2.5 text-xs text-ink-500">
          {count > 0 && paying < length ? `Then ${naira(basketMonthly(lines))} a month. ` : ""}No registration fee.{" "}
          <Link href="/terms" target="_blank" className="font-medium underline underline-offset-2">
            Terms
          </Link>{" "}
          apply.
        </p>
      </div>
    </>
  );
}
