-- Customers can upgrade or downgrade their package themselves.
--
-- Terms 8.1 and 8.2: a change is allowed within the first six months of the
-- cycle, with the payments reconciled. Everything already paid towards the
-- plan's months (plus any credit) moves to the new package at its price:
--
--   * Upgrade: the money covers fewer months of the dearer package; whatever
--     is left over is held as credit, and the customer tops up from "Pay now".
--   * Downgrade: the money covers more months of the cheaper package, with
--     any remainder held as credit.
--
-- The registration fee, customer ID, referral code and every receipt stay as
-- they are. A change is refused if the money already paid would cover the
-- whole new package (that needs a refund, so the office handles it).
--
-- This replaces change_enrollment_package (20261206000100), which only allowed
-- a change before the first month was paid. Same name and arguments, so the
-- grants carry over; they're restated below.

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
  v_paid_kobo bigint;     -- paid towards the plan's months
  v_paid_months integer;
  v_pot bigint;           -- paid months plus credit: what moves to the new package
  v_covered integer;      -- months of the new package that money pays for
  v_credit bigint;        -- what's left over
  v_period date;
  v_now timestamptz := now();
  v_direction text;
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
  -- terms 8.1: within the first six months of the cycle
  if public.lagos_today() >= (v_old.start_month + interval '6 months')::date then
    raise exception 'CHANGE_WINDOW_CLOSED' using errcode = 'P0001';
  end if;

  select coalesce(sum(amount_kobo), 0), count(*)
  into v_paid_kobo, v_paid_months
  from public.installments
  where enrollment_id = e.id and paid_at is not null;

  v_pot := v_paid_kobo + e.credit_kobo;
  v_covered := floor(v_pot::numeric / v_new.monthly_amount_kobo)::integer;
  if v_covered >= v_new.duration_months then
    raise exception 'PAID_TOO_MUCH' using errcode = 'P0001';
  end if;
  v_credit := v_pot - v_covered::bigint * v_new.monthly_amount_kobo;
  v_direction := case when v_new.monthly_amount_kobo > e.monthly_amount_kobo then 'upgrade' else 'downgrade' end;

  update public.enrollments
  set package_id = v_new.id,
      monthly_amount_kobo = v_new.monthly_amount_kobo,
      -- a fee already paid stays as paid; an unpaid one follows the new package
      registration_fee_kobo = case when e.registration_paid_at is null then v_new.registration_fee_kobo
                                   else e.registration_fee_kobo end,
      savings_return_kobo = v_new.savings_return_kobo,
      duration_months = v_new.duration_months,
      credit_kobo = v_credit,
      updated_at = v_now
  where id = e.id;

  -- Rebuild the schedule at the new price. Months are paid in order, so the
  -- first v_covered months are paid: months already paid keep their date and
  -- payment; months the money newly covers (a downgrade) are paid as of now.
  -- Receipts are untouched: the money each payment brought in is in
  -- payment_lines, not here.
  delete from public.installments where enrollment_id = e.id and month_index > v_new.duration_months;

  for i in 1 .. v_new.duration_months loop
    v_period := (v_new.start_month + make_interval(months => i - 1))::date;
    update public.installments
    set period_month = v_period,
        due_date = public.contribution_due_date(v_period, v_new.due_day, i),
        amount_kobo = v_new.monthly_amount_kobo,
        paid_at = case when i <= v_covered then coalesce(paid_at, v_now) end,
        payment_id = case when i <= v_covered then payment_id end
    where enrollment_id = e.id and month_index = i;
    if not found then
      insert into public.installments (enrollment_id, month_index, period_month, due_date, amount_kobo, paid_at)
      values (e.id, i, v_period, public.contribution_due_date(v_period, v_new.due_day, i), v_new.monthly_amount_kobo,
              case when i <= v_covered then v_now end);
    end if;
  end loop;

  insert into public.enrollment_events (enrollment_id, kind, title, body)
  values (
    e.id, 'package_changed',
    case when v_direction = 'upgrade' then 'Upgraded to ' else 'Changed to ' end || v_new.name,
    'You moved from ' || v_old.name || ' to ' || v_new.name || '.'
      || case when v_pot > 0 then
           ' The ₦' || to_char(v_pot / 100, 'FM999,999,999') || ' you had paid now covers '
           || v_covered || case when v_covered = 1 then ' month' else ' months' end
           || case when v_credit > 0 then ', with ₦' || to_char(v_credit / 100, 'FM999,999,999') || ' carried forward' else '' end
           || '.'
         else '' end
  );

  select full_name into v_name from public.profiles where id = e.user_id;
  perform public.log_activity(
    'enrollment.package_change', 'enrollment', e.id::text,
    coalesce(nullif(v_name, ''), 'A customer') || ' ' || case when v_direction = 'upgrade' then 'upgraded' else 'downgraded' end
      || ' from ' || v_old.name || ' to ' || v_new.name,
    jsonb_build_object(
      'from_package_id', v_old.id, 'to_package_id', v_new.id, 'customer_code', e.customer_code,
      'paid_months_before', v_paid_months, 'paid_kobo', v_paid_kobo, 'months_covered', v_covered, 'credit_kobo', v_credit
    )
  );

  return jsonb_build_object(
    'enrollment_id', e.id,
    'from_package', v_old.name,
    'to_package', v_new.name,
    'direction', v_direction,
    'monthly_amount_kobo', v_new.monthly_amount_kobo,
    'duration_months', v_new.duration_months,
    'months_covered', v_covered,
    'credit_kobo', v_credit
  );
end;
$$;

revoke execute on function public.change_enrollment_package(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.change_enrollment_package(uuid, uuid, uuid) to service_role;

-- How long into the cycle a package can still be changed (terms 8.1). The
-- website also asks for it to know this migration is in: until it is, the
-- dashboard keeps "Change package" hidden.
create or replace function public.package_change_window_months()
returns integer
language sql
immutable
set search_path = ''
as $$ select 6 $$;

revoke execute on function public.package_change_window_months() from public, anon, authenticated;
grant execute on function public.package_change_window_months() to service_role;
