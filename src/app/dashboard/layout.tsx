import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/ui/logo";
import { DashboardNav, MobileTabBar } from "@/components/dashboard/nav";
import { LogoutButton } from "@/components/dashboard/logout-button";
import { UserMenu } from "@/components/dashboard/user-menu";
import { WHATSAPP_HELLO, WhatsAppButton } from "@/components/marketing/whatsapp";
import { getSession, isRegistered, isStaff } from "@/lib/auth";
import { getPublicSettings } from "@/lib/data/catalog";
import { whatsappLink } from "@/lib/format";

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <div data-theme="app" className="min-h-dvh pb-24 md:pb-0">
      <header className="sticky top-0 z-40 border-b border-line/80 bg-cream/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/dashboard" aria-label="Dashboard home">
            <Logo />
          </Link>
          <Suspense fallback={null}>
            <MemberOnly>
              <DashboardNav />
            </MemberOnly>
          </Suspense>
          <div className="flex items-center gap-2">
            <LogoutButton compact />
            <Suspense fallback={<div className="size-9 rounded-full bg-sand" />}>
              <AccountMenu />
            </Suspense>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">{children}</main>
      <Suspense fallback={null}>
        <MemberOnly>
          <MobileTabs />
        </MemberOnly>
      </Suspense>
      <Suspense fallback={null}>
        {/* on a phone, WhatsApp is the Help tab instead */}
        <WhatsAppButton className="max-md:hidden" />
      </Suspense>
    </div>
  );
}

/**
 * The dashboard menus, only once the registration fee is confirmed. This is for
 * looks: every dashboard page checks for itself (requireMember) and sends
 * anyone who hasn't paid it to /registration.
 */
async function MemberOnly({ children }: { children: React.ReactNode }) {
  const session = await getSession("customer");
  return session && !isStaff(session.profile) && isRegistered(session.profile) ? children : null;
}

async function MobileTabs() {
  const { whatsapp_number } = await getPublicSettings();
  return <MobileTabBar helpHref={whatsapp_number ? whatsappLink(whatsapp_number, WHATSAPP_HELLO) : null} />;
}

async function AccountMenu() {
  const session = await getSession("customer");
  if (!session) return null;
  return <UserMenu name={session.profile.full_name || session.email} email={session.email} />;
}
