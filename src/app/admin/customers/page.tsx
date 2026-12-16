import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Download, MessageCircle, Pencil, ShoppingCart, UserRoundPlus, Users } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { ListSkeleton } from "@/components/admin/skeletons";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { PageHeader } from "@/components/admin/page-header";
import { Pagination, SearchBox, SegmentFilter, SelectFilter, YearSwitcher } from "@/components/admin/url-controls";
import { can, requireStaff } from "@/lib/auth";
import { getCycleYears } from "@/lib/data/admin";
import { membershipReady } from "@/lib/db-features";
import { ENROLLMENT_LABEL, PAGE_SIZE } from "@/lib/constants";
import { contributionPeriod, firstName, formatDate, naira, percent, whatsappLink } from "@/lib/format";
import { escapeFilter, firstParam } from "@/lib/utils";
import type { EnrollmentOverview, MemberOverview, Package } from "@/types/db";

export const metadata: Metadata = { title: "Customers" };

export default function CustomersPage(props: PageProps<"/admin/customers">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <CustomersContent searchParams={props.searchParams} />
    </Suspense>
  );
}

const statusTone = { active: "forest", pending_payment: "tide", completed: "ink", cancelled: "neutral" } as const;

async function CustomersContent({ searchParams }: { searchParams: PageProps<"/admin/customers">["searchParams"] }) {
  const sp = await searchParams;
  const session = await requireStaff("customers.view");
  const db = session.supabase;
  const { years, year } = await getCycleYears(session, firstParam(sp.year));
  const q = escapeFilter(firstParam(sp.q) ?? "");
  const status = firstParam(sp.status) ?? "";
  const pkg = firstParam(sp.package) ?? "";
  const point = firstParam(sp.point) ?? "";
  const page = Math.max(1, Number(firstParam(sp.page) ?? 1) || 1);
  // "No package yet": registered customers who haven't joined a package (a different list)
  const membersView = status === "nopackage";

  let query = db.from("enrollment_overview").select("*", { count: "exact" }).eq("cycle_year", year);
  if (q) query = query.or(`full_name.ilike.%${q}%,phone.ilike.%${q}%,customer_code.ilike.%${q}%,email.ilike.%${q}%`);
  // "All" is customers whose payment Paystack has confirmed; unpaid sign-ups wait under "Awaiting payment"
  if (status === "late") query = query.eq("status", "active").gt("late_count", 0);
  // an order dropped before paying was never a customer, so "Cancelled" leaves it out
  else if (status === "cancelled") query = query.eq("status", status).not("activated_at", "is", null);
  else if (status && !membersView) query = query.eq("status", status);
  else query = query.not("status", "in", "(cancelled,pending_payment)");
  if (pkg) query = query.eq("package_id", pkg);
  if (point) query = query.eq("collection_point_id", point);

  /** Head count for a status tab (within the chosen package) or a package tab (within the chosen status). */
  const countFor = (s: string, packageId: string) => {
    let c = db.from("enrollment_overview").select("id", { count: "exact", head: true }).eq("cycle_year", year);
    if (s === "late") c = c.eq("status", "active").gt("late_count", 0);
    else if (s === "cancelled") c = c.eq("status", s).not("activated_at", "is", null);
    else if (s && s !== "nopackage") c = c.eq("status", s);
    else c = c.not("status", "in", "(cancelled,pending_payment)");
    if (packageId) c = c.eq("package_id", packageId);
    if (point) c = c.eq("collection_point_id", point);
    return c;
  };

  const [{ data, count }, packages, points] = await Promise.all([
    query.order("created_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    db
      .from("packages")
      .select("id, name, monthly_amount_kobo, registration_fee_kobo, savings_return_kobo, start_month, duration_months, is_open")
      .eq("cycle_year", year)
      .order("sort_order"),
    db.from("collection_points").select("id, name").order("sort_order"),
  ]);
  const packageList = (packages.data ?? []) as Pick<
    Package,
    "id" | "name" | "monthly_amount_kobo" | "registration_fee_kobo" | "savings_return_kobo" | "start_month" | "duration_months" | "is_open"
  >[];
  const statusKeys = ["", "active", "late", "pending_payment", "completed", "cancelled"] as const;
  const [statusCounts, packageCounts, allPackagesCount, filtersReady] = await Promise.all([
    Promise.all(statusKeys.map((s) => countFor(s, pkg))),
    Promise.all(packageList.map((p) => countFor(status, p.id))),
    countFor(status, ""),
    membershipReady(),
  ]);
  const rows = (data ?? []) as EnrollmentOverview[];
  const [all, active, late, pending, completed, cancelled] = statusCounts.map((c) => c.count ?? 0);

  // Registered customers without a package (needs migration 20261207000100)
  const memberQuery = () => {
    let mq = db.from("member_overview").select("*", { count: "exact" }).eq("plans", 0);
    if (q) mq = mq.or(`full_name.ilike.%${q}%,phone.ilike.%${q}%,customer_code.ilike.%${q}%,email.ilike.%${q}%`);
    if (point) mq = mq.eq("preferred_collection_point_id", point);
    return mq;
  };
  const [{ count: noPackageCount }, members] = filtersReady
    ? await Promise.all([
        db.from("member_overview").select("id", { count: "exact", head: true }).eq("plans", 0),
        membersView
          ? memberQuery().order("registration_paid_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
          : Promise.resolve({ data: [] as MemberOverview[], count: 0 }),
      ])
    : [{ count: 0 }, { data: [] as MemberOverview[], count: 0 }];
  const memberRows = (members.data ?? []) as MemberOverview[];
  const selected = packageList.find((p) => p.id === pkg);

  const exportQs = new URLSearchParams({ type: "customers", year: String(year), ...(q && { q }), ...(status && { status }), ...(pkg && { package: pkg }), ...(point && { point }) });

  return (
    <div className="space-y-6">
      <PageHeader
        title={membersView ? "Registered, no package yet" : selected ? `${selected.name} customers` : "Customers"}
        description={
          membersView
            ? "They paid the registration fee but haven't joined a package yet. A friendly call or WhatsApp helps them choose."
            : selected
              ? `Everyone on the ${selected.name} package for the ${year} cycle.`
              : "Everyone who has registered for a package this cycle."
        }
        actions={
          <>
            <YearSwitcher years={years} year={year} />
            <Button asChild variant="secondary" size="sm">
              <a href={`/api/admin/export?${exportQs}`}>
                <Download /> Export to Excel
              </a>
            </Button>
          </>
        }
      />

      {!membersView && packageList.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-400">By package</p>
          <SegmentFilter
            param="package"
            options={[
              { value: "", label: "All packages", count: allPackagesCount.count ?? 0 },
              ...packageList.map((p, i) => ({ value: p.id, label: p.name, count: packageCounts[i].count ?? 0 })),
            ]}
          />
        </div>
      )}

      {selected && !membersView && (
        <Card className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-semibold text-ink-900">
              {selected.name}
              <Badge tone={selected.is_open ? "forest" : "neutral"} size="sm" dot>
                {selected.is_open ? "Open for sign-up" : "Closed"}
              </Badge>
            </p>
            <p className="tnum mt-0.5 text-sm text-ink-500">
              {naira(selected.monthly_amount_kobo)} a month · {contributionPeriod(selected.start_month, selected.duration_months)} ·{" "}
              {naira(selected.registration_fee_kobo)} registration
              {selected.savings_return_kobo > 0 ? ` · ${naira(selected.savings_return_kobo)} savings return` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {filtersReady && can(session.profile, "procurement.view") && (
              <Button asChild variant="secondary" size="sm">
                <Link href={`/admin/procurement?year=${year}&package=${selected.id}`}>
                  <ShoppingCart /> Buying list
                </Link>
              </Button>
            )}
            {can(session.profile, "packages.manage") && (
              <Button asChild variant="ghost" size="sm">
                <Link href={`/admin/packages/${selected.id}`}>
                  <Pencil /> Edit package
                </Link>
              </Button>
            )}
          </div>
        </Card>
      )}

      <SegmentFilter
        param="status"
        options={[
          { value: "", label: "All", count: all },
          { value: "active", label: "Active", count: active },
          ...(filtersReady ? [{ value: "nopackage", label: "No package yet", count: noPackageCount ?? 0 }] : []),
          { value: "late", label: "Behind", count: late },
          { value: "pending_payment", label: "Awaiting payment", count: pending },
          { value: "completed", label: "Completed", count: completed },
          { value: "cancelled", label: "Cancelled", count: cancelled },
        ]}
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:px-6">
          <SearchBox placeholder="Search name, phone, email or ID" />
          <div className="flex flex-col gap-3 sm:ml-auto sm:flex-row">
            <SelectFilter param="point" label="All collection points" options={(points.data ?? []).map((p) => ({ value: p.id, label: p.name }))} />
          </div>
        </div>
        {membersView ? (
          <MembersTable rows={memberRows} searching={Boolean(q)} />
        ) : rows.length === 0 ? (
          <EmptyState icon={<Users />} title={q ? "No customers match your search" : "No customers yet"} description={q ? "Try a different name, phone number or ID." : "New registrations will appear here."} />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>Customer</TH>
                  <TH>Customer ID</TH>
                  <TH>Package</TH>
                  <TH className="min-w-44">Progress</TH>
                  <TH>Status</TH>
                  <TH>Last payment</TH>
                  <TH className="text-right">Outstanding</TH>
                </tr>
              </THead>
              <tbody>
                {rows.map((e) => (
                  <TR key={e.id}>
                    <TD>
                      <Link href={`/admin/customers/${e.id}`} className="flex items-center gap-3">
                        <Avatar name={e.full_name} />
                        <span className="min-w-0">
                          <span className="block font-semibold text-ink-900 group-hover:underline">{e.full_name}</span>
                          <span className="block text-xs text-ink-400">{e.phone ?? e.email}</span>
                        </span>
                      </Link>
                    </TD>
                    <TD className="font-mono text-xs text-ink-600">{e.customer_code ?? "—"}</TD>
                    <TD>{e.package_name}</TD>
                    <TD>
                      <div className="flex items-center gap-3">
                        <Progress value={percent(e.paid_count, e.duration_months)} size="sm" className="w-24" />
                        <span className="tnum text-xs font-medium text-ink-500">
                          {e.paid_count}/{e.duration_months}
                        </span>
                      </div>
                    </TD>
                    <TD>
                      <div className="flex items-center gap-1.5">
                        <Badge tone={statusTone[e.status]} size="sm" dot>
                          {ENROLLMENT_LABEL[e.status]}
                        </Badge>
                        {e.status === "active" && e.paid_count === 0 && (
                          <Badge tone="tide" size="sm">
                            Registered only
                          </Badge>
                        )}
                        {e.late_count > 0 && e.status === "active" && (
                          <Badge tone="danger" size="sm">
                            {e.late_count} late
                          </Badge>
                        )}
                      </div>
                    </TD>
                    <TD className="text-ink-500">{e.last_paid_at ? formatDate(e.last_paid_at) : "—"}</TD>
                    <TD className="tnum text-right font-semibold text-ink-900">{naira(e.outstanding_kobo)}</TD>
                  </TR>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={(membersView ? members.count : count) ?? 0} />
      </Card>
    </div>
  );
}

/** Registered customers who haven't joined a package yet, with a quick way to reach them. */
function MembersTable({ rows, searching }: { rows: MemberOverview[]; searching: boolean }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<UserRoundPlus />}
        title={searching ? "No one matches your search" : "Everyone registered has a package"}
        description={searching ? "Try a different name, phone number or ID." : "People who pay only the registration fee appear here until they join a package."}
      />
    );
  }
  return (
    <TableWrap>
      <Table>
        <THead>
          <tr>
            <TH>Customer</TH>
            <TH>Customer ID</TH>
            <TH>Registered</TH>
            <TH>Collects at</TH>
            <TH>Location</TH>
            <TH className="text-right">Reach out</TH>
          </tr>
        </THead>
        <tbody>
          {rows.map((m) => (
            <TR key={m.id}>
              <TD>
                <div className="flex items-center gap-3">
                  <Avatar name={m.full_name} />
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink-900">{m.full_name}</span>
                    <span className="block text-xs text-ink-400">{m.phone ?? m.email}</span>
                  </span>
                </div>
              </TD>
              <TD className="font-mono text-xs text-ink-600">{m.customer_code ?? "—"}</TD>
              <TD className="text-ink-500">{formatDate(m.registration_paid_at)}</TD>
              <TD>{m.preferred_collection_point_name ?? "—"}</TD>
              <TD className="text-ink-500">{[m.lga, m.state].filter(Boolean).join(", ") || "—"}</TD>
              <TD className="text-right">
                {(m.whatsapp || m.phone) && (
                  <Button asChild variant="ghost" size="sm">
                    <a
                      href={whatsappLink(
                        m.whatsapp ?? m.phone,
                        `Hello ${firstName(m.full_name)}, thank you for registering with Luxuriate Foodstuff. Have you chosen your package yet? We're happy to help you pick one.`,
                      )}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <MessageCircle className="text-[#25D366]" /> WhatsApp
                    </a>
                  </Button>
                )}
              </TD>
            </TR>
          ))}
        </tbody>
      </Table>
    </TableWrap>
  );
}
