-- ============================================================================
-- Registration is the account.
--
-- A customer pays the registration fee once: on its own ("Join us →
-- Registration only"), or together with a package's first month. Paying it
-- opens the account and issues the customer ID. A registered customer (a
-- member) chooses packages later from the dashboard and never pays the fee
-- again. There is one registration fee for everyone, set in Admin → Settings.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. One registration fee, in Settings
-- ---------------------------------------------------------------------------
alter table public.app_settings
  add column if not exists registration_fee_kobo bigint not null default 300000
    check (registration_fee_kobo >= 0);

update public.app_settings
set registration_fee_kobo = coalesce((select max(p.registration_fee_kobo) from public.packages p where p.is_open), registration_fee_kobo)
where id = 1;

-- ---------------------------------------------------------------------------
-- 2. The account's registration on the profile
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists registration_paid_at timestamptz,
  add column if not exists customer_code text unique,
  add column if not exists preferred_collection_point_id uuid references public.collection_points (id) on delete set null,
  add column if not exists referred_by_enrollment_id uuid references public.enrollments (id) on delete set null;

-- Customers who already paid a registration fee on a package are members now,
-- with the customer ID of their first activated plan.
update public.profiles pr
set registration_paid_at = x.paid_at,
    customer_code = x.code
from (
  select distinct on (e.user_id) e.user_id, e.registration_paid_at as paid_at, e.customer_code as code
  from public.enrollments e
  where e.registration_paid_at is not null
  order by e.user_id, e.registration_paid_at, e.created_at
) x
where pr.id = x.user_id and pr.registration_paid_at is null;

-- A member's unfinished sign-ups never charge the fee a second time.
create or replace function public.clear_pending_registration_fees(p_user_id uuid, p_paid_at timestamptz)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.enrollments
  set registration_fee_kobo = 0,
      registration_paid_at = p_paid_at
  where user_id = p_user_id
    and status = 'pending_payment'
    and registration_paid_at is null;
$$;

select public.clear_pending_registration_fees(pr.id, pr.registration_paid_at)
from public.profiles pr
where pr.registration_paid_at is not null;

-- ---------------------------------------------------------------------------
-- 3. A registration payment has no package (and no enrollment)
-- ---------------------------------------------------------------------------
alter table public.payments alter column enrollment_id drop not null;
alter table public.payments add column if not exists registration_cycle_year smallint;
alter table public.payments drop constraint if exists payments_enrollment_or_registration;
alter table public.payments add constraint payments_enrollment_or_registration
  check (enrollment_id is not null or (includes_registration and months_requested = 0));
alter table public.payment_lines alter column enrollment_id drop not null;

create index if not exists payments_registration_idx on public.payments (user_id) where enrollment_id is null;

-- Customers read their own lines through the payment, which always names them.
drop policy if exists "payment_lines: read own or staff" on public.payment_lines;
create policy "payment_lines: read own or staff"
  on public.payment_lines for select to authenticated
  using (
    exists (select 1 from public.payments pay where pay.id = payment_id and pay.user_id = (select auth.uid()))
    or public.has_perm('payments.view')
    or public.has_perm('customers.view')
  );

-- ---------------------------------------------------------------------------
-- 4. Package pages keep showing the Settings fee
-- ---------------------------------------------------------------------------
create or replace function public.sync_registration_fee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.registration_fee_kobo is distinct from old.registration_fee_kobo then
    update public.packages
    set registration_fee_kobo = new.registration_fee_kobo
    where cycle_year >= extract(year from public.lagos_today())::integer;
  end if;
  return new;
end;
$$;

drop trigger if exists app_settings_sync_registration_fee on public.app_settings;
create trigger app_settings_sync_registration_fee
  after update of registration_fee_kobo on public.app_settings
  for each row execute function public.sync_registration_fee();

update public.packages
set registration_fee_kobo = (select registration_fee_kobo from public.app_settings where id = 1)
where cycle_year >= extract(year from public.lagos_today())::integer;

-- ---------------------------------------------------------------------------
-- 5. Helpers
-- ---------------------------------------------------------------------------
-- The cycle new customers are joining: the newest one open for sign-up.
create or replace function public.current_cycle_year()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select max(cycle_year) from public.packages where is_open),
    (select max(cycle_year) from public.packages),
    extract(year from public.lagos_today())::integer
  );
$$;

-- LUX-2027-000123, from the same counter plans have always used
create or replace function public.new_customer_code(p_year integer)
returns text
language sql
security definer
set search_path = ''
as $$
  select 'LUX-' || p_year::text || '-' || lpad(public.next_counter('customer:' || p_year::text)::text, 6, '0');
$$;

-- ---------------------------------------------------------------------------
-- 6. Registration on its own: prepare, then finalize
-- ---------------------------------------------------------------------------
create or replace function public.prepare_registration_payment(
  p_user_id uuid,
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
  pr public.profiles%rowtype;
  v_fee bigint;
  v_ref text;
  v_id uuid;
begin
  select * into pr from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'ACCOUNT_NOT_FOUND' using errcode = 'P0001';
  end if;
  if pr.role <> 'customer' then
    raise exception 'NOT_A_CUSTOMER' using errcode = 'P0001';
  end if;
  if pr.registration_paid_at is not null then
    raise exception 'ALREADY_REGISTERED' using errcode = 'P0001';
  end if;

  select s.registration_fee_kobo into v_fee from public.app_settings s where s.id = 1;
  if coalesce(v_fee, 0) < 100 then
    raise exception 'NOTHING_DUE' using errcode = 'P0001';
  end if;

  v_ref := 'LUX-' || to_char(now() at time zone 'Africa/Lagos', 'YYMMDD') || '-'
        || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));

  insert into public.payments (
    reference, enrollment_id, user_id, provider, status,
    expected_amount_kobo, amount_kobo, includes_registration, months_requested, registration_cycle_year
  ) values (
    v_ref, null, pr.id, p_provider, 'pending',
    v_fee, v_fee, true, 0, public.current_cycle_year()
  )
  returning id into v_id;

  return query select v_id, v_ref, v_fee, pr.email, true, 0;
end;
$$;

-- Called by finalize_payment (same transaction) for a payment without a plan.
create or replace function public.finalize_registration_payment(
  p_payment_id uuid,
  p_amount_kobo bigint,
  p_paid_at timestamptz,
  p_channel text,
  p_gateway_transaction_id bigint,
  p_fees_kobo bigint,
  p_gateway_response text,
  p_raw jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.payments%rowtype;
  pr public.profiles%rowtype;
  v_fee bigint;
  v_registered boolean := false;
  v_review boolean;
  v_extra bigint;
  v_year integer;
  v_receipt text;
  v_code text;
begin
  select * into p from public.payments where id = p_payment_id for update;
  select * into pr from public.profiles where id = p.user_id for update;
  v_fee := p.expected_amount_kobo;
  v_review := p_amount_kobo <> p.expected_amount_kobo;

  if pr.registration_paid_at is null and p_amount_kobo >= v_fee then
    insert into public.payment_lines (payment_id, enrollment_id, line_type, amount_kobo, description)
    values (p.id, null, 'registration_fee', v_fee, 'Registration fee');
    v_extra := p_amount_kobo - v_fee;
    v_registered := true;
    v_code := coalesce(pr.customer_code, public.new_customer_code(coalesce(p.registration_cycle_year::integer, public.current_cycle_year())));
    update public.profiles set registration_paid_at = p_paid_at, customer_code = v_code where id = pr.id;
    perform public.clear_pending_registration_fees(pr.id, p_paid_at);
  else
    -- Paid twice, or too little: keep the money on record for staff to sort out.
    v_extra := p_amount_kobo;
    v_review := true;
    v_code := pr.customer_code;
  end if;

  if v_extra > 0 then
    insert into public.payment_lines (payment_id, enrollment_id, line_type, amount_kobo, description)
    values (p.id, null, 'credit', v_extra, 'Held for review');
    v_review := true;
  end if;

  v_year := extract(year from (p_paid_at at time zone 'Africa/Lagos'))::integer;
  v_receipt := 'RCP-' || v_year::text || '-' || lpad(public.next_counter('receipt:' || v_year::text)::text, 6, '0');

  update public.payments
  set status = 'success',
      amount_kobo = p_amount_kobo,
      paid_at = p_paid_at,
      channel = coalesce(p_channel, channel),
      gateway_transaction_id = coalesce(p_gateway_transaction_id, gateway_transaction_id),
      fees_kobo = coalesce(p_fees_kobo, fees_kobo),
      gateway_response = coalesce(p_gateway_response, gateway_response),
      raw = coalesce(p_raw, raw),
      receipt_number = v_receipt,
      needs_review = v_review
  where id = p.id;

  return jsonb_build_object(
    'processed', true,
    'kind', 'registration',
    'payment_id', p.id,
    'reference', p.reference,
    'enrollment_id', null,
    'user_id', pr.id,
    'email', pr.email,
    'full_name', pr.full_name,
    'package_name', null,
    'amount_kobo', p_amount_kobo,
    'registration_paid', v_registered,
    'months_paid', 0,
    'month_labels', '[]'::jsonb,
    'paid_count', 0,
    'duration_months', 0,
    'paid_kobo', 0,
    'total_kobo', 0,
    'balance_kobo', 0,
    'next_due_date', null,
    'activated', v_registered,
    'completed', false,
    'customer_code', v_code,
    'referral_code', null,
    'receipt_number', v_receipt,
    'needs_review', v_review
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Plans: members pay no registration fee, and their first plan keeps the
--    customer ID they got when they registered.
-- ---------------------------------------------------------------------------
create or replace function public.create_enrollment(
  p_user_id uuid,
  p_package_id uuid,
  p_collection_point_id uuid,
  p_referral_code text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pkg public.packages%rowtype;
  pr public.profiles%rowtype;
  v_fee bigint;
  v_ref_id uuid;
  v_id uuid;
  v_period date;
  v_last_day integer;
  i integer;
begin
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
  if exists (
    select 1 from public.enrollments
    where user_id = p_user_id and package_id = p_package_id and status <> 'cancelled'
  ) then
    raise exception 'ALREADY_ENROLLED' using errcode = 'P0001';
  end if;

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

  insert into public.enrollments (
    user_id, package_id, collection_point_id, referred_by_enrollment_id,
    monthly_amount_kobo, registration_fee_kobo, savings_return_kobo, duration_months,
    registration_paid_at
  ) values (
    p_user_id, p_package_id, p_collection_point_id, v_ref_id,
    v_pkg.monthly_amount_kobo,
    case when pr.registration_paid_at is not null then 0 else coalesce(v_fee, v_pkg.registration_fee_kobo) end,
    v_pkg.savings_return_kobo, v_pkg.duration_months,
    pr.registration_paid_at
  )
  returning id into v_id;

  for i in 1 .. v_pkg.duration_months loop
    v_period := (v_pkg.start_month + make_interval(months => i - 1))::date;
    v_last_day := extract(day from (date_trunc('month', v_period::timestamp) + interval '1 month - 1 day'))::integer;
    insert into public.installments (enrollment_id, month_index, period_month, due_date, amount_kobo)
    values (
      v_id, i, v_period,
      make_date(extract(year from v_period)::integer, extract(month from v_period)::integer, least(v_pkg.due_day::integer, v_last_day)),
      v_pkg.monthly_amount_kobo
    );
  end loop;

  insert into public.enrollment_events (enrollment_id, kind, title, body)
  values (v_id, 'registered', 'Registration started', 'You chose the ' || v_pkg.name || ' package.');

  return v_id;
end;
$$;

-- finalize_payment: unchanged for plan payments, except that it (a) hands
-- registration-only payments to finalize_registration_payment, (b) reuses the
-- member's customer ID on their first plan and (c) makes the customer a member
-- when a plan payment includes the registration fee.
create or replace function public.finalize_payment(
  p_reference text,
  p_amount_kobo bigint,
  p_paid_at timestamptz default now(),
  p_channel text default null,
  p_gateway_transaction_id bigint default null,
  p_fees_kobo bigint default null,
  p_gateway_response text default null,
  p_raw jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.payments%rowtype;
  e public.enrollments%rowtype;
  v_pkg public.packages%rowtype;
  inst record;
  v_available bigint;
  v_months integer := 0;
  v_labels text[] := '{}';
  v_reg_paid boolean := false;
  v_activated boolean := false;
  v_completed boolean := false;
  v_review boolean := false;
  v_receipt text;
  v_year integer;
  v_unpaid integer;
  v_paid_kobo bigint;
  v_paid_count integer;
  v_customer_code text;
  v_member_code text;
  v_referral_code text;
  v_full_name text;
  v_email text;
  v_next_due date;
  v_naira text;
begin
  select * into p from public.payments where reference = p_reference for update;
  if not found then
    raise exception 'PAYMENT_NOT_FOUND' using errcode = 'P0001';
  end if;

  if p.status = 'success' then
    return jsonb_build_object('processed', false, 'reason', 'already_processed', 'payment_id', p.id);
  end if;

  if p_amount_kobo is null or p_amount_kobo <= 0 then
    raise exception 'INVALID_AMOUNT' using errcode = 'P0001';
  end if;

  if p.enrollment_id is null then
    return public.finalize_registration_payment(
      p.id, p_amount_kobo, p_paid_at, p_channel, p_gateway_transaction_id, p_fees_kobo, p_gateway_response, p_raw
    );
  end if;

  select * into e from public.enrollments where id = p.enrollment_id for update;
  select * into v_pkg from public.packages where id = e.package_id;
  select full_name, email, customer_code into v_full_name, v_email, v_member_code from public.profiles where id = e.user_id;

  v_available := p_amount_kobo + e.credit_kobo;
  v_review := (p_amount_kobo <> p.expected_amount_kobo) or e.status = 'cancelled';

  if e.credit_kobo > 0 then
    insert into public.payment_lines (payment_id, enrollment_id, line_type, amount_kobo, description)
    values (p.id, e.id, 'credit', -e.credit_kobo, 'Applied from earlier credit');
  end if;

  -- 1. Registration fee, recorded on its own line
  if e.status <> 'cancelled' and e.registration_paid_at is null and v_available >= e.registration_fee_kobo then
    if e.registration_fee_kobo > 0 then
      insert into public.payment_lines (payment_id, enrollment_id, line_type, amount_kobo, description)
      values (p.id, e.id, 'registration_fee', e.registration_fee_kobo, 'Registration fee');
    end if;
    v_available := v_available - e.registration_fee_kobo;
    v_reg_paid := true;
    e.registration_paid_at := p_paid_at;
  end if;

  -- 2. Contributions, oldest unpaid month first
  if e.status <> 'cancelled' and e.registration_paid_at is not null then
    for inst in
      select * from public.installments
      where enrollment_id = e.id and paid_at is null
      order by month_index
      for update
    loop
      exit when v_available < inst.amount_kobo;
      update public.installments set paid_at = p_paid_at, payment_id = p.id where id = inst.id;
      insert into public.payment_lines (payment_id, enrollment_id, installment_id, line_type, amount_kobo, description)
      values (p.id, e.id, inst.id, 'contribution', inst.amount_kobo, to_char(inst.period_month, 'FMMonth YYYY') || ' contribution');
      v_available := v_available - inst.amount_kobo;
      v_months := v_months + 1;
      v_labels := v_labels || to_char(inst.period_month, 'FMMonth YYYY');
    end loop;
  end if;

  -- 3. Anything left over is held as credit (and flagged when unexpected)
  if v_available > 0 then
    insert into public.payment_lines (payment_id, enrollment_id, line_type, amount_kobo, description)
    values (p.id, e.id, 'credit', v_available, 'Held as credit towards the next month');
    if p.provider not in ('paystack_dva') then
      v_review := true;
    end if;
  end if;

  update public.enrollments
  set credit_kobo = v_available,
      registration_paid_at = e.registration_paid_at
  where id = e.id;

  v_year := extract(year from (p_paid_at at time zone 'Africa/Lagos'))::integer;
  v_receipt := 'RCP-' || v_year::text || '-' || lpad(public.next_counter('receipt:' || v_year::text)::text, 6, '0');

  update public.payments
  set status = 'success',
      amount_kobo = p_amount_kobo,
      paid_at = p_paid_at,
      channel = coalesce(p_channel, channel),
      gateway_transaction_id = coalesce(p_gateway_transaction_id, gateway_transaction_id),
      fees_kobo = coalesce(p_fees_kobo, fees_kobo),
      gateway_response = coalesce(p_gateway_response, gateway_response),
      raw = coalesce(p_raw, raw),
      receipt_number = v_receipt,
      needs_review = v_review
  where id = p.id;

  -- 4. Activate on the first confirmed payment
  if e.status = 'pending_payment' and e.registration_paid_at is not null then
    if v_member_code is not null and not exists (select 1 from public.enrollments x where x.customer_code = v_member_code) then
      v_customer_code := v_member_code;  -- the ID they got when they registered
    else
      v_customer_code := public.new_customer_code(v_pkg.cycle_year);
    end if;
    v_referral_code := public.generate_referral_code(v_full_name, v_pkg.cycle_year);
    update public.enrollments
    set status = 'active',
        activated_at = now(),
        customer_code = v_customer_code,
        referral_code = v_referral_code
    where id = e.id;
    v_activated := true;
    e.status := 'active';
    insert into public.enrollment_events (enrollment_id, kind, title, body)
    values (e.id, 'activated', 'Welcome to Luxuriate', 'Your customer ID is ' || v_customer_code || '.');
  else
    v_customer_code := e.customer_code;
    v_referral_code := e.referral_code;
  end if;

  -- The registration fee paid with a plan makes the customer a member too.
  if v_reg_paid or v_activated then
    update public.profiles
    set registration_paid_at = coalesce(registration_paid_at, e.registration_paid_at),
        customer_code = coalesce(customer_code, v_customer_code)
    where id = e.user_id;
    perform public.clear_pending_registration_fees(e.user_id, e.registration_paid_at);
  end if;

  v_naira := to_char(p_amount_kobo / 100.0, 'FM999,999,999,990');
  insert into public.enrollment_events (enrollment_id, kind, title, body)
  values (
    e.id, 'payment', 'Payment received: ₦' || v_naira,
    case
      when v_months > 0 then array_to_string(v_labels, ', ')
        || case when v_reg_paid then ' and registration fee' else '' end
      when v_reg_paid then 'Registration fee'
      else 'Held as credit'
    end
  );

  -- 5. Completion straight after the final month
  select count(*) filter (where paid_at is null),
         count(*) filter (where paid_at is not null),
         coalesce(sum(amount_kobo) filter (where paid_at is not null), 0),
         min(due_date) filter (where paid_at is null)
  into v_unpaid, v_paid_count, v_paid_kobo, v_next_due
  from public.installments where enrollment_id = e.id;

  if v_unpaid = 0 and e.status = 'active' then
    update public.enrollments
    set status = 'completed',
        completed_at = now(),
        savings_return_status = case when savings_return_kobo > 0 then 'pending'::public.savings_return_status
                                     else 'not_applicable'::public.savings_return_status end
    where id = e.id;
    v_completed := true;
    insert into public.enrollment_events (enrollment_id, kind, title, body)
    values (e.id, 'completed', 'Contributions completed',
            'Every month is paid. We will let you know as your package is prepared.');
  end if;

  return jsonb_build_object(
    'processed', true,
    'kind', 'plan',
    'payment_id', p.id,
    'reference', p.reference,
    'enrollment_id', e.id,
    'user_id', e.user_id,
    'email', v_email,
    'full_name', v_full_name,
    'package_name', v_pkg.name,
    'amount_kobo', p_amount_kobo,
    'registration_paid', v_reg_paid,
    'months_paid', v_months,
    'month_labels', to_jsonb(v_labels),
    'paid_count', v_paid_count,
    'duration_months', e.duration_months,
    'paid_kobo', v_paid_kobo,
    'total_kobo', e.monthly_amount_kobo * e.duration_months,
    'balance_kobo', e.monthly_amount_kobo * e.duration_months - v_paid_kobo,
    'next_due_date', v_next_due,
    'activated', v_activated,
    'completed', v_completed,
    'customer_code', v_customer_code,
    'referral_code', v_referral_code,
    'receipt_number', v_receipt,
    'needs_review', v_review
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Reports: registration-only fees count towards the cycle they joined
-- ---------------------------------------------------------------------------
create or replace function public.admin_overview(p_cycle_year integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not public.is_staff() and (select auth.role()) <> 'service_role' then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  with cyc as (
    select e.*, p.name as package_name, p.sort_order, p.theme
    from public.enrollments e
    join public.packages p on p.id = e.package_id
    where p.cycle_year = p_cycle_year and e.status <> 'cancelled'
  ),
  inst as (
    select i.*, c.status as enrollment_status
    from public.installments i
    join cyc c on c.id = i.enrollment_id
  ),
  lines as (
    select l.*
    from public.payment_lines l
    join cyc c on c.id = l.enrollment_id
    union all
    select l.*
    from public.payment_lines l
    join public.payments pay on pay.id = l.payment_id
    where l.enrollment_id is null and pay.status = 'success' and pay.registration_cycle_year = p_cycle_year
  )
  select jsonb_build_object(
    'total_customers', (select count(distinct user_id) from cyc where status <> 'pending_payment'),
    'pending_customers', (select count(*) from cyc where status = 'pending_payment'),
    'active_contributors', (select count(*) from cyc where status = 'active'),
    'completed_customers', (select count(*) from cyc where status = 'completed'),
    'members_without_package', (
      select count(*) from public.profiles pr
      where pr.role = 'customer' and pr.registration_paid_at is not null
        and not exists (select 1 from public.enrollments x where x.user_id = pr.id and x.status <> 'cancelled')
    ),
    'late_customers', (select count(distinct enrollment_id) from inst
                       where enrollment_status = 'active' and paid_at is null
                         and due_date + public.late_grace_days() < public.lagos_today()),
    'contributions_kobo', (select coalesce(sum(amount_kobo), 0) from lines where line_type = 'contribution'),
    'registration_fees_kobo', (select coalesce(sum(amount_kobo), 0) from lines where line_type = 'registration_fee'),
    'credit_kobo', (select coalesce(sum(amount_kobo), 0) from lines where line_type = 'credit'),
    'outstanding_kobo', (select coalesce(sum(amount_kobo), 0) from inst
                         where paid_at is null and enrollment_status in ('active')),
    'overdue_kobo', (select coalesce(sum(amount_kobo), 0) from inst
                     where paid_at is null and enrollment_status = 'active'
                       and due_date + public.late_grace_days() < public.lagos_today()),
    'savings_pending_kobo', (select coalesce(sum(savings_return_kobo), 0) from cyc where savings_return_status = 'pending'),
    'needs_review', (select count(*) from public.payments pay join cyc c on c.id = pay.enrollment_id where pay.needs_review)
                    + (select count(*) from public.payments pay
                       where pay.enrollment_id is null and pay.needs_review and pay.registration_cycle_year = p_cycle_year),
    'per_package', coalesce((
      select jsonb_agg(row_to_json(x) order by x.sort_order)
      from (
        select p.id, p.name, p.sort_order, p.theme, p.monthly_amount_kobo,
               count(c.id) filter (where c.status <> 'pending_payment') as customers,
               count(c.id) filter (where c.status = 'active') as active,
               count(c.id) filter (where c.status = 'completed') as completed,
               coalesce((select sum(l.amount_kobo) from lines l join cyc c2 on c2.id = l.enrollment_id
                         where c2.package_id = p.id and l.line_type = 'contribution'), 0) as collected_kobo
        from public.packages p
        left join cyc c on c.package_id = p.id
        where p.cycle_year = p_cycle_year
        group by p.id
      ) x
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. Views
-- ---------------------------------------------------------------------------
drop view if exists public.payment_overview;
create view public.payment_overview
with (security_invoker = true) as
select
  pay.*,
  coalesce(e.customer_code, pr.customer_code) as customer_code,
  e.package_id,
  coalesce(p.name, 'Registration') as package_name,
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

-- Registered customers, with how many plans they have (0 = no package yet)
create or replace view public.member_overview
with (security_invoker = true) as
select
  pr.id,
  pr.full_name,
  pr.email,
  pr.phone,
  pr.whatsapp,
  pr.address,
  pr.state,
  pr.lga,
  pr.customer_code,
  pr.registration_paid_at,
  pr.created_at,
  pr.preferred_collection_point_id,
  cp.name as preferred_collection_point_name,
  (select count(*) from public.enrollments e where e.user_id = pr.id and e.status <> 'cancelled')::integer as plans
from public.profiles pr
left join public.collection_points cp on cp.id = pr.preferred_collection_point_id
where pr.role = 'customer' and pr.registration_paid_at is not null;

grant select on public.payment_overview, public.member_overview to authenticated;
grant all on public.payment_overview, public.member_overview to service_role;

-- ---------------------------------------------------------------------------
-- 10. Welcome email for registration on its own
-- ---------------------------------------------------------------------------
insert into public.email_templates (key, name, description, subject, body, variables) values
(
  'member_welcome',
  'Welcome (registration only)',
  'Sent when someone pays the registration fee on its own. It doubles as their receipt.',
  'Welcome to Luxuriate, {{first_name}}. Your customer ID is {{customer_id}}',
  E'Hi {{first_name}},\n\nYour registration fee of **{{amount}}** is confirmed and your Luxuriate account is open. Welcome!\n\n**Customer ID:** {{customer_id}}\n**Receipt:** {{receipt_number}}\n**Sign in with:** {{login_email}}\n\nWhenever you are ready, choose your foodstuff package from your dashboard and start your monthly contributions. You will not pay the registration fee again.\n\n[[Choose your package|{{dashboard_url}}]]\n\nYour receipt: {{receipt_url}}',
  array['first_name','full_name','customer_id','amount','receipt_number','receipt_url','login_email','dashboard_url','login_url']
)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 11. Grants: the money functions are callable by the server only
-- ---------------------------------------------------------------------------
revoke execute on function public.prepare_registration_payment(uuid, public.payment_provider) from public, anon, authenticated;
revoke execute on function public.finalize_registration_payment(uuid, bigint, timestamptz, text, bigint, bigint, text, jsonb) from public, anon, authenticated;
revoke execute on function public.new_customer_code(integer) from public, anon, authenticated;
revoke execute on function public.current_cycle_year() from public, anon, authenticated;
revoke execute on function public.sync_registration_fee() from public, anon, authenticated;
revoke execute on function public.clear_pending_registration_fees(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.clear_pending_registration_fees(uuid, timestamptz) to service_role;

grant execute on function public.prepare_registration_payment(uuid, public.payment_provider) to service_role;
grant execute on function public.finalize_registration_payment(uuid, bigint, timestamptz, text, bigint, bigint, text, jsonb) to service_role;
grant execute on function public.new_customer_code(integer) to service_role;
grant execute on function public.current_cycle_year() to service_role;
