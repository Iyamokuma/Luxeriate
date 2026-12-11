import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { confirmPayment } from "@/lib/payments";
import { sendReminder, type ReminderCandidate } from "@/lib/email/notify";
import { pruneSystemEvents, recordSystemEvent } from "@/lib/system-events";

/**
 * Daily job: first re-checks unfinished Paystack payments, then sends
 * reminder emails a few days before each due date, plus one overdue notice
 * when the grace period ends. Safe to run more than once a day; every email
 * is de-duplicated. Each run is logged to system_events so the back-office
 * overview can show when it last ran.
 *
 * Vercel Cron calls it with `Authorization: Bearer $CRON_SECRET`.
 */
export async function GET(request: Request) {
  const auth = request.headers.get("authorization");
  if (!env.cronSecret || auth !== `Bearer ${env.cronSecret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const startedAt = performance.now();
  const admin = createAdminClient();
  // before reminders, so a payment found here doesn't get a reminder
  const recheck = await recheckStartedPayments(admin);
  if (recheck.checked > 0) {
    await recordSystemEvent(
      "cron.payments",
      "ok",
      `${recheck.checked} unfinished Paystack payment${recheck.checked === 1 ? "" : "s"} re-checked: ${recheck.recovered} paid, ${recheck.closed} not paid`,
      { details: recheck },
    );
  }
  const { data, error } = await admin.rpc("reminder_candidates");
  if (error) {
    console.error("[cron] reminder_candidates failed", error);
    await recordSystemEvent("cron.reminders", "error", `Could not list reminders: ${error.message}`, { startedAt });
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }
  const candidates = (data ?? []) as ReminderCandidate[];
  let sent = 0;
  let failed = 0;
  for (const c of candidates) {
    const r = await sendReminder(c);
    if (!r.ok) failed++;
    else if (!("skipped" in r && r.skipped)) sent++;
  }
  const summary = candidates.length
    ? `${sent} sent${failed ? `, ${failed} failed` : ""} of ${candidates.length} due`
    : "Nothing due today";
  await recordSystemEvent("cron.reminders", failed ? "error" : "ok", summary, {
    startedAt,
    details: { candidates: candidates.length, sent, failed },
  });
  await pruneSystemEvents();
  return Response.json({ ok: true, candidates: candidates.length, sent, failed, recheck });
}

/**
 * Paystack payments from the last two weeks that are still "started": ask
 * Paystack again. A bank transfer can settle after the customer has closed
 * the Paystack window, and if the webhook is missed it would otherwise never
 * be recorded. Paid ones are recorded (with the receipt email); the rest are
 * closed as failed or abandoned.
 */
async function recheckStartedPayments(admin: ReturnType<typeof createAdminClient>) {
  const now = Date.now();
  const { data } = await admin
    .from("payments")
    .select("reference")
    .eq("status", "pending")
    .eq("provider", "paystack")
    .gte("created_at", new Date(now - 14 * 864e5).toISOString())
    .lte("created_at", new Date(now - 15 * 60e3).toISOString())
    .order("created_at")
    .limit(100);
  let recovered = 0;
  let closed = 0;
  for (const { reference } of data ?? []) {
    const r = await confirmPayment(reference);
    if (r.ok && r.status === "success" && !r.already) recovered++;
    else if (r.ok && (r.status === "failed" || r.status === "abandoned")) closed++;
  }
  return { checked: data?.length ?? 0, recovered, closed };
}
