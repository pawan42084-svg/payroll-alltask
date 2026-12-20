// Demo mode: the whole app runs in the visitor's browser on fictional data.
// The rules below mirror the database trigger in supabase/schema.sql so the demo behaves like the live system.
import * as R from "./reminders.js";

const KEY = "alltask-payroll-demo-v1";
const PEOPLE = [
  ["Demo Admin", "admin@demo.alltask.live", "admin"], ["Laura Bennett", "laura.bennett@demo.alltask.live", "management"],
  ["Isabel Ruiz", "isabel.ruiz@demo.alltask.live", "lead"], ["James Okafor", "james.okafor@demo.alltask.live", "lead"],
  ["Kavya Iyer", "kavya.iyer@demo.alltask.live", "lead"], ["Aisha Khan", "aisha.khan@demo.alltask.live", "specialist"],
  ["Ben Carter", "ben.carter@demo.alltask.live", "specialist"], ["Chloe Martin", "chloe.martin@demo.alltask.live", "specialist"],
  ["Diego Alvarez", "diego.alvarez@demo.alltask.live", "specialist"], ["Emma Novak", "emma.novak@demo.alltask.live", "specialist"],
  ["Farid Haddad", "farid.haddad@demo.alltask.live", "specialist"], ["Grace Liu", "grace.liu@demo.alltask.live", "specialist"],
  ["Hiro Tanaka", "hiro.tanaka@demo.alltask.live", "specialist"],
];
// country, region, currency, frequency, partner, specialist, lead, live, fx per USD
const PAYROLLS = [
  ["United Kingdom","Europe","GBP","Monthly","Northwind Payroll","Emma Novak","James Okafor","Live",.79],
  ["Ireland","Europe","EUR","Monthly","Northwind Payroll","Emma Novak","James Okafor","Live",.92],
  ["Germany","Europe","EUR","Monthly","Summit Payroll Co","Emma Novak","James Okafor","Live",.92],
  ["France","Europe","EUR","Monthly","Summit Payroll Co","Chloe Martin","James Okafor","Live",.92],
  ["Spain","Europe","EUR","Monthly","Summit Payroll Co","Chloe Martin","James Okafor","Live",.92],
  ["Netherlands","Europe","EUR","Monthly","Northwind Payroll","Chloe Martin","James Okafor","Live",.92],
  ["Poland","Europe","PLN","Monthly","Crescent Workforce","Chloe Martin","James Okafor","Live",4],
  ["Sweden","Europe","SEK","Monthly","Northwind Payroll","Emma Novak","James Okafor","No employees",10.5],
  ["United Arab Emirates","Middle East & Africa","AED","Monthly","Crescent Workforce","Farid Haddad","James Okafor","Live",3.67],
  ["Saudi Arabia","Middle East & Africa","SAR","Monthly","Crescent Workforce","Farid Haddad","James Okafor","Live",3.75],
  ["Egypt","Middle East & Africa","EGP","Monthly","Crescent Workforce","Farid Haddad","James Okafor","Live",48],
  ["South Africa","Middle East & Africa","ZAR","Monthly","Harbor HR Partners","Aisha Khan","James Okafor","Live",18],
  ["Kenya","Middle East & Africa","KES","Monthly","Harbor HR Partners","Aisha Khan","James Okafor","Live",130],
  ["Nigeria","Middle East & Africa","NGN","Monthly","Harbor HR Partners","Aisha Khan","James Okafor","Live",1500],
  ["India","Asia Pacific","INR","Monthly","Lumen ICP Group","Grace Liu","Kavya Iyer","Live",83],
  ["Singapore","Asia Pacific","SGD","Monthly","Meridian Employer Services","Grace Liu","Kavya Iyer","Live",1.35],
  ["Hong Kong","Asia Pacific","HKD","Monthly","Meridian Employer Services","Grace Liu","Kavya Iyer","Live",7.8],
  ["China","Asia Pacific","CNY","Monthly","Meridian Employer Services","Hiro Tanaka","Kavya Iyer","Live",7.2],
  ["Japan","Asia Pacific","JPY","Monthly","Lumen ICP Group","Hiro Tanaka","Kavya Iyer","Live",150],
  ["South Korea","Asia Pacific","KRW","Monthly","Lumen ICP Group","Hiro Tanaka","Kavya Iyer","Live",1350],
  ["Philippines","Asia Pacific","PHP","Semi-monthly","Lumen ICP Group","Aisha Khan","Kavya Iyer","Live",56],
  ["Australia","Asia Pacific","AUD","Monthly","Meridian Employer Services","Hiro Tanaka","Kavya Iyer","Live",1.5],
  ["Malaysia","Asia Pacific","MYR","Monthly","Lumen ICP Group","Grace Liu","Kavya Iyer","Live",4.7],
  ["Vietnam","Asia Pacific","VND","Monthly","Lumen ICP Group","Grace Liu","Kavya Iyer","No employees",24000],
  ["United States","North America","USD","Bi-weekly","Summit Payroll Co","Ben Carter","Isabel Ruiz","Live",1],
  ["Canada","North America","CAD","Bi-weekly","Summit Payroll Co","Ben Carter","Isabel Ruiz","Live",1.36],
  ["Mexico","Latin America","MXN","Semi-monthly","Harbor HR Partners","Diego Alvarez","Isabel Ruiz","Live",17],
  ["Brazil","Latin America","BRL","Monthly","Harbor HR Partners","Diego Alvarez","Isabel Ruiz","Live",5],
  ["Argentina","Latin America","ARS","Monthly","Crescent Workforce","Diego Alvarez","Isabel Ruiz","Live",900],
  ["Colombia","Latin America","COP","Monthly","Crescent Workforce","Diego Alvarez","Isabel Ruiz","Live",3900],
  ["Chile","Latin America","CLP","Monthly","Harbor HR Partners","Ben Carter","Isabel Ruiz","Live",920],
  ["Peru","Latin America","PEN","Monthly","Crescent Workforce","Ben Carter","Isabel Ruiz","No employees",3.7],
];

function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pad = (n) => String(n).padStart(2, "0");
const ymdOf = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
function addDays(ymdStr, n) { const [y, m, d] = ymdStr.split("-").map(Number); return ymdOf(new Date(Date.UTC(y, m - 1, d + n))); }
export function monthsBack(period, n) { const [y, m] = period.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 - n, 1)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`; }
function lastDay(period) { const [y, m] = period.split("-").map(Number); return ymdOf(new Date(Date.UTC(y, m, 0))); }
const iso = (ymdStr, hours = 10) => new Date(`${ymdStr}T${pad(Math.floor(hours))}:${pad(Math.round((hours % 1) * 60))}:00+05:30`).toISOString();

export function buildDemoState(tz) {
  const r = rng(42), today = R.localDate(new Date(), tz), cur = today.slice(0, 7), now = Date.now();
  const people = PEOPLE.map(([full_name, email, role], i) => ({ id: i + 1, full_name, email, role, active: true }));
  const pid = (name) => people.find((p) => p.full_name === name).id;
  const payrolls = PAYROLLS.map(([country, region, currency, frequency, provider, spec, lead, live, fx], i) => ({
    id: i + 1, name: `${country} - Paygroup 1`, country, region, currency, frequency, provider,
    specialist_id: pid(spec), lead_id: pid(lead), live_status: live, active: true, fx }));
  const tracker = [], history = [];
  const partnerLate = { "Crescent Workforce": 0.4, "Harbor HR Partners": 0.25 };
  for (let m = 5; m >= 0; m--) {
    const per = monthsBack(cur, m);
    for (const p of payrolls) {
      const id = tracker.length + 1, base = { id, period: per, payroll_id: p.id, specialist_id: p.specialist_id, comment: null };
      if (p.live_status === "No employees") {
        tracker.push({ ...base, pay_date: null, payroll_status: "Not Applicable", payment_status: "Not Applicable", headcount: null, net_pay: null,
          corrections: 0, late_input: false, reports_late: false, updated_by: "System", updated_at: iso(`${per}-02`) });
        continue;
      }
      const hc = 5 + Math.floor(r() * 120), net = Math.round(hc * (1800 + r() * 3200) * p.fx * 100) / 100;
      const corr = r() < 0.25 ? 1 + Math.floor(r() * 2) : 0, late = r() < 0.15, rlate = r() < (partnerLate[p.provider] ?? 0.08);
      if (m > 0) {
        const pay = addDays(lastDay(per), -Math.floor(r() * 8)), t0 = addDays(`${per}-01`, 2 + Math.floor(r() * 3));
        const lateRisk = p.provider === "Crescent Workforce" ? 0.3 : 0.08;
        const paidDay = addDays(pay, r() < lateRisk ? 1 + Math.floor(r() * 3) : -Math.floor(r() * 2));
        tracker.push({ ...base, pay_date: pay, payroll_status: "Payroll Approved", payment_status: "Employees Paid", headcount: hc, net_pay: net,
          corrections: corr, late_input: late, reports_late: rlate, input_sent_on: iso(t0),
          reports_received_on: iso(addDays(t0, 3 + Math.floor(r() * 4) + (rlate ? 3 : 0))),
          approved_on: iso(addDays(t0, 7 + Math.floor(r() * 6) + corr * 2 + (rlate ? 3 : 0))), paid_on: iso(paidDay, 15),
          comment: "Closed", updated_by: people.find((x) => x.id === p.specialist_id).full_name, updated_at: iso(addDays(pay, 1)) });
      } else {
        const x = r();
        const ps = x < .10 ? "Not Started" : x < .25 ? "Input Sent" : x < .40 ? "Payroll Reports Received" : x < .48 ? "Payroll Reports Not Received"
          : x < .56 ? "Sent for Correction" : x < .62 ? "In Revision - Late Input" : "Payroll Approved";
        const pm = ps !== "Payroll Approved" ? "Awaiting Payroll Approval" : R.PAYMENT_STATUSES[1 + Math.floor(r() * 6)];
        const upd = new Date(now - Math.floor(r() * 3) * 86400000 - r() * 6 * 3600000).toISOString();
        tracker.push({ ...base, pay_date: addDays(today, Math.floor(r() * 16) - 4), payroll_status: ps, payment_status: pm,
          headcount: ps === "Not Started" ? null : hc, net_pay: ps === "Payroll Approved" ? net : null,
          corrections: ps === "Sent for Correction" ? 1 : 0, late_input: ps === "In Revision - Late Input", reports_late: ps === "Payroll Reports Not Received",
          input_sent_on: ps !== "Not Started" ? new Date(now - 9 * 86400000).toISOString() : null,
          reports_received_on: ["Payroll Reports Received", "Sent for Correction", "Payroll Approved"].includes(ps) ? new Date(now - 5 * 86400000).toISOString() : null,
          approved_on: ps === "Payroll Approved" ? new Date(now - 2 * 86400000).toISOString() : null,
          paid_on: pm === "Employees Paid" ? new Date(now - 86400000).toISOString() : null,
          updated_by: people.find((x) => x.id === p.specialist_id).full_name, updated_at: upd });
        history.push({ id: history.length + 1, tracker_id: id, period: per, payroll_name: p.name, change_type: "Payroll status",
          old_value: "Not Started", new_value: ps, comment: null, changed_by: people.find((x) => x.id === p.specialist_id).full_name, changed_at: upd });
      }
    }
  }
  return { v: 1, built: today, meId: 10, people, payrolls, tracker, history, outbox: [] };
}

/** Same rules as the database trigger tracker_rules() */
export function applyRules(old, patch, role, myName) {
  const n = { ...old, ...patch };
  if (role === "specialist" || role === "lead") { n.period = old.period; n.payroll_id = old.payroll_id; n.specialist_id = old.specialist_id; }
  if (n.payroll_status === "Not Applicable") n.payment_status = "Not Applicable";
  else if (n.payroll_status !== "Payroll Approved") n.payment_status = "Awaiting Payroll Approval";
  else if (n.payment_status === "Not Applicable") n.payment_status = "Awaiting Payroll Approval";
  if (n.payroll_status === "Payroll Approved" && !n.pay_date) throw new Error("Enter the pay date before marking the payroll approved");
  const now = new Date().toISOString();
  if (n.payroll_status === "Input Sent" && !n.input_sent_on) n.input_sent_on = now;
  if (n.payroll_status === "Payroll Reports Received" && !n.reports_received_on) n.reports_received_on = now;
  if (n.payroll_status === "Payroll Approved" && old.payroll_status !== "Payroll Approved") n.approved_on = now;
  if (n.payment_status === "Employees Paid" && old.payment_status !== "Employees Paid") n.paid_on = now;
  if (n.payroll_status === "Sent for Correction" && old.payroll_status !== "Sent for Correction") n.corrections = (old.corrections || 0) + 1;
  if (n.payroll_status === "In Revision - Late Input") n.late_input = true;
  if (n.payroll_status === "Payroll Reports Not Received") n.reports_late = true;
  n.updated_by = myName || "System"; n.updated_at = now;
  return n;
}

export class DemoStore {
  constructor(tz) {
    this.mode = "demo"; this.tz = tz;
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || "null"); } catch { s = null; }
    const today = R.localDate(new Date(), tz);
    this.s = s && s.v === 1 && s.built?.slice(0, 7) === today.slice(0, 7) ? s : buildDemoState(tz);
    this.save();
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* private mode: keep in memory */ } }
  reset() { this.s = buildDemoState(this.tz); this.save(); }
  me() { return this.s.people.find((p) => p.id === this.s.meId && p.active) || null; }
  setMe(id) { this.s.meId = id; this.save(); }
  role() { return this.me()?.role || null; }
  need(...roles) { if (!roles.includes(this.role())) throw new Error("You don't have permission to do that"); }
  enrich(t) {
    const p = this.s.payrolls.find((x) => x.id === t.payroll_id) || {};
    return { ...t, payroll_name: p.name, country: p.country, region: p.region, currency: p.currency, provider: p.provider, lead_id: p.lead_id, frequency: p.frequency };
  }
  async people() { return structuredClone(this.s.people); }
  async payrolls() { return structuredClone(this.s.payrolls); }
  async tracker(periods) { return this.s.tracker.filter((t) => periods.includes(t.period)).map((t) => this.enrich(t)); }
  async history(tid) { return this.s.history.filter((h) => h.tracker_id === tid).sort((a, b) => b.changed_at.localeCompare(a.changed_at)).slice(0, 15); }
  async update(tid, patch) {
    this.need("admin", "specialist", "lead");
    const i = this.s.tracker.findIndex((t) => t.id === tid); if (i < 0) throw new Error("Row not found");
    const old = this.s.tracker[i], n = applyRules(old, patch, this.role(), this.me().full_name), pname = this.enrich(old).payroll_name;
    const log = (type, o, v) => this.s.history.push({ id: this.s.history.length + 1, tracker_id: tid, period: n.period, payroll_name: pname,
      change_type: type, old_value: o, new_value: v, comment: n.comment, changed_by: n.updated_by, changed_at: n.updated_at });
    if (n.payroll_status !== old.payroll_status) log("Payroll status", old.payroll_status, n.payroll_status);
    if (n.payment_status !== old.payment_status) log("Payment status", old.payment_status, n.payment_status);
    if (n.payroll_status === old.payroll_status && n.payment_status === old.payment_status) log("Daily update", n.payroll_status, n.payment_status);
    this.s.tracker[i] = n; this.save(); return this.enrich(n);
  }
  async createMonth(period) {
    this.need("admin");
    let n = 0;
    for (const p of this.s.payrolls.filter((x) => x.active)) {
      if (this.s.tracker.some((t) => t.period === period && t.payroll_id === p.id)) continue;
      const na = p.live_status === "No employees"; n++;
      this.s.tracker.push({ id: Math.max(0, ...this.s.tracker.map((t) => t.id)) + 1, period, payroll_id: p.id, specialist_id: p.specialist_id,
        pay_date: null, payroll_status: na ? "Not Applicable" : "Not Started", payment_status: na ? "Not Applicable" : "Awaiting Payroll Approval",
        headcount: null, net_pay: null, corrections: 0, late_input: false, reports_late: false, comment: null, updated_by: null, updated_at: null });
    }
    this.save(); return n;
  }
  async reassign(payrollId, specialistId, period) {
    this.need("admin");
    this.s.payrolls.find((p) => p.id === payrollId).specialist_id = specialistId;
    this.s.tracker.filter((t) => t.payroll_id === payrollId && t.period >= period).forEach((t) => (t.specialist_id = specialistId));
    this.save();
  }
  async addPayroll(p) {
    this.need("admin");
    if (this.s.payrolls.some((x) => x.name.toLowerCase() === p.name.toLowerCase())) throw new Error("A payroll with that name already exists");
    this.s.payrolls.push({ ...p, id: Math.max(...this.s.payrolls.map((x) => x.id)) + 1, active: true, fx: 1 }); this.save();
  }
  async setPayrollActive(id, active) { this.need("admin"); this.s.payrolls.find((p) => p.id === id).active = active; this.save(); }
  async addPerson(p) {
    this.need("admin");
    if (this.s.people.some((x) => x.email === p.email)) throw new Error("That email is already on the team");
    this.s.people.push({ ...p, id: Math.max(...this.s.people.map((x) => x.id)) + 1, active: true }); this.save();
  }
  async updatePerson(id, patch) { this.need("admin"); Object.assign(this.s.people.find((p) => p.id === id), patch); this.save(); }
  ctx(period) {
    const today = R.localDate(new Date(), this.tz);
    return { people: this.s.people, tracker: this.s.tracker.filter((t) => t.period === (period || today.slice(0, 7))).map((t) => this.enrich(t)),
      today, tz: this.tz, period: period || today.slice(0, 7), appUrl: location.origin + location.pathname };
  }
  record(emails, by) {
    const res = emails.map((m) => ({ ...m, status: "demo", sent_by: by, sent_at: new Date().toISOString(), id: this.s.outbox.length + 1 }));
    for (const m of res) { m.id = this.s.outbox.length + 1; this.s.outbox.unshift(m); }
    this.s.outbox = this.s.outbox.slice(0, 60); this.save(); return res;
  }
  async sendReminders(type) {
    this.need("admin");
    const c = this.ctx(), emails = type === "daily" ? R.buildDaily(c) : type === "overdue" ? R.buildOverdue(c) : R.buildWeekly(c);
    return this.record(emails, this.me().full_name);
  }
  async nudge(tid, note) {
    this.need("admin", "lead", "management");
    const t = this.enrich(this.s.tracker.find((x) => x.id === tid));
    const emails = R.buildNudge(this.ctx(t.period), t, this.me(), note);
    if (!emails.length) throw new Error("This payroll has no active specialist to remind");
    return this.record(emails, this.me().full_name);
  }
  async reminderLog() { return this.s.outbox; }
}
