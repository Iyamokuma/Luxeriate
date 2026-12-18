import type { Metadata } from "next";
import { isNigerianState } from "@/lib/place";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { AccountHome, firstReferralCode } from "@/components/dashboard/home";
import { MemberWelcome } from "@/components/dashboard/member-actions";
import { PaymentFeedback } from "@/components/dashboard/welcome";
import { requireMember } from "@/lib/auth";
import { cardName, listNames } from "@/lib/basket";
import { maxPlanQuantity } from "@/lib/db-features";
import { getCatalog, getCollectionPoints } from "@/lib/data/catalog";
import { getAccountActivity, getMyEnrollments, getPlansPaid, pickEnrollment } from "@/lib/data/customer";
import { env } from "@/lib/env";
import { firstName, lagosToday, placeText } from "@/lib/format";
import { monthAt } from "@/lib/schedule";
import type { AddPackageData } from "@/components/dashboard/add-package";
import type { EnrollmentOverview } from "@/types/db";
import { firstParam } from "@/lib/utils";

export const metadata: Metadata = { title: "My account" };

export default function DashboardPage(props: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <Home searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Home({ searchParams }: { searchParams: PageProps<"/dashboard">["searchParams"] }) {
  const sp = await searchParams;
  // no dashboard until the registration fee is confirmed; payment notices go along
  const forward = new URLSearchParams();
  for (const k of ["payment", "paid"]) {
    const v = firstParam(sp[k]);
    if (v) forward.set(k, v);
  }
  const session = await requireMember("/dashboard", forward);

  // an older link to one plan: it has its own page now
  const planId = firstParam(sp.e);
  if (planId && /^[0-9a-f-]{36}$/i.test(planId)) redirect(`/dashboard/packages/${planId}`);

  const paidRef = firstParam(sp.paid);
  const [enrollments, { installments, recent }, paidIds, { year, packages }, points, maxQuantity] = await Promise.all([
    getMyEnrollments(session),
    getAccountActivity(session),
    // back from paying: which packages that payment was for
    paidRef ? getPlansPaid(session, paidRef) : Promise.resolve([]),
    getCatalog(),
    getCollectionPoints(),
    maxPlanQuantity(),
  ]);
  const p = session.profile;
  const name = firstName(p.full_name);
  const paid = paidIds.flatMap((id) => enrollments.find((e) => e.id === id) ?? []);

  const owned: Record<string, string[]> = {};
  for (const e of enrollments) if (e.status !== "pending_payment") (owned[e.package_id] ??= []).push(e.package_name);
  const last = enrollments[0];
  const add: AddPackageData = {
    packages: packages.filter((x) => x.is_open),
    points,
    place: {
      pointId: last?.collection_point_id ?? p.preferred_collection_point_id ?? "",
      deliveryState: last?.delivery_state ?? p.preferred_delivery_state ?? (isNigerianState(p.state) ? p.state : ""),
    },
    maxQuantity,
    owned,
    today: lagosToday(),
  };

  return (
    <>
      {/* the fee on its own opens the account; a plan's payment names the packages */}
      {paid.length || (enrollments.length && !paidRef) ? (
        <PaymentFeedback account={feedback(name, paid.length ? paid : [pickEnrollment(enrollments)!], enrollments, firstParam(sp.completed) === "1")} />
      ) : (
        <MemberWelcome name={name} fullName={p.full_name} code={p.customer_code ?? null} year={year ?? new Date().getFullYear() + 1} registered />
      )}
      <AccountHome profile={p} enrollments={enrollments} installments={installments} recent={recent} add={add} autoPay={firstParam(sp.pay) === "1"} />
    </>
  );
}

/** The message after a payment, for one package or several paid together. */
function feedback(name: string, paid: EnrollmentOverview[], all: EnrollmentOverview[], completed: boolean): React.ComponentProps<typeof PaymentFeedback>["account"] {
  const finished = paid.filter((e) => e.status === "completed");
  const about = completed && finished.length ? finished : paid;
  const names = about.map((e) => e.package_name);
  const e = about[0];
  const due = about.map((x) => x.next_due_date).filter((d): d is string => Boolean(d)).sort()[0] ?? null;
  return {
    name,
    fullName: e.full_name,
    packageName: listNames(names),
    cardName: cardName(names),
    several: names.length > 1,
    year: e.cycle_year,
    customerCode: e.customer_code,
    // their first code, the one the home page shows, rather than a new one with every package
    referralCode: firstReferralCode(all) ?? e.referral_code,
    monthlyKobo: about.filter((x) => x.next_due_date === due).reduce((t, x) => t + Number(x.monthly_amount_kobo), 0),
    nextDue: due,
    place: placeText({ name: e.collection_point_name, kind: e.collection_point_kind, deliveryState: e.delivery_state }),
    lastMonth: about.map((x) => monthAt(x.package_start_month, x.duration_months - 1)).sort().pop()!,
    siteUrl: env.siteUrl,
    addition: all.some((x) => x.status !== "pending_payment" && !paid.some((y) => y.id === x.id)),
  };
}

function HomeSkeleton() {
  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="h-[21rem] animate-pulse rounded-3xl bg-night sm:h-[20rem]" />
      <Skeleton className="h-64 rounded-3xl" />
      <Skeleton className="h-48 rounded-3xl" />
    </div>
  );
}
