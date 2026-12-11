"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowDown, Check, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { AccountCard } from "@/components/onboarding/account-card";
import { useCheckout } from "@/components/payments/checkout";
import { naira } from "@/lib/format";
import { startRegistrationAction } from "@/app/dashboard/actions";

/** Pay the registration fee on its own, straight from the dashboard. */
export function PayRegistrationButton({
  feeKobo,
  label,
  variant = "leaf",
  size = "lg",
  block,
  className,
}: {
  feeKobo: number;
  label?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  block?: boolean;
  className?: string;
}) {
  const [pending, start] = useTransition();
  const { checkout, dialog } = useCheckout();
  return (
    <>
      {dialog}
      <Button
        variant={variant}
        size={size}
        block={block}
        className={className}
        loading={pending}
        loadingLabel="Opening secure checkout…"
        onClick={() =>
          start(async () => {
            await checkout(await startRegistrationAction());
          })
        }
      >
        {variant !== "link" && <Lock />} {label ?? `Pay ${naira(feeKobo)} registration`}
      </Button>
    </>
  );
}

/** The welcome after the registration fee is confirmed (?welcome=1), and payment notices. */
export function MemberWelcome({
  name,
  fullName,
  code,
  year,
  registered,
}: {
  name: string;
  fullName: string;
  code: string | null;
  year: number;
  registered: boolean;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(registered && params.get("welcome") === "1");
  const payment = params.get("payment");

  useEffect(() => {
    if (payment === "failed" || payment === "abandoned") toast.error("That payment didn't go through.", { description: "You haven't been charged. Please try again." });
    if (payment === "error") toast.error("We couldn't confirm that payment yet.", { description: "If you were charged, it will appear shortly." });
    // run once on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep refreshing briefly while a payment is being confirmed
  useEffect(() => {
    if (payment !== "pending") return;
    let n = 0;
    const t = setInterval(() => {
      n++;
      router.refresh();
      if (n >= 8) clearInterval(t);
    }, 4000);
    return () => clearInterval(t);
  }, [payment, router]);

  const close = () => {
    setOpen(false);
    router.replace(pathname, { scroll: false });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent size="sm" className="border-night bg-night p-0 [&>button:last-child]:text-ink-300 [&>button:last-child:hover]:bg-white/10 [&>button:last-child:hover]:text-cream">
        <div className="relative overflow-hidden px-6 pb-8 pt-8 text-cream">
          <div aria-hidden className="pointer-events-none absolute -top-24 left-1/2 size-72 -translate-x-1/2 rounded-full bg-leaf-300/20 blur-3xl" />
          <div className="relative mx-auto max-w-[20rem] animate-rise">
            <AccountCard packageName="Membership" year={year} holder={fullName} code={code} sheen="open" compact className="ring-1 ring-white/10" />
          </div>
          <div className="relative mt-6 text-center">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-leaf-300/15 px-2.5 py-1 text-xs font-semibold text-leaf-200">
              <Check className="size-3" strokeWidth={3} /> Registration confirmed
            </p>
            <DialogTitle className="mt-3 text-[1.75rem] leading-tight text-cream">Your account is open, {name}.</DialogTitle>
            <DialogDescription className="mt-1.5 text-sm text-ink-300">
              Your customer ID and receipt are on their way to your email. Choose your package whenever you&apos;re ready; you won&apos;t pay
              the registration fee again.
            </DialogDescription>
            <Button variant="leaf" size="lg" className="mt-7" onClick={close}>
              Choose my package <ArrowDown />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
