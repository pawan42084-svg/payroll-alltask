# AllTask Payroll: payroll.alltask.live

AllTask Payroll is a payroll and payment status tracker. It has two modes:

- **Demo mode**: works with no setup. Visitors try it on fictional data, all stored in their own browser.
- **Live mode**: sign-in by email link, data saved in Supabase, and email reminders sent through Resend.

## What's in this folder

| Path | What it is |
|---|---|
| `index.html`, `styles.css`, `app.js`, `demo.js`, `live.js`, `reminders.js` | The website (`reminders.js` is also inside the email functions) |
| `config.js` | Connection settings. Leave empty for demo-only. |
| `CNAME` | Tells GitHub Pages to serve this site at payroll.alltask.live |
| `supabase-schema.sql` | Database tables, security rules and audit trail |
| `supabase-seed.sql` | Fictional demo data. Put your own name and email on the first insert line. |
| `edge-function-reminders.ts` | Email function: daily, overdue and weekly reminders. Paste-ready. |
| `edge-function-nudge.ts` | Email function: the manual "Email reminder" button. Paste-ready. |
| `supabase-cron.sql` | The automatic email schedule |

## Phase 1: site online in demo mode (about 15 minutes)

1. **Create the GitHub repository.** On GitHub, go to **New repository**, name it `payroll-alltask` and make it **Public**. Then click **uploading an existing file**, drag in everything from this folder, and click **Commit**.
2. **Turn on GitHub Pages.** In the repository, go to **Settings → Pages** and choose:
   - **Source:** Deploy from a branch
   - **Branch:** `main`, folder `/ (root)`

   Click **Save**.
3. **Point the subdomain at GitHub (GoDaddy).** Under **alltask.live → DNS → Add record**, enter:
   - **Type:** CNAME
   - **Name:** `payroll`
   - **Value:** `<your-github-username>.github.io`
4. **Switch on HTTPS.** Back in **Settings → Pages**, wait for the DNS check to pass, then tick **Enforce HTTPS**.

## Phase 2: live sign-in and real emails (about 45 minutes)

1. **Create the Supabase project.** Sign up at supabase.com and click **New project**.
2. **Set up the database.** In **SQL Editor**:
   1. Run `supabase-schema.sql`.
   2. Edit the first insert line of `supabase-seed.sql` to your name and email.
   3. Run `supabase-seed.sql`.
3. **Set the sign-in addresses.** In **Authentication → URL Configuration**:
   - **Site URL:** `https://payroll.alltask.live`
   - **Redirect URLs:** add `https://payroll.alltask.live/**`
4. **Connect the website.** In **Project Settings → API**, copy the Project URL and the `anon` public key into `config.js` on GitHub, then commit.
5. **Set up Resend.**
   1. Sign up at resend.com.
   2. Go to **Domains → Add** `alltask.live` and add the DNS records it shows to GoDaddy.
   3. Wait for **Verified**.
   4. Create an API key.
6. **Send sign-in emails through Resend.** In Supabase, go to **Authentication → Emails → SMTP Settings** and enter:
   - **Host:** `smtp.resend.com`
   - **Port:** 465
   - **User:** `resend`
   - **Password:** your Resend API key
   - **Sender:** `login@alltask.live`
7. **Add the two email functions.** In **Edge Functions → Deploy a new function → Via Editor**:
   - Name the first `reminders` and paste in `edge-function-reminders.ts`.
   - Name the second `nudge` and paste in `edge-function-nudge.ts`.
   - In each function's details, turn **Verify JWT** off. Each function does its own access check.
8. **Add the function secrets.** Under **Edge Functions → Secrets**:
   - `RESEND_API_KEY`: your Resend API key
   - `EMAIL_FROM`: `AllTask Payroll <reminders@alltask.live>`
   - `CRON_SECRET`: a long random string
   - `APP_URL`: `https://payroll.alltask.live`
   - `TIMEZONE`: `Asia/Kolkata`
9. **Start the schedule.** Put your project address and `CRON_SECRET` into `supabase-cron.sql`, then run it in **SQL Editor**.

## Roles

| Role | Can do |
|---|---|
| Admin | Everything: months, payrolls, people, sending reminders |
| Payroll Specialist | Update any payroll's status. Can't delete anything, add payrolls or change people. |
| Regional Lead | Same as a specialist, plus can nudge |
| Management | View everything and nudge specialists |
| Viewer | View only |

All of these rules are enforced by the database (row-level security), not just by the screens.

## Tested before handover

| Area | Checks |
|---|---|
| Database and security rules, on real PostgreSQL | 30/30 |
| Email functions in Deno, against the database with a mock Resend | 25/25 |
| Website in demo mode, all roles, desktop and phone, in Chrome | 52/52 |
| Website in live mode against the database and functions | 23/23 |
| Schedule script, including re-running it | Pass |
