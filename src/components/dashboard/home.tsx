import Link from "next/link";
import { Check, ChevronRight, Download, Receipt } from "lucide-react";
import { CopyButton } from "@/components/ui/copy-button";
import { ArcsMotif } from "@/components/ui/logo";
import { ProgressRing } from "@/components/ui/progress";
import { AddPackageButton, PackageStarter, type AddPackageData } from "@/components/dashboard/add-package";
import { HideBalanceButton, Private } from "@/components/dashboard/balance";
import { PayButton } from "@/components/dashboard/pay-button";
import { ReferralShare } from "@/components/dashboard/referral-share";
import { Unfinished } from "@/components/dashboard/unfinished";
import { FULFILMENT_LABEL } from "@/lib/constants";
import { defaultMonths, payablePlan, planCost } from "@/lib/customer-insights";
import { env } from "@/lib/env";
import { formatDate, greeting, monthsCovered, naira, percent, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { EnrollmentOverview, InstallmentOverview, PaymentOverview, Profile } from "@/types/db";

/**
 * The customer's account home, laid out like a banking app: the balance, what
 * to pay next and "Add a package" in one banner, then their packages and the
 * latest payments. Everything else about a package is one tap away, on its
 * own page.
 */
export function AccountHome({
  profile,
  enrollments,
  installments,
  recent,
  add,
  autoPay,
}: {
  profile: Profile;
  /** newest first; cancelled ones left out */
  enrollments: EnrollmentOverview[];
  /** every plan's months */
  installments: InstallmentOverview[];
  recent: PaymentOverview[];
  add: AddPackageData;
  /** open the pay window on arrival (links in reminder emails) */
  autoPay: boolean;
}) {
  const unfinished = enrollments.filter((e) => e.status === "pending_payment");
  const started = enrollments.filter((e) => e.status !== "pending_payment");
  // this cycle's money: a package already collected no longer counts towards the balance
  const current = started.filter((e) => e.status === "active" || e.fulfilment_status !== "collected");
  const savedKobo = current.reduce((t, e) => t + Number(e.paid_kobo), 0);
  const goalKobo = current.reduce((t, e) => t + Number(e.total_kobo), 0);
  const pct = percent(savedKobo, goalKobo);

  // oldest plan first, so the list and the pay window keep their order as plans are added
  const active = started.filter((e) => e.status === "active").reverse();
  const payable = active.map((e) => payablePlan(e, installments)).filter((p) => p.unpaid.length > 0);
  const next = nextPayment(active, installments);
  const start = defaultMonths(payable);
  const dueKobo = payable.some((p) => p.due > 0) ? payable.reduce((t, p) => t + planCost(p, start[p.id]), 0) : 0;

  const referral = firstReferralCode(enrollments);
  const aside = Boolean(referral || profile.dva_account_number);

  return (
    <div className="space-y-5 sm:space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-night text-cream shadow-lift">
        <ArcsMotif className="absolute -right-14 -top-16 h-56 text-leaf-300/[0.13] sm:h-72" />
        <div className="relative p-5 sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm text-ink-300">{greeting()},</p>
              <h1 className="mt-0.5 truncate text-xl font-semibold leading-tight tracking-[-0.02em] sm:text-2xl">{profile.full_name}</h1>
              {profile.customer_code && (
                <p className="mt-1 flex items-center gap-0.5 font-mono text-xs tracking-wide text-ink-300">
                  {profile.customer_code}
                  <CopyButton value={profile.customer_code} iconOnly variant="ghost" className="size-7 text-ink-400 hover:bg-white/10 hover:text-cream" label="Copy customer ID" />
                </p>
              )}
            </div>
            <HideBalanceButton />
          </div>

          <div className="mt-6 flex flex-col gap-6 sm:mt-8 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
            <div className="min-w-0 lg:flex-1">
              <p className="text-[0.8125rem] font-medium text-ink-300">Total saved</p>
              <p className="tnum mt-1 text-[2.5rem] font-semibold leading-none tracking-[-0.04em] sm:text-5xl">
                <Private>{naira(savedKobo)}</Private>
              </p>
              {goalKobo > 0 ? (
                <div className="mt-4 lg:max-w-sm">
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.12]" role="img" aria-label={`${pct}% of your goal saved`}>
                    <div className="h-full rounded-full bg-leaf-300" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="tnum mt-2 text-[0.8125rem] text-ink-300">
                    {pct}% of your <Private>{naira(goalKobo)}</Private> goal
                  </p>
                </div>
              ) : (
                <p className="mt-3 max-w-xs text-[0.8125rem] leading-relaxed text-ink-300">You&apos;re registered. Add a package to start saving for your foodstuff.</p>
              )}
            </div>
            <div className="flex gap-2.5 lg:shrink-0 [&>button]:max-lg:flex-1 [&>button]:max-sm:px-3">
              {payable.length > 0 && <PayButton plans={payable} size="md" variant="leaf" label={dueKobo > 0 ? `Pay ${naira(dueKobo)}` : "Pay"} autoOpen={autoPay} />}
              {add.packages.length > 0 && <AddPackageButton data={add} variant={payable.length > 0 ? "outline-light" : "leaf"} />}
            </div>
          </div>
        </div>

        {next && (
          <div className="relative flex items-center justify-between gap-4 border-t border-white/10 px-5 py-3.5 text-sm sm:px-8">
            <p className={cn("flex min-w-0 items-center gap-2", next.late ? "font-medium text-[#ffb4a8]" : "text-ink-300")}>
              <span className={cn("size-1.5 shrink-0 rounded-full", next.late ? "bg-[#f07a6d]" : "bg-leaf-300")} />
              <span className="truncate">{next.late ? `Overdue since ${formatDate(next.date, "short")}` : `Next payment · ${formatDate(next.date, "short")}`}</span>
            </p>
            <p className="tnum shrink-0 font-semibold">{naira(next.kobo)}</p>
          </div>
        )}
      </section>

      {unfinished.length > 0 && <Unfinished plans={unfinished.map((e) => payablePlan(e, installments)).reverse()} />}

      <div className={cn("grid items-start gap-5 sm:gap-6", aside && "lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]")}>
        <div className="min-w-0 space-y-5 sm:space-y-6">
          <Panel title={started.length ? "My packages" : "Choose your first package"} note={started.length > 1 ? String(started.length) : undefined}>
            {started.length ? (
              <ul className="divide-y divide-line">
                {[...active, ...started.filter((e) => e.status !== "active").reverse()].map((e) => (
                  <PackageRow key={e.id} e={e} twin={started.some((x) => x.id !== e.id && x.package_name === e.package_name)} />
                ))}
              </ul>
            ) : add.packages.length ? (
              <PackageStarter data={add} />
            ) : (
              <p className="px-5 py-10 text-center text-sm text-ink-500">Packages for the new cycle are on their way. We&apos;ll email you when they open.</p>
            )}
          </Panel>

          {recent.length > 0 && (
            <Panel title="Recent payments" href="/dashboard/payments">
              <ul className="divide-y divide-line">
                {recent.map((p) => (
                  <PaymentRow key={p.id} p={p} />
                ))}
              </ul>
            </Panel>
          )}
        </div>

        {aside && (
          <div className="min-w-0 space-y-5 sm:space-y-6">
            {profile.dva_account_number && (
              <Panel title="Pay by transfer">
                <div className="flex items-center justify-between gap-4 px-5 py-4">
                  <div className="min-w-0">
                    <p className="tnum font-mono text-xl font-semibold tracking-wider text-ink-900">{profile.dva_account_number}</p>
                    <p className="mt-0.5 text-[0.8125rem] text-ink-500">
                      {profile.dva_bank_name} · {profile.dva_account_name}
                    </p>
                  </div>
                  <CopyButton value={profile.dva_account_number} iconOnly label="Copy account number" className="size-10 shrink-0 rounded-full" />
                </div>
              </Panel>
            )}
            {referral && (
              <Panel title="Invite friends" href="/dashboard/referrals">
                <div className="px-5 py-4">
                  <p className="text-[0.8125rem] text-ink-500">Your code. Friends enter it when they join.</p>
                  <p className="mb-4 mt-1 font-mono text-xl font-semibold tracking-[0.08em] text-ink-900">{referral}</p>
                  <ReferralShare code={referral} siteUrl={env.siteUrl} compact />
                </div>
              </Panel>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Every plan has a code of its own. This is the first one they were given, so it never changes on them. */
export function firstReferralCode(enrollments: EnrollmentOverview[]) {
  return enrollments.filter((e) => e.status !== "pending_payment" && e.referral_code).pop()?.referral_code ?? null;
}

/** What is owed now, or the next date something is due, added up across every plan. */
function nextPayment(active: EnrollmentOverview[], installments: InstallmentOverview[]) {
  const unpaid = installments.filter((i) => !i.paid_at && active.some((e) => e.id === i.enrollment_id)).sort((a, b) => a.due_date.localeCompare(b.due_date));
  if (!unpaid.length) return null;
  const sum = (list: InstallmentOverview[]) => list.reduce((t, i) => t + Number(i.amount_kobo), 0);
  const late = unpaid.filter((i) => i.state === "late");
  if (late.length) return { late: true, date: late[0].due_date, kobo: sum(late) };
  const date = unpaid[0].due_date;
  return { late: false, date, kobo: sum(unpaid.filter((i) => i.due_date === date)) };
}

function Panel({ title, note, href, children }: { title: string; note?: string; href?: string; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-3xl border border-line bg-cream">
      <div className="flex h-14 items-center justify-between gap-4 border-b border-line px-5">
        <h2 className="text-[0.9375rem] font-semibold text-ink-900">{title}</h2>
        {href ? (
          <Link href={href} className="-mr-1.5 inline-flex items-center gap-0.5 rounded-lg px-1.5 py-1 text-[0.8125rem] font-semibold text-forest-700 hover:text-forest-900">
            See all <ChevronRight className="size-3.5" />
          </Link>
        ) : (
          note && <span className="tnum text-[0.8125rem] text-ink-500">{note}</span>
        )}
      </div>
      {children}
    </section>
  );
}

/** One plan as a line in the list: months paid in the ring, money on the right. */
function PackageRow({ e, twin }: { e: EnrollmentOverview; twin: boolean }) {
  const done = e.status === "completed";
  const late = e.late_count > 0;
  return (
    <li>
      <Link href={`/dashboard/packages/${e.id}`} className="flex items-center gap-3.5 px-5 py-4 outline-none transition hover:bg-sand/50 focus-visible:bg-sand/70">
        <ProgressRing
          value={done ? 100 : percent(e.paid_count, e.duration_months)}
          size={44}
          stroke={4}
          className="shrink-0"
          barClassName={late ? "stroke-danger-500" : "stroke-forest-600"}
        >
          {done ? <Check className="size-4 text-forest-700" strokeWidth={3} /> : <span className="tnum text-[0.8125rem] font-bold text-ink-900">{e.paid_count}</span>}
        </ProgressRing>
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9375rem] font-semibold leading-snug text-ink-900">{e.package_name}</span>
          <span className="mt-0.5 block truncate text-[0.8125rem] text-ink-500">
            {done ? "All months paid" : `${e.paid_count} of ${e.duration_months} months`}
            {twin && e.customer_code ? ` · ${e.customer_code.split("-").pop()}` : ""}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="tnum block text-[0.9375rem] font-semibold text-ink-900">
            <Private>{naira(e.paid_kobo)}</Private>
          </span>
          <span className={cn("mt-0.5 block text-[0.8125rem]", late ? "font-medium text-danger-600" : "text-ink-500")}>
            {done
              ? e.fulfilment_status === "not_started"
                ? "Completed"
                : FULFILMENT_LABEL[e.fulfilment_status]
              : late
                ? `${plural(e.late_count, "month")} late`
                : e.next_due_date
                  ? `Due ${formatDate(e.next_due_date, "short")}`
                  : ""}
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-ink-300 max-[359px]:hidden" />
      </Link>
    </li>
  );
}

/** A confirmed payment; tapping it opens the PDF receipt. */
function PaymentRow({ p }: { p: PaymentOverview }) {
  const covers = p.months_label ? monthsCovered(p.months_label.split(", ")) : p.enrollment_id ? "Held as credit" : "One-time fee";
  return (
    <li>
      <a
        href={`/api/receipts/${p.id}`}
        target="_blank"
        rel="noreferrer"
        aria-label={`Receipt for ${naira(p.amount_kobo)}, ${p.package_name}`}
        className="flex items-center gap-3.5 px-5 py-3.5 outline-none transition hover:bg-sand/50 focus-visible:bg-sand/70"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-forest-50 text-forest-700">
          <Receipt className="size-[1.125rem]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9375rem] font-semibold leading-snug text-ink-900">{p.package_name}</span>
          <span className="mt-0.5 block text-pretty text-[0.8125rem] leading-snug text-ink-500">
            {covers}
            {p.registration_kobo > 0 && p.months_label ? <span className="whitespace-nowrap"> + registration</span> : null}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="tnum block text-[0.9375rem] font-semibold text-ink-900">
            <Private>{naira(p.amount_kobo)}</Private>
          </span>
          <span className="mt-0.5 block text-[0.8125rem] text-ink-500">{formatDate(p.paid_at, "short")}</span>
        </span>
        <Download className="size-4 shrink-0 text-ink-300 max-[359px]:hidden" />
      </a>
    </li>
  );
}
