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
  const [y, m] = startMonth.slice(0, 7).split("-").map(Number);
  const out: ScheduleMonth[] = [];
  for (let i = 0; i < duration; i++) {
    const d = new Date(Date.UTC(y, m - 1 + i, 1));
    const month = d.toISOString().slice(0, 10);
    const label = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" }).format(d).slice(0, 3);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    const due = `${Math.min(dueDay, last)} ${label}`;
    out.push({ month, label, due, state: i < payingToday ? "today" : i < alreadyDue ? "due" : "upcoming" });
  }
  return out;
}

export function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
