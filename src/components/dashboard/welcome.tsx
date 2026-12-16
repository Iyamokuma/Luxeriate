"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowRight, CalendarClock, Check, MapPin, MessageCircle, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AccountCard } from "@/components/onboarding/account-card";
import { formatDate, formatMonth, naira } from "@/lib/format";

type Account = {
  name: string;
  fullName: string;
  /** what was just paid for: "Gold", or "Gold and 2 × Student" */
  packageName: string;
  /** the same, short enough for the card: "Gold + 2 more" */
  cardName: string;
  /** several packages in that payment */
  several: boolean;
  year: number;
  customerCode: string | null;
  referralCode: string | null;
  monthlyKobo: number;
  nextDue: string | null;
  /** "Collect at Port Harcourt" or "Delivery to Lagos" */
  place: string | null;
  lastMonth: string;
  siteUrl: string;
  /** another plan for someone whose account is already open */
  addition: boolean;
};

/**
 * Opens the account with a short, warm welcome, and confirms payments after
 * checkout. Each payment starts it afresh: the dashboard stays in place while
 * a customer pays again or comes back from adding another package.
 */
export function PaymentFeedback({ account }: { account: Account }) {
  const params = useSearchParams();
  return <Feedback key={params.get("paid") ?? params.get("payment") ?? ""} account={account} />;
}

function Feedback({ account }: { account: Account }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const welcome = params.get("welcome") === "1";
  const completed = params.get("completed") === "1";
  const paid = params.get("paid");
  const pendingPayment = params.get("payment");
  const [open, setOpen] = useState(welcome || completed);

  useEffect(() => {
    if (paid && !welcome && !completed) toast.success("Payment received. Thank you!", { description: "Your receipt is on its way to your email." });
    if (pendingPayment === "failed" || pendingPayment === "abandoned") toast.error("That payment didn't go through.", { description: "You haven't been charged. Please try again." });
    if (pendingPayment === "error") toast.error("We couldn't confirm that payment yet.", { description: "If you were charged, it will appear shortly." });
    if (params.get("password") === "updated") toast.success("Your password has been updated.");
    if (paid || pendingPayment === "failed" || pendingPayment === "abandoned" || pendingPayment === "error" || params.get("password")) {
      const next = new URLSearchParams(params);
      ["paid", "payment", "password"].forEach((k) => next.delete(k));
      if (!welcome && !completed) router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
    }
    // run once on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep refreshing briefly while a payment is being confirmed
  useEffect(() => {
    if (pendingPayment !== "pending") return;
    let n = 0;
    const t = setInterval(() => {
      n++;
      router.refresh();
      if (n >= 8) clearInterval(t);
    }, 4000);
    return () => clearInterval(t);
  }, [pendingPayment, router]);

  const close = () => {
    setOpen(false);
    router.replace(pathname, { scroll: false });
  };

  const a = account;
  const share = a.referralCode
    ? `I save for my foodstuff monthly with Luxuriate Foodstuff. Join with my code ${a.referralCode}: ${a.siteUrl}/?ref=${a.referralCode}`
    : "";

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent size="sm" className="border-night bg-night p-0 [&>button:last-child]:text-ink-300 [&>button:last-child:hover]:bg-white/10 [&>button:last-child:hover]:text-cream">
        {completed ? (
          <div className="px-6 pb-10 pt-12 text-center text-cream">
            <span className="mx-auto flex size-16 animate-scale-in items-center justify-center rounded-full bg-leaf-300 text-forest-950 shadow-lift">
              <Check className="size-8" strokeWidth={3} />
            </span>
            <DialogTitle className="mt-6 text-3xl text-cream">Every month is paid!</DialogTitle>
            <DialogDescription className="mt-2 text-ink-300">
              Congratulations, {a.name}. {a.packageName} {a.several ? "are" : "is"} fully paid, and we&apos;ll let you know as {a.several ? "they're" : "it's"} prepared.
            </DialogDescription>
            <Button variant="leaf" size="lg" className="mt-8" onClick={close}>
              Back to my account
            </Button>
          </div>
        ) : (
          <>
            <div className="relative overflow-hidden px-6 pb-7 pt-8 text-cream">
              <div aria-hidden className="pointer-events-none absolute -top-24 left-1/2 size-72 -translate-x-1/2 rounded-full bg-leaf-300/20 blur-3xl" />
              <div className="relative mx-auto max-w-[20rem] animate-rise">
                <AccountCard
                  packageName={a.cardName}
                  year={a.year}
                  holder={a.fullName}
                  code={a.customerCode}
                  readyMonth={a.lastMonth}
                  place={a.place}
                  sheen="open"
                  compact
                  className="ring-1 ring-white/10"
                />
              </div>
              <div className="relative mt-6 text-center">
                <p className="inline-flex items-center gap-1.5 rounded-full bg-leaf-300/15 px-2.5 py-1 text-xs font-semibold text-leaf-200">
                  <Check className="size-3" strokeWidth={3} /> Payment confirmed
                </p>
                <DialogTitle className="mt-3 text-[1.75rem] leading-tight text-cream">
                  {a.addition ? `${a.packageName} ${a.several ? "are" : "is"} added, ${a.name}.` : `Your account is open, ${a.name}.`}
                </DialogTitle>
                <DialogDescription className="mt-1.5 text-sm text-ink-300">
                  {a.several
                    ? `${a.addition ? "" : `${a.packageName} are active. `}Each package has its own schedule and receipt, on the way to your email.`
                    : a.addition
                      ? "It has its own payments and customer ID. Your receipt is on its way to your email."
                      : "Your receipt and login details are on their way to your email."}
                </DialogDescription>
              </div>
            </div>

            <div className="space-y-5 bg-cream p-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-400">What happens next</p>
                <ol className="mt-3 space-y-3.5">
                  <Next icon={CalendarClock} title={a.nextDue ? `Next: ${naira(a.monthlyKobo)} by ${formatDate(a.nextDue)}` : "You're paid up for now"}>
                    We&apos;ll email a reminder a few days before.
                  </Next>
                  <Next icon={Receipt} title="Watch your balance grow">
                    Every payment shows on your account with a PDF receipt.
                  </Next>
                  <Next icon={MapPin} title={a.place ?? "Collect your package"}>
                    After your final month, {formatMonth(a.lastMonth)}.
                  </Next>
                </ol>
              </div>

              {a.referralCode && (
                <div className="rounded-2xl border border-line bg-paper p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-ink-500">Your referral code</p>
                      <p className="font-mono text-base font-semibold tracking-wider text-ink-900">{a.referralCode}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <CopyButton value={a.referralCode} iconOnly variant="ghost" label="Copy referral code" />
                      <Button asChild variant="secondary" size="sm">
                        <a href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noreferrer">
                          <MessageCircle className="text-[#25D366]" /> Share
                        </a>
                      </Button>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-ink-500">Friends who join with it are linked to you. Luxuriate rewards top referrers.</p>
                </div>
              )}

              <Button block size="lg" onClick={close}>
                Take me to my account <ArrowRight />
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Next({ icon: Icon, title, children }: { icon: React.ComponentType<{ className?: string }>; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-forest-50 text-forest-700 ring-1 ring-inset ring-forest-100">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-ink-900">{title}</p>
        <p className="text-[0.8125rem] text-ink-500">{children}</p>
      </div>
    </li>
  );
}
