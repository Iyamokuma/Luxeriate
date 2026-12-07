import { SiteHeader } from "@/components/marketing/site-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import { PackageBrowser } from "@/components/marketing/package-browser";
import { RefCapture } from "@/components/marketing/ref-capture";
import { getCatalog, getCollectionPoints } from "@/lib/data/catalog";
import { registrationOnlyReadyForSite } from "@/lib/db-features";

export default function MarketingLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
      <Packages />
      <RefCapture />
    </div>
  );
}

/** The "View our packages" modal, available on every public page. */
async function Packages() {
  const [{ packages }, points, registrationOnly] = await Promise.all([getCatalog(), getCollectionPoints(), registrationOnlyReadyForSite()]);
  return <PackageBrowser packages={packages} hubs={points.length} registrationOnly={registrationOnly} />;
}
