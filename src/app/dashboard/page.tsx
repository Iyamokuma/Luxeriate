import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight, ShoppingBasket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { DashboardOverview, Greeting } from "@/components/dashboard/overview";
import type { PackageChoice } from "@/components/dashboard/change-package";
import { getSession, isStaff, type Session } from "@/lib/auth";
import { registrationOnlyReady } from "@/lib/db-features";
import { getEnrollmentDetail, getMyEnrollments, pickEnrollment } from "@/lib/data/customer";
import { firstName } from "@/lib/format";
import { firstParam } from "@/lib/utils";
import type { EnrollmentOverview } from "@/types/db";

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
  const session = await getSession("customer");
  if (!session) redirect("/login?next=/dashboard");
  if (isStaff(session.profile)) redirect("/admin");

  const enrollments = await getMyEnrollments(session);
  const e = pickEnrollment(enrollments, firstParam(sp.e));
  const name = firstName(session.profile.full_name);

  if (!e) {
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
                <Link href="/#packages">
                  Browse packages <ArrowRight />
                </Link>
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  // A plan with no months paid can still move to another package in its cycle
  // (once the database supports it: see lib/db-features).
  const regOnlyReady = await registrationOnlyReady();
  const canChange =
    regOnlyReady && (e.status === "pending_payment" || e.status === "active") && e.paid_count === 0 && Number(e.credit_kobo) === 0;
  const [{ installments, events, payments, items }, packageChoices] = await Promise.all([
    getEnrollmentDetail(session, e.id, e.package_id),
    canChange ? getPackageChoices(session, e, enrollments) : Promise.resolve([] as PackageChoice[]),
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
      packageChoices={packageChoices}
      registrationOnly={regOnlyReady}
    />
  );
}

async function getPackageChoices(session: Session, e: EnrollmentOverview, enrollments: EnrollmentOverview[]): Promise<PackageChoice[]> {
  const taken = new Set(enrollments.map((x) => x.package_id));
  const { data } = await session.supabase
    .from("packages")
    .select("id, name, tagline, monthly_amount_kobo, duration_months, savings_return_kobo, package_items(count)")
    .eq("cycle_year", e.cycle_year)
    .eq("is_open", true)
    .order("sort_order");
  type Row = Omit<PackageChoice, "items"> & { package_items: { count: number }[] | null };
  return ((data ?? []) as Row[])
    .filter((p) => !taken.has(p.id))
    .map(({ package_items, ...p }) => ({
      ...p,
      monthly_amount_kobo: Number(p.monthly_amount_kobo),
      savings_return_kobo: Number(p.savings_return_kobo),
      items: package_items?.[0]?.count ?? 0,
    }));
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
