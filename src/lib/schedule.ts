/**
 * The contribution calendar.
 *
 * There are no payments in December: December's contribution is paid together
 * with November's, and both are due by 20 November (terms 9.1), or by the
 * package's due day if that is earlier. The database applies the same rule to
 * every plan's months (migration 20261208000100), so the website, the sign-up
 * form and the customer dashboard always agree.
 */
import { monthName } from "@/lib/format";

/** The latest day in November that November's and December's contributions are due. */
export const FINAL_DUE_DAY = 20;

const pad = (n: number) => String(n).padStart(2, "0");

/** The first day of the month `i` months after `start` (YYYY-MM-DD). */
export function monthAt(start: string, i: number) {
  const d = new Date(Date.UTC(Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1 + i, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-01`;
}

/**
 * When a month's contribution is due. `index` is the month's place in the plan
 * (1 = first); a plan that starts in December pays that first month in December.
 */
export function dueDateOf(month: string, dueDay: number, index = 2) {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const day = Math.min(Math.max(1, dueDay || 28), 28);
  if (m === 11 || (m === 12 && index > 1)) return `${y}-11-${pad(novemberDueDay(day))}`;
  return `${y}-${pad(m)}-${pad(day)}`;
}

export type ScheduledMonth = { index: number; month: string; due: string };

/** Every month of a plan with its due date. */
export function contributionSchedule(start: string, duration: number, dueDay: number): ScheduledMonth[] {
  return Array.from({ length: Math.max(0, duration) }, (_, i) => {
    const month = monthAt(start, i);
    return { index: i + 1, month, due: dueDateOf(month, dueDay, i + 1) };
  });
}

/** The months that share a due date are paid together: one slot each, except November, which carries December. */
export type PaymentSlot = { months: string[]; due: string };

export function paymentSlots(start: string, duration: number, dueDay: number): PaymentSlot[] {
  const slots: PaymentSlot[] = [];
  for (const m of contributionSchedule(start, duration, dueDay)) {
    const last = slots[slots.length - 1];
    if (last && last.due === m.due) last.months.push(m.month);
    else slots.push({ months: [m.month], due: m.due });
  }
  return slots;
}

/** "Mar", or "Nov + Dec" for a slot that covers two months. */
export function slotLabel(slot: PaymentSlot, style: "short" | "long" = "short") {
  return slot.months.map((m) => monthName(m, style)).join(" + ");
}

/**
 * How many months are due by `today` (YYYY-MM-DD): every month whose due date
 * falls in this calendar month or earlier. Matches the dashboard's "due" and
 * "late" months, so in November that includes December.
 */
export function monthsDueBy(start: string, duration: number, dueDay: number, today: string) {
  const thisMonth = today.slice(0, 7);
  return contributionSchedule(start, duration, dueDay).filter((m) => m.due.slice(0, 7) <= thisMonth).length;
}

/** True when the plan has a December paid with November. */
export function hasDecemberWithNovember(start: string, duration: number) {
  return contributionSchedule(start, duration, 28).some((m) => m.index > 1 && m.month.slice(5, 7) === "12");
}

/** The day in November when November's and December's contributions are due. */
export function novemberDueDay(dueDay: number) {
  return Math.min(Math.max(1, dueDay || 28), FINAL_DUE_DAY);
}

/** The plain-English rule, for notes under a schedule. */
export function decemberRule(dueDay: number) {
  return `No payment in December: November and December are paid together by ${novemberDueDay(dueDay)} November.`;
}
