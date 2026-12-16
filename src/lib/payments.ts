import "server-only";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { initializeTransaction, summarize, verifyTransaction } from "@/lib/paystack";
import { notifyPaymentResults } from "@/lib/email/notify";
import { ensureDedicatedAccount } from "@/lib/dva";
import type { FinalizeResult } from "@/types/db";

export type StartPaymentResult =
  | {
      ok: true;
      mode: "paystack" | "test";
      reference: string;
      amountKobo: number;
      accessCode?: string;
      authorizationUrl?: string;
      email: string;
    }
  | { ok: false; error: string };

const FRIENDLY: Record<string, string> = {
  ENROLLMENT_NOT_FOUND: "We couldn't find that package on your account.",
  ENROLLMENT_CLOSED: "This package is already fully paid or no longer active.",
  NOTHING_DUE: "There's nothing left to pay on this package.",
  INVALID_MONTHS: "Please choose at least one month.",
  ALREADY_REGISTERED: "You're already registered. Choose your package from your dashboard.",
  ACCOUNT_NOT_FOUND: "We couldn't find your account. Please sign in again.",
  NOT_A_CUSTOMER: "Staff accounts can't register as customers. Please use a separate customer account.",
};

type Prepared = { payment_id: string; reference: string; amount_kobo: number; email: string; includes_registration: boolean; months: number };

const testModeOn = () => env.paystackTestMode && !env.paystackSecretKey;

/**
 * Open a Paystack transaction (or the simulated one in local test mode) for a
 * prepared payment. `references` are all the payments it covers.
 */
async function openCheckout(
  data: Prepared,
  metadata: Record<string, unknown>,
  fields: { display_name: string; variable_name: string; value: string }[],
  references: string[] = [data.reference],
): Promise<StartPaymentResult> {
  const amountKobo = Number(data.amount_kobo);
  if (testModeOn()) return { ok: true, mode: "test", reference: data.reference, amountKobo, email: data.email };
  try {
    const init = await initializeTransaction({
      email: data.email,
      amountKobo,
      reference: data.reference,
      callbackUrl: `${env.siteUrl}/payment/callback`,
      metadata: { ...metadata, cancel_action: `${env.siteUrl}/dashboard`, custom_fields: fields },
    });
    return {
      ok: true,
      mode: "paystack",
      reference: data.reference,
      amountKobo,
      accessCode: init.access_code,
      authorizationUrl: init.authorization_url,
      email: data.email,
    };
  } catch (err) {
    console.error("[paystack] initialize failed", err);
    await closePayments(references, "failed", "Initialization failed");
    return { ok: false, error: "We couldn't reach Paystack just now. Please try again in a moment." };
  }
}

async function closePayments(references: string[], status: "failed" | "abandoned", gatewayResponse: string | null, raw?: Record<string, unknown>) {
  const admin = createAdminClient();
  for (const reference of references) {
    await admin.rpc("mark_payment_unsuccessful", { p_reference: reference, p_status: status, p_gateway_response: gatewayResponse, ...(raw ? { p_raw: raw } : {}) });
  }
}

/**
 * The registration fee on its own: opens the account and issues the customer
 * ID. The amount comes from Settings, worked out by the database.
 */
export async function startRegistrationPayment(input: { userId: string }): Promise<StartPaymentResult> {
  if (!testModeOn() && !env.paystackSecretKey) {
    return { ok: false, error: "Online payments are not set up yet. Please contact us." };
  }
  const { data, error } = await createAdminClient()
    .rpc("prepare_registration_payment", { p_user_id: input.userId, p_provider: testModeOn() ? "test" : "paystack" })
    .single<Prepared>();
  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };
  return openCheckout(data, { user_id: input.userId, kind: "registration", includes_registration: true }, [
    { display_name: "Payment", variable_name: "payment", value: "Registration fee" },
  ]);
}

export function friendlyDbError(message: string | undefined, fallback = "Something went wrong. Please try again.") {
  if (!message) return fallback;
  const code = Object.keys(FRIENDLY).find((k) => message.includes(k));
  return code ? FRIENDLY[code] : fallback;
}

/**
 * Create a pending payment for the next `months` unpaid months (plus the
 * registration fee if it hasn't been paid) and open a Paystack transaction.
 * `months: 0` pays the registration fee alone; the months follow later.
 * The amount is computed by the database, never by the browser.
 */
export async function startPayment(input: { enrollmentId: string; userId: string; months: number }): Promise<StartPaymentResult> {
  if (!testModeOn() && !env.paystackSecretKey) {
    return { ok: false, error: "Online payments are not set up yet. Please contact us." };
  }

  const months = Number.isFinite(input.months) ? Math.max(0, Math.min(24, Math.floor(input.months))) : 1;
  const { data, error } = await createAdminClient()
    .rpc("prepare_payment", {
      p_enrollment_id: input.enrollmentId,
      p_user_id: input.userId,
      p_months: months,
      p_provider: testModeOn() ? "test" : "paystack",
    })
    .single<Prepared>();

  if (error || !data) return { ok: false, error: friendlyDbError(error?.message) };

  return openCheckout(
    data,
    { enrollment_id: input.enrollmentId, user_id: input.userId, months: data.months, includes_registration: data.includes_registration },
    [
      { display_name: "Months", variable_name: "months", value: data.months ? String(data.months) : "Registration only" },
      { display_name: "Includes registration", variable_name: "registration", value: data.includes_registration ? "Yes" : "No" },
    ],
  );
}

/**
 * Several plans paid together. Each plan keeps a payment of its own (so its
 * receipt, schedule and reports work as for any other), and one Paystack
 * transaction, under the first payment's reference, covers the total. Every
 * payment in the basket remembers the whole basket in `raw.basket`, so
 * confirming any of them settles all of them.
 */
type Basket = { lead: string; parts: { reference: string; amountKobo: number }[] };

function basketOf(raw: unknown): Basket | null {
  const b = (raw as { basket?: Basket } | null)?.basket;
  return b && typeof b.lead === "string" && Array.isArray(b.parts) && b.parts.length > 1 ? b : null;
}

/** Every payment made together with this one, itself included (null when it was made alone). */
export const basketReferences = (raw: unknown) => basketOf(raw)?.parts.map((p) => p.reference) ?? null;

/**
 * Pay for several plans at once: the next `months` unpaid months of each, plus
 * the registration fee (once) if it hasn't been paid. The database works out
 * every amount.
 */
export async function startPlansPayment(input: { userId: string; plans: { enrollmentId: string; months: number }[] }): Promise<StartPaymentResult> {
  const { userId, plans } = input;
  if (!plans.length) return { ok: false, error: FRIENDLY.INVALID_MONTHS };
  if (plans.length === 1) return startPayment({ ...plans[0], userId });
  if (!testModeOn() && !env.paystackSecretKey) {
    return { ok: false, error: "Online payments are not set up yet. Please contact us." };
  }

  const admin = createAdminClient();
  const { data: fees, error: feesError } = await admin
    .from("enrollments")
    .select("id, registration_fee_kobo")
    .eq("user_id", userId)
    .in("id", plans.map((p) => p.enrollmentId));
  if (feesError || !fees) return { ok: false, error: friendlyDbError(feesError?.message) };

  const prepared: Prepared[] = [];
  const giveUp = async (error: string): Promise<StartPaymentResult> => {
    await closePayments(prepared.map((p) => p.reference), "failed", "Not started");
    return { ok: false, error };
  };
  for (const plan of plans) {
    const { data, error } = await admin
      .rpc("prepare_payment", {
        p_enrollment_id: plan.enrollmentId,
        p_user_id: userId,
        p_months: Math.max(1, Math.min(24, Math.floor(plan.months) || 1)),
        p_provider: testModeOn() ? "test" : "paystack",
      })
      .single<Prepared>();
    if (error || !data) return giveUp(friendlyDbError(error?.message));
    // Each plan on its own would ask for the registration fee. The first one
    // carries it; confirming that payment clears it from the others.
    const fee = prepared.length && data.includes_registration ? Number(fees.find((f) => f.id === plan.enrollmentId)?.registration_fee_kobo ?? 0) : 0;
    prepared.push({ ...data, amount_kobo: Number(data.amount_kobo) - fee });
  }

  const lead = prepared[0];
  const totalKobo = prepared.reduce((t, p) => t + Number(p.amount_kobo), 0);
  const basket: Basket = { lead: lead.reference, parts: prepared.map((p) => ({ reference: p.reference, amountKobo: Number(p.amount_kobo) })) };
  for (const [i, p] of prepared.entries()) {
    const { error } = await admin
      .from("payments")
      .update({
        raw: { basket },
        note: `Paid together with ${prepared.length - 1} other plan${prepared.length === 2 ? "" : "s"} (Paystack ${lead.reference}, ₦${(totalKobo / 100).toLocaleString("en-NG")} in all)`,
        ...(i > 0 ? { expected_amount_kobo: p.amount_kobo, amount_kobo: p.amount_kobo, includes_registration: false } : {}),
      })
      .eq("id", p.payment_id);
    if (error) {
      console.error("[payments] basket not saved", error);
      return giveUp("We couldn't start that payment. Please try again.");
    }
  }

  return openCheckout(
    { ...lead, amount_kobo: totalKobo },
    { user_id: userId, kind: "basket", enrollment_ids: plans.map((p) => p.enrollmentId), references: basket.parts.map((p) => p.reference), includes_registration: lead.includes_registration },
    [
      { display_name: "Packages", variable_name: "packages", value: String(prepared.length) },
      { display_name: "Includes registration", variable_name: "registration", value: lead.includes_registration ? "Yes" : "No" },
    ],
    basket.parts.map((p) => p.reference),
  );
}

export type ConfirmResult =
  | { ok: true; status: "success"; result?: { activated: boolean; completed: boolean }; already?: boolean }
  | { ok: true; status: "pending" | "failed" | "abandoned" }
  | { ok: false; error: string };

type PaymentRow = { reference: string; status: string; provider: string; user_id: string; expected_amount_kobo: number; raw: unknown };
const PAYMENT_COLUMNS = "reference, status, provider, user_id, expected_amount_kobo, raw";

/**
 * Check a payment with Paystack and, when it succeeded, record it: for a
 * basket, every plan in it. Safe to call any number of times for the same
 * reference; a basket that was interrupted half way carries on where it
 * stopped (Paystack retries the webhook, and the daily job asks again).
 */
export async function confirmPayment(reference: string, opts: { userId?: string } = {}): Promise<ConfirmResult> {
  const admin = createAdminClient();
  const { data: payment } = await admin.from("payments").select(PAYMENT_COLUMNS).eq("reference", reference).maybeSingle<PaymentRow>();

  if (!payment) return { ok: false, error: "Payment not found." };
  if (opts.userId && payment.user_id !== opts.userId) return { ok: false, error: "Payment not found." };

  const basket = basketOf(payment.raw);
  let rows = [payment];
  if (basket) {
    const refs = basket.parts.map((p) => p.reference);
    const { data } = await admin.from("payments").select(PAYMENT_COLUMNS).in("reference", refs).eq("user_id", payment.user_id);
    // in basket order: the first payment carries the registration fee
    rows = refs.flatMap((r) => ((data ?? []) as PaymentRow[]).filter((x) => x.reference === r));
    if (rows.length !== refs.length) return { ok: false, error: "We couldn't confirm that payment yet." };
  }
  if (rows.every((r) => r.status === "success")) return { ok: true, status: "success", already: true };

  const expected = rows.map((r) => Number(r.expected_amount_kobo));
  let amounts = expected;
  let details: (i: number) => Record<string, unknown>;

  if (payment.provider === "test") {
    if (!env.paystackTestMode) return { ok: false, error: "Test payments are disabled." };
    details = () => ({ p_channel: "test", p_gateway_response: "Simulated payment (test mode)" });
  } else {
    let tx: Awaited<ReturnType<typeof verifyTransaction>>;
    try {
      tx = await verifyTransaction(basket?.lead ?? reference);
    } catch (err) {
      console.error("[paystack] verify failed", err);
      return { ok: true, status: "pending" };
    }
    const raw = { ...summarize(tx), ...(basket ? { basket } : {}) };
    if (tx.status === "failed" || tx.status === "abandoned" || tx.status === "reversed") {
      const status = tx.status === "abandoned" ? "abandoned" : "failed";
      await closePayments(rows.map((r) => r.reference), status, tx.gateway_response, raw);
      return { ok: true, status };
    }
    if (tx.status !== "success") return { ok: true, status: "pending" };
    if (tx.currency !== "NGN") console.warn(`[paystack] unexpected currency ${tx.currency} on ${reference}`);
    amounts = shareOut(tx.amount, expected);
    const fees = tx.fees == null ? null : splitByShare(tx.fees, amounts);
    details = (i) => ({
      p_paid_at: tx.paid_at ?? new Date().toISOString(),
      p_channel: tx.channel,
      p_gateway_transaction_id: tx.id,
      p_fees_kobo: fees?.[i] ?? null,
      p_gateway_response: tx.gateway_response,
      p_raw: raw,
    });
  }

  // one at a time and in order, each safe to repeat
  const results: FinalizeResult[] = [];
  let failure: string | null = null;
  for (const [i, row] of rows.entries()) {
    if (row.status === "success" || amounts[i] <= 0) continue;
    const { data, error } = await admin.rpc("finalize_payment", { p_reference: row.reference, p_amount_kobo: amounts[i], ...details(i) });
    if (error) {
      console.error("[payments] finalize failed", row.reference, error);
      failure = payment.provider === "test" ? friendlyDbError(error.message) : "We received your payment but couldn't record it yet. Our team has been alerted.";
      break;
    }
    const r = data as FinalizeResult;
    if (r.processed) results.push(r);
  }

  if (results.length) {
    after(async () => {
      await notifyPaymentResults(results);
      const opened = results.find((r) => r.activated);
      if (opened) await ensureDedicatedAccount(opened.user_id).catch((e) => console.error("[dva]", e));
    });
  }
  if (failure) return { ok: false, error: failure };
  return {
    ok: true,
    status: "success",
    result: { activated: results.some((r) => r.activated), completed: results.some((r) => r.completed) },
  };
}

/**
 * What each payment in a basket receives. Paystack charges exactly the total,
 * so each gets what it asked for; if the amount ever differs, the last one
 * takes the difference and the database flags it for review.
 */
function shareOut(paidKobo: number, expected: number[]) {
  let left = paidKobo;
  return expected.map((want, i) => {
    const take = i === expected.length - 1 ? left : Math.min(want, left);
    left -= take;
    return take;
  });
}

/** Paystack's fee, split in proportion and adding up exactly. */
function splitByShare(feeKobo: number, amounts: number[]) {
  const total = amounts.reduce((t, a) => t + a, 0);
  const shares = amounts.map((a) => (total ? Math.floor((feeKobo * a) / total) : 0));
  shares[0] += feeKobo - shares.reduce((t, x) => t + x, 0);
  return shares;
}
