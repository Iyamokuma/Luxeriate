/**
 * Database test-suite. Runs every migration and the seed against an
 * in-memory Postgres (PGlite) with a minimal stand-in for Supabase's auth
 * schema, then exercises the full money flow and the row level security.
 *
 *   pnpm test:db
 */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

const root = join(__dirname, "..", "supabase");

const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    raw_user_meta_data jsonb default '{}'::jsonb,
    created_at timestamptz default now()
  );
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon') $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on all functions in schema auth to anon, authenticated, service_role;
`;

let passed = 0;
async function test(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } catch (err) {
    console.log(`  \x1b[31m✗ ${name}\x1b[0m`);
    throw err;
  }
}

async function main() {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);

  const migrations = readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort();
  for (const file of migrations) {
    await db.exec(readFileSync(join(root, "migrations", file), "utf8"));
  }
  await db.exec(readFileSync(join(root, "seed.sql"), "utf8"));
  console.log(`\nApplied ${migrations.length} migrations and seed.\n`);

  const as = async (role: "anon" | "authenticated" | "service_role" | "postgres", sub?: string) => {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${sub ?? ""}', false); select set_config('request.jwt.claim.role', '${role === "postgres" ? "" : role}', false);`);
    if (role !== "postgres") await db.exec(`set role ${role}`);
  };
  const one = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) =>
    (await db.query<T>(sql, params)).rows[0];
  const all = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) =>
    (await db.query<T>(sql, params)).rows;

  // --- users -------------------------------------------------------------
  await as("postgres");
  const mkUser = async (email: string, name: string) =>
    (await one<{ id: string }>(
      `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`,
      [email, JSON.stringify({ full_name: name, role: "owner" })],
    ))!.id;
  const owner = await mkUser("owner@example.com", "Adaeze Okafor");
  const staff = await mkUser("staff@example.com", "Bola Staff");
  const funmi = await mkUser("funmi@example.com", "Funmi Adeyemi");
  const tunde = await mkUser("tunde@example.com", "Tunde Bakare");
  await db.query(`update public.profiles set role = 'owner' where id = $1`, [owner]);
  await db.query(`update public.profiles set role = 'staff', permissions = '{payments.view}' where id = $1`, [staff]);

  const pkg = async (slug: string) =>
    (await one<{ id: string }>(`select id from public.packages where slug = $1 and cycle_year = 2027`, [slug]))!.id;
  const portHarcourt = "00000000-0000-4000-8000-000000000106";

  console.log("Sign-up and payments");

  await test("profile is created for new auth users, role metadata ignored", async () => {
    const p = await one<{ role: string; full_name: string }>(`select role, full_name from public.profiles where id = $1`, [funmi]);
    assert.equal(p!.role, "customer");
    assert.equal(p!.full_name, "Funmi Adeyemi");
  });

  let funmiEnrollment = "";
  await test("create_enrollment builds a 12-month schedule", async () => {
    await as("service_role");
    funmiEnrollment = (await one<{ id: string }>(`select public.create_enrollment($1, $2, $3) as id`, [funmi, await pkg("diamond-pro"), portHarcourt]))!.id;
    const rows = await all<{ month_index: number; due_date: string }>(
      `select month_index, due_date::text from public.installments where enrollment_id = $1 order by month_index`, [funmiEnrollment]);
    assert.equal(rows.length, 12);
    // each month is due by its last day
    assert.equal(rows[0].due_date, "2027-01-31");
    assert.equal(rows[1].due_date, "2027-02-28");
    assert.equal(rows[3].due_date, "2027-04-30");
    assert.equal(rows[9].due_date, "2027-10-31");
    // no payments in December: November and December are both due by 30 November
    assert.equal(rows[10].due_date, "2027-11-30");
    assert.equal(rows[11].due_date, "2027-11-30");
  });

  await test("an unfinished sign-up for a package is resumed, not doubled", async () => {
    await assert.rejects(db.query(`select public.create_enrollment($1, $2, $3)`, [funmi, await pkg("diamond-pro"), portHarcourt]), /ALREADY_ENROLLED/);
  });

  let ref1 = "";
  await test("first payment = ₦3,000 registration + ₦42,500 first month = ₦45,500", async () => {
    const p = await one<{ reference: string; amount_kobo: string; includes_registration: boolean; months: number }>(
      `select * from public.prepare_payment($1, $2, 1)`, [funmiEnrollment, funmi]);
    ref1 = p!.reference;
    assert.equal(Number(p!.amount_kobo), 4_550_000);
    assert.equal(p!.includes_registration, true);
    assert.match(ref1, /^LUX-\d{6}-[A-F0-9]{10}$/);
  });

  await test("prepare_payment refuses someone else's enrollment", async () => {
    await assert.rejects(db.query(`select * from public.prepare_payment($1, $2, 1)`, [funmiEnrollment, tunde]), /ENROLLMENT_NOT_FOUND/);
  });

  await test("finalize activates, splits fee from contribution, issues IDs", async () => {
    const r = (await one<{ r: Record<string, unknown> }>(`select public.finalize_payment($1, 4550000, now(), 'card', 123, 68250) as r`, [ref1]))!.r;
    assert.equal(r.activated, true);
    assert.equal(r.customer_code, "LUX-2027-000001");
    assert.equal(r.referral_code, "FUNMI2027");
    assert.equal(r.months_paid, 1);
    assert.equal(Number(r.balance_kobo), 46_750_000);
    const lines = await all<{ line_type: string; amount_kobo: string }>(
      `select line_type, amount_kobo from public.payment_lines where payment_id = $1 order by line_type`, [r.payment_id]);
    assert.deepEqual(lines.map((l) => [l.line_type, Number(l.amount_kobo)]), [["registration_fee", 300_000], ["contribution", 4_250_000]]);
    assert.match(String(r.receipt_number), /^RCP-\d{4}-000001$/);
  });

  await test("finalize is idempotent (webhook + callback race)", async () => {
    const r = (await one<{ r: Record<string, unknown> }>(`select public.finalize_payment($1, 4550000) as r`, [ref1]))!.r;
    assert.equal(r.processed, false);
    const c = await one<{ n: string }>(`select count(*) n from public.payment_lines where enrollment_id = $1`, [funmiEnrollment]);
    assert.equal(Number(c!.n), 2);
  });

  let tundeEnrollment = "";
  await test("referral code is validated and linked", async () => {
    await as("anon");
    const v = await one<{ referrer_name: string }>(`select * from public.validate_referral_code('funmi2027')`);
    assert.equal(v!.referrer_name, "Funmi A.");
    await as("service_role");
    await assert.rejects(db.query(`select public.create_enrollment($1, $2, $3, 'NOPE2027')`, [tunde, await pkg("gold"), portHarcourt]), /REFERRAL_INVALID/);
    tundeEnrollment = (await one<{ id: string }>(`select public.create_enrollment($1, $2, $3, 'funmi2027') as id`, [tunde, await pkg("gold"), portHarcourt]))!.id;
    const p = await one<{ reference: string; amount_kobo: string }>(`select * from public.prepare_payment($1, $2, 2)`, [tundeEnrollment, tunde]);
    assert.equal(Number(p!.amount_kobo), 300_000 + 2 * 2_250_000);
    const r = (await one<{ r: Record<string, unknown> }>(`select public.finalize_payment($1, $2) as r`, [p!.reference, p!.amount_kobo]))!.r;
    assert.equal(r.customer_code, "LUX-2027-000002");
    assert.equal(r.months_paid, 2);
  });

  await test("paying the remaining 11 months completes the package", async () => {
    const p = await one<{ reference: string; amount_kobo: string; months: number }>(`select * from public.prepare_payment($1, $2, 24)`, [funmiEnrollment, funmi]);
    assert.equal(p!.months, 11);
    assert.equal(Number(p!.amount_kobo), 11 * 4_250_000);
    const r = (await one<{ r: Record<string, unknown> }>(`select public.finalize_payment($1, $2) as r`, [p!.reference, p!.amount_kobo]))!.r;
    assert.equal(r.completed, true);
    assert.equal(Number(r.balance_kobo), 0);
    const e = await one<{ status: string; savings_return_status: string }>(`select status, savings_return_status from public.enrollments where id = $1`, [funmiEnrollment]);
    assert.equal(e!.status, "completed");
    assert.equal(e!.savings_return_status, "pending");
    await assert.rejects(db.query(`select * from public.prepare_payment($1, $2, 1)`, [funmiEnrollment, funmi]), /ENROLLMENT_CLOSED/);
  });

  await test("dedicated-account transfers of any amount are held as credit, then applied", async () => {
    let r = (await one<{ r: Record<string, unknown> }>(`select public.record_external_payment($1, 'DVA-1', 2000000, 'paystack_dva') as r`, [tunde]))!.r;
    assert.equal(r.months_paid, 0);
    assert.equal(r.needs_review, false);
    r = (await one<{ r: Record<string, unknown> }>(`select public.record_external_payment($1, 'DVA-2', 250000, 'paystack_dva') as r`, [tunde]))!.r;
    assert.equal(r.months_paid, 1);
    const e = await one<{ credit_kobo: string }>(`select credit_kobo from public.enrollments where id = $1`, [tundeEnrollment]);
    assert.equal(Number(e!.credit_kobo), 0);
    const sums = await all<{ reference: string; amount: string; lines: string }>(`
      select p.reference, p.amount_kobo amount, sum(l.amount_kobo) lines
      from public.payments p join public.payment_lines l on l.payment_id = p.id
      where p.enrollment_id = $1 group by p.reference, p.amount_kobo`, [tundeEnrollment]);
    for (const s of sums) assert.equal(Number(s.amount), Number(s.lines), `lines balance for ${s.reference}`);
    // a second webhook delivery for the same transfer changes nothing
    r = (await one<{ r: Record<string, unknown> }>(`select public.record_external_payment($1, 'DVA-2', 250000, 'paystack_dva') as r`, [tunde]))!.r;
    assert.equal(r.processed, false);
  });

  console.log("\nRow level security");

  await test("customers see only their own records", async () => {
    await as("authenticated", funmi);
    const e = await all(`select id from public.enrollments`);
    assert.equal(e.length, 1);
    const pays = await all(`select id from public.payment_overview`);
    assert.equal(pays.length, 2);
    const ov = await one<{ paid_count: number; outstanding_kobo: string }>(`select paid_count, outstanding_kobo from public.enrollment_overview`);
    assert.equal(ov!.paid_count, 12);
    assert.equal(Number(ov!.outstanding_kobo), 0);
    const other = await all(`select id from public.profiles where id <> $1`, [funmi]);
    assert.equal(other.length, 0);
  });

  await test("customers can edit contact details but not their role", async () => {
    await db.query(`update public.profiles set phone = '08030000000' where id = $1`, [funmi]);
    await assert.rejects(db.query(`update public.profiles set role = 'owner' where id = $1`, [funmi]), /permission denied/);
    await assert.rejects(db.query(`select * from public.prepare_payment($1, $2, 1)`, [funmiEnrollment, funmi]), /permission denied/);
    await assert.rejects(db.query(`select public.finalize_payment('x', 1)`), /permission denied/);
    await assert.rejects(db.query(`update public.payments set status = 'success'`), /permission denied/);
  });

  await test("customers see their referrals by first name only", async () => {
    const r = await all<{ first_name: string }>(`select * from public.my_referrals()`);
    assert.deepEqual(r.map((x) => x.first_name), ["Tunde"]);
  });

  await test("anonymous visitors can read the catalogue only", async () => {
    await as("anon");
    const p = await all(`select id from public.packages`);
    assert.equal(p.length, 10);
    await assert.rejects(db.query(`select id from public.enrollments`), /permission denied/);
    await assert.rejects(db.query(`select id from public.profiles`), /permission denied/);
  });

  await test("visitors see the Port Harcourt and Benin City hubs, nationwide delivery, the terms and contacts", async () => {
    const cps = await all<{ name: string; state: string | null; kind: string }>(`select name, state, kind from public.collection_points where is_active order by sort_order`);
    assert.deepEqual(cps.map((c) => [c.name, c.state, c.kind]), [
      ["Port Harcourt", "Rivers", "pickup"],
      ["Benin City", "Edo", "pickup"],
      ["Nationwide delivery", null, "delivery"],
    ]);
    const s = await one<{ terms_content: string; support_email: string; whatsapp_number: string }>(
      `select terms_content, support_email, whatsapp_number from public.app_settings`);
    assert.match(s!.terms_content, /## 22\. Official Contact Information/);
    assert.match(s!.terms_content, /on or before 30 November/);
    assert.doesNotMatch(s!.terms_content, /20 November/);
    assert.equal(s!.support_email, "luxuriateenterprise@gmail.com");
    assert.equal(s!.whatsapp_number, "07036928121");
  });

  await test("staff permissions are enforced", async () => {
    await as("authenticated", staff);
    const pays = await all<{ full_name: string }>(`select full_name from public.payment_overview`);
    assert.ok(pays.length >= 4);
    assert.ok(pays.every((p) => p.full_name), "payment rows carry customer names");
    await assert.rejects(db.query(`select * from public.procurement_totals(2027)`), /FORBIDDEN/);
    await assert.rejects(db.query(`update public.packages set monthly_amount_kobo = 1`).then((r) => {
      if (r.affectedRows === 0) throw new Error("permission denied (RLS filtered)");
    }), /permission denied/);
    await assert.rejects(db.query(`select public.record_manual_payment($1, 1, 'cash')`, [tundeEnrollment]), /FORBIDDEN/);
  });

  console.log("\nBack office");

  await test("admin overview adds up", async () => {
    await as("authenticated", owner);
    const o = (await one<{ o: Record<string, unknown> }>(`select public.admin_overview(2027) as o`))!.o;
    assert.equal(o.total_customers, 2);
    assert.equal(o.completed_customers, 1);
    assert.equal(o.active_contributors, 1);
    assert.equal(Number(o.registration_fees_kobo), 600_000);
    assert.equal(Number(o.contributions_kobo), 12 * 4_250_000 + 3 * 2_250_000);
    assert.equal(Number(o.outstanding_kobo), 9 * 2_250_000);
  });

  await test("procurement multiplies items by customers", async () => {
    const rows = await all<{ item_name: string; unit: string; total_quantity: string; customers: string }>(`select * from public.procurement_totals(2027)`);
    const rice = rows.find((r) => r.item_name === "Rice (50kg bag)")!;
    assert.equal(Number(rice.total_quantity), 2); // a 50kg bag each for Diamond Pro and Gold
    assert.equal(Number(rice.customers), 2);
    const oil = rows.find((r) => r.item_name === "Groundnut oil")!;
    assert.equal(Number(oil.total_quantity), 11); // 6 litres (Diamond Pro) + 5 litres (Gold)
    assert.equal(oil.unit, "litres");
  });

  await test("reports and leaderboard run", async () => {
    const m = await all<{ total_kobo: string }>(`select * from public.report_monthly_collections(extract(year from now())::int)`);
    assert.equal(m.length, 12);
    const total = m.reduce((s, r) => s + Number(r.total_kobo), 0);
    assert.equal(total, 4_550_000 + 11 * 4_250_000 + 4_800_000 + 2_250_000);
    const w = await all<{ total_kobo: string }>(`select * from public.report_collections_window(current_date, 12)`);
    assert.equal(w.length, 12);
    assert.equal(w.reduce((s, r) => s + Number(r.total_kobo), 0), total);
    const b = await all<{ package_name: string; customers: string }>(`select * from public.report_package_balances(2027)`);
    assert.equal(b.length, 10); // one row per 2027 package
    const l = await all<{ referral_code: string; referred_count: string }>(`select * from public.referral_leaderboard(2027)`);
    assert.equal(l[0].referral_code, "FUNMI2027");
    assert.equal(Number(l[0].referred_count), 1);
  });

  await test("fulfilment moves completed packages and logs it", async () => {
    const r = await all<{ email: string }>(`select * from public.set_fulfilment_status($1::uuid[], 'preparing')`, [[funmiEnrollment, tundeEnrollment]]);
    assert.equal(r.length, 1); // Tunde is not completed yet
    assert.equal(r[0].email, "funmi@example.com");
    await assert.rejects(db.query(`select * from public.set_fulfilment_status($1::uuid[], 'collection_scheduled')`, [[funmiEnrollment]]), /SCHEDULE_REQUIRED/);
    const s = await all(`select * from public.set_fulfilment_status($1::uuid[], 'collection_scheduled', now() + interval '3 days', 'Bring a bag')`, [[funmiEnrollment]]);
    assert.equal(s.length, 1);
    const again = await all(`select * from public.set_fulfilment_status($1::uuid[], 'collection_scheduled', now() + interval '3 days')`, [[funmiEnrollment]]);
    assert.equal(again.length, 0, "no duplicate notifications when status is unchanged");
    const log = await all(`select summary from public.activity_log where action = 'fulfilment.update'`);
    assert.equal(log.length, 2);
  });

  await test("savings return is marked paid once", async () => {
    const r = (await one<{ r: Record<string, unknown> }>(`select public.mark_savings_return_paid($1, 'TRF-889') as r`, [funmiEnrollment]))!.r;
    assert.equal(Number(r.savings_return_kobo), 10_000_000); // Diamond Pro: ₦100,000 back
    await assert.rejects(db.query(`select public.mark_savings_return_paid($1)`, [funmiEnrollment]), /SAVINGS_NOT_PENDING/);
  });

  await test("owner can record an offline payment with a note", async () => {
    await assert.rejects(db.query(`select public.record_manual_payment($1, 1, '')`, [tundeEnrollment]), /NOTE_REQUIRED/);
    const r = (await one<{ r: Record<string, unknown> }>(`select public.record_manual_payment($1, 1, 'Paid cash at Lekki hub') as r`, [tundeEnrollment]))!.r;
    assert.equal(r.months_paid, 1);
    const log = await one<{ actor_name: string }>(`select actor_name from public.activity_log where action = 'payment.manual'`);
    assert.equal(log!.actor_name, "Adaeze Okafor");
  });

  await test("installment states and reminder candidates", async () => {
    const states = await all<{ state: string }>(`select state from public.installment_overview where enrollment_id = $1 order by month_index`, [tundeEnrollment]);
    assert.equal(states.filter((s) => s.state === "paid").length, 4);
    await as("service_role");
    await all(`select * from public.reminder_candidates()`);
  });

  console.log("\nRegistration only and package changes");

  await as("postgres");
  const kemi = await mkUser("kemi@example.com", "Kemi Ola");
  let kemiEnrollment = "";

  await test("the registration fee can be paid on its own and opens the account", async () => {
    await as("service_role");
    kemiEnrollment = (await one<{ id: string }>(`select public.create_enrollment($1, $2, $3) as id`, [kemi, await pkg("bronze"), portHarcourt]))!.id;
    const p = await one<{ reference: string; amount_kobo: string; includes_registration: boolean; months: number }>(
      `select * from public.prepare_payment($1, $2, 0)`, [kemiEnrollment, kemi]);
    assert.equal(Number(p!.amount_kobo), 300_000);
    assert.equal(p!.includes_registration, true);
    assert.equal(Number(p!.months), 0);
    const r = (await one<{ r: Record<string, unknown> }>(`select public.finalize_payment($1, 300000) as r`, [p!.reference]))!.r;
    assert.equal(r.activated, true);
    assert.equal(r.months_paid, 0);
    assert.equal(r.needs_review, false);
    assert.match(String(r.customer_code), /^LUX-2027-\d{6}$/);
    const lines = await all<{ line_type: string; amount_kobo: string }>(
      `select line_type, amount_kobo from public.payment_lines where payment_id = $1`, [r.payment_id]);
    assert.deepEqual(lines.map((l) => [l.line_type, Number(l.amount_kobo)]), [["registration_fee", 300_000]]);
    const e = await one<{ status: string; paid: number }>(
      `select e.status, (select count(*) from public.installments i where i.enrollment_id = e.id and i.paid_at is not null)::int as paid
       from public.enrollments e where e.id = $1`, [kemiEnrollment]);
    assert.equal(e!.status, "active");
    assert.equal(Number(e!.paid), 0);
  });

  await test("procurement narrows to one package and to customers who have paid a month", async () => {
    await as("authenticated", owner);
    const oilOf = (rows: { item_name: string; total_quantity: string; customers: string }[]) => rows.find((r) => r.item_name === "Groundnut oil");
    const everyone = await all<{ item_name: string; total_quantity: string; customers: string }>(`select * from public.procurement_totals(2027)`);
    assert.equal(Number(oilOf(everyone)!.total_quantity), 14); // litres: 6 Diamond Pro + 5 Gold + 3 Bronze (registration only)
    const paying = await all<{ item_name: string; total_quantity: string; customers: string }>(
      `select * from public.procurement_totals(2027, array['active','completed']::public.enrollment_status[], null, 1)`);
    assert.equal(Number(oilOf(paying)!.total_quantity), 11);
    const bronze = await all<{ item_name: string; total_quantity: string; customers: string }>(
      `select * from public.procurement_totals(2027, array['active','completed']::public.enrollment_status[], $1::uuid)`, [await pkg("bronze")]);
    assert.equal(Number(oilOf(bronze)!.total_quantity), 3);
    assert.equal(Number(oilOf(bronze)!.customers), 1);
    const bronzePaying = await all(
      `select * from public.procurement_totals(2027, array['active','completed']::public.enrollment_status[], $1::uuid, 1)`, [await pkg("bronze")]);
    assert.equal(bronzePaying.length, 0);
  });

  await test("once registered, a payment must include at least one month", async () => {
    await as("service_role");
    await assert.rejects(db.query(`select * from public.prepare_payment($1, $2, 0)`, [kemiEnrollment, kemi]), /INVALID_MONTHS/);
  });

  await test("customers can't change their package through the API directly", async () => {
    const silver = await pkg("silver");
    await as("authenticated", kemi);
    await assert.rejects(db.query(`select public.change_enrollment_package($1, $2, $3)`, [kemiEnrollment, kemi, silver]), /permission denied/);
  });

  await test("before the first month a customer can move package and keep their registration", async () => {
    await as("service_role");
    const gold = await pkg("gold");
    await assert.rejects(db.query(`select public.change_enrollment_package($1, $2, $3)`, [kemiEnrollment, tunde, gold]), /ENROLLMENT_NOT_FOUND/);
    const r = (await one<{ r: Record<string, unknown> }>(`select public.change_enrollment_package($1, $2, $3) as r`, [kemiEnrollment, kemi, gold]))!.r;
    assert.equal(r.from_package, "Bronze");
    assert.equal(r.to_package, "Gold");
    const e = await one<{ package_id: string; monthly_amount_kobo: string; registration_paid_at: string | null }>(
      `select package_id, monthly_amount_kobo, registration_paid_at from public.enrollments where id = $1`, [kemiEnrollment]);
    assert.equal(e!.package_id, gold);
    assert.equal(Number(e!.monthly_amount_kobo), 2_250_000);
    assert.ok(e!.registration_paid_at, "the registration fee stays paid");
    const inst = await all<{ amount_kobo: string }>(`select amount_kobo from public.installments where enrollment_id = $1`, [kemiEnrollment]);
    assert.equal(inst.length, 12);
    assert.ok(inst.every((i) => Number(i.amount_kobo) === 2_250_000));
    const p = await one<{ amount_kobo: string; includes_registration: boolean }>(`select * from public.prepare_payment($1, $2, 1)`, [kemiEnrollment, kemi]);
    assert.equal(Number(p!.amount_kobo), 2_250_000, "no second registration fee");
    assert.equal(p!.includes_registration, false);
  });

  await test("an upgrade after paying moves the money to the new package and the customer tops up", async () => {
    const p = await one<{ reference: string; amount_kobo: string }>(`select * from public.prepare_payment($1, $2, 1)`, [kemiEnrollment, kemi]);
    const paid = (await one<{ r: Record<string, unknown> }>(`select public.finalize_payment($1, $2) as r`, [p!.reference, p!.amount_kobo]))!.r;
    assert.equal(paid.months_paid, 1, "one month of Gold (₦22,500) paid");
    const r = (await one<{ r: Record<string, unknown> }>(`select public.change_enrollment_package($1, $2, $3) as r`, [kemiEnrollment, kemi, await pkg("platinum")]))!.r;
    assert.equal(r.direction, "upgrade");
    assert.equal(Number(r.months_covered), 0, "₦22,500 doesn't cover a ₦26,500 month");
    assert.equal(Number(r.credit_kobo), 2_250_000, "so it is held as credit");
    const e = await one<{ monthly_amount_kobo: string; credit_kobo: string; status: string; customer_code: string | null }>(
      `select monthly_amount_kobo, credit_kobo, status, customer_code from public.enrollments where id = $1`, [kemiEnrollment]);
    assert.equal(Number(e!.monthly_amount_kobo), 2_650_000);
    assert.equal(e!.status, "active", "still an active plan");
    assert.ok(e!.customer_code, "keeps the customer ID");
    const top = await one<{ amount_kobo: string }>(`select * from public.prepare_payment($1, $2, 1)`, [kemiEnrollment, kemi]);
    assert.equal(Number(top!.amount_kobo), 400_000, "only the ₦4,000 difference to finish month 1");
    const ev = await one<{ title: string }>(`select title from public.enrollment_events where enrollment_id = $1 and kind = 'package_changed' order by created_at desc limit 1`, [kemiEnrollment]);
    assert.equal(ev!.title, "Upgraded to Platinum");
  });

  await test("a downgrade covers more months of the cheaper package, with the rest as credit", async () => {
    const r = (await one<{ r: Record<string, unknown> }>(`select public.change_enrollment_package($1, $2, $3) as r`, [kemiEnrollment, kemi, await pkg("bronze")]))!.r;
    assert.equal(r.direction, "downgrade");
    assert.equal(Number(r.months_covered), 2, "₦22,500 pays two ₦10,500 months");
    assert.equal(Number(r.credit_kobo), 150_000);
    const inst = await all<{ month_index: number; paid: boolean; amount_kobo: string; due_date: string }>(
      `select month_index, paid_at is not null as paid, amount_kobo, due_date::text from public.installments where enrollment_id = $1 order by month_index`, [kemiEnrollment]);
    assert.equal(inst.length, 12);
    assert.deepEqual(inst.slice(0, 3).map((i) => i.paid), [true, true, false]);
    assert.ok(inst.every((i) => Number(i.amount_kobo) === 1_050_000));
    assert.equal(inst[11].due_date, "2027-11-30", "December is still paid with November");
  });

  await test("a change is refused once the money would cover the whole new package, or after six months", async () => {
    await as("postgres");
    const wale = await mkUser("wale@example.com", "Wale Ade");
    await as("service_role");
    const enr = (await one<{ id: string }>(`select public.create_enrollment($1, $2, $3) as id`, [wale, await pkg("gold"), portHarcourt]))!.id;
    await as("postgres");
    await db.query(`update public.enrollments set status = 'active' where id = $1`, [enr]);
    await db.query(`update public.installments set paid_at = now() where enrollment_id = $1 and month_index <= 6`, [enr]);
    await as("service_role");
    // six Gold months (₦135,000) is more than all of Student (₦102,000)
    await assert.rejects(db.query(`select public.change_enrollment_package($1, $2, $3)`, [enr, wale, await pkg("student")]), /PAID_TOO_MUCH/);
    await as("postgres");
    await db.query(`create or replace function public.lagos_today() returns date language sql stable set search_path = '' as $f$ select date '2027-07-01' $f$`);
    try {
      await as("service_role");
      await assert.rejects(db.query(`select public.change_enrollment_package($1, $2, $3)`, [enr, wale, await pkg("diamond")]), /CHANGE_WINDOW_CLOSED/);
    } finally {
      await as("postgres");
      await db.query(`create or replace function public.lagos_today() returns date language sql stable set search_path = '' as $f$ select (now() at time zone 'Africa/Lagos')::date $f$`);
    }
  });

  console.log("\nRegistration on its own (membership)");

  await as("postgres");
  const ade = await mkUser("ade@example.com", "Ade Bello");

  await test("the registration fee alone opens the account and issues a customer ID", async () => {
    await as("service_role");
    const p = await one<{ reference: string; amount_kobo: string; months: number; includes_registration: boolean }>(
      `select * from public.prepare_registration_payment($1)`, [ade]);
    assert.equal(Number(p!.amount_kobo), 300_000);
    assert.equal(Number(p!.months), 0);
    assert.equal(p!.includes_registration, true);
    const r = (await one<{ r: Record<string, unknown> }>(`select public.finalize_payment($1, 300000) as r`, [p!.reference]))!.r;
    assert.equal(r.kind, "registration");
    assert.equal(r.activated, true);
    assert.equal(r.enrollment_id, null);
    assert.equal(r.needs_review, false);
    assert.match(String(r.customer_code), /^LUX-2027-\d{6}$/);
    const pr = await one<{ registration_paid_at: string | null; customer_code: string }>(
      `select registration_paid_at, customer_code from public.profiles where id = $1`, [ade]);
    assert.ok(pr!.registration_paid_at);
    assert.equal(pr!.customer_code, r.customer_code);
    const again = (await one<{ r: Record<string, unknown> }>(`select public.finalize_payment($1, 300000) as r`, [p!.reference]))!.r;
    assert.equal(again.processed, false, "webhook and callback can both arrive");
    await assert.rejects(db.query(`select * from public.prepare_registration_payment($1)`, [ade]), /ALREADY_REGISTERED/);
  });

  await test("a member joins a package later without paying the fee again, and keeps their ID", async () => {
    const code = (await one<{ customer_code: string }>(`select customer_code from public.profiles where id = $1`, [ade]))!.customer_code;
    const enr = (await one<{ id: string }>(`select public.create_enrollment($1, $2, $3) as id`, [ade, await pkg("silver"), portHarcourt]))!.id;
    const e = await one<{ registration_fee_kobo: string }>(`select registration_fee_kobo from public.enrollments where id = $1`, [enr]);
    assert.equal(Number(e!.registration_fee_kobo), 0);
    const p = await one<{ reference: string; amount_kobo: string; includes_registration: boolean }>(
      `select * from public.prepare_payment($1, $2, 1)`, [enr, ade]);
    assert.equal(Number(p!.amount_kobo), 1_450_000, "Silver's first month only");
    assert.equal(p!.includes_registration, false);
    const r = (await one<{ r: Record<string, unknown> }>(`select public.finalize_payment($1, $2) as r`, [p!.reference, p!.amount_kobo]))!.r;
    assert.equal(r.activated, true);
    assert.equal(r.customer_code, code);
    assert.equal(r.months_paid, 1);
  });

  await test("registration paid with a first month makes the customer a member too", async () => {
    const f = await one<{ registration_paid_at: string | null; customer_code: string }>(
      `select registration_paid_at, customer_code from public.profiles where id = $1`, [funmi]);
    assert.ok(f!.registration_paid_at);
    assert.equal(f!.customer_code, "LUX-2027-000001");
    const enr = (await one<{ id: string }>(`select public.create_enrollment($1, $2, $3) as id`, [funmi, await pkg("student"), portHarcourt]))!.id;
    const e = await one<{ registration_fee_kobo: string }>(`select registration_fee_kobo from public.enrollments where id = $1`, [enr]);
    assert.equal(Number(e!.registration_fee_kobo), 0, "no second registration fee on a second package");
  });

  await test("registration-only payments show in the books and on the customer's own records", async () => {
    await as("authenticated", owner);
    const pay = await one<{ package_name: string; cycle_year: number; registration_kobo: string; customer_code: string }>(
      `select package_name, cycle_year, registration_kobo, customer_code from public.payment_overview where user_id = $1 and enrollment_id is null`, [ade]);
    assert.equal(pay!.package_name, "Registration");
    assert.equal(Number(pay!.cycle_year), 2027);
    assert.equal(Number(pay!.registration_kobo), 300_000);
    const m = await one<{ plans: number }>(`select plans from public.member_overview where id = $1`, [ade]);
    assert.equal(Number(m!.plans), 1);
    await as("authenticated", ade);
    const own = await all(`select id from public.payment_lines`);
    assert.equal(own.length, 2, "the registration line and the Silver contribution");
  });

  await test("an unfinished package sign-up never charges the fee again once the customer registers", async () => {
    await as("postgres");
    const tola = await mkUser("tola@example.com", "Tola Ade");
    await as("service_role");
    const enr = (await one<{ id: string }>(`select public.create_enrollment($1, $2, $3) as id`, [tola, await pkg("bronze"), portHarcourt]))!.id;
    const before = await one<{ registration_fee_kobo: string }>(`select registration_fee_kobo from public.enrollments where id = $1`, [enr]);
    assert.equal(Number(before!.registration_fee_kobo), 300_000, "not a member yet");
    const reg = await one<{ reference: string }>(`select * from public.prepare_registration_payment($1)`, [tola]);
    await one(`select public.finalize_payment($1, 300000) as r`, [reg!.reference]);
    const p = await one<{ amount_kobo: string; includes_registration: boolean }>(`select * from public.prepare_payment($1, $2, 1)`, [enr, tola]);
    assert.equal(Number(p!.amount_kobo), 1_050_000, "Bronze's first month, no second fee");
    assert.equal(p!.includes_registration, false);
  });

  await test("the November reminder covers November and December together", async () => {
    await as("postgres");
    const bayo = await mkUser("bayo@example.com", "Bayo Ade");
    await as("service_role");
    const enr = (await one<{ id: string }>(`select public.create_enrollment($1, $2, $3) as id`, [bayo, await pkg("bronze"), portHarcourt]))!.id;
    await as("postgres");
    // pretend January to October are paid and the plan is live, then look from 28 November
    await db.query(`update public.enrollments set status = 'active' where id = $1`, [enr]);
    await db.query(`update public.installments set paid_at = now() where enrollment_id = $1 and month_index <= 10`, [enr]);
    await db.query(`create or replace function public.lagos_today() returns date language sql stable set search_path = '' as $f$ select date '2027-11-28' $f$`);
    try {
      await as("service_role");
      const r = await one<{ kind: string; amount_kobo: string; months_in_payment: number; through_month: string; due_date: string }>(
        `select kind, amount_kobo, months_in_payment, through_month::text, due_date::text from public.reminder_candidates() where enrollment_id = $1`, [enr]);
      assert.equal(r!.kind, "reminder");
      assert.equal(r!.due_date, "2027-11-30");
      assert.equal(Number(r!.months_in_payment), 2);
      assert.equal(r!.through_month, "2027-12-01");
      assert.equal(Number(r!.amount_kobo), 2_100_000, "Bronze's November and December");
      const due = await all<{ state: string }>(`select state from public.installment_overview where enrollment_id = $1 and month_index > 10`, [enr]);
      assert.deepEqual(due.map((d) => d.state), ["due", "due"], "December is due in November");
    } finally {
      await as("postgres");
      await db.query(`create or replace function public.lagos_today() returns date language sql stable set search_path = '' as $f$ select (now() at time zone 'Africa/Lagos')::date $f$`);
    }
  });

  await test("the registration fee is set once in Settings and package pages follow it", async () => {
    await as("postgres");
    await db.query(`update public.app_settings set registration_fee_kobo = 350000 where id = 1`);
    const p = await one<{ registration_fee_kobo: string }>(`select registration_fee_kobo from public.packages where slug = 'gold' and cycle_year = 2027`);
    assert.equal(Number(p!.registration_fee_kobo), 350_000);
    await db.query(`update public.app_settings set registration_fee_kobo = 300000 where id = 1`);
  });

  await test("both welcome emails invite members to the WhatsApp group, once", async () => {
    await as("postgres");
    const rows = await all<{ key: string; body: string }>(`select key, body from public.email_templates where body like '%chat.whatsapp.com/%' order by key`);
    assert.deepEqual(rows.map((r) => r.key), ["member_welcome", "welcome"]);
    for (const r of rows) assert.equal(r.body.match(/\n\n\[\[Join the WhatsApp group\|https:\/\/chat\.whatsapp\.com\/[^\]\s]+\]\]\n\n/g)?.length, 1, r.key);
    await as("service_role");
  });

  await test("nationwide delivery names the customer's state on the plan", async () => {
    await as("postgres");
    const ngozi = await mkUser("ngozi@example.com", "Ngozi Eze");
    await as("service_role");
    const delivery = "00000000-0000-4000-8000-000000000108";
    const enr = (await one<{ id: string }>(`select public.create_enrollment($1, $2, $3) as id`, [ngozi, await pkg("silver"), delivery]))!.id;
    await db.query(`update public.enrollments set delivery_state = 'Lagos' where id = $1`, [enr]);
    const e = await one<{ collection_point_name: string; collection_point_address: string; collection_point_kind: string; delivery_state: string }>(
      `select collection_point_name, collection_point_address, collection_point_kind, delivery_state from public.enrollment_overview where id = $1`, [enr]);
    assert.equal(e!.collection_point_name, "Nationwide delivery · Lagos");
    assert.equal(e!.collection_point_address, "Home delivery to Lagos");
    assert.equal(e!.collection_point_kind, "delivery");
    const ph = await one<{ collection_point_kind: string; collection_point_name: string }>(
      `select collection_point_kind, collection_point_name from public.enrollment_overview where id = $1`, [funmiEnrollment]);
    assert.deepEqual([ph!.collection_point_kind, ph!.collection_point_name], ["pickup", "Port Harcourt"]);
  });

  await test("contact messages are private to staff who can see customers", async () => {
    await as("service_role");
    await db.query(`insert into public.contact_messages (full_name, email, topic, message) values ('Ada Obi', 'ada@example.com', 'delivery', 'Do you deliver to Kano?')`);
    await as("anon");
    await assert.rejects(db.query(`select id from public.contact_messages`), /permission denied/);
    await assert.rejects(db.query(`insert into public.contact_messages (full_name, email, message) values ('x y', 'x@y.z', 'hello there')`), /permission denied/);
    await as("authenticated", funmi);
    assert.equal((await all(`select id from public.contact_messages`)).length, 0, "customers see none");
    await as("authenticated", owner);
    assert.equal((await all(`select id from public.contact_messages`)).length, 1, "the owner sees them");
  });

  console.log("\nSeveral packages and quantities");

  await as("postgres");
  const bisi = await mkUser("bisi@example.com", "Bisi Cole");
  const STUDENT = 850_000;
  let bisiFive = "";
  const planOf = async (id: string) =>
    (await one<{ package_name: string; quantity: number; monthly_amount_kobo: string; savings_return_kobo: string; total_kobo: string; status: string; customer_code: string }>(
      `select package_name, quantity, monthly_amount_kobo, savings_return_kobo, total_kobo, status, customer_code from public.enrollment_overview where id = $1`, [id]))!;

  await test("5 × Student is one plan at five times the price, savings return and food", async () => {
    await as("service_role");
    const unit = (await one<{ monthly_amount_kobo: string; savings_return_kobo: string }>(
      `select monthly_amount_kobo, savings_return_kobo from public.packages where id = $1`, [await pkg("student")]))!;
    assert.equal(Number(unit.monthly_amount_kobo), STUDENT);
    for (const bad of [0, -1, 51]) {
      await assert.rejects(db.query(`select public.create_enrollment($1, $2, $3, null, $4)`, [bisi, await pkg("student"), portHarcourt, bad]), /INVALID_QUANTITY/);
    }
    bisiFive = (await one<{ id: string }>(`select public.create_enrollment($1, $2, $3, null, 5) as id`, [bisi, await pkg("student"), portHarcourt]))!.id;
    const e = await planOf(bisiFive);
    assert.equal(e.package_name, "5 × Student");
    assert.equal(e.quantity, 5);
    assert.equal(Number(e.monthly_amount_kobo), 5 * STUDENT);
    assert.equal(Number(e.savings_return_kobo), 5 * Number(unit.savings_return_kobo));
    assert.equal(Number(e.total_kobo), 12 * 5 * STUDENT);
    const inst = await all<{ amount_kobo: string; due_date: string }>(`select amount_kobo, due_date::text from public.installments where enrollment_id = $1 order by month_index`, [bisiFive]);
    assert.equal(inst.length, 12);
    assert.ok(inst.every((i) => Number(i.amount_kobo) === 5 * STUDENT));
    assert.deepEqual([inst[1].due_date, inst[11].due_date], ["2027-02-28", "2027-11-30"]);
  });

  await test("the quantity can change until the first payment, then it is fixed", async () => {
    await assert.rejects(db.query(`select public.set_enrollment_quantity($1, $2, 2)`, [bisiFive, tunde]), /ENROLLMENT_NOT_FOUND/);
    await db.query(`select public.set_enrollment_quantity($1, $2, 3)`, [bisiFive, bisi]);
    const three = await planOf(bisiFive);
    assert.deepEqual([three.package_name, Number(three.monthly_amount_kobo)], ["3 × Student", 3 * STUDENT]);
    await db.query(`select public.set_enrollment_quantity($1, $2, 5)`, [bisiFive, bisi]);

    const p = await one<{ reference: string; amount_kobo: string }>(`select * from public.prepare_payment($1, $2, 1)`, [bisiFive, bisi]);
    assert.equal(Number(p!.amount_kobo), 300_000 + 5 * STUDENT, "one registration fee, five first months");
    const r = (await one<{ r: Record<string, unknown> }>(`select public.finalize_payment($1, $2) as r`, [p!.reference, p!.amount_kobo]))!.r;
    assert.equal(r.package_name, "5 × Student", "the receipt and emails name the quantity");
    assert.equal(r.months_paid, 1);
    assert.equal(Number(r.balance_kobo), 11 * 5 * STUDENT);
    assert.equal(r.needs_review, false);
    await assert.rejects(db.query(`select public.set_enrollment_quantity($1, $2, 1)`, [bisiFive, bisi]), /QUANTITY_LOCKED/);
  });

  let bisiGold = "";
  await test("a customer can hold several packages, and the same one twice, for one registration fee", async () => {
    bisiGold = (await one<{ id: string }>(`select public.create_enrollment($1, $2, $3) as id`, [bisi, await pkg("gold"), portHarcourt]))!.id;
    const again = (await one<{ id: string }>(`select public.create_enrollment($1, $2, $3) as id`, [bisi, await pkg("student"), portHarcourt]))!.id;
    await assert.rejects(db.query(`select public.create_enrollment($1, $2, $3)`, [bisi, await pkg("student"), portHarcourt]), /ALREADY_ENROLLED/);
    const codes = new Set<string>();
    for (const [id, monthly] of [[bisiGold, 2_250_000], [again, STUDENT]] as const) {
      const p = await one<{ reference: string; amount_kobo: string; includes_registration: boolean }>(`select * from public.prepare_payment($1, $2, 1)`, [id, bisi]);
      assert.equal(Number(p!.amount_kobo), monthly, "no second registration fee");
      await db.query(`select public.finalize_payment($1, $2)`, [p!.reference, p!.amount_kobo]);
      codes.add((await planOf(id)).customer_code);
    }
    codes.add((await planOf(bisiFive)).customer_code);
    assert.equal(codes.size, 3, "each plan has its own ID");
    await as("authenticated", bisi);
    const mine = await all<{ package_name: string }>(`select package_name from public.enrollment_overview order by created_at`);
    assert.deepEqual(mine.map((m) => m.package_name), ["5 × Student", "Gold", "Student"]);
    const named = await all<{ package_name: string }>(`select distinct package_name from public.payment_overview order by package_name`);
    assert.deepEqual(named.map((m) => m.package_name), ["5 × Student", "Gold", "Student"]);
    await as("service_role");
  });

  await test("the whole year can be paid at once, from the first payment", async () => {
    await as("postgres");
    const dele = await mkUser("dele@example.com", "Dele Sho");
    await as("service_role");
    const id = (await one<{ id: string }>(`select public.create_enrollment($1, $2, $3, null, 2) as id`, [dele, await pkg("student"), portHarcourt]))!.id;
    const p = await one<{ reference: string; amount_kobo: string; months: number }>(`select * from public.prepare_payment($1, $2, 12)`, [id, dele]);
    assert.equal(Number(p!.months), 12);
    assert.equal(Number(p!.amount_kobo), 300_000 + 12 * 2 * STUDENT);
    const r = (await one<{ r: Record<string, unknown> }>(`select public.finalize_payment($1, $2) as r`, [p!.reference, p!.amount_kobo]))!.r;
    assert.deepEqual([r.activated, r.completed, r.months_paid, Number(r.balance_kobo), r.needs_review], [true, true, 12, 0, false]);
    assert.equal((await planOf(id)).status, "completed");
  });

  // the steps startPlansPayment and confirmPayment take, on the database alone
  await test("different packages can be paid for together, with one registration fee", async () => {
    await as("postgres");
    const ngozi = await mkUser("ngozi@example.com", "Ngozi Obi");
    await as("service_role");
    type P = { payment_id: string; reference: string; amount_kobo: string; includes_registration: boolean };
    const plans: { id: string; monthly: number }[] = [];
    for (const [slug, quantity, monthly] of [["student", 1, STUDENT], ["gold", 2, 2 * 2_250_000], ["bronze", 1, 1_050_000]] as const) {
      plans.push({ id: (await one<{ id: string }>(`select public.create_enrollment($1, $2, $3, null, $4) as id`, [ngozi, await pkg(slug), portHarcourt, quantity]))!.id, monthly });
    }
    const parts: { reference: string; amount: number }[] = [];
    for (const [i, plan] of plans.entries()) {
      const p = (await one<P>(`select * from public.prepare_payment($1, $2, 3)`, [plan.id, ngozi]))!;
      assert.equal(Number(p.amount_kobo), 300_000 + 3 * plan.monthly, "on its own, each plan would ask for the fee");
      const amount = Number(p.amount_kobo) - (i > 0 ? 300_000 : 0);
      if (i > 0) {
        await db.query(`update public.payments set expected_amount_kobo = $2, amount_kobo = $2, includes_registration = false where id = $1`, [p.payment_id, amount]);
      }
      parts.push({ reference: p.reference, amount });
    }
    assert.equal(parts.reduce((t, p) => t + p.amount, 0), 300_000 + 3 * plans.reduce((t, p) => t + p.monthly, 0));
    const pay = async (p: (typeof parts)[number]) =>
      (await one<{ r: Record<string, unknown> }>(`select public.finalize_payment($1, $2) as r`, [p.reference, p.amount]))!.r;
    for (const p of parts) {
      const r = await pay(p);
      assert.deepEqual([r.processed, r.activated, r.months_paid, r.needs_review], [true, true, 3, false]);
    }
    for (const p of parts) assert.equal((await pay(p)).processed, false, "confirming again changes nothing");
    const after = await Promise.all(plans.map((p) => planOf(p.id)));
    assert.deepEqual(after.map((e) => [e.package_name, e.status]), [["Student", "active"], ["2 × Gold", "active"], ["Bronze", "active"]]);
    assert.equal(new Set(after.map((e) => e.customer_code)).size, 3, "each plan has its own ID");
    const fees = await all<{ n: string }>(`select count(*) n from public.payments where user_id = $1 and includes_registration and status = 'success'`, [ngozi]);
    assert.equal(Number(fees[0].n), 1, "one registration fee");
  });

  await test("the buying list counts every package in a quantity", async () => {
    await as("authenticated", owner);
    const rows = await all<{ item_name: string; unit: string; total_quantity: string; customers: string; breakdown: { per_customer: number; customers: number; quantity: number }[] }>(
      `select * from public.procurement_totals(2027, array['active','completed']::public.enrollment_status[], $1::uuid)`, [await pkg("student")]);
    const plans = await one<{ n: string }>(
      `select sum(quantity) n from public.enrollments where package_id = $1 and status in ('active','completed')`, [await pkg("student")]);
    assert.ok(Number(plans!.n) >= 8, "5 + 1 for Bisi and 2 for Dele at least");
    for (const r of rows) {
      const b = r.breakdown[0];
      assert.equal(Number(r.customers), Number(plans!.n));
      assert.equal(Number(b.per_customer) * Number(b.customers), Number(r.total_quantity), r.item_name);
    }
    await as("service_role");
  });

  await test("changing package keeps the quantity and reconciles at the multiplied price", async () => {
    // one month of 5 × Student paid; 5 × Bronze costs more, so it's held as credit
    const r = (await one<{ r: Record<string, unknown> }>(`select public.change_enrollment_package($1, $2, $3) as r`, [bisiFive, bisi, await pkg("bronze")]))!.r;
    assert.equal(r.to_package, "5 × Bronze");
    assert.equal(r.direction, "upgrade");
    assert.equal(Number(r.months_covered), 0);
    assert.equal(Number(r.credit_kobo), 5 * STUDENT);
    const e = await planOf(bisiFive);
    assert.deepEqual([e.package_name, e.quantity, Number(e.monthly_amount_kobo)], ["5 × Bronze", 5, 5 * 1_050_000]);
    // and it can land on a package the customer already has
    const g = (await one<{ r: Record<string, unknown> }>(`select public.change_enrollment_package($1, $2, $3) as r`, [bisiGold, bisi, await pkg("student")]))!.r;
    assert.equal(g.to_package, "Student");
  });

  await test("customers can't set quantities through the API directly", async () => {
    await as("authenticated", bisi);
    await assert.rejects(db.query(`select public.set_enrollment_quantity($1, $2, 1)`, [bisiFive, bisi]), /permission denied/);
    await assert.rejects(db.query(`update public.enrollments set quantity = 1 where id = $1`, [bisiFive]), /permission denied/);
    await assert.rejects(db.query(`select public.create_enrollment($1, $2, $3, null, 5)`, [bisi, await pkg("gold"), portHarcourt]), /permission denied/);
  });

  console.log(`\n\x1b[32m${passed} database tests passed.\x1b[0m\n`);
  await db.close();
}

main().catch((err) => {
  console.error("\n", err);
  process.exit(1);
});
