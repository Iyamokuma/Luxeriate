import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getSession, isStaff } from "@/lib/auth";
import { getCatalog, getCollectionPoints, getPublicSettings } from "@/lib/data/catalog";
import { membershipReady } from "@/lib/db-features";
import { accountFromSession } from "../account";
import { JoinWizard } from "../[slug]/wizard";

export const metadata: Metadata = { title: "Register", robots: { index: false } };

/** "Join us → Registration only": the account first, the package later. */
export default function RegisterPage() {
  return (
    <Suspense fallback={<RegisterSkeleton />}>
      <Register />
    </Suspense>
  );
}

async function Register() {
  const [ready, session, { year, packages }, points, settings] = await Promise.all([
    membershipReady(),
    getSession("customer"),
    getCatalog(),
    getCollectionPoints(),
    getPublicSettings(),
  ]);

  if (!ready) {
    return (
      <Notice title="Registration on its own opens soon" body="For now, choose a package to join: you'll pay the registration fee together with its first month.">
        <Button asChild pill>
          <Link href="/join">See the packages</Link>
        </Button>
      </Notice>
    );
  }
  if (session && isStaff(session.profile)) {
    return (
      <Notice title="You're signed in as staff" body="Staff accounts can't register as customers. Sign out and use a separate customer account.">
        <Button asChild pill>
          <Link href="/admin">Go to the back office</Link>
        </Button>
      </Notice>
    );
  }
  if (session?.profile.registration_paid_at) redirect("/dashboard");

  return (
    <JoinWizard
      pkg={null}
      points={points}
      account={accountFromSession(session)}
      registrationFeeKobo={Number(settings.registration_fee_kobo ?? packages[0]?.registration_fee_kobo ?? 300_000)}
      cycleYear={year ?? new Date().getFullYear() + 1}
      packages={packages
        .filter((p) => p.is_open)
        .map((p) => ({ id: p.id, name: p.name, monthly_amount_kobo: Number(p.monthly_amount_kobo), savings_return_kobo: Number(p.savings_return_kobo) }))}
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

function RegisterSkeleton() {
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
