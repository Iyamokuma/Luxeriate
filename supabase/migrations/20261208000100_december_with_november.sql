-- No payments in December.
--
-- December's contribution is paid together with November's, and both are due
-- by 20 November (terms 9.1), or by the package's due day if that is earlier.
-- A plan that starts in December still pays that first month in December.
--
-- A trigger on installments applies the rule to every month the database
-- creates (create_enrollment, change_enrollment_package and anything added
-- later), so none of those functions change. Months already created and not
-- yet paid are moved here. The website's copy of the rule is
-- src/lib/schedule.ts.
--
-- The dashboard needs nothing else: a month counts as due once its due date's
-- month arrives, so in November both November and December show as due and
-- "Pay now" offers both. The November reminder now names both months and
-- their combined amount.

-- ---------------------------------------------------------------------------
-- The rule
-- ---------------------------------------------------------------------------
create or replace function public.contribution_due_date(p_period date, p_due_day integer, p_month_index integer)
returns date
language sql
immutable
set search_path = ''
as $$
  select case
    when extract(month from p_period) = 11
      or (extract(month from p_period) = 12 and p_month_index > 1)
      then make_date(extract(year from p_period)::integer, 11, least(greatest(p_due_day, 1), 20))
    else make_date(
      extract(year from p_period)::integer,
      extract(month from p_period)::integer,
      least(
        greatest(p_due_day, 1),
        extract(day from (date_trunc('month', p_period::timestamp) + interval '1 month - 1 day'))::integer
      )
    )
  end;
$$;

-- The functions that create months set due_date to the package's due day in
-- the month itself; this moves November's and December's into November.
create or replace function public.installments_december_with_november()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.due_date := public.contribution_due_date(new.period_month, extract(day from new.due_date)::integer, new.month_index);
  return new;
end;
$$;

drop trigger if exists installments_december_with_november on public.installments;
create trigger installments_december_with_november
  before insert on public.installments
  for each row execute function public.installments_december_with_november();

revoke execute on function public.installments_december_with_november() from public, anon, authenticated;

-- months already on the books (paid months keep the date they were paid against)
update public.installments i
set due_date = public.contribution_due_date(i.period_month, extract(day from i.due_date)::integer, i.month_index)
where i.paid_at is null
  and extract(month from i.period_month) in (11, 12)
  and i.due_date <> public.contribution_due_date(i.period_month, extract(day from i.due_date)::integer, i.month_index);

-- ---------------------------------------------------------------------------
-- Reminders: one email for the months that share a due date
-- ---------------------------------------------------------------------------
drop function if exists public.reminder_candidates();

create function public.reminder_candidates()
returns table (
  kind text,
  installment_id uuid,
  enrollment_id uuid,
  user_id uuid,
  email text,
  full_name text,
  customer_code text,
  package_name text,
  period_month date,
  due_date date,
  amount_kobo bigint,
  paid_count bigint,
  duration_months smallint,
  months_in_payment integer,
  through_month date
)
language sql
stable
security definer
set search_path = ''
as $$
  with s as (select * from public.app_settings where id = 1)
  select
    case when i.due_date >= public.lagos_today() then 'reminder' else 'overdue' end,
    i.id, e.id, e.user_id, pr.email, pr.full_name, e.customer_code, p.name,
    i.period_month, i.due_date,
    together.amount_kobo,
    (select count(*) from public.installments x where x.enrollment_id = e.id and x.paid_at is not null),
    e.duration_months,
    together.months,
    together.through_month
  from public.installments i
  join public.enrollments e on e.id = i.enrollment_id
  join public.profiles pr on pr.id = e.user_id
  join public.packages p on p.id = e.package_id
  cross join s
  -- the unpaid months due on the same day, paid together (November and December)
  cross join lateral (
    select coalesce(sum(x.amount_kobo), 0)::bigint as amount_kobo,
           count(*)::integer as months,
           max(x.period_month) as through_month
    from public.installments x
    where x.enrollment_id = e.id and x.paid_at is null and x.due_date = i.due_date
  ) together
  where e.status = 'active'
    and i.paid_at is null
    and (
      -- upcoming reminder: within the reminder window before the due date
      (i.due_date >= public.lagos_today() and i.due_date <= public.lagos_today() + s.reminder_days_before)
      or
      -- overdue notice: the day the grace period runs out
      (s.send_overdue_notices and i.due_date + s.late_grace_days = public.lagos_today())
    )
    -- only the earliest unpaid month per customer
    and i.month_index = (
      select min(x.month_index) from public.installments x
      where x.enrollment_id = e.id and x.paid_at is null
    );
$$;

revoke execute on function public.reminder_candidates() from public, anon, authenticated;
grant execute on function public.reminder_candidates() to service_role;
