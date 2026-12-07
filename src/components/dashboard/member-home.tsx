import Link from "next/link";
import { ArrowRight, BadgeCheck, Download, PackageOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { ArcsMotif } from "@/components/ui/logo";
import { MemberWelcome, PayRegistrationButton } from "@/components/dashboard/member-actions";
import { PackageCard } from "@/components/marketing/package-card";
import { isFeatured } from "@/lib/packages";
import { formatDate, greeting, naira } from "@/lib/format";
import type { PackageWithItems } from "@/types/db";

/**
 * The dashboard for someone with no package yet. A registered member sees
 * their customer ID and picks a package (no second registration fee). Someone
 * whose account exists but hasn't paid the fee can finish registering, or
 * join a package with the fee included.
 */
export function MemberHome({
  name,
  fullName,
  registered,
  customerCode,
  registeredAt,
  feeKobo,
  year,
  packages,
  receipt,
}: {
  name: string;
  fullName: string;
  registered: boolean;
  customerCode: string | null;
  registeredAt: string | null;
  feeKobo: number;
  year: number;
  packages: PackageWithItems[];
  receipt: { id: string; receipt_number: string | null; amount_kobo: number } | null;
}) {
  return (
    <div className="space-y-8">
      <MemberWelcome name={name} fullName={fullName} code={customerCode} year={year} registered={registered} />
      <h1 className="text-xl font-semibold tracking-[-0.02em] text-ink-900 sm:text-2xl">
        {greeting()}, {name}
      </h1>

      <section className="relative overflow-hidden rounded-3xl bg-night p-6 text-cream shadow-lift sm:p-8">
        <ArcsMotif className="absolute -right-10 -top-14 h-52 text-leaf-300/15" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink-300">Luxuriate account</p>
            {registered ? (
              <>
                <p className="mt-1 flex items-center gap-1 font-mono text-xs tracking-wide text-ink-400">
                  {customerCode}
                  {customerCode && (
                    <CopyButton value={customerCode} iconOnly variant="ghost" className="size-6 text-ink-400 hover:bg-white/10 hover:text-cream" label="Copy customer ID" />
                  )}
                </p>
                <p className="mt-6 flex items-center gap-2 text-[1.75rem] font-semibold leading-tight tracking-[-0.03em] sm:text-[2.25rem]">
                  <BadgeCheck className="size-7 shrink-0 text-leaf-300" /> You&apos;re registered.
                </p>
                <p className="mt-2 max-w-xl text-sm text-ink-300">
                  {registeredAt ? `Registered on ${formatDate(registeredAt)}. ` : ""}Choose your package below to start your monthly contributions.
                  You won&apos;t pay the registration fee again.
                </p>
              </>
            ) : (
              <>
                <p className="mt-6 text-[1.75rem] font-semibold leading-tight tracking-[-0.03em] sm:text-[2.25rem]">Finish opening your account.</p>
                <p className="mt-2 max-w-xl text-sm text-ink-300">
                  Pay the one-time {naira(feeKobo)} registration fee to get your customer ID. Then choose your package whenever you&apos;re
                  ready, or join a package below with the fee included.
                </p>
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-2.5">
            {registered ? (
              receipt && (
                <Button asChild variant="outline-light">
                  <a href={`/api/receipts/${receipt.id}`} target="_blank" rel="noreferrer">
                    <Download /> Registration receipt
                  </a>
                </Button>
              )
            ) : (
              <PayRegistrationButton feeKobo={feeKobo} />
            )}
          </div>
        </div>
      </section>

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-[-0.02em] text-ink-900">{registered ? "Choose your package" : "Or join a package now"}</h2>
            <p className="mt-0.5 text-sm text-ink-500">
              {registered
                ? "Start with your first month. Your customer ID stays the same."
                : `Registration (${naira(feeKobo)}) and your first month, in one payment.`}
            </p>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/#packages">
              Compare packages <ArrowRight />
            </Link>
          </Button>
        </div>

        {packages.length === 0 ? (
          <div className="mt-5 flex flex-col items-center rounded-2xl border border-dashed border-line-strong bg-cream px-6 py-12 text-center">
            <PackageOpen className="size-6 text-ink-400" />
            <p className="mt-3 font-semibold text-ink-900">Packages for the new cycle are on their way</p>
            <p className="mt-1 text-sm text-ink-500">We&apos;ll email you as soon as sign-ups open.</p>
          </div>
        ) : (
          <ul className="mt-6 grid items-stretch gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
            {packages.map((p) => (
              <li key={p.id} className="flex">
                <PackageCard
                  pkg={p}
                  featured={isFeatured(p)}
                  itemsShown={4}
                  cta={registered ? `Start ${p.name}` : "Get started"}
                  priceNote={`Today: ${naira(Number(p.monthly_amount_kobo) + (registered ? 0 : feeKobo))}${registered ? " (first month)" : " with registration"}`}
                  className="w-full"
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
