-- ============================================================================
-- Several packages per customer, and more than one of the same package
-- (asked for on 2026-12-15):
--
--   1. A plan has a quantity. "5 × Student" is one plan: five times the monthly
--      price, five times the food and five times any savings return. The plan's
--      own amounts already drive payments, reminders, receipts and reports, so
--      they are stored multiplied and everything that adds money stays as it is.
--   2. The "one plan per package" rule goes. A customer can join any number of
--      packages, and join the same one again later. Only an unfinished sign-up
--      stays unique per package, so coming back resumes it.
--   3. Names read "5 × Student" wherever a plan is named: dashboard, admin
--      lists, receipts and emails.
--
-- Paying one month, several, or the whole year at once needs nothing here:
-- prepare_payment already takes any number of months.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Quantity
-- ---------------------------------------------------------------------------
alter table public.enrollments
  add column if not exists quantity integer not null default 1;
alter table public.enrollments drop constraint if exists enrollments_quantity_check;
alter table public.enrollments
  add constraint enrollments_quantity_check check (quantity between 1 and 50);

-- The most of one package a single plan can hold. The website also asks for it
-- to know this migration is in: until it is, the quantity picker stays hidden.
create or replace function public.max_plan_quantity()
returns integer
language sql
immutable
set search_path = ''
as $$ select 50 $$;

revoke execute on function public.max_plan_quantity() from public, anon, authenticated;
grant execute on function public.max_plan_quantity() to service_role;

-- "Student", or "5 × Student". The views run as the person reading them, so
-- signed-in users need to be able to call it.
create or replace function public.plan_label(p_name text, p_quantity integer)
returns text
language sql
immutable
set search_path = ''
as $$ select case when coalesce(p_quantity, 1) > 1 then p_quantity::text || ' × ' || p_name else p_name end $$;

revoke execute on function public.plan_label(text, integer) from public, anon;
grant execute on function public.plan_label(text, integer) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Any number of plans; one unfinished sign-up per package
-- ---------------------------------------------------------------------------
drop index if exists public.enrollments_one_open_per_package;
create unique index if not exists enrollments_one_unfinished_per_package
  on public.enrollments (user_id, package_id) where status = 'pending_payment';

drop function if exists public.create_enrollment(uuid, uuid, uuid, text);
create function public.create_enrollment(
  p_user_id uuid,
  p_package_id uuid,
  p_collection_point_id uuid,
  p_referral_code text default null,
  p_quantity integer default 1
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pkg public.packages%rowtype;
  pr public.profiles%rowtype;
  v_quantity integer := coalesce(p_quantity, 1);
  v_monthly bigint;
  v_fee bigint;
  v_ref_id uuid;
  v_id uuid;
  v_period date;
  i integer;
begin
  if v_quantity < 1 or v_quantity > public.max_plan_quantity() then
    raise exception 'INVALID_QUANTITY' using errcode = 'P0001';
  end if;
  select * into v_pkg from public.packages where id = p_package_id;
  if not found then
    raise exception 'PACKAGE_NOT_FOUND' using errcode = 'P0001';
  end if;
  if not v_pkg.is_open then
    raise exception 'PACKAGE_CLOSED' using errcode = 'P0001';
  end if;
  if p_collection_point_id is null
     or not exists (select 1 from public.collection_points where id = p_collection_point_id and is_active) then
    raise exception 'COLLECTION_POINT_INVALID' using errcode = 'P0001';
  end if;
  -- an unfinished sign-up for this package is picked up again, not doubled
  if exists (
    select 1 from public.enrollments
    where user_id = p_user_id and package_id = p_package_id and status = 'pending_payment'
  ) then
    raise exception 'ALREADY_ENROLLED' using errcode = 'P0001';
  end if;

  v_monthly := v_pkg.monthly_amount_kobo * v_quantity;

  select * into pr from public.profiles where id = p_user_id;
  select s.registration_fee_kobo into v_fee from public.app_settings s where s.id = 1;

  if nullif(trim(coalesce(p_referral_code, '')), '') is not null then
    select id into v_ref_id
    from public.enrollments
    where referral_code = upper(trim(p_referral_code))
      and status in ('active', 'completed')
      and user_id <> p_user_id
    limit 1;
    if v_ref_id is null then
      raise exception 'REFERRAL_INVALID' using errcode = 'P0001';
    end if;
  elsif pr.referred_by_enrollment_id is not null
        and not exists (select 1 from public.enrollments where user_id = p_user_id) then
    -- the code they gave when they registered, on their first plan
    v_ref_id := pr.referred_by_enrollment_id;
  end if;

  -- one registration fee per customer, however many packages they take
  insert into public.enrollments (
    user_id, package_id, collection_point_id, referred_by_enrollment_id, quantity,
    monthly_amount_kobo, registration_fee_kobo, savings_return_kobo, duration_months,
    registration_paid_at
  ) values (
    p_user_id, p_package_id, p_collection_point_id, v_ref_id, v_quantity,
    v_monthly,
    case when pr.registration_paid_at is not null then 0 else coalesce(v_fee, v_pkg.registration_fee_kobo) end,
    v_pkg.savings_return_kobo * v_quantity, v_pkg.duration_months,
    pr.registration_paid_at
  )
  returning id into v_id;

  for i in 1 .. v_pkg.duration_months loop
    v_period := (v_pkg.start_month + make_interval(months => i - 1))::date;
    insert into public.installments (enrollment_id, month_index, period_month, due_date, amount_kobo)
    values (v_id, i, v_period, public.contribution_due_date(v_period, v_pkg.due_day, i), v_monthly);
  end loop;

  insert into public.enrollment_events (enrollment_id, kind, title, body)
  values (v_id, 'registered', 'Registration started',
          'You chose ' || case when v_quantity > 1 then public.plan_label(v_pkg.name, v_quantity) || ' packages.'
                               else 'the ' || v_pkg.name || ' package.' end);

  return v_id;
end;
$$;

revoke execute on function public.create_enrollment(uuid, uuid, uuid, text, integer) from public, anon, authenticated;
grant execute on function public.create_enrollment(uuid, uuid, uuid, text, integer) to service_role;

-- Coming back to an unfinished sign-up with a different quantity. Only before
-- any money is in; after that, another plan is how a customer takes more.
create or replace function public.set_enrollment_quantity(p_enrollment_id uuid, p_user_id uuid, p_quantity integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.enrollments%rowtype;
begin
  if p_quantity is null or p_quantity < 1 or p_quantity > public.max_plan_quantity() then
    raise exception 'INVALID_QUANTITY' using errcode = 'P0001';
  end if;
  select * into e from public.enrollments where id = p_enrollment_id for update;
  if not found or (p_user_id is not null and e.user_id <> p_user_id) then
    raise exception 'ENROLLMENT_NOT_FOUND' using errcode = 'P0001';
  end if;
  if e.quantity = p_quantity then
    return;
  end if;
  if e.status <> 'pending_payment' or e.credit_kobo <> 0
     or exists (select 1 from public.installments where enrollment_id = e.id and paid_at is not null) then
    raise exception 'QUANTITY_LOCKED' using errcode = 'P0001';
  end if;

  -- stored amounts are always unit × quantity, so these divide exactly
  update public.enrollments
  set quantity = p_quantity,
      monthly_amount_kobo = e.monthly_amount_kobo / e.quantity * p_quantity,
      savings_return_kobo = e.savings_return_kobo / e.quantity * p_quantity
  where id = e.id;
  update public.installments
  set amount_kobo = e.monthly_amount_kobo / e.quantity * p_quantity
  where enrollment_id = e.id;
end;
$$;

revoke execute on function public.set_enrollment_quantity(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.set_enrollment_quantity(uuid, uuid, integer) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Small edits to existing functions
--
-- Each of these changes a line or two of a long function, so the live
-- definition is edited in place rather than repeated here. An edit that
-- doesn't find its line stops the migration instead of passing silently.
-- Grants carry over (create or replace).
-- ---------------------------------------------------------------------------
create function pg_temp.edit_function(p_function regprocedure, p_from text, p_to text)
returns void
language plpgsql
as $$
declare
  v_def text := pg_get_functiondef(p_function);
  v_found integer := (length(v_def) - length(replace(v_def, p_from, ''))) / length(p_from);
begin
  if v_found <> 1 then
    raise exception 'edit_function: expected one match in %, found %: %', p_function, v_found, p_from;
  end if;
  execute replace(v_def, p_from, p_to);
end;
$$;

-- Emails and receipts name the plan with its quantity
select pg_temp.edit_function(
  'public.finalize_payment(text, bigint, timestamptz, text, bigint, bigint, text, jsonb)',
  $q$'package_name', v_pkg.name,$q$,
  $q$'package_name', public.plan_label(v_pkg.name, e.quantity),$q$);
select pg_temp.edit_function(
  'public.reminder_candidates()',
  'e.customer_code, p.name,',
  'e.customer_code, public.plan_label(p.name, e.quantity),');
select pg_temp.edit_function(
  'public.set_fulfilment_status(uuid[], public.fulfilment_status, timestamptz, text)',
  'e.customer_code, p.name,',
  'e.customer_code, public.plan_label(p.name, e.quantity),');
select pg_temp.edit_function(
  'public.mark_savings_return_paid(uuid, text, timestamptz)',
  'pr.full_name, p.name into',
  'pr.full_name, public.plan_label(p.name, e.quantity) into');

-- Changing package keeps the quantity: 5 × Student becomes 5 × Gold. Working
-- from the multiplied price carries it through the schedule, credit and checks.
select pg_temp.edit_function(
  'public.change_enrollment_package(uuid, uuid, uuid)',
  $q$select * into v_old from public.packages where id = e.package_id;$q$,
  $q$select * into v_old from public.packages where id = e.package_id;
  v_new.monthly_amount_kobo := v_new.monthly_amount_kobo * e.quantity;
  v_new.savings_return_kobo := v_new.savings_return_kobo * e.quantity;
  v_new.name := public.plan_label(v_new.name, e.quantity);
  v_old.name := public.plan_label(v_old.name, e.quantity);$q$);
-- and it may land on a package the customer already has; only two unfinished
-- sign-ups for the same package are refused
select pg_temp.edit_function(
  'public.change_enrollment_package(uuid, uuid, uuid)',
  $q$if exists (
    select 1 from public.enrollments x
    where x.user_id = e.user_id and x.package_id = p_package_id and x.status <> 'cancelled'
  ) then$q$,
  $q$if e.status = 'pending_payment' and exists (
    select 1 from public.enrollments x
    where x.user_id = e.user_id and x.package_id = p_package_id and x.status = 'pending_payment'
  ) then$q$);

-- The buying list counts packages, so 5 × Student buys five boxes. "customers"
-- keeps its name but now means packages: per package × packages = total.
select pg_temp.edit_function(
  'public.procurement_totals(integer, public.enrollment_status[], uuid, integer)',
  'select e.id as enrollment_id, e.package_id as pkg_id',
  'select e.id as enrollment_id, e.package_id as pkg_id, e.quantity as plan_quantity');
select pg_temp.edit_function(
  'public.procurement_totals(integer, public.enrollment_status[], uuid, integer)',
  'count(enr.enrollment_id) as customer_count',
  'sum(enr.plan_quantity)::bigint as customer_count');
select pg_temp.edit_function(
  'public.procurement_totals(integer, public.enrollment_status[], uuid, integer)',
  'sum(pi.quantity) as quantity',
  'sum(pi.quantity * enr.plan_quantity) as quantity');

drop function pg_temp.edit_function(regprocedure, text, text);

-- ---------------------------------------------------------------------------
-- 4. Views: the label, and the quantity on its own
-- ---------------------------------------------------------------------------
create or replace view public.enrollment_overview
with (security_invoker = true) as
select
  e.id,
  e.user_id,
  e.package_id,
  e.collection_point_id,
  e.customer_code,
  e.referral_code,
  e.referred_by_enrollment_id,
  e.status,
  e.monthly_amount_kobo,
  e.registration_fee_kobo,
  e.savings_return_kobo,
  e.duration_months,
  e.credit_kobo,
  e.registration_paid_at,
  e.fulfilment_status,
  e.collection_scheduled_for,
  e.fulfilment_note,
  e.fulfilment_updated_at,
  e.savings_return_status,
  e.savings_return_paid_at,
  e.savings_return_reference,
  e.activated_at,
  e.completed_at,
  e.cancelled_at,
  e.created_at,
  public.plan_label(p.name, e.quantity) as package_name,
  p.slug as package_slug,
  p.cycle_year,
  p.theme as package_theme,
  p.start_month as package_start_month,
  pr.full_name,
  pr.email,
  pr.phone,
  pr.whatsapp,
  pr.address,
  pr.state,
  pr.lga,
  case when cp.kind = 'delivery' and e.delivery_state is not null then cp.name || ' · ' || e.delivery_state else cp.name end
    as collection_point_name,
  case when cp.kind = 'delivery' then 'Home delivery to ' || coalesce(e.delivery_state, pr.state, 'your state') else cp.address end
    as collection_point_address,
  coalesce(s.paid_count, 0)::integer as paid_count,
  coalesce(s.paid_kobo, 0)::bigint as paid_kobo,
  (e.monthly_amount_kobo * e.duration_months)::bigint as total_kobo,
  (e.monthly_amount_kobo * e.duration_months - coalesce(s.paid_kobo, 0))::bigint as outstanding_kobo,
  s.next_due_date,
  coalesce(s.late_count, 0)::integer as late_count,
  s.last_paid_at,
  ref.referral_code as referred_by_code,
  e.delivery_state,
  coalesce(cp.kind, 'pickup') as collection_point_kind,
  e.quantity
from public.enrollments e
join public.packages p on p.id = e.package_id
join public.profiles pr on pr.id = e.user_id
left join public.collection_points cp on cp.id = e.collection_point_id
left join public.enrollments ref on ref.id = e.referred_by_enrollment_id
left join lateral (
  select
    count(*) filter (where i.paid_at is not null) as paid_count,
    sum(i.amount_kobo) filter (where i.paid_at is not null) as paid_kobo,
    min(i.due_date) filter (where i.paid_at is null) as next_due_date,
    count(*) filter (where i.paid_at is null and i.due_date + public.late_grace_days() < public.lagos_today()) as late_count,
    max(i.paid_at) as last_paid_at
  from public.installments i
  where i.enrollment_id = e.id
) s on true;

create or replace view public.installment_overview
with (security_invoker = true) as
select
  i.id,
  i.enrollment_id,
  i.month_index,
  i.period_month,
  i.due_date,
  i.amount_kobo,
  i.paid_at,
  i.payment_id,
  public.installment_state(i.paid_at, i.due_date, e.status) as state,
  e.status as enrollment_status,
  e.user_id,
  e.customer_code,
  e.package_id,
  public.plan_label(p.name, e.quantity) as package_name,
  p.cycle_year,
  pr.full_name,
  pr.phone,
  pr.email
from public.installments i
join public.enrollments e on e.id = i.enrollment_id
join public.packages p on p.id = e.package_id
join public.profiles pr on pr.id = e.user_id;

create or replace view public.payment_overview
with (security_invoker = true) as
select
  pay.*,
  coalesce(e.customer_code, pr.customer_code) as customer_code,
  e.package_id,
  coalesce(public.plan_label(p.name, e.quantity), 'Registration') as package_name,
  coalesce(p.cycle_year, pay.registration_cycle_year::integer) as cycle_year,
  pr.full_name,
  pr.phone,
  pr.email,
  coalesce((select sum(l.amount_kobo) from public.payment_lines l where l.payment_id = pay.id and l.line_type = 'registration_fee'), 0)::bigint as registration_kobo,
  coalesce((select sum(l.amount_kobo) from public.payment_lines l where l.payment_id = pay.id and l.line_type = 'contribution'), 0)::bigint as contribution_kobo,
  coalesce((select count(*) from public.payment_lines l where l.payment_id = pay.id and l.line_type = 'contribution'), 0)::integer as months_covered,
  (select string_agg(to_char(i.period_month, 'Mon YYYY'), ', ' order by i.month_index)
     from public.payment_lines l join public.installments i on i.id = l.installment_id
     where l.payment_id = pay.id) as months_label
from public.payments pay
left join public.enrollments e on e.id = pay.enrollment_id
left join public.packages p on p.id = e.package_id
join public.profiles pr on pr.id = pay.user_id;
