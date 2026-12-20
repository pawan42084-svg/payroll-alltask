-- =====================================================================
--  AllTask Payroll Tracker — automatic email schedule (run LAST, after the functions are deployed)
--  Replace the two values marked >>> below, then run in Supabase SQL Editor.
--  Times are UTC: 04:30 UTC = 10:00 India time.
-- =====================================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- remove old copies of these jobs if this script is run again
select cron.unschedule(jobname) from cron.job where jobname in ('payroll-daily', 'payroll-overdue', 'payroll-weekly');

do $$
declare
  fn_url text := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/reminders';  -- >>> your project's functions address
  secret text := 'PASTE-YOUR-CRON-SECRET';                                         -- >>> same value as the CRON_SECRET function secret
  cmd    text;
begin
  cmd := format($f$select net.http_post(url := %L, headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',%L), body := jsonb_build_object('type','%%s'))$f$, fn_url, secret);
  perform cron.schedule('payroll-daily',   '30 4 * * 1-5', format(cmd, 'daily'));    -- Mon–Fri 10:00 IST: "not updated today"
  perform cron.schedule('payroll-overdue', '0 4 * * 1-6',  format(cmd, 'overdue'));  -- Mon–Sat 09:30 IST: overdue / pay date near
  perform cron.schedule('payroll-weekly',  '30 3 * * 1',   format(cmd, 'weekly'));   -- Monday 09:00 IST: management summary
end $$;

select jobname, schedule, active from cron.job where jobname like 'payroll-%' order by jobname;
