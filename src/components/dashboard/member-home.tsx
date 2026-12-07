import Link from "next/link";
import { ArrowRight, BadgeCheck, Download, Gift, PackageOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { ArcsMotif } from "@/components/ui/logo";
import { MemberWelcome, PayRegistrationButton } from "@/components/dashboard/member-actions";
import { THEME_STYLES } from "@/lib/constants";
import { contributionPeriod, formatDate, greeting, naira, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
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
          <ul className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {packages.map((p) => {
              const theme = THEME_STYLES[p.theme] ?? THEME_STYLES.oat;
              const today = Number(p.monthly_amount_kobo) + (registered ? 0 : feeKobo);
              return (
                <li key={p.id} className="flex flex-col overflow-hidden rounded-2xl border border-line bg-cream shadow-soft">
                  <div className={cn("px-5 py-4", theme.card)}>
                    <p className={cn("text-lg font-semibold", theme.dark ? "text-cream" : "text-ink-900")}>{p.name}</p>
                    <p className={cn("tnum text-sm", theme.dark ? "text-forest-100/80" : "text-ink-500")}>
                      {naira(p.monthly_amount_kobo)} a month · {contributionPeriod(p.start_month, p.duration_months)}
                    </p>
                  </div>
                  <div className="flex flex-1 flex-col px-5 py-4 text-sm text-ink-600">
                    <p>
                      {plural(p.package_items.length, "item")}
                      {p.tagline ? ` · ${p.tagline}` : ""}
                    </p>
                    {p.savings_return_kobo > 0 && (
                      <p className="mt-2 flex items-center gap-1.5 font-medium text-clay-600">
                        <Gift className="size-3.5" /> {naira(p.savings_return_kobo)} savings return
                      </p>
                    )}
                    <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                      <span className="tnum text-xs text-ink-500">
                        Today: <span className="font-semibold text-ink-900">{naira(today)}</span>
                      </span>
                      <Button asChild size="sm">
                        <Link href={`/join/${p.slug}`}>
                          Start {p.name} <ArrowRight />
                        </Link>
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
