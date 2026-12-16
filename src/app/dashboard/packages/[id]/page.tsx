import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PlanDetails } from "@/components/dashboard/overview";
import type { ChangeOptions } from "@/components/dashboard/plan-hero";
import { requireMember } from "@/lib/auth";
import { getCatalog } from "@/lib/data/catalog";
import { getEnrollmentDetail, getMyEnrollments } from "@/lib/data/customer";
import { maxPlanQuantity, packageChangeReady } from "@/lib/db-features";
import { lagosToday } from "@/lib/format";
import { planLabel } from "@/lib/plan";
import { monthAt } from "@/lib/schedule";
import type { EnrollmentOverview } from "@/types/db";

export const metadata: Metadata = { title: "My package" };

/** One of the customer's packages: its schedule, what's inside, receipts, and changing it. */
export default function PlanPage({ params }: PageProps<"/dashboard/packages/[id]">) {
  return (
    <Suspense fallback={<PlanSkeleton />}>
      <Plan params={params} />
    </Suspense>
  );
}

async function Plan({ params }: { params: PageProps<"/dashboard/packages/[id]">["params"] }) {
  const { id } = await params;
  const session = await requireMember(`/dashboard/packages/${id}`);
  const enrollments = await getMyEnrollments(session);
  const e = enrollments.find((x) => x.id === id);
  // not theirs, or no longer there
  if (!e) redirect("/dashboard");

  const [{ installments, events, payments, items }, change] = await Promise.all([
    getEnrollmentDetail(session, e.id, e.package_id),
    changeOptions(e, enrollments),
  ]);
  return <PlanDetails enrollments={enrollments} e={e} installments={installments} events={events} payments={payments} items={items} change={change} />;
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

function PlanSkeleton() {
  return (
    <div className="space-y-6">
      <div className="mt-[3.25rem] h-72 animate-pulse rounded-3xl bg-night" />
      <Skeleton className="h-24 rounded-2xl" />
      <Skeleton className="h-72 rounded-[1.25rem]" />
    </div>
  );
}
