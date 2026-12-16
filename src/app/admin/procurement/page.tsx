import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FileSpreadsheet, FileText, ShoppingCart, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Stat } from "@/components/ui/stat";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { PageHeader } from "@/components/admin/page-header";
import { ListSkeleton } from "@/components/admin/skeletons";
import { SegmentFilter, YearSwitcher } from "@/components/admin/url-controls";
import { can, requireStaff } from "@/lib/auth";
import { getCycleYears } from "@/lib/data/admin";
import { membershipReady } from "@/lib/db-features";
import { number, quantity } from "@/lib/format";
import { procurementScope } from "@/lib/procurement";
import { qtyLabel } from "@/lib/quantity";
import { firstParam } from "@/lib/utils";
import type { ProcurementRow } from "@/types/db";

export const metadata: Metadata = { title: "Procurement" };

export default function ProcurementPage(props: PageProps<"/admin/procurement">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <ProcurementContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function ProcurementContent({ searchParams }: { searchParams: PageProps<"/admin/procurement">["searchParams"] }) {
  const sp = await searchParams;
  const session = await requireStaff("procurement.view");
  const db = session.supabase;
  const [{ years, year }, filtersReady] = await Promise.all([getCycleYears(session, firstParam(sp.year)), membershipReady()]);
  // The package and "paid at least one month" filters need migration 20261206000100.
  const scope = procurementScope(filtersReady ? firstParam(sp.scope) : firstParam(sp.scope) === "completed" ? "completed" : "all");
  const { data: pkgData } = await db.from("packages").select("id, name").eq("cycle_year", year).order("sort_order");
  const packages = (pkgData ?? []) as { id: string; name: string }[];
  const selected = filtersReady ? (packages.find((p) => p.id === firstParam(sp.package)) ?? null) : null;

  let countQuery = db
    .from("enrollment_overview")
    .select("id", { count: "exact", head: true })
    .eq("cycle_year", year)
    .in("status", scope.statuses);
  if (scope.minPaid > 0) countQuery = countQuery.or(`status.eq.completed,paid_count.gte.${scope.minPaid}`);
  if (selected) countQuery = countQuery.eq("package_id", selected.id);

  const [{ data }, { count: customers }] = await Promise.all([
    db.rpc(
      "procurement_totals",
      filtersReady
        ? { p_cycle_year: year, p_statuses: scope.statuses, p_package_id: selected?.id ?? null, p_min_paid_months: scope.minPaid }
        : { p_cycle_year: year, p_statuses: scope.statuses },
    ),
    countQuery,
  ]);
  const rows = (data ?? []) as ProcurementRow[];
  const packagesCount = new Set(rows.flatMap((r) => r.breakdown.map((b) => b.package))).size;
  const qs = new URLSearchParams({ year: String(year), scope: scope.key, ...(selected && { package: selected.id }) }).toString();

  return (
    <div className="space-y-6">
      <PageHeader
        title={selected ? `${selected.name} buying list` : "Procurement"}
        description={
          selected
            ? `What to buy for every ${selected.name} package: each item × the number of packages. A plan of 5 counts as 5.`
            : "Every food item added up across every package customers have taken. Use it as your buying list."
        }
        actions={
          <>
            <YearSwitcher years={years} year={year} />
            <Button asChild variant="secondary" size="sm">
              <a href={`/api/admin/export?type=procurement&${qs}`}>
                <FileSpreadsheet /> Excel
              </a>
            </Button>
            <Button asChild variant="secondary" size="sm">
              <a href={`/api/admin/export?type=procurement&format=pdf&${qs}`} target="_blank" rel="noreferrer">
                <FileText /> PDF
              </a>
            </Button>
          </>
        }
      />

      {filtersReady && packages.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-400">Package</p>
          <SegmentFilter param="package" options={[{ value: "", label: "All packages" }, ...packages.map((p) => ({ value: p.id, label: p.name }))]} />
        </div>
      )}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-400">Count</p>
        <SegmentFilter
          param="scope"
          options={[
            { value: "", label: "Everyone on a plan" },
            ...(filtersReady ? [{ value: "paid", label: "Paid at least one month" }] : []),
            { value: "completed", label: "Completed only" },
          ]}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label="Plans counted"
          value={number(customers ?? 0)}
          hint={scope.key === "completed" ? "Fully paid" : scope.key === "paid" ? "Started paying monthly" : "Including registration only"}
        />
        <Stat label="Different items" value={number(rows.length)} />
        {selected ? (
          <Stat label="Package" value={selected.name} />
        ) : (
          <Stat label="Packages included" value={number(packagesCount)} />
        )}
      </div>

      {selected && can(session.profile, "customers.view") && (
        <div className="flex justify-end">
          <Button asChild variant="ghost" size="sm">
            <Link href={`/admin/customers?year=${year}&package=${selected.id}`}>
              <Users /> See {selected.name} customers
            </Link>
          </Button>
        </div>
      )}

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState
            icon={<ShoppingCart />}
            title="Nothing to buy yet"
            description={selected ? `Items appear here as customers join ${selected.name}.` : "Items appear here as customers activate their packages."}
          />
        ) : selected ? (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>Item</TH>
                  <TH className="text-right">Per package</TH>
                  <TH className="text-right">Packages</TH>
                  <TH className="text-right">Total to buy</TH>
                </tr>
              </THead>
              <tbody>
                {rows.map((r) => {
                  const b = r.breakdown[0];
                  return (
                    <TR key={`${r.item_name}-${r.unit}`}>
                      <TD className="font-semibold text-ink-900">{r.item_name}</TD>
                      <TD className="tnum text-right text-ink-600">{b ? qtyLabel(b.per_customer, r.unit) : "—"}</TD>
                      <TD className="tnum text-right text-ink-600">× {number(r.customers)}</TD>
                      <TD className="text-right">
                        <span className="tnum text-base font-semibold text-ink-900">{quantity(r.total_quantity)}</span>{" "}
                        <span className="text-ink-500">{r.unit}</span>
                      </TD>
                    </TR>
                  );
                })}
              </tbody>
            </Table>
          </TableWrap>
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>Item</TH>
                  <TH className="text-right">Total to buy</TH>
                  <TH className="text-right">Packages</TH>
                  <TH>By package</TH>
                </tr>
              </THead>
              <tbody>
                {rows.map((r) => (
                  <TR key={`${r.item_name}-${r.unit}`}>
                    <TD className="font-semibold text-ink-900">{r.item_name}</TD>
                    <TD className="text-right">
                      <span className="tnum text-base font-semibold text-ink-900">{quantity(r.total_quantity)}</span>{" "}
                      <span className="text-ink-500">{r.unit}</span>
                    </TD>
                    <TD className="tnum text-right">{number(r.customers)}</TD>
                    <TD className="whitespace-normal">
                      <div className="flex flex-wrap gap-1.5">
                        {r.breakdown.map((b) => (
                          <span key={b.package} className="inline-flex items-center gap-1 rounded-full bg-sand px-2.5 py-1 text-xs text-ink-600" title={`${b.customers} × ${qtyLabel(b.per_customer, r.unit)}`}>
                            <span className="font-semibold text-ink-800">{b.package}</span>
                            <span className="tnum">
                              {b.customers} × {qtyLabel(b.per_customer, r.unit)}
                            </span>
                          </span>
                        ))}
                      </div>
                    </TD>
                  </TR>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Card>
    </div>
  );
}
