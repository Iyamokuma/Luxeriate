-- ============================================================================
-- Three changes the business asked for on 2026-12-10:
--
--   1. Due dates. February to October are due by the last day of each month;
--      November and December are paid together by 30 November. A package's
--      due day may now be 31, meaning "the last day of the month" (28/29,
--      30 or 31 depending on the month). Every package moves to it.
--   2. Nationwide delivery. Besides the two collection points, a customer can
--      have their package delivered to any state: a "delivery" collection
--      point plus the state they pick, kept on the plan (and on the profile
--      for customers who registered without a package).
--   3. Contact messages from the website's contact form.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Due dates
-- ---------------------------------------------------------------------------
alter table public.packages drop constraint if exists packages_due_day_check;
alter table public.packages
  add constraint packages_due_day_check check (due_day between 1 and 28 or due_day = 31);
alter table public.packages alter column due_day set default 31;

update public.packages set due_day = 31 where due_day <> 31;

-- November's day is capped by November's length, so "the last day" is the
-- 30th; December moves into November as before.
create or replace function public.contribution_due_date(p_period date, p_due_day integer, p_month_index integer)
returns date
language sql
immutable
set search_path = ''
as $$
  select case
    when extract(month from p_period) = 11
      or (extract(month from p_period) = 12 and p_month_index > 1)
      then make_date(extract(year from p_period)::integer, 11, least(greatest(p_due_day, 1), 30))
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

-- Months already on the books follow the new dates (months paid in the past
-- keep the date they were paid against).
update public.installments i
set due_date = public.contribution_due_date(i.period_month, p.due_day, i.month_index)
from public.enrollments e
join public.packages p on p.id = e.package_id
where e.id = i.enrollment_id
  and (i.paid_at is null or i.due_date >= public.lagos_today())
  and i.due_date <> public.contribution_due_date(i.period_month, p.due_day, i.month_index);

-- Terms 9.1 named 20 November; the business moved it to 30 November. Only the
-- original wording is changed, so an edited version in Settings is kept.
update public.app_settings
set terms_content = replace(terms_content, 'on or before 20 November', 'on or before 30 November'),
    terms_updated_at = now()
where id = 1 and terms_content like '%on or before 20 November%';

-- ---------------------------------------------------------------------------
-- 2. Nationwide delivery
-- ---------------------------------------------------------------------------
alter table public.collection_points
  add column if not exists kind text not null default 'pickup' check (kind in ('pickup', 'delivery'));

insert into public.collection_points (id, name, address, state, sort_order, is_active, kind) values
  ('00000000-0000-4000-8000-000000000108', 'Nationwide delivery', 'Delivered to your address, anywhere in Nigeria', null, 100, true, 'delivery')
on conflict (id) do nothing;

alter table public.enrollments add column if not exists delivery_state text;
alter table public.profiles add column if not exists preferred_delivery_state text;

-- staff with customers.edit can change it, like the collection point
grant update (delivery_state) on public.enrollments to authenticated;

-- Plans: a delivery reads "Nationwide delivery · Lagos", "Home delivery to Lagos".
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
  p.name as package_name,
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
  coalesce(cp.kind, 'pickup') as collection_point_kind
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

-- Registered customers without a package yet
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
  case when cp.kind = 'delivery' and pr.preferred_delivery_state is not null then cp.name || ' · ' || pr.preferred_delivery_state else cp.name end
    as preferred_collection_point_name,
  (select count(*) from public.enrollments e where e.user_id = pr.id and e.status <> 'cancelled')::integer as plans,
  pr.preferred_delivery_state
from public.profiles pr
left join public.collection_points cp on cp.id = pr.preferred_collection_point_id
where pr.role = 'customer' and pr.registration_paid_at is not null;

-- Fulfilment emails name the delivery state too
create or replace function public.set_fulfilment_status(
  p_enrollment_ids uuid[],
  p_status public.fulfilment_status,
  p_scheduled_for timestamptz default null,
  p_note text default null
)
returns table (
  enrollment_id uuid,
  user_id uuid,
  email text,
  full_name text,
  customer_code text,
  package_name text,
  collection_point_name text,
  collection_point_address text,
  collection_scheduled_for timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_count integer;
  v_ids uuid[];
begin
  perform public.require_perm('fulfilment.manage');

  if p_status = 'collection_scheduled' and p_scheduled_for is null then
    raise exception 'SCHEDULE_REQUIRED' using errcode = 'P0001';
  end if;

  v_title := case p_status
    when 'preparing' then 'Your package is being prepared'
    when 'ready' then 'Your package is ready'
    when 'collection_scheduled' then 'Collection scheduled'
    when 'collected' then 'Package collected'
    else 'Package status updated'
  end;

  with updated as (
    update public.enrollments e
    set fulfilment_status = p_status,
        fulfilment_updated_at = now(),
        collection_scheduled_for = case when p_status = 'collection_scheduled' then p_scheduled_for
                                        else e.collection_scheduled_for end,
        fulfilment_note = coalesce(nullif(trim(coalesce(p_note, '')), ''), e.fulfilment_note)
    where e.id = any (p_enrollment_ids)
      and e.status = 'completed'
      and e.fulfilment_status is distinct from p_status
    returning e.id
  )
  select coalesce(array_agg(id), '{}') into v_ids from updated;

  v_count := coalesce(array_length(v_ids, 1), 0);
  if v_count = 0 then
    return;
  end if;

  insert into public.enrollment_events (enrollment_id, kind, title, body)
  select x, 'fulfilment:' || p_status::text, v_title,
         case when p_status = 'collection_scheduled'
              then 'Collection on ' || to_char(p_scheduled_for at time zone 'Africa/Lagos', 'FMDay, FMDD FMMonth YYYY "at" FMHH12:MI AM')
                   || coalesce('. ' || nullif(trim(coalesce(p_note, '')), ''), '')
              else nullif(trim(coalesce(p_note, '')), '') end
  from unnest(v_ids) as x;

  perform public.log_activity(
    'fulfilment.update', 'enrollment', null,
    'Moved ' || v_count || ' package' || case when v_count = 1 then '' else 's' end || ' to ' || replace(p_status::text, '_', ' '),
    jsonb_build_object('status', p_status, 'enrollment_ids', to_jsonb(v_ids), 'scheduled_for', p_scheduled_for)
  );

  return query
  select e.id, e.user_id, pr.email, pr.full_name, e.customer_code, p.name,
         case when cp.kind = 'delivery' and e.delivery_state is not null then cp.name || ' · ' || e.delivery_state else cp.name end,
         case when cp.kind = 'delivery' then 'Home delivery to ' || coalesce(e.delivery_state, pr.state, 'your state') else cp.address end,
         e.collection_scheduled_for
  from public.enrollments e
  join public.profiles pr on pr.id = e.user_id
  join public.packages p on p.id = e.package_id
  left join public.collection_points cp on cp.id = e.collection_point_id
  where e.id = any (v_ids);
end;
$$;

revoke execute on function public.set_fulfilment_status(uuid[], public.fulfilment_status, timestamptz, text) from public, anon;
grant execute on function public.set_fulfilment_status(uuid[], public.fulfilment_status, timestamptz, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Contact messages (written by the server only; staff read and close them)
-- ---------------------------------------------------------------------------
create table if not exists public.contact_messages (
  id          uuid primary key default gen_random_uuid(),
  full_name   text not null check (length(full_name) between 2 and 120),
  email       text not null check (length(email) between 3 and 200),
  phone       text check (phone is null or length(phone) <= 30),
  topic       text not null default 'general' check (length(topic) <= 40),
  message     text not null check (length(message) between 5 and 4000),
  user_id     uuid references public.profiles (id) on delete set null,
  sender_hash text,
  emailed     boolean not null default false,
  handled_at  timestamptz,
  handled_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);

create index if not exists contact_messages_created_idx on public.contact_messages (created_at desc);
create index if not exists contact_messages_sender_idx on public.contact_messages (sender_hash, created_at desc);

alter table public.contact_messages enable row level security;

drop policy if exists "contact_messages: staff read" on public.contact_messages;
create policy "contact_messages: staff read" on public.contact_messages for select to authenticated
  using (public.has_perm('customers.view'));

drop policy if exists "contact_messages: staff close" on public.contact_messages;
create policy "contact_messages: staff close" on public.contact_messages for update to authenticated
  using (public.has_perm('customers.view')) with check (public.has_perm('customers.view'));

revoke all on public.contact_messages from anon, authenticated;
grant select on public.contact_messages to authenticated;
grant update (handled_at, handled_by) on public.contact_messages to authenticated;
grant all on public.contact_messages to service_role;
