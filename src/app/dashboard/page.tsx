import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, ShoppingBasket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { DashboardOverview, Greeting } from "@/components/dashboard/overview";
import { MemberHome } from "@/components/dashboard/member-home";
import { requireMember, type Session } from "@/lib/auth";
import { maxPlanQuantity, membershipReady, packageChangeReady } from "@/lib/db-features";
import { getCatalog, getPublicSettings } from "@/lib/data/catalog";
import { getEnrollmentDetail, getMyEnrollments, pickEnrollment } from "@/lib/data/customer";
import { firstName, lagosToday } from "@/lib/format";
import { planLabel } from "@/lib/plan";
import { monthAt } from "@/lib/schedule";
import type { ChangeOptions } from "@/components/dashboard/plan-hero";
import type { EnrollmentOverview } from "@/types/db";
import { firstParam } from "@/lib/utils";

export const metadata: Metadata = { title: "My dashboard" };

export default function DashboardPage(props: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Overview searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Overview({ searchParams }: { searchParams: PageProps<"/dashboard">["searchParams"] }) {
  const sp = await searchParams;
  // no dashboard until the registration fee is confirmed; payment notices go along
  const forward = new URLSearchParams();
  for (const k of ["payment", "paid"]) {
    const v = firstParam(sp[k]);
    if (v) forward.set(k, v);
  }
  const session = await requireMember("/dashboard", forward);

  const paidRef = firstParam(sp.paid);
  const [enrollments, justPaid] = await Promise.all([
    getMyEnrollments(session),
    // back from paying: show the plan that payment was for
    paidRef && !firstParam(sp.e)
      ? session.supabase.from("payment_overview").select("enrollment_id").eq("reference", paidRef).maybeSingle<{ enrollment_id: string | null }>()
      : Promise.resolve(null),
  ]);
  const e = pickEnrollment(enrollments, firstParam(sp.e) ?? justPaid?.data?.enrollment_id);
  const name = firstName(session.profile.full_name);

  if (!e) return <NoPackageYet session={session} name={name} />;

  const [{ installments, events, payments, items }, change] = await Promise.all([
    getEnrollmentDetail(session, e.id, e.package_id),
    changeOptions(e, enrollments),
  ]);

  return (
    <DashboardOverview
      name={name}
      enrollments={enrollments}
      e={e}
      installments={installments}
      events={events}
      payments={payments}
      items={items}
      profile={session.profile}
      payParam={firstParam(sp.pay) === "1"}
      change={change}
    />
  );
}

/**
 * Packages this plan can move to (terms 8.1–8.2): the other open packages in
 * the same cycle, until six months into it. Prices are for the plan's quantity:
 * 5 × Student moves to 5 × Gold.
 */
async function changeOptions(e: EnrollmentOverview, enrollments: EnrollmentOverview[]): Promise<ChangeOptions | null> {
  if (e.status !== "active" && e.status !== "pending_payment") return null;
  if (!(await packageChangeReady())) return null;
  const today = lagosToday();
  const closes = monthAt(e.package_start_month, 6);
  if (today >= closes) return null;
  const { packages } = await getCatalog();
  const quantity = e.quantity ?? 1;
  // before the database allows several plans of one package, those they have are left out
  const taken = new Set((await maxPlanQuantity()) > 1 ? [e.package_id] : enrollments.map((x) => x.package_id));
  const choices = packages
    .filter((p) => p.cycle_year === e.cycle_year && p.is_open && !taken.has(p.id))
    .map((p) => ({
      id: p.id,
      name: planLabel(p.name, quantity),
      tagline: p.tagline,
      monthly_amount_kobo: Number(p.monthly_amount_kobo) * quantity,
      duration_months: p.duration_months,
      savings_return_kobo: Number(p.savings_return_kobo) * quantity,
      start_month: p.start_month,
      due_day: p.due_day,
      items: p.package_items.length,
    }));
  if (!choices.length) return null;
  const lastDay = new Date(Date.parse(`${closes}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  return { choices, today, lastDay };
}

/** Registered, with no package yet. */
async function NoPackageYet({ session, name }: { session: Session; name: string }) {
  const [ready, { year, packages }, settings] = await Promise.all([membershipReady(), getCatalog(), getPublicSettings()]);

  if (!ready) {
    return (
      <div className="space-y-8">
        <Greeting name={name} />
        <Card>
          <EmptyState
            icon={<ShoppingBasket />}
            title="You haven't joined a package yet"
            description="Choose a foodstuff package to start your monthly contributions."
            action={
              <Button asChild pill>
                <Link href="/join">
                  Join us <ArrowRight />
                </Link>
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  const p = session.profile;
  const registered = Boolean(p.registration_paid_at);
  const { data: receipt } = registered
    ? await session.supabase
        .from("payment_overview")
        .select("id, receipt_number, amount_kobo")
        .eq("user_id", session.userId)
        .is("enrollment_id", null)
        .eq("status", "success")
        .order("paid_at", { ascending: false })
        .limit(1)
        .maybeSingle<{ id: string; receipt_number: string | null; amount_kobo: number }>()
    : { data: null };

  return (
    <MemberHome
      name={name}
      fullName={p.full_name}
      registered={registered}
      customerCode={p.customer_code ?? null}
      registeredAt={p.registration_paid_at ?? null}
      feeKobo={Number(settings.registration_fee_kobo ?? packages[0]?.registration_fee_kobo ?? 300_000)}
      year={year ?? new Date().getFullYear() + 1}
      packages={packages.filter((x) => x.is_open)}
      receipt={receipt}
    />
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6 sm:space-y-7">
      <div className="h-[38rem] animate-pulse rounded-[2rem] bg-night lg:h-[33rem]" />
      <div className="grid gap-5 lg:grid-cols-[1.7fr_1fr]">
        <Skeleton className="h-96 rounded-[1.25rem]" />
        <Skeleton className="h-96 rounded-[1.25rem]" />
      </div>
      <Skeleton className="h-48 rounded-[1.25rem]" />
    </div>
  );
}
