import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight, BadgeCheck, Lock, Mail, ShieldCheck } from "lucide-react";
import { Logo, ArcsMotif } from "@/components/ui/logo";
import { Skeleton } from "@/components/ui/skeleton";
import { LogoutButton } from "@/components/dashboard/logout-button";
import { PayRegistrationButton } from "@/components/dashboard/member-actions";
import { PayButton } from "@/components/dashboard/pay-button";
import { RemoveButton } from "@/components/dashboard/unfinished";
import { getSession, isRegistered, isStaff } from "@/lib/auth";
import { getPublicSettings } from "@/lib/data/catalog";
import { getMyEnrollments } from "@/lib/data/customer";
import { payablePlan, planCost } from "@/lib/customer-insights";
import { firstName, naira } from "@/lib/format";
import { firstParam } from "@/lib/utils";
import type { InstallmentOverview } from "@/types/db";
import { WhatsAppButton } from "@/components/marketing/whatsapp";
import { PaymentNotice } from "./payment-notice";

export const metadata: Metadata = { title: "Finish opening your account" };

/**
 * The only page a customer sees until their registration fee is confirmed:
 * no dashboard before that. They pay the fee on its own, or with the first
 * month of the packages they chose when they joined.
 */
export default function RegistrationPage(props: PageProps<"/registration">) {
  return (
    <div data-theme="app" className="min-h-dvh">
      <header className="border-b border-line/80 bg-cream/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" aria-label="Home">
            <Logo />
          </Link>
          <LogoutButton />
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 py-8 sm:py-14">
        <Suspense fallback={<Skeleton className="h-[34rem] rounded-3xl" />}>
          <Finish searchParams={props.searchParams} />
        </Suspense>
      </main>
      <WhatsAppButton />
    </div>
  );
}

async function Finish({ searchParams }: { searchParams: PageProps<"/registration">["searchParams"] }) {
  const sp = await searchParams;
  const session = await getSession("customer");
  if (!session) redirect("/login?next=/dashboard");
  if (isStaff(session.profile)) redirect("/admin");
  if (isRegistered(session.profile)) {
    // confirmed: the account is open
    const paid = firstParam(sp.paid);
    redirect(paid ? `/dashboard?${new URLSearchParams({ paid, welcome: "1" })}` : "/dashboard");
  }

  const [settings, enrollments] = await Promise.all([getPublicSettings(), getMyEnrollments(session)]);
  const fee = Number(settings.registration_fee_kobo ?? 300_000);
  // the packages chosen when they joined, waiting on their first payment
  const waiting = enrollments.filter((e) => e.status === "pending_payment").reverse();
  const { data } = waiting.length
    ? await session.supabase.from("installment_overview").select("*").in("enrollment_id", waiting.map((e) => e.id)).is("paid_at", null).order("month_index")
    : { data: null };
  const plans = waiting.map((e) => payablePlan(e, (data ?? []) as InstallmentOverview[]));
  const planReg = waiting.length ? Number(waiting[0].registration_fee_kobo) || fee : 0;
  const credit = plans.reduce((t, p) => t + p.creditKobo, 0);
  const planTotal = planReg + plans.reduce((t, p) => t + planCost(p, 1), 0);
  const name = firstName(session.profile.full_name);

  return (
    <>
      <PaymentNotice />
      <div className="overflow-hidden rounded-3xl bg-cream shadow-lift ring-1 ring-line">
        <div className="relative overflow-hidden bg-night px-6 pb-7 pt-6 text-cream sm:px-8 sm:pb-8 sm:pt-7">
          <ArcsMotif className="absolute -right-10 -top-14 h-52 text-leaf-300/15" />
          <p className="relative inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-leaf-200 ring-1 ring-inset ring-white/10">
            <Lock className="size-3" strokeWidth={2.5} /> Dashboard opens after registration
          </p>
          <h1 className="relative mt-4 text-[1.875rem] font-bold leading-[1.1] tracking-[-0.03em] sm:text-[2.25rem]">
            One step left{name ? `, ${name}` : ""}.
          </h1>
          <p className="relative mt-2.5 max-w-md text-[0.9375rem] leading-relaxed text-ink-300">
            Your dashboard opens as soon as your {naira(fee)} registration fee is confirmed. You pay it once, and never again.
          </p>
        </div>

        <div className="px-6 py-6 sm:px-8 sm:py-7">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-500">{plans.length ? "Your order" : "To pay"}</p>
          <dl className="mt-3 divide-y divide-line">
            <Row label="Registration fee" sub="One time · opens your account" value={naira(plans.length ? planReg : fee)} />
            {plans.map((p) => (
              <Row
                key={p.id}
                label={`${p.name} · first month`}
                sub={p.unpaid[0] ? `${p.unpaid[0]} contribution` : "Your first contribution"}
                value={naira(p.monthlyKobo)}
                action={plans.length > 1 ? <RemoveButton plan={p} /> : undefined}
              />
            ))}
            {credit > 0 && <Row label="Credit on your account" value={`−${naira(credit)}`} />}
          </dl>
          <div className="mt-1 flex items-baseline justify-between border-t-2 border-ink-900 pt-3.5">
            <span className="text-[0.9375rem] font-bold text-ink-900">Pay today</span>
            <span className="tnum text-[1.75rem] font-bold tracking-[-0.03em] text-ink-950">{naira(plans.length ? planTotal : fee)}</span>
          </div>

          <div className="mt-6">
            {plans.length ? (
              <PayButton plans={plans} registrationKobo={planReg} label={`Pay ${naira(planTotal)} and open my account`} block />
            ) : (
              <PayRegistrationButton feeKobo={fee} variant="primary" block label={`Pay ${naira(fee)} and open my account`} />
            )}
          </div>

          <p className="mt-4 text-center text-sm text-ink-500">
            {plans.length ? (
              <>
                Rather start with registration only?{" "}
                <PayRegistrationButton feeKobo={fee} variant="link" size="sm" label={`Pay ${naira(fee)} now`} className="h-auto font-semibold" />
              </>
            ) : (
              <>
                Want a package too?{" "}
                <Link href="/join" className="font-semibold text-forest-700 underline-offset-4 hover:underline">
                  Join a package with registration included
                </Link>
              </>
            )}
          </p>
        </div>

        <ol className="grid gap-3 border-t border-line bg-sand/60 px-6 py-5 text-sm text-ink-700 sm:grid-cols-3 sm:px-8">
          <Step icon={<ShieldCheck />}>Pay securely with Paystack: card, transfer or USSD.</Step>
          <Step icon={<Mail />}>Your customer ID and receipt arrive by email.</Step>
          <Step icon={<BadgeCheck />}>Your dashboard opens straight away.</Step>
        </ol>
      </div>

      <p className="mt-6 text-center text-sm text-ink-500">
        Paid already?{" "}
        <Link href="/dashboard" className="inline-flex items-center gap-1 font-semibold text-forest-700 underline-offset-4 hover:underline">
          Check again <ArrowRight className="size-3.5" />
        </Link>
      </p>
    </>
  );
}

function Row({ label, sub, value, action }: { label: string; sub?: string; value: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <dt className="text-[0.9375rem] font-semibold text-ink-900">{label}</dt>
        {sub && <dd className="mt-0.5 text-[0.8125rem] text-ink-500">{sub}</dd>}
      </div>
      <dd className="tnum flex shrink-0 items-center gap-1 text-[0.9375rem] font-semibold text-ink-900">
        {value}
        {action && <span className="-mr-1.5">{action}</span>}
      </dd>
    </div>
  );
}

function Step({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5 sm:flex-col sm:gap-2">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-cream text-forest-700 ring-1 ring-line [&>svg]:size-3.5">{icon}</span>
      <span className="leading-snug">{children}</span>
    </li>
  );
}
