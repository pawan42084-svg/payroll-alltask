-- =====================================================================
--  AllTask Payroll Tracker — database setup for Supabase
--  Run once in Supabase: SQL Editor → New query → paste → Run.
--  Safe to re-run: it drops and recreates the app's own objects only.
-- =====================================================================

-- ---------- clean re-run ----------
drop table if exists public.reminder_log cascade;
drop table if exists public.history cascade;
drop table if exists public.tracker cascade;
drop table if exists public.payrolls cascade;
drop table if exists public.people cascade;

-- ---------- tables ----------
create table public.people (
  id          bigint generated always as identity primary key,
  full_name   text not null unique,
  email       text not null unique check (email = lower(email) and position('@' in email) > 1),
  role        text not null check (role in ('admin','specialist','lead','management','viewer')),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table public.payrolls (
  id             bigint generated always as identity primary key,
  name           text not null unique,
  country        text not null,
  region         text not null,
  currency       text not null check (currency ~ '^[A-Z]{3}$'),
  frequency      text not null default 'Monthly' check (frequency in ('Monthly','Semi-monthly','Bi-weekly','Weekly')),
  provider       text not null,                       -- in-country partner (ICP / LPP)
  specialist_id  bigint references public.people(id),
  lead_id        bigint references public.people(id),
  live_status    text not null default 'Live' check (live_status in ('Live','No employees')),
  active         boolean not null default true
);

create table public.tracker (
  id                   bigint generated always as identity primary key,
  period               text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  payroll_id           bigint not null references public.payrolls(id) on delete cascade,
  specialist_id        bigint references public.people(id),
  pay_date             date,
  payroll_status       text not null default 'Not Started' check (payroll_status in (
                         'Not Started','Input Sent','Payroll Reports Received','Payroll Reports Not Received',
                         'Sent for Correction','In Revision - Late Input','Payroll Approved','Not Applicable')),
  payment_status       text not null default 'Awaiting Payroll Approval' check (payment_status in (
                         'Awaiting Payroll Approval','Bank File Yet to be Received from LPP','Bank File Received & Uploaded',
                         'Funds Transferred to Local Account','Funds Transferred to LPP','Funds Received','Employees Paid','Not Applicable')),
  headcount            integer check (headcount >= 0),
  net_pay              numeric(16,2) check (net_pay >= 0),
  corrections          integer not null default 0,
  late_input           boolean not null default false,
  reports_late         boolean not null default false,
  input_sent_on        timestamptz,
  reports_received_on  timestamptz,
  approved_on          timestamptz,
  paid_on              timestamptz,
  comment              text,
  updated_by           text,
  updated_at           timestamptz,
  unique (period, payroll_id)
);
create index on public.tracker (period);

create table public.history (
  id           bigint generated always as identity primary key,
  tracker_id   bigint not null references public.tracker(id) on delete cascade,
  period       text not null,
  payroll_name text not null,
  change_type  text not null,
  old_value    text,
  new_value    text,
  comment      text,
  changed_by   text,
  changed_at   timestamptz not null default now()
);
create index on public.history (tracker_id, changed_at desc);

create table public.reminder_log (
  id        bigint generated always as identity primary key,
  kind      text not null,            -- daily | overdue | weekly | nudge
  to_email  text not null,
  subject   text not null,
  status    text not null,            -- sent | failed | skipped
  detail    text,
  sent_by   text,
  sent_at   timestamptz not null default now()
);

-- ---------- who is calling ----------
create or replace function public.my_email() returns text
language sql stable as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.people where email = public.my_email() and active
$$;

create or replace function public.my_name() returns text
language sql stable security definer set search_path = public as $$
  select full_name from public.people where email = public.my_email() and active
$$;

-- ---------- business rules on every tracker update ----------
create or replace function public.tracker_rules() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text := public.my_role();
begin
  -- specialists and leads may only change the status fields, never which payroll/month a row is
  if r in ('specialist','lead') then
    new.period := old.period; new.payroll_id := old.payroll_id; new.specialist_id := old.specialist_id;
  end if;

  -- payment status only moves once the payroll is approved
  if new.payroll_status = 'Not Applicable' then
    new.payment_status := 'Not Applicable';
  elsif new.payroll_status <> 'Payroll Approved' then
    new.payment_status := 'Awaiting Payroll Approval';
  elsif new.payment_status = 'Not Applicable' then
    new.payment_status := 'Awaiting Payroll Approval';
  end if;

  if new.payroll_status = 'Payroll Approved' and new.pay_date is null then
    raise exception 'Enter the pay date before marking the payroll approved' using errcode = 'P0001';
  end if;

  -- milestone timestamps (used for turnaround and on-time metrics)
  if new.payroll_status = 'Input Sent' and new.input_sent_on is null then new.input_sent_on := now(); end if;
  if new.payroll_status = 'Payroll Reports Received' and new.reports_received_on is null then new.reports_received_on := now(); end if;
  if new.payroll_status = 'Payroll Approved' and old.payroll_status <> 'Payroll Approved' then new.approved_on := now(); end if;
  if new.payment_status = 'Employees Paid' and old.payment_status <> 'Employees Paid' then new.paid_on := now(); end if;
  if new.payroll_status = 'Sent for Correction' and old.payroll_status <> 'Sent for Correction' then new.corrections := old.corrections + 1; end if;
  if new.payroll_status = 'In Revision - Late Input' then new.late_input := true; end if;
  if new.payroll_status = 'Payroll Reports Not Received' then new.reports_late := true; end if;

  new.updated_by := coalesce(public.my_name(), 'System');
  new.updated_at := now();
  return new;
end $$;

create trigger tracker_rules before update on public.tracker
for each row execute function public.tracker_rules();

-- ---------- audit trail: every save is logged ----------
create or replace function public.tracker_history() returns trigger
language plpgsql security definer set search_path = public as $$
declare pname text;
begin
  select name into pname from public.payrolls where id = new.payroll_id;
  if new.payroll_status is distinct from old.payroll_status then
    insert into public.history (tracker_id, period, payroll_name, change_type, old_value, new_value, comment, changed_by)
    values (new.id, new.period, pname, 'Payroll status', old.payroll_status, new.payroll_status, new.comment, new.updated_by);
  end if;
  if new.payment_status is distinct from old.payment_status then
    insert into public.history (tracker_id, period, payroll_name, change_type, old_value, new_value, comment, changed_by)
    values (new.id, new.period, pname, 'Payment status', old.payment_status, new.payment_status, new.comment, new.updated_by);
  end if;
  if new.payroll_status is not distinct from old.payroll_status and new.payment_status is not distinct from old.payment_status then
    insert into public.history (tracker_id, period, payroll_name, change_type, old_value, new_value, comment, changed_by)
    values (new.id, new.period, pname, 'Daily update', new.payroll_status, new.payment_status, new.comment, new.updated_by);
  end if;
  return null;
end $$;

create trigger tracker_history after update on public.tracker
for each row execute function public.tracker_history();

-- ---------- admin actions ----------
create or replace function public.create_month(p_period text) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if public.my_role() is distinct from 'admin' then raise exception 'Only admins can start a new month' using errcode = '42501'; end if;
  if p_period !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'Month must look like 2026-12'; end if;
  insert into public.tracker (period, payroll_id, specialist_id, payroll_status, payment_status)
  select p_period, p.id, p.specialist_id,
         case when p.live_status = 'No employees' then 'Not Applicable' else 'Not Started' end,
         case when p.live_status = 'No employees' then 'Not Applicable' else 'Awaiting Payroll Approval' end
  from public.payrolls p
  where p.active and not exists (select 1 from public.tracker t where t.period = p_period and t.payroll_id = p.id);
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.reassign_payroll(p_payroll_id bigint, p_specialist_id bigint, p_period text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'Only admins can reassign payrolls' using errcode = '42501'; end if;
  update public.payrolls set specialist_id = p_specialist_id where id = p_payroll_id;
  update public.tracker set specialist_id = p_specialist_id where payroll_id = p_payroll_id and period >= p_period;
end $$;

-- ---------- row-level security ----------
alter table public.people       enable row level security;
alter table public.payrolls     enable row level security;
alter table public.tracker      enable row level security;
alter table public.history      enable row level security;
alter table public.reminder_log enable row level security;

create policy "members read"  on public.people   for select to authenticated using (public.my_role() is not null);
create policy "admin writes"  on public.people   for all    to authenticated using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
create policy "members read"  on public.payrolls for select to authenticated using (public.my_role() is not null);
create policy "admin writes"  on public.payrolls for all    to authenticated using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
create policy "members read"  on public.tracker  for select to authenticated using (public.my_role() is not null);
create policy "team updates"  on public.tracker  for update to authenticated
  using (public.my_role() in ('admin','specialist','lead')) with check (public.my_role() in ('admin','specialist','lead'));
create policy "admin inserts" on public.tracker  for insert to authenticated with check (public.my_role() = 'admin');
create policy "admin deletes" on public.tracker  for delete to authenticated using (public.my_role() = 'admin');
create policy "members read"  on public.history  for select to authenticated using (public.my_role() is not null);
create policy "managers read" on public.reminder_log for select to authenticated using (public.my_role() in ('admin','lead','management'));

revoke all on all tables in schema public from anon;
grant select, insert, update, delete on public.people, public.payrolls, public.tracker, public.history, public.reminder_log to authenticated;
revoke insert, update, delete on public.history, public.reminder_log from authenticated;
grant execute on function public.create_month(text), public.reassign_payroll(bigint, bigint, text), public.my_role(), public.my_name() to authenticated;
revoke execute on function public.create_month(text), public.reassign_payroll(bigint, bigint, text) from anon, public;
