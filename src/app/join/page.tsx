import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, BadgeCheck, Check, Gift, UserRoundPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getSession, isStaff } from "@/lib/auth";
import { getCatalog, getPublicSettings } from "@/lib/data/catalog";
import { membershipReady } from "@/lib/db-features";
import { THEME_STYLES } from "@/lib/constants";
import { contributionPeriod, naira, plural } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Join us",
  description: "Open your Luxuriate account with a one-time registration fee, on its own or together with your first month.",
};

/**
 * "Join us": your account starts with the registration fee. Pay it on its own
 * and choose a package later, or pay it with a package's first month today.
 */
export default function JoinUsPage() {
  return (
    <Suspense fallback={<JoinUsSkeleton />}>
      <JoinUs />
    </Suspense>
  );
}

async function JoinUs() {
  const [{ packages }, settings, session, ready] = await Promise.all([getCatalog(), getPublicSettings(), getSession("customer"), membershipReady()]);
  const open = packages.filter((p) => p.is_open);
  const staff = session && isStaff(session.profile);
  const registered = ready && Boolean(session?.profile.registration_paid_at);
  const fee = registered ? 0 : Number((ready ? settings.registration_fee_kobo : null) ?? packages[0]?.registration_fee_kobo ?? 300_000);
  const showRegistrationOnly = ready && !registered && !staff && fee > 0;

  return (
    <div className="mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6 sm:pt-14">
      <div className="max-w-2xl">
        <p className="font-mono text-[0.6875rem] font-medium uppercase tracking-[0.16em] text-forest-700">Join us</p>
        <h1 className="mt-3 text-balance text-[2rem] font-semibold leading-tight tracking-[-0.035em] text-ink-900 sm:text-[2.5rem]">
          {registered ? "Choose your package." : "Open your Luxuriate account."}
        </h1>
        <p className="mt-3 text-pretty text-[1.0625rem] leading-relaxed text-ink-500">
          {registered
            ? "You're already registered, so there's no registration fee. Pick a package and start with its first month."
            : showRegistrationOnly
              ? `Your account starts with a one-time ${naira(fee)} registration fee. Pay it on its own and choose your package later, or pay it together with your first month and start today.`
              : `Your account starts with a one-time ${naira(fee)} registration fee, paid together with your package's first month.`}
        </p>
      </div>

      {staff && (
        <p className="mt-8 rounded-2xl bg-tide-50 px-5 py-4 text-sm text-tide-700">
          You&apos;re signed in with a staff account, which can&apos;t join packages. Sign out, or use a separate customer account.
        </p>
      )}
      {registered && session?.profile.customer_code && (
        <p className="mt-8 inline-flex items-center gap-2 rounded-full bg-forest-50 px-4 py-2 text-sm font-medium text-forest-800 ring-1 ring-inset ring-forest-100">
          <BadgeCheck className="size-4 text-forest-600" /> Registered · {session.profile.customer_code}
        </p>
      )}

      {showRegistrationOnly && (
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          <Choice
            href="#packages"
            title="Registration + package"
            price={`${naira(fee)} + first month`}
            points={["Pick your package below", "Registration and your first month in one payment", "Your plan starts today"]}
            cta="Choose a package below"
            primary
          />
          <Choice
            href="/join/register"
            title="Registration only"
            price={naira(fee)}
            points={["Your account and customer ID straight away", "Choose your package from your dashboard later", "No second registration fee"]}
            cta={`Register for ${naira(fee)}`}
            icon
          />
        </div>
      )}

      <section id="packages" className="scroll-mt-20 pt-14">
        <h2 className="text-xl font-semibold tracking-[-0.02em] text-ink-900">{showRegistrationOnly ? "Registration + package" : "Our packages"}</h2>
        <p className="mt-1 text-sm text-ink-500">
          {fee > 0 ? `Today: ${naira(fee)} registration plus the package's first month.` : "Today: the package's first month."}
        </p>
        {open.length === 0 ? (
          <p className="mt-6 rounded-2xl border border-dashed border-line-strong bg-cream px-6 py-10 text-center text-ink-500">
            Sign-ups for the new cycle open soon.
          </p>
        ) : (
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {open.map((p) => {
              const theme = THEME_STYLES[p.theme] ?? THEME_STYLES.oat;
              return (
                <li key={p.id} className="flex flex-col overflow-hidden rounded-2xl border border-line bg-cream shadow-soft">
                  <div className={cn("px-5 py-4", theme.card)}>
                    <div className="flex items-start justify-between gap-2">
                      <p className={cn("text-lg font-semibold", theme.dark ? "text-cream" : "text-ink-900")}>{p.name}</p>
                      {p.badge && (
                        <span className={cn("rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold", theme.dark ? "bg-honey-300 text-ink-900" : "bg-ink-900 text-cream")}>
                          {p.badge}
                        </span>
                      )}
                    </div>
                    <p className={cn("tnum text-sm", theme.dark ? "text-forest-100/80" : "text-ink-500")}>
                      {naira(p.monthly_amount_kobo)} a month · {contributionPeriod(p.start_month, p.duration_months)}
                    </p>
                  </div>
                  <div className="flex flex-1 flex-col px-5 py-4 text-sm text-ink-600">
                    <p>{plural(p.package_items.length, "item")}</p>
                    {p.savings_return_kobo > 0 && (
                      <p className="mt-1.5 flex items-center gap-1.5 font-medium text-clay-600">
                        <Gift className="size-3.5" /> {naira(p.savings_return_kobo)} savings return
                      </p>
                    )}
                    <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                      <span className="tnum text-xs text-ink-500">
                        Today <span className="block text-base font-semibold text-ink-900">{naira(fee + Number(p.monthly_amount_kobo))}</span>
                      </span>
                      {staff ? (
                        <Button asChild size="sm" variant="secondary">
                          <Link href={`/packages/${p.slug}`}>Details</Link>
                        </Button>
                      ) : (
                        <Button asChild size="sm">
                          <Link href={`/join/${p.slug}`}>
                            Join {p.name} <ArrowRight />
                          </Link>
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {!session && (
        <p className="mt-12 text-center text-sm text-ink-500">
          Already have an account?{" "}
          <Link href="/login?next=/join" className="font-semibold text-forest-700 hover:underline">
            Log in
          </Link>
        </p>
      )}
    </div>
  );
}

function Choice({
  href,
  title,
  price,
  points,
  cta,
  primary,
  icon,
}: {
  href: string;
  title: string;
  price: string;
  points: string[];
  cta: string;
  primary?: boolean;
  icon?: boolean;
}) {
  return (
    <div className={cn("flex flex-col rounded-3xl border p-6 sm:p-7", primary ? "border-forest-700 bg-forest-800 text-cream" : "border-line bg-cream")}>
      <div className="flex items-center gap-2">
        {icon && <UserRoundPlus className="size-4 text-forest-600" />}
        <p className={cn("text-sm font-semibold", primary ? "text-leaf-200" : "text-forest-700")}>{title}</p>
      </div>
      <p className={cn("tnum mt-2 text-[1.75rem] font-semibold tracking-[-0.03em]", primary ? "text-cream" : "text-ink-900")}>{price}</p>
      <ul className="mt-4 space-y-2 text-sm">
        {points.map((t) => (
          <li key={t} className={cn("flex items-start gap-2", primary ? "text-forest-100" : "text-ink-600")}>
            <Check className={cn("mt-0.5 size-4 shrink-0", primary ? "text-leaf-300" : "text-forest-600")} strokeWidth={2.5} /> {t}
          </li>
        ))}
      </ul>
      <Button asChild variant={primary ? "leaf" : "primary"} size="lg" className="mt-6 self-start">
        <Link href={href}>
          {cta} <ArrowRight />
        </Link>
      </Button>
    </div>
  );
}

function JoinUsSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 pb-20 pt-14 sm:px-6">
      <Skeleton className="h-12 w-2/3" />
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-72 rounded-3xl" />
        <Skeleton className="h-72 rounded-3xl" />
      </div>
    </div>
  );
}
