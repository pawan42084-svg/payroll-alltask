-- =====================================================================
--  AllTask Payroll Tracker — demo data (fictional people, partners, payrolls)
--  1) Change the two lines marked >>> to your own name and email.
--  2) Run after schema.sql. Re-running replaces the demo data.
-- =====================================================================
truncate public.reminder_log, public.history, public.tracker, public.payrolls, public.people restart identity cascade;

insert into public.people (full_name, email, role) values
  ('Site Admin',  'admin@example.com',  'admin');      -- >>> change to your name and email, e.g. ('Pawan Kumar Rai', 'you@alltask.live', 'admin')

insert into public.people (full_name, email, role) values
  ('Laura Bennett', 'laura.bennett@demo.alltask.live', 'management'),
  ('Isabel Ruiz',   'isabel.ruiz@demo.alltask.live',   'lead'),
  ('James Okafor',  'james.okafor@demo.alltask.live',  'lead'),
  ('Kavya Iyer',    'kavya.iyer@demo.alltask.live',    'lead'),
  ('Aisha Khan',    'aisha.khan@demo.alltask.live',    'specialist'),
  ('Ben Carter',    'ben.carter@demo.alltask.live',    'specialist'),
  ('Chloe Martin',  'chloe.martin@demo.alltask.live',  'specialist'),
  ('Diego Alvarez', 'diego.alvarez@demo.alltask.live', 'specialist'),
  ('Emma Novak',    'emma.novak@demo.alltask.live',    'specialist'),
  ('Farid Haddad',  'farid.haddad@demo.alltask.live',  'specialist'),
  ('Grace Liu',     'grace.liu@demo.alltask.live',     'specialist'),
  ('Hiro Tanaka',   'hiro.tanaka@demo.alltask.live',   'specialist');

-- payrolls: name, country, region, currency, frequency, provider, specialist, lead, live
with p(country, region, currency, freq, provider, spec, lead, live) as (values
  ('United Kingdom','Europe','GBP','Monthly','Northwind Payroll','Emma Novak','James Okafor','Live'),
  ('Ireland','Europe','EUR','Monthly','Northwind Payroll','Emma Novak','James Okafor','Live'),
  ('Germany','Europe','EUR','Monthly','Summit Payroll Co','Emma Novak','James Okafor','Live'),
  ('France','Europe','EUR','Monthly','Summit Payroll Co','Chloe Martin','James Okafor','Live'),
  ('Spain','Europe','EUR','Monthly','Summit Payroll Co','Chloe Martin','James Okafor','Live'),
  ('Netherlands','Europe','EUR','Monthly','Northwind Payroll','Chloe Martin','James Okafor','Live'),
  ('Poland','Europe','PLN','Monthly','Crescent Workforce','Chloe Martin','James Okafor','Live'),
  ('Sweden','Europe','SEK','Monthly','Northwind Payroll','Emma Novak','James Okafor','No employees'),
  ('United Arab Emirates','Middle East & Africa','AED','Monthly','Crescent Workforce','Farid Haddad','James Okafor','Live'),
  ('Saudi Arabia','Middle East & Africa','SAR','Monthly','Crescent Workforce','Farid Haddad','James Okafor','Live'),
  ('Egypt','Middle East & Africa','EGP','Monthly','Crescent Workforce','Farid Haddad','James Okafor','Live'),
  ('South Africa','Middle East & Africa','ZAR','Monthly','Harbor HR Partners','Aisha Khan','James Okafor','Live'),
  ('Kenya','Middle East & Africa','KES','Monthly','Harbor HR Partners','Aisha Khan','James Okafor','Live'),
  ('Nigeria','Middle East & Africa','NGN','Monthly','Harbor HR Partners','Aisha Khan','James Okafor','Live'),
  ('India','Asia Pacific','INR','Monthly','Lumen ICP Group','Grace Liu','Kavya Iyer','Live'),
  ('Singapore','Asia Pacific','SGD','Monthly','Meridian Employer Services','Grace Liu','Kavya Iyer','Live'),
  ('Hong Kong','Asia Pacific','HKD','Monthly','Meridian Employer Services','Grace Liu','Kavya Iyer','Live'),
  ('China','Asia Pacific','CNY','Monthly','Meridian Employer Services','Hiro Tanaka','Kavya Iyer','Live'),
  ('Japan','Asia Pacific','JPY','Monthly','Lumen ICP Group','Hiro Tanaka','Kavya Iyer','Live'),
  ('South Korea','Asia Pacific','KRW','Monthly','Lumen ICP Group','Hiro Tanaka','Kavya Iyer','Live'),
  ('Philippines','Asia Pacific','PHP','Semi-monthly','Lumen ICP Group','Aisha Khan','Kavya Iyer','Live'),
  ('Australia','Asia Pacific','AUD','Monthly','Meridian Employer Services','Hiro Tanaka','Kavya Iyer','Live'),
  ('Malaysia','Asia Pacific','MYR','Monthly','Lumen ICP Group','Grace Liu','Kavya Iyer','Live'),
  ('Vietnam','Asia Pacific','VND','Monthly','Lumen ICP Group','Grace Liu','Kavya Iyer','No employees'),
  ('United States','North America','USD','Bi-weekly','Summit Payroll Co','Ben Carter','Isabel Ruiz','Live'),
  ('Canada','North America','CAD','Bi-weekly','Summit Payroll Co','Ben Carter','Isabel Ruiz','Live'),
  ('Mexico','Latin America','MXN','Semi-monthly','Harbor HR Partners','Diego Alvarez','Isabel Ruiz','Live'),
  ('Brazil','Latin America','BRL','Monthly','Harbor HR Partners','Diego Alvarez','Isabel Ruiz','Live'),
  ('Argentina','Latin America','ARS','Monthly','Crescent Workforce','Diego Alvarez','Isabel Ruiz','Live'),
  ('Colombia','Latin America','COP','Monthly','Crescent Workforce','Diego Alvarez','Isabel Ruiz','Live'),
  ('Chile','Latin America','CLP','Monthly','Harbor HR Partners','Ben Carter','Isabel Ruiz','Live'),
  ('Peru','Latin America','PEN','Monthly','Crescent Workforce','Ben Carter','Isabel Ruiz','No employees')
)
insert into public.payrolls (name, country, region, currency, frequency, provider, specialist_id, lead_id, live_status)
select p.country || ' - Paygroup 1', p.country, p.region, p.currency, p.freq, p.provider, s.id, l.id, p.live
from p join public.people s on s.full_name = p.spec join public.people l on l.full_name = p.lead;

-- six months of tracker rows: five closed months + the current month in progress
do $$
declare
  m int; per text; pay date; r record; x double precision; hc int; base numeric;
  fx numeric; ps text; pm text; t0 timestamptz; corr int; late boolean; rlate boolean;
  cur date := date_trunc('month', current_date)::date;
begin
  perform setseed(0.42);
  for m in reverse 5..0 loop
    per := to_char(cur - make_interval(months => m), 'YYYY-MM');
    for r in select * from public.payrolls order by id loop
      pay := (date_trunc('month', cur - make_interval(months => m)) + interval '1 month' - interval '1 day')::date - (floor(random()*8))::int;
      hc  := 5 + floor(random()*120)::int;
      fx  := case r.currency when 'JPY' then 150 when 'KRW' then 1350 when 'INR' then 83 when 'PHP' then 56 when 'VND' then 24000
               when 'NGN' then 1500 when 'EGP' then 48 when 'ZAR' then 18 when 'KES' then 130 when 'MXN' then 17 when 'BRL' then 5
               when 'ARS' then 900 when 'COP' then 3900 when 'CLP' then 920 when 'PEN' then 3.7 when 'PLN' then 4 when 'SEK' then 10.5
               when 'AED' then 3.67 when 'SAR' then 3.75 when 'CNY' then 7.2 when 'HKD' then 7.8 when 'SGD' then 1.35 when 'MYR' then 4.7
               when 'AUD' then 1.5 when 'CAD' then 1.36 when 'GBP' then 0.79 when 'EUR' then 0.92 else 1 end;
      base := round((hc * (1800 + random()*3200) * fx)::numeric, 2);
      corr := case when random() < 0.25 then 1 + floor(random()*2)::int else 0 end;
      late := random() < 0.15; rlate := random() < (case r.provider when 'Crescent Workforce' then 0.4 when 'Harbor HR Partners' then 0.25 else 0.08 end);
      t0 := (date_trunc('month', cur - make_interval(months => m)) + interval '2 days') + (random()*3) * interval '1 day';

      if r.live_status = 'No employees' then
        ps := 'Not Applicable'; pm := 'Not Applicable';
        insert into public.tracker (period, payroll_id, specialist_id, pay_date, payroll_status, payment_status, updated_by, updated_at)
        values (per, r.id, r.specialist_id, null, ps, pm, 'System', t0);
      elsif m > 0 then
        -- closed months: paid, mostly on time
        insert into public.tracker (period, payroll_id, specialist_id, pay_date, payroll_status, payment_status, headcount, net_pay,
          corrections, late_input, reports_late, input_sent_on, reports_received_on, approved_on, paid_on, comment, updated_by, updated_at)
        values (per, r.id, r.specialist_id, pay, 'Payroll Approved', 'Employees Paid', hc, base, corr, late, rlate,
          t0, t0 + (3 + random()*4 + case when rlate then 3 else 0 end) * interval '1 day',
          t0 + (7 + random()*6 + corr*2 + case when rlate then 3 else 0 end) * interval '1 day',
          pay::timestamptz + (case when random() < (case r.provider when 'Crescent Workforce' then 0.3 else 0.08 end) then 1 + floor(random()*3) else -floor(random()*2) end) * interval '1 day',
          'Closed', (select full_name from public.people where id = r.specialist_id), pay::timestamptz + interval '1 day');
      else
        -- current month: spread across the workflow
        x := random();
        ps := case when x < .10 then 'Not Started' when x < .25 then 'Input Sent' when x < .40 then 'Payroll Reports Received'
                   when x < .48 then 'Payroll Reports Not Received' when x < .56 then 'Sent for Correction'
                   when x < .62 then 'In Revision - Late Input' else 'Payroll Approved' end;
        pm := case when ps <> 'Payroll Approved' then 'Awaiting Payroll Approval'
                   else (array['Bank File Yet to be Received from LPP','Bank File Received & Uploaded','Funds Transferred to Local Account',
                               'Funds Transferred to LPP','Funds Received','Employees Paid'])[1 + floor(random()*6)::int] end;
        insert into public.tracker (period, payroll_id, specialist_id, pay_date, payroll_status, payment_status, headcount, net_pay,
          corrections, late_input, reports_late, input_sent_on, reports_received_on, approved_on, paid_on, comment, updated_by, updated_at)
        values (per, r.id, r.specialist_id, current_date + (floor(random()*16) - 4)::int, ps, pm,
          case when ps = 'Not Started' then null else hc end, case when ps = 'Payroll Approved' then base end,
          case when ps = 'Sent for Correction' then 1 else 0 end, ps = 'In Revision - Late Input', ps = 'Payroll Reports Not Received',
          case when ps <> 'Not Started' then now() - interval '9 days' end,
          case when ps in ('Payroll Reports Received','Sent for Correction','Payroll Approved') then now() - interval '5 days' end,
          case when ps = 'Payroll Approved' then now() - interval '2 days' end,
          case when pm = 'Employees Paid' then now() - interval '1 day' end,
          null, (select full_name from public.people where id = r.specialist_id),
          now() - (floor(random()*3) * interval '1 day') - random() * interval '6 hours');
      end if;
    end loop;
  end loop;
end $$;
