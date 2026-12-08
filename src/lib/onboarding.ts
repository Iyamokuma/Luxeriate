import { contributionSchedule } from "@/lib/schedule";
/** Small, client-safe helpers that make the join flow feel attentive. */

const DOMAINS = ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com", "ymail.com", "live.com", "aol.com", "proton.me"];

function distance(a: string, b: string) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

/** "funmi@gmial.com" → "funmi@gmail.com". Null when the address looks fine. */
export function suggestEmail(email: string): string | null {
  const at = email.trim().toLowerCase().lastIndexOf("@");
  if (at < 1) return null;
  const local = email.trim().slice(0, at);
  const domain = email.trim().toLowerCase().slice(at + 1);
  if (!domain || DOMAINS.includes(domain)) return null;
  let best: string | null = null;
  let bestD = 3;
  for (const d of DOMAINS) {
    const dd = distance(domain, d);
    if (dd < bestD) {
      best = d;
      bestD = dd;
    }
  }
  return best && bestD <= 2 ? `${local}@${best}` : null;
}

/** "08031234567" / "+2348031234567" → "0803 123 4567". Leaves anything else alone. */
export function prettyPhone(raw: string) {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("234") && d.length === 13) d = "0" + d.slice(3);
  if (d.length !== 11 || !d.startsWith("0")) return raw;
  return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
}

export const samePhone = (a: string, b: string) => {
  const n = (p: string) => p.replace(/\D/g, "").replace(/^234/, "0");
  return n(a).length >= 10 && n(a) === n(b);
};

export type ScheduleMonth = { month: string; label: string; due: string; state: "today" | "due" | "upcoming" };

/**
 * The contribution calendar as the customer will live it: the months paid in
 * this checkout, any months that are already due, and the rest.
 */
export function buildSchedule(startMonth: string, duration: number, dueDay: number, payingToday: number, alreadyDue: number): ScheduleMonth[] {
  // December is due with November (see lib/schedule)
  return contributionSchedule(startMonth, duration, dueDay).map((s, i) => {
    const label = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(new Date(`${s.month}T12:00:00Z`)).slice(0, 3);
    const dueLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${s.due}T12:00:00Z`));
    return { month: s.month, label, due: dueLabel, state: i < payingToday ? "today" : i < alreadyDue ? "due" : "upcoming" };
  });
}

export function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
