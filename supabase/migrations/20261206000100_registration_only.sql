-- ============================================================================
-- Registration on its own, package changes before the first month, and a
-- procurement list that can be narrowed to one package or to customers who
-- have actually started paying.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- prepare_payment: p_months = 0 now means "the registration fee alone".
-- The customer's account opens (customer ID, referral code, dashboard) and the
-- monthly contributions are paid later from the dashboard.
-- Everything else is unchanged: the amount is still worked out here, never in
-- the browser.
-- ---------------------------------------------------------------------------
create or replace function public.prepare_payment(
  p_enrollment_id uuid,
  p_user_id uuid,
  p_months integer,
  p_provider public.payment_provider default 'paystack'
)
returns table (
  payment_id uuid,
  reference text,
  amount_kobo bigint,
  email text,
  includes_registration boolean,
  months integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.enrollments%rowtype;
  v_months integer;
  v_unpaid integer;
  v_reg boolean;
  v_amount bigint;
  v_ref text;
  v_id uuid;
  v_email text;
begin
  if p_months is null or p_months < 0 or p_months > 24 then
    raise exception 'INVALID_MONTHS' using errcode = 'P0001';
  end if;

  select * into e from public.enrollments where id = p_enrollment_id for update;
  if not found or (p_user_id is not null and e.user_id <> p_user_id) then
    raise exception 'ENROLLMENT_NOT_FOUND' using errcode = 'P0001';
  end if;
  if e.status in ('completed', 'cancelled') then
    raise exception 'ENROLLMENT_CLOSED' using errcode = 'P0001';
  end if;

  select count(*) into v_unpaid from public.installments where enrollment_id = e.id and paid_at is null;
  v_reg := e.registration_paid_at is null;
  v_months := least(p_months, v_unpaid);

  -- No months only makes sense while a registration fee is still owed.
  if v_months = 0 and not (v_reg and e.registration_fee_kobo > 0) then
    if v_unpaid = 0 then
      raise exception 'NOTHING_DUE' using errcode = 'P0001';
    end if;
    raise exception 'INVALID_MONTHS' using errcode = 'P0001';
  end if;

  select coalesce(sum(s.amount_kobo), 0) into v_amount
  from (
    select i.amount_kobo from public.installments i
    where i.enrollment_id = e.id and i.paid_at is null
    order by i.month_index
    limit v_months
  ) s;

  v_amount := v_amount + case when v_reg then e.registration_fee_kobo else 0 end - e.credit_kobo;
  if v_amount < 100 then
    -- Paystack's minimum; credit should never be this large, but be safe
    v_amount := 100;
  end if;

  v_ref := 'LUX-' || to_char(now() at time zone 'Africa/Lagos', 'YYMMDD') || '-'
        || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));

  select pr.email into v_email from public.profiles pr where pr.id = e.user_id;

  insert into public.payments (
    reference, enrollment_id, user_id, provider, status,
    expected_amount_kobo, amount_kobo, includes_registration, months_requested
  ) values (
    v_ref, e.id, e.user_id, p_provider, 'pending',
    v_amount, v_amount, v_reg, v_months
  )
  returning id into v_id;

  return query select v_id, v_ref, v_amount, v_email, v_reg, v_months;
end;
$$;

-- ---------------------------------------------------------------------------
-- A customer who has registered but not paid a month yet may move to another
-- open package in the same cycle. The registration fee already paid carries
-- over, the customer ID and referral code stay, and the schedule is rebuilt
-- at the new package's price. Called by the server for the signed-in customer.
-- ---------------------------------------------------------------------------
create or replace function public.change_enrollment_package(
  p_enrollment_id uuid,
  p_user_id uuid,
  p_package_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.enrollments%rowtype;
  v_old public.packages%rowtype;
  v_new public.packages%rowtype;
  v_name text;
  v_period date;
  v_last_day integer;
  i integer;
begin
  select * into e from public.enrollments where id = p_enrollment_id for update;
  if not found or (p_user_id is not null and e.user_id <> p_user_id) then
    raise exception 'ENROLLMENT_NOT_FOUND' using errcode = 'P0001';
  end if;
  if e.status not in ('pending_payment', 'active') then
    raise exception 'ENROLLMENT_CLOSED' using errcode = 'P0001';
  end if;
  if e.package_id = p_package_id then
    raise exception 'SAME_PACKAGE' using errcode = 'P0001';
  end if;
  if e.credit_kobo > 0
     or exists (select 1 from public.installments x where x.enrollment_id = e.id and x.paid_at is not null) then
    raise exception 'PLAN_STARTED' using errcode = 'P0001';
  end if;

  select * into v_new from public.packages where id = p_package_id;
  if not found then
    raise exception 'PACKAGE_NOT_FOUND' using errcode = 'P0001';
  end if;
  if not v_new.is_open then
    raise exception 'PACKAGE_CLOSED' using errcode = 'P0001';
  end if;
  select * into v_old from public.packages where id = e.package_id;
  if v_new.cycle_year <> v_old.cycle_year then
    raise exception 'DIFFERENT_CYCLE' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.enrollments x
    where x.user_id = e.user_id and x.package_id = p_package_id and x.status <> 'cancelled'
  ) then
    raise exception 'ALREADY_ENROLLED' using errcode = 'P0001';
  end if;

  update public.enrollments
  set package_id = v_new.id,
      monthly_amount_kobo = v_new.monthly_amount_kobo,
      -- a fee already paid stays as paid; an unpaid one follows the new package
      registration_fee_kobo = case when e.registration_paid_at is null then v_new.registration_fee_kobo
                                   else e.registration_fee_kobo end,
      savings_return_kobo = v_new.savings_return_kobo,
      duration_months = v_new.duration_months
  where id = e.id;

  -- Nothing has been paid against these months (checked above), so no ledger
  -- line points at them.
  delete from public.installments where enrollment_id = e.id;

  for i in 1 .. v_new.duration_months loop
    v_period := (v_new.start_month + make_interval(months => i - 1))::date;
    v_last_day := extract(day from (date_trunc('month', v_period::timestamp) + interval '1 month - 1 day'))::integer;
    insert into public.installments (enrollment_id, month_index, period_month, due_date, amount_kobo)
    values (
      e.id, i, v_period,
      make_date(extract(year from v_period)::integer, extract(month from v_period)::integer, least(v_new.due_day::integer, v_last_day)),
      v_new.monthly_amount_kobo
    );
  end loop;

  insert into public.enrollment_events (enrollment_id, kind, title, body)
  values (e.id, 'package_changed', 'Package changed',
          'You moved from ' || v_old.name || ' to ' || v_new.name || '.');

  select full_name into v_name from public.profiles where id = e.user_id;
  perform public.log_activity(
    'enrollment.package_change', 'enrollment', e.id::text,
    coalesce(nullif(v_name, ''), 'A customer') || ' moved from ' || v_old.name || ' to ' || v_new.name || ' before their first month',
    jsonb_build_object('from_package_id', v_old.id, 'to_package_id', v_new.id, 'customer_code', e.customer_code)
  );

  return jsonb_build_object(
    'enrollment_id', e.id,
    'from_package', v_old.name,
    'to_package', v_new.name,
    'monthly_amount_kobo', v_new.monthly_amount_kobo,
    'duration_months', v_new.duration_months
  );
end;
$$;

revoke execute on function public.change_enrollment_package(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.change_enrollment_package(uuid, uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Procurement: optionally one package only, and optionally only customers who
-- have paid at least N months (completed customers always count). With the
-- defaults it returns exactly what it did before.
-- ---------------------------------------------------------------------------
drop function if exists public.procurement_totals(integer, public.enrollment_status[]);

create function public.procurement_totals(
  p_cycle_year integer,
  p_statuses public.enrollment_status[] default array['active', 'completed']::public.enrollment_status[],
  p_package_id uuid default null,
  p_min_paid_months integer default 0
)
returns table (
  item_name text,
  unit text,
  total_quantity numeric,
  customers bigint,
  breakdown jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_perm('procurement.view');
  return query
  with enr as (
    select e.id as enrollment_id, e.package_id as pkg_id
    from public.enrollments e
    join public.packages p on p.id = e.package_id
    where p.cycle_year = p_cycle_year
      and e.status = any (p_statuses)
      and (p_package_id is null or e.package_id = p_package_id)
      and (
        coalesce(p_min_paid_months, 0) <= 0
        or e.status = 'completed'
        or (select count(*) from public.installments x
            where x.enrollment_id = e.id and x.paid_at is not null) >= p_min_paid_months
      )
  ),
  per_package as (
    select lower(trim(pi.name)) as item_key,
           lower(trim(pi.unit)) as unit_key,
           min(pi.name) as item_label,
           min(pi.unit) as unit_label,
           p.id as package_id,
           p.name as package_name,
           p.sort_order as package_order,
           count(enr.enrollment_id) as customer_count,
           max(pi.quantity) as per_customer,
           sum(pi.quantity) as quantity
    from enr
    join public.packages p on p.id = enr.pkg_id
    join public.package_items pi on pi.package_id = p.id
    group by lower(trim(pi.name)), lower(trim(pi.unit)), p.id, p.name, p.sort_order
  )
  select min(pp.item_label),
         min(pp.unit_label),
         sum(pp.quantity),
         sum(pp.customer_count)::bigint,
         jsonb_agg(jsonb_build_object(
           'package', pp.package_name,
           'customers', pp.customer_count,
           'per_customer', pp.per_customer,
           'quantity', pp.quantity
         ) order by pp.package_order)
  from per_package pp
  group by pp.item_key, pp.unit_key
  order by sum(pp.quantity) desc, min(pp.item_label);
end;
$$;

revoke execute on function public.procurement_totals(integer, public.enrollment_status[], uuid, integer) from public, anon;
grant execute on function public.procurement_totals(integer, public.enrollment_status[], uuid, integer) to authenticated, service_role;
