"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Spinner } from "@/components/ui/spinner";

/**
 * Payment notices on the "finish opening your account" page. While a payment
 * is being confirmed the page checks again every few seconds; once the
 * registration fee is confirmed the server sends the customer to their dashboard.
 */
export function PaymentNotice() {
  const params = useSearchParams();
  const router = useRouter();
  const payment = params.get("payment");
  const confirming = payment === "pending" || params.has("paid");

  useEffect(() => {
    if (payment === "failed" || payment === "abandoned") toast.error("That payment didn't go through.", { description: "You haven't been charged. Please try again." });
    if (payment === "error") toast.error("We couldn't confirm that payment yet.", { description: "If you were charged, it will appear shortly." });
    // run once on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!confirming) return;
    let n = 0;
    const t = setInterval(() => {
      n++;
      router.refresh();
      if (n >= 10) clearInterval(t);
    }, 4000);
    return () => clearInterval(t);
  }, [confirming, router]);

  if (!confirming) return null;
  return (
    <div role="status" className="mb-5 flex items-start gap-3 rounded-2xl border border-tide-200 bg-tide-50 px-4 py-3.5 text-sm text-ink-800">
      <Spinner className="mt-0.5 size-4 shrink-0 text-tide-700" />
      <p>
        <span className="font-semibold text-ink-900">We&apos;re confirming your payment.</span> This usually takes a few seconds; your dashboard
        opens by itself as soon as it&apos;s confirmed.
      </p>
    </div>
  );
}
