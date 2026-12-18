import "server-only";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getSession, isStaff } from "@/lib/auth";
import { getCatalog, getCollectionPoints, getPackageBySlug, getPublicSettings } from "@/lib/data/catalog";
import { maxPlanQuantity, membershipReady } from "@/lib/db-features";
import { lagosToday } from "@/lib/format";
import { planLabel } from "@/lib/plan";
import type { EnrollmentOverview } from "@/types/db";
import { accountFromSession } from "./account";
import { JoinWizard } from "./wizard";

/**
 * Join us: registration, with a package as an optional add-on. `slug`
 * pre-selects a package (arriving from its page); it can still be changed.
 */
export async function JoinFlow({ slug, start }: { slug?: string; start?: "register" }) {
  const [{ year, packages }, points, session, ready, settings, linked, maxQuantity] = await Promise.all([
    getCatalog(),
    getCollectionPoints(),
    getSession("customer"),
    membershipReady(),
    getPublicSettings(),
    slug ? getPackageBySlug(slug) : Promise.resolve(null),
    maxPlanQuantity(),
  ]);
  if (slug && !linked) notFound();

  if (session && isStaff(session.profile)) {
    return (
      <Notice title="You're signed in as staff" body="Staff accounts can't join. Sign out and register with a customer account.">
        <Button asChild pill>
          <Link href="/admin">Go to the back office</Link>
        </Button>
      </Notice>
    );
  }
  if (linked && !linked.is_open) {
    return (
      <Notice title="Registration has closed" body={`Sign-ups for ${linked.name} are closed for the ${linked.cycle_year} cycle.`}>
        <Button asChild pill>
          <Link href="/join">See open packages</Link>
        </Button>
      </Notice>
    );
  }

  // A registered customer pays no fee again and must pick a package. It can be
  // one they already have: that adds another plan. (Before the database allows
  // it, packages they're on are left out.)
  const registered = ready && Boolean(session?.profile.registration_paid_at);
  // "Register only" is for someone who hasn't registered yet
  if (start === "register" && registered) redirect("/dashboard");
  const account = accountFromSession(session);
  const owned: Record<string, string[]> = {};
  let open = packages.filter((p) => p.is_open);
  if (session) {
    const { data } = await session.supabase
      .from("enrollments")
      .select("*")
      .eq("user_id", session.userId)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false });
    const mine = (data ?? []) as Pick<EnrollmentOverview, "package_id" | "status" | "collection_point_id" | "delivery_state" | "quantity">[];
    // a new plan goes to the same place as the last one, unless they change it
    if (account && !account.preferred_collection_point_id && mine[0]) {
      account.preferred_collection_point_id = mine[0].collection_point_id;
      account.preferred_delivery_state = mine[0].delivery_state ?? null;
    }
    for (const e of mine) {
      const name = packages.find((p) => p.id === e.package_id)?.name;
      if (name && e.status !== "pending_payment") (owned[e.package_id] ??= []).push(planLabel(name, e.quantity));
    }
    const severalAllowed = maxQuantity > 1;
    if (!severalAllowed) open = open.filter((p) => !owned[p.id]);
    if (linked && owned[linked.id] && !severalAllowed) {
      return (
        <Notice title={`You're already on ${linked.name}`} body="Make your payments from your dashboard, or choose a different package to add.">
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild pill>
              <Link href="/dashboard">Go to my dashboard</Link>
            </Button>
            <Button asChild pill variant="secondary">
              <Link href="/join">Add another package</Link>
            </Button>
          </div>
        </Notice>
      );
    }
  }

  const fee = registered ? 0 : Number((ready ? settings.registration_fee_kobo : undefined) ?? packages[0]?.registration_fee_kobo ?? 300_000);

  if (open.length === 0 && !(ready && !registered)) {
    return (
      <Notice title="Sign-ups open soon" body="Packages for the new cycle aren't open yet. Check back shortly.">
        <Button asChild pill>
          <Link href="/">Back to the website</Link>
        </Button>
      </Notice>
    );
  }

  return (
    <JoinWizard
      packages={open}
      initialPackageId={linked?.id ?? null}
      start={start}
      allowRegisterOnly={ready && !registered && fee > 0}
      points={points}
      account={account}
      registrationFeeKobo={fee}
      cycleYear={year ?? new Date().getFullYear() + 1}
      today={lagosToday()}
      maxQuantity={maxQuantity}
      owned={owned}
    />
  );
}

function Notice({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-28 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-sand text-ink-500">
        <Lock className="size-6" />
      </span>
      <h1 className="mt-6 font-display text-3xl font-semibold text-ink-900">{title}</h1>
      <p className="mt-3 text-ink-500">{body}</p>
      <div className="mt-8">{children}</div>
    </div>
  );
}

export function JoinSkeleton() {
  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_22rem]">
      <div className="space-y-4">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-[34rem] rounded-3xl" />
      </div>
      <Skeleton className="hidden h-96 rounded-3xl lg:block" />
    </div>
  );
}
