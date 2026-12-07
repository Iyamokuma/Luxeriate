import type { EnrollmentStatus } from "@/types/db";

export type ProcurementScope = {
  key: "all" | "paid" | "completed";
  statuses: EnrollmentStatus[];
  /** customers must have paid at least this many months (completed customers always count) */
  minPaid: number;
  label: string;
};

/**
 * Who the buying list counts. "paid" leaves out customers who have only paid
 * their registration fee so far.
 */
export function procurementScope(scope: string | null | undefined): ProcurementScope {
  if (scope === "completed") return { key: "completed", statuses: ["completed"], minPaid: 0, label: "completed customers only" };
  if (scope === "paid") return { key: "paid", statuses: ["active", "completed"], minPaid: 1, label: "customers who have paid at least one month" };
  return { key: "all", statuses: ["active", "completed"], minPaid: 0, label: "everyone on a plan, including registration only" };
}
