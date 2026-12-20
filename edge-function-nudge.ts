// @ts-nocheck
// AllTask Payroll — Supabase Edge Function 'nudge' (single file: paste this into the Supabase editor)
// Built from supabase/functions/_shared/*.js and nudge/handler.js — edit those, then rebuild.
import { createClient } from "npm:@supabase/supabase-js@2";

// Shared reminder logic — used by the Supabase email functions AND by the website's demo outbox,
// so a preview in the demo and a real email are built by exactly the same code.
// Plain JavaScript (ES module) with no dependencies so both Deno and browsers can import it.

export const PAYROLL_STATUSES = ["Not Started", "Input Sent", "Payroll Reports Received", "Payroll Reports Not Received",
  "Sent for Correction", "In Revision - Late Input", "Payroll Approved", "Not Applicable"];
export const PAYMENT_STATUSES = ["Awaiting Payroll Approval", "Bank File Yet to be Received from LPP", "Bank File Received & Uploaded",
  "Funds Transferred to Local Account", "Funds Transferred to LPP", "Funds Received", "Employees Paid", "Not Applicable"];
export const ATTENTION = ["Payroll Reports Not Received", "Sent for Correction", "In Revision - Late Input"];

/** YYYY-MM-DD for a moment in a given IANA time zone */
export function localDate(when, tz = "Asia/Kolkata") {
  const d = when instanceof Date ? when : new Date(when);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
export function daysBetween(fromYmd, toYmd) {
  return Math.round((Date.UTC(...ymd(toYmd)) - Date.UTC(...ymd(fromYmd))) / 86400000);
}
function ymd(s) { const [y, m, d] = s.slice(0, 10).split("-").map(Number); return [y, m - 1, d]; }

export const isOpen = (t) => t.payroll_status !== "Not Applicable" && t.payment_status !== "Employees Paid";
export const isOverdue = (t, today) => isOpen(t) && !!t.pay_date && t.pay_date < today;
export const isDueSoon = (t, today) => isOpen(t) && !!t.pay_date && t.pay_date >= today &&
  daysBetween(today, t.pay_date) <= 2 && t.payroll_status !== "Payroll Approved";
export const isStale = (t, today, tz) => isOpen(t) && (!t.updated_at || localDate(t.updated_at, tz) < today);

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (ymdStr) => ymdStr ? new Date(Date.UTC(...ymd(ymdStr))).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" }) : "Not set";

function shell(title, intro, body, appUrl) {
  return `<div style="font-family:Segoe UI,Arial,sans-serif;color:#0F172A;max-width:680px">
<div style="background:#0B1F3A;color:#fff;padding:14px 18px;font-size:16px;font-weight:600">AllTask Payroll · ${esc(title)}</div>
<div style="padding:16px 18px;border:1px solid #E2E8F0;border-top:0">
<p style="margin:0 0 12px">${intro}</p>${body}
${appUrl ? `<p style="margin:16px 0 0"><a href="${esc(appUrl)}" style="background:#2563EB;color:#fff;padding:9px 16px;border-radius:6px;text-decoration:none;font-weight:600">Open the tracker</a></p>` : ""}
<p style="margin:16px 0 0;font-size:12px;color:#64748B">Automatic reminder from AllTask Payroll.</p></div></div>`;
}
function table(rows, cols) {
  const th = cols.map((c) => `<th style="text-align:left;padding:6px 8px;background:#EEF2F7;font-size:12px;color:#475569">${esc(c[0])}</th>`).join("");
  const tr = rows.map((r) => `<tr>${cols.map((c) => `<td style="padding:6px 8px;border-bottom:1px solid #E2E8F0;font-size:13px">${esc(c[1](r))}</td>`).join("")}</tr>`).join("");
  return `<table style="border-collapse:collapse;width:100%"><tr>${th}</tr>${tr}</table>`;
}
const rowCols = (today) => [
  ["Payroll", (t) => t.payroll_name],
  ["Pay date", (t) => fmt(t.pay_date) + (t.pay_date ? (t.pay_date < today ? ` (${daysBetween(t.pay_date, today)}d overdue)` : ` (in ${daysBetween(today, t.pay_date)}d)`) : "")],
  ["Payroll status", (t) => t.payroll_status],
  ["Payment status", (t) => t.payment_status],
];

function byPerson(rows, key) {
  const m = new Map();
  for (const r of rows) { if (r[key] == null) continue; if (!m.has(r[key])) m.set(r[key], []); m.get(r[key]).push(r); }
  return m;
}

/**
 * ctx = { tracker: [...rows with payroll_name, specialist_id, lead_id, region, provider], people: [...], today, tz, appUrl }
 * Each builder returns [{ kind, to, cc, subject, html, count }]
 */
export function buildDaily(ctx) {
  const { tracker, people, today, tz, appUrl } = ctx;
  const out = [];
  for (const [sid, rows] of byPerson(tracker.filter((t) => isStale(t, today, tz)), "specialist_id")) {
    const p = people.find((x) => x.id === sid && x.active); if (!p) continue;
    rows.sort((a, b) => (a.pay_date || "9999").localeCompare(b.pay_date || "9999"));
    out.push({ kind: "daily", to: [p.email], cc: [], count: rows.length,
      subject: `Daily update needed: ${rows.length} payroll${rows.length > 1 ? "s" : ""} not updated today`,
      html: shell("Daily reminder", `Hi ${esc(p.full_name.split(" ")[0])}, these payrolls haven't had an update today. Please open each one and save its latest status or a short note.`,
        table(rows, rowCols(today)), appUrl) });
  }
  return out;
}

export function buildOverdue(ctx) {
  const { tracker, people, today, appUrl } = ctx;
  const flagged = tracker.filter((t) => isOverdue(t, today) || isDueSoon(t, today));
  const out = [];
  for (const [sid, rows] of byPerson(flagged, "specialist_id")) {
    const p = people.find((x) => x.id === sid && x.active); if (!p) continue;
    const leads = [...new Set(rows.map((r) => r.lead_id))].map((id) => people.find((x) => x.id === id && x.active)).filter(Boolean);
    const over = rows.filter((t) => isOverdue(t, today)), soon = rows.filter((t) => !isOverdue(t, today));
    let body = "";
    if (over.length) body += `<h3 style="color:#DC2626;font-size:14px;margin:8px 0">Pay date passed, employees not yet paid (${over.length})</h3>` + table(over, rowCols(today));
    if (soon.length) body += `<h3 style="color:#D97706;font-size:14px;margin:14px 0 8px">Pay date within 2 days, payroll not yet approved (${soon.length})</h3>` + table(soon, rowCols(today));
    out.push({ kind: "overdue", to: [p.email], cc: leads.map((l) => l.email).filter((e) => e !== p.email), count: rows.length,
      subject: over.length ? `Overdue: ${over.length} payroll${over.length > 1 ? "s" : ""} past pay date` : `Pay date approaching: ${soon.length} payroll${soon.length > 1 ? "s" : ""} not approved`,
      html: shell("Pay date alert", `Hi ${esc(p.full_name.split(" ")[0])}, these payrolls need attention today.`, body, appUrl) });
  }
  return out;
}

export function summarise(tracker, today, tz) {
  const live = tracker.filter((t) => t.payroll_status !== "Not Applicable");
  const count = (f) => live.filter(f).length;
  return {
    inScope: live.length,
    approved: count((t) => t.payroll_status === "Payroll Approved"),
    attention: count((t) => ATTENTION.includes(t.payroll_status)),
    paid: count((t) => t.payment_status === "Employees Paid"),
    overdue: count((t) => isOverdue(t, today)),
    stale: count((t) => isStale(t, today, tz)),
  };
}

export function buildWeekly(ctx) {
  const { tracker, people, today, tz, appUrl, period } = ctx;
  const s = summarise(tracker, today, tz);
  const recips = people.filter((p) => p.active && (p.role === "management" || p.role === "admin")).map((p) => p.email);
  if (!recips.length) return [];
  const tiles = [["In scope", s.inScope, "#2563EB"], ["Approved", s.approved, "#16A34A"], ["Needs attention", s.attention, "#D97706"],
    ["Employees paid", s.paid, "#0D9488"], ["Overdue", s.overdue, "#DC2626"], ["Not updated today", s.stale, "#7C3AED"]]
    .map(([l, v, c]) => `<td style="padding:8px 10px;border:1px solid #E2E8F0;border-left:4px solid ${c}"><div style="font-size:11px;color:#64748B">${l}</div><div style="font-size:22px;font-weight:700;color:${c}">${v}</div></td>`).join("");
  const groups = (key, label) => {
    const m = byPerson(tracker.filter((t) => t.payroll_status !== "Not Applicable"), key);
    const rows = [...m.entries()].map(([k, r]) => ({ k: key === "specialist_id" ? (people.find((p) => p.id === k)?.full_name || "Unassigned") : k,
      total: r.length, appr: r.filter((t) => t.payroll_status === "Payroll Approved").length,
      paid: r.filter((t) => t.payment_status === "Employees Paid").length, over: r.filter((t) => isOverdue(t, today)).length }))
      .sort((a, b) => b.over - a.over || b.total - a.total);
    return table(rows, [[label, (r) => r.k], ["Payrolls", (r) => r.total], ["Approved", (r) => r.appr], ["Paid", (r) => r.paid], ["Overdue", (r) => r.over]]);
  };
  const over = tracker.filter((t) => isOverdue(t, today));
  const body = `<table style="border-collapse:separate;border-spacing:6px;width:100%"><tr>${tiles}</tr></table>
<h3 style="font-size:14px;margin:14px 0 6px">Overdue (${over.length})</h3>${over.length ? table(over, [["Payroll", (t) => t.payroll_name], ...rowCols(today).slice(1), ["Specialist", (t) => people.find((p) => p.id === t.specialist_id)?.full_name || ""]]) : "<p>None — all payrolls are on track.</p>"}
<h3 style="font-size:14px;margin:14px 0 6px">By region</h3>${groups("region", "Region")}
<h3 style="font-size:14px;margin:14px 0 6px">By specialist</h3>${groups("specialist_id", "Specialist")}
<h3 style="font-size:14px;margin:14px 0 6px">By partner (ICP / LPP)</h3>${groups("provider", "Partner")}`;
  return [{ kind: "weekly", to: recips, cc: [], count: s.inScope,
    subject: `Weekly payroll summary ${period || ""}: ${s.approved}/${s.inScope} approved, ${s.overdue} overdue`,
    html: shell("Weekly management summary", `Here is where payrolls stand as of ${fmt(today)}.`, body, appUrl) }];
}

export function buildNudge(ctx, row, sender, note) {
  const { people, today, appUrl } = ctx;
  const p = people.find((x) => x.id === row.specialist_id && x.active);
  if (!p) return [];
  const msg = note && note.trim() ? `<blockquote style="border-left:3px solid #2563EB;margin:10px 0;padding:6px 12px;color:#334155">${esc(note.trim())}</blockquote>` : "";
  return [{ kind: "nudge", to: [p.email], cc: sender?.email && sender.email !== p.email ? [sender.email] : [], count: 1,
    subject: `Please update: ${row.payroll_name}`,
    html: shell("Update requested", `Hi ${esc(p.full_name.split(" ")[0])}, ${esc(sender?.full_name || "Your manager")} has asked for an update on <b>${esc(row.payroll_name)}</b>.`,
      msg + table([row], rowCols(today)), appUrl) }];
}

// Server helpers shared by the email functions (runs in Supabase Edge Functions / Deno).
// Depends on: createClient (supabase-js) and the builders in reminders.js.

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

export function env(name, fallback) {
  const v = Deno.env.get(name);
  if (v === undefined || v === "") {
    if (fallback !== undefined) return fallback;
    throw new Error(`Missing secret ${name}`);
  }
  return v;
}

export function serviceClient() {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
}

/** Everything the email builders need, for one month */
export async function loadContext(db, period) {
  const tz = env("TIMEZONE", "Asia/Kolkata");
  const today = localDate(new Date(), tz);
  const per = period || today.slice(0, 7);
  const [pp, tt] = await Promise.all([
    db.from("people").select("id, full_name, email, role, active"),
    db.from("tracker").select("*, payrolls(name, country, region, provider, currency, lead_id)").eq("period", per),
  ]);
  if (pp.error) throw new Error("Reading people: " + pp.error.message);
  if (tt.error) throw new Error("Reading tracker: " + tt.error.message);
  return {
    people: pp.data, today, tz, period: per, appUrl: env("APP_URL", "https://payroll.alltask.live"),
    tracker: tt.data.map((t) => ({ ...t, payroll_name: t.payrolls?.name, country: t.payrolls?.country, region: t.payrolls?.region,
      provider: t.payrolls?.provider, currency: t.payrolls?.currency, lead_id: t.payrolls?.lead_id })),
  };
}

/** Send each email through Resend and record it in reminder_log */
export async function sendAll(db, emails, sentBy) {
  const key = Deno.env.get("RESEND_API_KEY");
  const from = env("EMAIL_FROM", "AllTask Payroll <reminders@alltask.live>");
  const dry = !key || Deno.env.get("DRY_RUN") === "true";
  const results = [];
  for (const m of emails) {
    let status = "sent", detail = "";
    if (dry) {
      status = "skipped"; detail = "Not sent: DRY_RUN is on or RESEND_API_KEY is missing";
    } else {
      try {
        const r = await fetch(env("RESEND_API_URL", "https://api.resend.com/emails"), {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({ from, to: m.to, cc: m.cc.length ? m.cc : undefined, subject: m.subject, html: m.html }),
        });
        const txt = await r.text();
        if (!r.ok) { status = "failed"; detail = `${r.status} ${txt.slice(0, 300)}`; } else detail = txt.slice(0, 200);
      } catch (e) { status = "failed"; detail = String(e?.message || e).slice(0, 300); }
      await new Promise((res) => setTimeout(res, Number(Deno.env.get("SEND_GAP_MS") ?? 600))); // Resend allows ~2 emails/second
    }
    const log = await db.from("reminder_log").insert(m.to.map((to) => ({ kind: m.kind, to_email: to, subject: m.subject, status, detail, sent_by: sentBy })));
    if (log.error) detail += ` (log error: ${log.error.message})`;
    results.push({ kind: m.kind, to: m.to, cc: m.cc, subject: m.subject, status, detail });
  }
  return results;
}

/** The signed-in person calling the function (from their login token), or null */
export async function callerPerson(db, req) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return null;
  const { data, error } = await db.auth.getUser(jwt);
  const email = data?.user?.email?.toLowerCase();
  if (error || !email) return null;
  const { data: p } = await db.from("people").select("*").eq("email", email).eq("active", true).maybeSingle();
  return p || null;
}

export function isWeekend(ymdStr) {
  const [y, m, d] = ymdStr.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return day === 0 || day === 6;
}

// POST /functions/v1/nudge   body: { "tracker_id": 123, "note": "optional message" }
// Lets admins, regional leads and management email a specialist about one payroll.

export async function handleNudge(req) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const db = serviceClient();
    const me = await callerPerson(db, req);
    if (!me || !["admin", "lead", "management"].includes(me.role)) return json({ error: "Only admins, leads and management can send reminders" }, 403);
    const body = await req.json().catch(() => ({}));
    const id = Number(body.tracker_id);
    if (!Number.isInteger(id) || id <= 0) return json({ error: "tracker_id is required" }, 400);

    const { data: t, error } = await db.from("tracker").select("*, payrolls(name, country, region, provider, currency, lead_id)").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!t) return json({ error: "Payroll row not found" }, 404);
    const row = { ...t, payroll_name: t.payrolls?.name, region: t.payrolls?.region, provider: t.payrolls?.provider, lead_id: t.payrolls?.lead_id };

    const ctx = await loadContext(db, t.period);
    const emails = buildNudge(ctx, row, me, String(body.note || "").slice(0, 1000));
    if (!emails.length) return json({ error: "This payroll has no active specialist to remind" }, 422);
    const results = await sendAll(db, emails, me.full_name);
    return json({ sent: results.filter((r) => r.status === "sent").length, results });
  } catch (e) {
    return json({ error: String(e?.message || e) }, 500);
  }
}

Deno.serve(handleNudge);
