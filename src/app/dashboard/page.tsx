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
import { MemberHome } from "@/components/dashboard/member-home";
import { getSession, isStaff, type Session } from "@/lib/auth";
import { membershipReady } from "@/lib/db-features";
import { getCatalog, getPublicSettings } from "@/lib/data/catalog";
import { getEnrollmentDetail, getMyEnrollments, pickEnrollment } from "@/lib/data/customer";
import { firstName } from "@/lib/format";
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
  const session = await getSession("customer");
  if (!session) redirect("/login?next=/dashboard");
  if (isStaff(session.profile)) redirect("/admin");

  const enrollments = await getMyEnrollments(session);
  const e = pickEnrollment(enrollments, firstParam(sp.e));
  const name = firstName(session.profile.full_name);

  if (!e) return <NoPackageYet session={session} name={name} />;

  const { installments, events, payments, items } = await getEnrollmentDetail(session, e.id, e.package_id);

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
    />
  );
}

/** Registered with no package yet, or an account that hasn't paid the registration fee. */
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
