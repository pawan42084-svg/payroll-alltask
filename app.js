// AllTask Payroll — user interface. Works with either store: DemoStore (in-browser) or LiveStore (Supabase).
import * as R from "./reminders.js";
import { DemoStore, monthsBack } from "./demo.js";
import { LiveStore } from "./live.js";

const CFG = window.APP_CONFIG || {};
const TZ = CFG.timezone || "Asia/Kolkata";
const PS = R.PAYROLL_STATUSES, PAY = R.PAYMENT_STATUSES, ATTN = R.ATTENTION;
const PAL = {
  "Not Started": ["#475569", "#E2E8F0"], "Input Sent": ["#1E40AF", "#DBEAFE"], "Payroll Reports Received": ["#4338CA", "#E0E7FF"],
  "Payroll Reports Not Received": ["#B91C1C", "#FEE2E2"], "Sent for Correction": ["#B45309", "#FEF3C7"], "In Revision - Late Input": ["#C2410C", "#FFEDD5"],
  "Payroll Approved": ["#15803D", "#DCFCE7"], "Not Applicable": ["#94A3B8", "#F8FAFC"], "Awaiting Payroll Approval": ["#64748B", "#F1F5F9"],
  "Bank File Yet to be Received from LPP": ["#B45309", "#FEF3C7"], "Bank File Received & Uploaded": ["#1D4ED8", "#DBEAFE"],
  "Funds Transferred to Local Account": ["#0E7490", "#CFFAFE"], "Funds Transferred to LPP": ["#6D28D9", "#EDE9FE"],
  "Funds Received": ["#0F766E", "#CCFBF1"], "Employees Paid": ["#15803D", "#DCFCE7"],
};
const ROLES = { admin: "Admin", specialist: "Payroll Specialist", lead: "Regional Lead", management: "Management", viewer: "Viewer" };
const FILTERS = ["All statuses", "Needs attention", "Overdue", "Pay date within 2 days", "Not updated today", "Employees paid"];

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = (id) => document.getElementById(id);
const today = () => R.localDate(new Date(), TZ);
const fmtD = (s) => s ? new Date(s.slice(0, 10) + "T00:00:00Z").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "";
const fmtDT = (s) => s ? new Date(s).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ }) : "";
const monthLabel = (p) => new Date(p + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const num = (n, d = 0) => n == null || isNaN(n) ? "–" : Number(n).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const pill = (s) => { const [fg, bg] = PAL[s] || ["#475569", "#F1F5F9"]; return `<span class="pill" style="color:${fg};background:${bg}">${esc(s)}</span>`; };
const daysTo = (d) => d ? R.daysBetween(today(), d) : null;
const can = (...roles) => roles.includes(S.store.role());

let S = { view: "tracker", mine: true, region: "All regions", partner: "All partners", status: "All statuses", search: "", sel: null, modal: null, charts: [] };

function toast(msg, kind = "") {
  const t = $("toast"); t.innerHTML = `<div class="${kind}">${esc(msg)}</div>`;
  clearTimeout(toast.h); toast.h = setTimeout(() => (t.innerHTML = ""), kind === "err" ? 6000 : 3000);
}

/* ------------------------------------------------------------------ boot */
async function boot() {
  const wantDemo = location.hash === "#demo" || !CFG.supabaseUrl;
  if (wantDemo) return startDemo();
  try {
    S.store = new LiveStore(CFG);
    if (CFG.testAccessToken) await S.store.sb.auth.setSession({ access_token: CFG.testAccessToken, refresh_token: "test" });
    S.store.sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_IN" && !S.ready) start(); if (ev === "SIGNED_OUT") location.reload(); });
    await start();
  } catch (e) { console.error(e); renderSignIn(`Couldn't reach the server: ${e.message}`); }
}
function startDemo() { S.store = new DemoStore(TZ); S.mine = S.store.role() === "specialist"; S.ready = true; return loadAndRender(); }
async function start() {
  const sess = await S.store.session();
  if (!sess) return renderSignIn();
  const me = await S.store.loadMe();
  if (!me) return renderNoAccess(S.store.email);
  S.ready = true; S.mine = me.role === "specialist";
  await loadAndRender();
}

async function loadAndRender() {
  S.period = S.period || today().slice(0, 7);
  S.periods = [5, 4, 3, 2, 1, 0].map((n) => monthsBack(S.period, n));
  try {
    [S.people, S.payrolls, S.rows] = await Promise.all([S.store.people(), S.store.payrolls(), S.store.tracker(S.periods)]);
  } catch (e) { toast("Couldn't load data: " + e.message, "err"); S.people ||= []; S.payrolls ||= []; S.rows ||= []; }
  S.loadedAt = new Date().toISOString();
  render();
}
const cur = () => S.rows.filter((t) => t.period === S.period);
const person = (id) => S.people.find((p) => p.id === id);

/* ------------------------------------------------------------------ sign-in screens */
function renderSignIn(err) {
  $("app").innerHTML = `<div class="signin">
  <section class="hero"><div class="brand" style="margin:0"><div class="logo">✓</div><div><b>AllTask Payroll</b><small>payroll.alltask.live</small></div></div>
    <h1>Every payroll and every payment, one live view.</h1>
    <p>Specialists update status in seconds. Management sees what's approved, what's paid and what's at risk, and nobody has to chase by email.</p>
    <ul><li>Payroll and payment status by stage, with overdue alerts</li><li>Partner scorecards, headcount and net pay by country</li><li>Automatic email reminders and one-click nudges</li></ul></section>
  <section class="form"><h2>Sign in</h2><p class="mut" style="margin:0">Enter your work email. We'll send you a one-time sign-in link, so there's no password to remember.</p>
    <form id="signin" style="display:grid;gap:10px"><input class="in" id="email" type="email" required autocomplete="email" placeholder="you@company.com" aria-label="Email">
    <button class="btn pri" type="submit">Email me a sign-in link</button></form>
    <div id="signinMsg" class="mut">${err ? `<span style="color:var(--red)">${esc(err)}</span>` : ""}</div>
    <div style="border-top:1px solid var(--line);padding-top:14px"><button class="btn" id="tryDemo">Explore the demo instead</button><p class="mut" style="font-size:12px">The demo uses fictional data and runs entirely in your browser.</p></div></section></div>`;
  $("signin").onsubmit = async (e) => {
    e.preventDefault(); const em = $("email").value;
    try { await S.store.signIn(em); $("signinMsg").innerHTML = `Check <b>${esc(em)}</b> for a sign-in link. You can close this tab.`; }
    catch (x) { $("signinMsg").innerHTML = `<span style="color:var(--red)">${esc(x.message)}</span>`; }
  };
  $("tryDemo").onclick = () => { location.hash = "demo"; startDemo(); };
}
function renderNoAccess(email) {
  $("app").innerHTML = `<div class="signin"><section class="hero"><h1>Almost there</h1><p>You're signed in as <b>${esc(email)}</b>, but this email isn't on the team yet.</p></section>
  <section class="form"><h2>Ask your admin to add you</h2><p class="mut">An admin adds people under <b>Admin → Users &amp; roles</b>. Once you're added, refresh this page.</p>
  <button class="btn" id="out">Sign out</button></section></div>`;
  $("out").onclick = () => S.store.signOut();
}

/* ------------------------------------------------------------------ shell */
function render() {
  S.charts.forEach((c) => c.destroy()); S.charts = [];
  const me = S.store.me(), demo = S.store.mode === "demo";
  if (S.view === "admin" && !can("admin")) S.view = "tracker";
  $("app").innerHTML = `<div class="shell"><aside class="side">
    <div class="brand"><div class="logo">✓</div><div><b>AllTask Payroll</b><small>Status tracker</small></div></div>
    <button class="nav ${S.view === "tracker" ? "on" : ""}" data-view="tracker">📋 Tracker</button>
    <button class="nav ${S.view === "dash" ? "on" : ""}" data-view="dash">📊 Dashboard</button>
    ${can("admin") ? `<button class="nav ${S.view === "admin" ? "on" : ""}" data-view="admin">⚙️ Admin</button>` : ""}
    <div class="who"><b>${esc(me?.full_name || "")}</b>${esc(ROLES[me?.role] || "")}
      ${demo ? `<select id="who" aria-label="View the demo as">${S.people.filter((p) => p.active).map((p) => `<option value="${p.id}" ${p.id === me?.id ? "selected" : ""}>${esc(p.full_name)} · ${esc(ROLES[p.role])}</option>`).join("")}</select>
      <button class="link" id="resetDemo">Reset demo data</button>` : `<button class="link" id="signOut">Sign out</button>`}</div>
  </aside><main id="main">${demo ? `<div class="banner"><b>Demo</b> Fictional data, stored only in this browser. Switch person at the bottom left to see each role.${CFG.supabaseUrl ? ` <a href="./">Sign in to the live tracker</a>` : ""}</div>` : ""}
  ${S.view === "dash" ? viewDash() : S.view === "admin" ? viewAdmin() : viewTracker()}</main></div>${drawer()}${modal()}`;
  if (S.view === "dash") drawCharts();
  if (S.focus) { const f = $(S.focus.id); if (f) { f.focus(); try { f.setSelectionRange(S.focus.pos, S.focus.pos); } catch { /* not a text field */ } } S.focus = null; }
}

function header(title) {
  const months = [...new Set([...S.periods, monthsBack(today().slice(0, 7), -1)])].sort().reverse();
  return `<div class="top"><div><h2>${title}</h2><p>${monthLabel(S.period)} · ${cur().length} payrolls · refreshed ${fmtDT(S.loadedAt)}</p></div><div class="sp"></div>
  ${can("admin", "specialist", "lead") ? "" : `<span class="badge">👁 View only</span>`}
  <button class="btn" id="refresh">⟳ Refresh</button>
  <select class="in" id="period" aria-label="Month">${months.map((m) => `<option value="${m}" ${m === S.period ? "selected" : ""}>${monthLabel(m)}</option>`).join("")}</select></div>`;
}
function tiles() {
  const s = R.summarise(cur(), today(), TZ);
  const T = [["PAYROLLS IN SCOPE", s.inScope, "#2563EB", "All statuses", "excl. no-employee payrolls"], ["PAYROLL APPROVED", s.approved, "#16A34A", "Payroll Approved", pct(s.approved, s.inScope)],
    ["NEEDS ATTENTION", s.attention, "#D97706", "Needs attention", "missing reports, corrections, late input"], ["EMPLOYEES PAID", s.paid, "#0D9488", "Employees paid", pct(s.paid, s.inScope)],
    ["OVERDUE", s.overdue, "#DC2626", "Overdue", "pay date passed, not paid"], ["NOT UPDATED TODAY", s.stale, "#7C3AED", "Not updated today", "open payrolls without a save today"]];
  return `<div class="kpis">${T.map(([t, v, c, f, sub]) => `<button class="kpi" style="--c:${c}" data-kpi="${esc(f)}"><span>${t}</span><b>${v}</b><small>${esc(sub)}</small></button>`).join("")}</div>`;
}
const pct = (a, b) => b ? `${Math.round((a / b) * 100)}% of in scope` : "";

/* ------------------------------------------------------------------ tracker */
function filtered() {
  const q = S.search.trim().toLowerCase(), me = S.store.me(), t0 = today();
  return cur().filter((t) =>
    (!S.mine || t.specialist_id === me?.id) &&
    (S.region === "All regions" || t.region === S.region) && (S.partner === "All partners" || t.provider === S.partner) &&
    ({ "All statuses": true, "Needs attention": ATTN.includes(t.payroll_status), "Overdue": R.isOverdue(t, t0), "Pay date within 2 days": R.isDueSoon(t, t0),
       "Not updated today": R.isStale(t, t0, TZ), "Employees paid": t.payment_status === "Employees Paid" }[S.status] ?? (t.payroll_status === S.status || t.payment_status === S.status)) &&
    (!q || [t.payroll_name, t.country, t.provider, person(t.specialist_id)?.full_name].some((v) => (v || "").toLowerCase().includes(q)))
  ).sort((a, b) => (a.pay_date || "9999").localeCompare(b.pay_date || "9999") || a.payroll_name.localeCompare(b.payroll_name));
}
function viewTracker() {
  const list = filtered(), t0 = today(), rows = cur();
  const regions = [...new Set(rows.map((t) => t.region))].sort(), partners = [...new Set(rows.map((t) => t.provider))].sort();
  return header("Payroll Tracker") + tiles() + `<div class="filters">
    <input class="in" id="search" placeholder="🔍 Search payroll, country, partner or specialist" value="${esc(S.search)}" aria-label="Search">
    <select class="in" id="fRegion" aria-label="Region">${["All regions", ...regions].map((r) => `<option ${r === S.region ? "selected" : ""}>${esc(r)}</option>`).join("")}</select>
    <select class="in" id="fPartner" aria-label="Partner">${["All partners", ...partners].map((r) => `<option ${r === S.partner ? "selected" : ""}>${esc(r)}</option>`).join("")}</select>
    <select class="in" id="fStatus" aria-label="Status">${[...FILTERS, ...PS, ...PAY.slice(1, 6)].map((r) => `<option ${r === S.status ? "selected" : ""}>${esc(r)}</option>`).join("")}</select>
    <div class="seg"><button class="btn ${S.mine ? "dark" : ""}" id="mine">👤 My payrolls</button><button class="btn ${!S.mine ? "dark" : ""}" id="all">🌐 All</button></div></div>
  <div class="thead"><div>PAYROLL · SPECIALIST</div><div>PAY DATE</div><div>PAYROLL STATUS</div><div>PAYMENT STATUS</div><div></div></div>
  <div class="list" id="rows">${list.map((t) => {
    const over = R.isOverdue(t, t0), stale = R.isStale(t, t0, TZ), d = daysTo(t.pay_date);
    const flag = over ? "var(--red)" : ATTN.includes(t.payroll_status) || R.isDueSoon(t, t0) ? "var(--amb)" : t.payment_status === "Employees Paid" ? "var(--grn)" : "transparent";
    const days = t.payment_status === "Employees Paid" ? "✓ Paid" : t.payroll_status === "Not Applicable" ? "No employees this month" : d === null ? "" : d < 0 ? `${-d} day${d === -1 ? "" : "s"} overdue` : d === 0 ? "Pay day today" : `${d} day${d === 1 ? "" : "s"} to go`;
    const dc = t.payment_status === "Employees Paid" ? "var(--grn)" : over ? "var(--red)" : d !== null && d <= 2 ? "var(--amb)" : "var(--mut)";
    const upd = t.updated_at ? `Updated ${fmtDT(t.updated_at)}${t.updated_by ? " by " + esc(t.updated_by.split(" ")[0]) : ""}` : "Not updated yet";
    return `<div class="row" role="button" tabindex="0" data-id="${t.id}" style="--f:${flag}">
      <div><b>${esc(t.payroll_name)}</b><small style="${stale ? "color:var(--red)" : ""}">${esc(person(t.specialist_id)?.full_name || "Unassigned")} · ${upd}</small></div>
      <div><b>${t.pay_date ? fmtD(t.pay_date) : "Not set"}</b><small style="color:${dc}">${days}</small></div>
      <div>${pill(t.payroll_status)}</div><div>${pill(t.payment_status)}</div><div class="chev">›</div></div>`;
  }).join("") || `<div class="empty">No payrolls match these filters${S.mine ? ' — try "All"' : ""}</div>`}</div>
  <div class="count">${list.length} of ${rows.length} shown</div>`;
}

function drawer() {
  if (S.addPayroll) return addPayrollDrawer();
  const t = S.rows?.find((x) => x.id === S.sel); if (!t) return "";
  const edit = can("admin", "specialist", "lead"), dis = edit ? "" : "disabled", spec = person(t.specialist_id), lead = person(t.lead_id);
  return `<div class="ov" id="ov"></div><aside class="drawer" aria-label="Update payroll">
  <button class="x" id="close" aria-label="Close">✕</button><h3>${esc(t.payroll_name)}</h3>
  <div class="meta">${esc(t.country)} · ${esc(t.region)} · ${esc(t.currency)} · ${esc(t.frequency || "")}<br>Partner: ${esc(t.provider)}<br>Specialist: ${esc(spec?.full_name || "Unassigned")} · Lead: ${esc(lead?.full_name || "–")}</div>
  <label for="dPS">PAYROLL STATUS</label><select class="in" id="dPS" ${dis}>${PS.map((s) => `<option ${s === t.payroll_status ? "selected" : ""}>${s}</option>`).join("")}</select>
  <label for="dPay" id="lPay">${t.payroll_status === "Payroll Approved" ? "PAYMENT STATUS" : "PAYMENT STATUS (opens once payroll is approved)"}</label>
  <select class="in" id="dPay" ${edit && t.payroll_status === "Payroll Approved" ? "" : "disabled"}>${PAY.map((s) => `<option ${s === t.payment_status ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>
  <div class="two"><div><label for="dDate">PAY DATE</label><input class="in" type="date" id="dDate" value="${t.pay_date || ""}" ${dis}></div>
  <div><label for="dHc">HEADCOUNT</label><input class="in" type="number" min="0" step="1" id="dHc" value="${t.headcount ?? ""}" ${dis}></div></div>
  <label for="dNet">NET PAY (${esc(t.currency)})</label><input class="in" type="number" min="0" step="0.01" id="dNet" value="${t.net_pay ?? ""}" ${dis}>
  <label for="dCom">TODAY'S UPDATE / COMMENT</label><textarea class="in" id="dCom" ${dis} placeholder="e.g. Reports received from partner, 2 variances raised">${esc(t.comment || "")}</textarea>
  <div class="acts">${edit ? `<button class="btn pri" id="save">Save update</button>` : ""}<button class="btn" id="close2">Close</button></div>
  ${can("admin", "lead", "management") && spec ? `<div class="nudge"><label for="nNote" style="margin-top:0">ASK ${esc(spec.full_name.toUpperCase())} FOR AN UPDATE</label>
    <textarea class="in" id="nNote" style="height:60px" placeholder="Optional message, e.g. Need approval by 3pm today"></textarea>
    <button class="btn sm" id="nudge" style="margin-top:8px">✉️ Email reminder</button></div>` : ""}
  <label>RECENT ACTIVITY</label><div class="hist" id="hist"><small class="mut">Loading…</small></div></aside>`;
}

async function loadHistory(tid) {
  try {
    const h = await S.store.history(tid);
    const el = $("hist"); if (!el || S.sel !== tid) return;
    el.innerHTML = h.map((x) => `<div><b>${esc(x.change_type)}: ${esc(x.new_value)}</b><small>${esc(x.changed_by)} · ${fmtDT(x.changed_at)}${x.comment ? " · " + esc(x.comment) : ""}</small></div>`).join("") || `<small class="mut">No updates yet</small>`;
  } catch (e) { const el = $("hist"); if (el) el.innerHTML = `<small style="color:var(--red)">${esc(e.message)}</small>`; }
}

async function save() {
  const t = S.rows.find((x) => x.id === S.sel), v = (id) => $(id).value;
  const ps = v("dPS");
  if (ps === "Payroll Approved" && !v("dDate")) return toast("Enter the pay date before marking the payroll approved.", "warn");
  const hc = v("dHc"), net = v("dNet");
  if (hc !== "" && (!Number.isInteger(+hc) || +hc < 0)) return toast("Headcount must be a whole number.", "warn");
  if (net !== "" && (isNaN(+net) || +net < 0)) return toast("Net pay must be a positive number.", "warn");
  const patch = { payroll_status: ps, payment_status: ps === "Payroll Approved" ? v("dPay") : t.payment_status, pay_date: v("dDate") || null,
    headcount: hc === "" ? null : +hc, net_pay: net === "" ? null : +net, comment: v("dCom").trim() || null };
  const btn = $("save"); btn.disabled = true; btn.textContent = "Saving…";
  try {
    const n = await S.store.update(t.id, patch);
    S.rows[S.rows.findIndex((x) => x.id === t.id)] = n; S.sel = null; render(); toast("Saved: " + n.payroll_name);
  } catch (e) { btn.disabled = false; btn.textContent = "Save update"; toast(e.message, "err"); }
}

/* ------------------------------------------------------------------ dashboard */
function viewDash() {
  const rows = cur(), live = rows.filter((t) => t.payroll_status !== "Not Applicable"), t0 = today();
  const n = live.length || 1;
  const stage = [["Input sent", live.filter((t) => t.payroll_status !== "Not Started").length, "#3B82F6"],
    ["Reports received", live.filter((t) => ["Payroll Reports Received", "Sent for Correction", "In Revision - Late Input", "Payroll Approved"].includes(t.payroll_status)).length, "#6366F1"],
    ["Payroll approved", live.filter((t) => t.payroll_status === "Payroll Approved").length, "#16A34A"],
    ["Funds with partner", live.filter((t) => ["Funds Transferred to LPP", "Funds Received", "Employees Paid"].includes(t.payment_status)).length, "#0D9488"],
    ["Employees paid", live.filter((t) => t.payment_status === "Employees Paid").length, "#15803D"]];
  const legend = (list, field, base) => list.map((s) => { const c = base.filter((t) => t[field] === s).length; return c ? `<button data-kpi="${esc(s)}"><i style="background:${PAL[s][0]}"></i><span>${esc(s)}</span><b>${c}</b></button>` : ""; }).join("");
  const approvedRows = live.filter((t) => t.payroll_status === "Payroll Approved");
  return header("Management Dashboard") + tiles() + `
  <div class="grid2">
    <div class="card"><h3>Where payrolls are</h3><p class="sub">Payroll status, ${live.length} payrolls in scope · click to open the list</p>
      <div class="donutwrap"><div class="chartbox"><canvas id="cPS" aria-label="Payroll status chart" role="img"></canvas></div><div class="legend">${legend(PS, "payroll_status", live)}</div></div></div>
    <div class="card"><h3>Where payments are</h3><p class="sub">Payment status of the ${approvedRows.length} approved payrolls</p>
      <div class="donutwrap"><div class="chartbox"><canvas id="cPay" aria-label="Payment status chart" role="img"></canvas></div><div class="legend">${legend(PAY, "payment_status", approvedRows) || '<span class="mut">No approved payrolls yet</span>'}</div></div></div>
  </div>
  <div class="card" style="margin-bottom:16px"><h3>Month pipeline</h3><p class="sub">How many in-scope payrolls have reached each stage</p>
    <div class="stages">${stage.map(([l, c, col]) => `<div class="stage"><span>${l}</span><div class="track"><i style="width:${(c / n) * 100}%;background:${col}"></i></div><b style="text-align:right">${c} · ${Math.round((c / n) * 100)}%</b></div>`).join("")}</div></div>
  <div class="grid2">
    <div class="card"><h3>By region</h3><p class="sub">Approved (blue) and paid (green) of in-scope payrolls</p>${progress(group(live, "region"))}</div>
    <div class="card"><h3>By payroll specialist</h3><p class="sub">Including payrolls not updated today</p><div style="max-height:330px;overflow:auto">${progress(group(live, "specialist_id"), true)}</div></div>
  </div>
  ${partnerCard()}
  ${headcountCard()}
  <div class="card"><h3>Six-month trend</h3><p class="sub">Payrolls paid on or before pay date vs late, with corrections raised</p><div class="chartbox"><canvas id="cTrend" aria-label="Six month trend chart" role="img"></canvas></div></div>`;
}
function group(rows, key) {
  const t0 = today(), m = new Map();
  for (const t of rows) { const k = t[key] ?? "Unassigned"; if (!m.has(k)) m.set(k, []); m.get(k).push(t); }
  return [...m.entries()].map(([k, r]) => ({ k: key === "specialist_id" ? (person(k)?.full_name || "Unassigned") : k, total: r.length,
    appr: r.filter((t) => t.payroll_status === "Payroll Approved").length, paid: r.filter((t) => t.payment_status === "Employees Paid").length,
    late: r.filter((t) => R.isOverdue(t, t0)).length, stale: r.filter((t) => R.isStale(t, t0, TZ)).length })).sort((a, b) => b.late - a.late || b.total - a.total);
}
function progress(g, showStale) {
  return g.map((x) => `<div class="prog"><div class="h"><b>${esc(x.k)}</b><span style="${x.late ? "color:var(--red)" : ""}">${x.appr}/${x.total} approved · ${x.paid} paid${x.late ? ` · ${x.late} overdue` : ""}${showStale && x.stale ? ` · ${x.stale} not updated today` : ""}</span></div>
    <div class="track"><i style="width:${(x.appr / x.total) * 100}%;background:#93C5FD"></i><i style="width:${(x.paid / x.total) * 100}%;background:var(--grn)"></i></div></div>`).join("");
}
export function partnerStats(rows, t0) {
  const m = new Map();
  for (const t of rows.filter((x) => x.payroll_status !== "Not Applicable")) { if (!m.has(t.provider)) m.set(t.provider, []); m.get(t.provider).push(t); }
  return [...m.entries()].map(([k, r]) => {
    const paid = r.filter((t) => t.paid_on && t.pay_date), onTime = paid.filter((t) => R.localDate(t.paid_on, TZ) <= t.pay_date).length;
    const tat = r.filter((t) => t.input_sent_on && t.approved_on).map((t) => (new Date(t.approved_on) - new Date(t.input_sent_on)) / 86400000);
    return { k, payrollMonths: r.length, payrolls: new Set(r.map((t) => t.payroll_id)).size, onTime: paid.length ? onTime / paid.length : null,
      tat: tat.length ? tat.reduce((a, b) => a + b, 0) / tat.length : null, corr: r.reduce((a, t) => a + (t.corrections || 0), 0) / r.length,
      lateRep: r.filter((t) => t.reports_late).length / r.length, overdue: r.filter((t) => R.isOverdue(t, t0)).length };
  }).sort((a, b) => (a.onTime ?? 1) - (b.onTime ?? 1));
}
function partnerCard() {
  const st = partnerStats(S.rows, today());
  const grade = (v) => v == null ? "–" : `<span class="grade" style="background:${v >= .95 ? "#DCFCE7;color:#166534" : v >= .85 ? "#FEF3C7;color:#92400E" : "#FEE2E2;color:#991B1B"}">${Math.round(v * 100)}%</span>`;
  return `<div class="card" style="margin-bottom:16px"><h3>Partner scorecard (ICP / LPP)</h3><p class="sub">Last six months, ${monthLabel(S.periods[0])} to ${monthLabel(S.period)} · worst on-time rate first</p>
  <div class="scroll"><table class="t" id="partners"><thead><tr><th>Partner</th><th class="n">Payrolls</th><th class="n">Paid on time</th><th class="n">Avg days input → approval</th><th class="n">Corrections per payroll</th><th class="n">Reports late</th><th class="n">Overdue now</th></tr></thead>
  <tbody>${st.map((p) => `<tr><td><button class="btn sm" data-partner="${esc(p.k)}" title="Open this partner's payrolls">${esc(p.k)}</button></td><td class="n">${p.payrolls}</td><td class="n">${grade(p.onTime)}</td><td class="n">${p.tat == null ? "–" : num(p.tat, 1)}</td>
  <td class="n">${num(p.corr, 2)}</td><td class="n">${Math.round(p.lateRep * 100)}%</td><td class="n" style="${p.overdue ? "color:var(--red);font-weight:600" : ""}">${p.overdue}</td></tr>`).join("")}</tbody></table></div></div>`;
}
function headcountCard() {
  const rows = cur().filter((t) => t.payroll_status !== "Not Applicable").sort((a, b) => a.country.localeCompare(b.country));
  const byCcy = new Map(); for (const t of rows) { const c = byCcy.get(t.currency) || { hc: 0, net: 0, n: 0 }; c.hc += t.headcount || 0; c.net += +t.net_pay || 0; c.n++; byCcy.set(t.currency, c); }
  const hc = rows.reduce((a, t) => a + (t.headcount || 0), 0), withHc = rows.filter((t) => t.headcount != null).length, withNet = rows.filter((t) => t.net_pay != null).length;
  return `<div class="grid2"><div class="card"><h3>Headcount by region</h3><p class="sub">${num(hc)} employees on ${withHc} of ${rows.length} payrolls with headcount entered</p><div class="chartbox"><canvas id="cHc" aria-label="Headcount by region chart" role="img"></canvas></div></div>
  <div class="card"><h3>Headcount &amp; net pay by country</h3><p class="sub">Net pay in local currency; ${withNet} of ${rows.length} payrolls have net pay entered</p>
  <div class="scroll" style="max-height:290px"><table class="t" id="netpay"><thead><tr><th>Country</th><th>Ccy</th><th class="n">Headcount</th><th class="n">Net pay</th><th>Payment</th></tr></thead>
  <tbody>${rows.map((t) => `<tr><td>${esc(t.country)}</td><td>${esc(t.currency)}</td><td class="n">${num(t.headcount)}</td><td class="n">${num(t.net_pay, 2)}</td><td>${pill(t.payment_status)}</td></tr>`).join("")}</tbody></table></div>
  <p class="note">Totals by currency (no exchange-rate conversion): ${[...byCcy.entries()].filter(([, v]) => v.net).map(([c, v]) => `${esc(c)} ${num(v.net, 0)}`).join(" · ") || "none yet"}</p></div></div>`;
}
function drawCharts() {
  if (!window.Chart) return;
  const live = cur().filter((t) => t.payroll_status !== "Not Applicable");
  const donut = (id, list, field, rows) => {
    const data = list.map((s) => rows.filter((t) => t[field] === s).length), keep = data.map((v, i) => [list[i], v]).filter(([, v]) => v);
    if (!keep.length) return;
    S.charts.push(new Chart($(id), { type: "doughnut", data: { labels: keep.map(([l]) => l), datasets: [{ data: keep.map(([, v]) => v), backgroundColor: keep.map(([l]) => PAL[l][0]), borderWidth: 2, borderColor: "#fff" }] },
      options: { cutout: "62%", maintainAspectRatio: false, animation: { duration: 300 }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => ` ${c.label}: ${c.raw}` } } },
        onClick: (e, els) => { if (els[0]) drill(keep[els[0].index][0]); } } }));
  };
  donut("cPS", PS, "payroll_status", live);
  donut("cPay", PAY, "payment_status", live.filter((t) => t.payroll_status === "Payroll Approved"));
  const regions = [...new Set(live.map((t) => t.region))].sort();
  S.charts.push(new Chart($("cHc"), { type: "bar", data: { labels: regions, datasets: [{ label: "Headcount", data: regions.map((r) => live.filter((t) => t.region === r).reduce((a, t) => a + (t.headcount || 0), 0)), backgroundColor: "#3B82F6", borderRadius: 6 }] },
    options: { maintainAspectRatio: false, animation: { duration: 300 }, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, grid: { color: "#EEF2F7" } }, x: { grid: { display: false } } } } }));
  const per = S.periods, inP = (p) => S.rows.filter((t) => t.period === p && t.payroll_status !== "Not Applicable");
  const onTime = per.map((p) => inP(p).filter((t) => t.paid_on && t.pay_date && R.localDate(t.paid_on, TZ) <= t.pay_date).length);
  const late = per.map((p) => inP(p).filter((t) => t.paid_on && t.pay_date && R.localDate(t.paid_on, TZ) > t.pay_date).length);
  const open = per.map((p) => inP(p).filter((t) => !t.paid_on).length);
  const corr = per.map((p) => inP(p).reduce((a, t) => a + (t.corrections || 0), 0));
  S.charts.push(new Chart($("cTrend"), { data: { labels: per.map((p) => monthLabel(p).replace(/ (\d{2})(\d{2})$/, " $2")), datasets: [
    { type: "bar", label: "Paid on time", data: onTime, backgroundColor: "#16A34A", stack: "s", borderRadius: 4 },
    { type: "bar", label: "Paid late", data: late, backgroundColor: "#DC2626", stack: "s", borderRadius: 4 },
    { type: "bar", label: "Not yet paid", data: open, backgroundColor: "#CBD5E1", stack: "s", borderRadius: 4 },
    { type: "line", label: "Corrections raised", data: corr, borderColor: "#D97706", backgroundColor: "#D97706", yAxisID: "y2", tension: 0.3 }] },
    options: { maintainAspectRatio: false, animation: { duration: 300 }, interaction: { mode: "index", intersect: false }, plugins: { legend: { position: "bottom" } },
      scales: { y: { stacked: true, beginAtZero: true, title: { display: true, text: "Payrolls" }, grid: { color: "#EEF2F7" } }, y2: { position: "right", beginAtZero: true, grid: { display: false }, title: { display: true, text: "Corrections" } }, x: { stacked: true, grid: { display: false } } } } }));
}
function drill(status) { S.status = status; S.mine = false; S.view = "tracker"; render(); }

/* ------------------------------------------------------------------ admin */
function viewAdmin() {
  const specs = S.people.filter((p) => p.active && ["specialist", "lead", "admin"].includes(p.role));
  const q = (S.pq || "").toLowerCase(), prs = S.payrolls.filter((p) => !q || p.name.toLowerCase().includes(q));
  const next = monthsBack(today().slice(0, 7), -1), months = [monthsBack(next, -1), next, today().slice(0, 7)];
  S.newMonth ||= next;
  return `<div class="top"><div><h2>Admin</h2><p>Months, payrolls, people and email reminders</p></div></div>
  <div class="grid2">
    <div class="card"><h3>Start a new month</h3><p class="help">Creates one row for every active payroll. Safe to run again; payrolls that already have a row are skipped.</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap"><select class="in" id="newMonth" style="width:200px">${months.map((m) => `<option value="${m}" ${m === S.newMonth ? "selected" : ""}>${monthLabel(m)}</option>`).join("")}</select><button class="btn pri" id="createMonth">Create month</button></div>
      <p class="help" style="margin-top:10px">${S.payrolls.filter((p) => p.active).length} active payrolls</p></div>
    <div class="card"><h3>Email reminders</h3><p class="help">These go out automatically: <b>daily</b> "not updated today" (Mon–Fri 10:00), <b>overdue / pay date near</b> (Mon–Sat 09:30), <b>weekly summary</b> to management (Mon 09:00). Send one now:</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-send="daily">Daily reminders</button><button class="btn" data-send="overdue">Overdue alerts</button><button class="btn" data-send="weekly">Weekly summary</button></div>
      ${S.store.mode === "demo" ? `<p class="note">Demo: emails are previewed in the log below, not actually sent.</p>` : ""}</div>
  </div>
  <div class="grid2">
    <div class="card"><h3>Payrolls</h3><div style="display:flex;gap:8px;margin-bottom:8px"><input class="in" id="pq" placeholder="🔍 Search payrolls" value="${esc(S.pq || "")}" aria-label="Search payrolls"><button class="btn pri" id="addP">+ Add payroll</button></div>
      <div class="box">${prs.map((p) => `<div class="adm-row"><div><b style="${p.active ? "" : "color:#94A3B8"}">${esc(p.name)}</b><small>${esc(p.region)} · ${esc(p.currency)} · ${esc(p.provider)}${p.live_status === "No employees" ? " · no employees" : ""}</small></div>
        <select class="in" data-rps="${p.id}" aria-label="Specialist for ${esc(p.name)}">${specs.map((s) => `<option value="${s.id}" ${s.id === p.specialist_id ? "selected" : ""}>${esc(s.full_name)}</option>`).join("")}${p.specialist_id && !specs.some((s) => s.id === p.specialist_id) ? `<option selected value="${p.specialist_id}">${esc(person(p.specialist_id)?.full_name || "Unassigned")}</option>` : ""}</select>
        <button class="tog" data-pact="${p.id}" style="background:${p.active ? "#DCFCE7;color:#166534" : "#F1F5F9;color:#64748B"}">${p.active ? "Active" : "Inactive"}</button></div>`).join("")}</div></div>
    <div class="card"><h3>Users &amp; roles</h3><div class="addline"><input class="in" id="uName" placeholder="Full name" aria-label="Full name"><input class="in" id="uEmail" type="email" placeholder="work email" aria-label="Email">
      <select class="in" id="uRole" aria-label="Role">${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${k === "specialist" ? "selected" : ""}>${v}</option>`).join("")}</select><button class="btn pri" id="addU">Add</button></div>
      <div class="box">${[...S.people].sort((a, b) => a.full_name.localeCompare(b.full_name)).map((u) => `<div class="adm-row"><div><b style="${u.active ? "" : "color:#94A3B8"}">${esc(u.full_name)}</b><small>${esc(u.email)}</small></div>
        <select class="in" data-role="${u.id}" aria-label="Role for ${esc(u.full_name)}" ${u.id === S.store.me()?.id ? "disabled" : ""}>${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${k === u.role ? "selected" : ""}>${v}</option>`).join("")}</select>
        <button class="tog" data-uact="${u.id}" ${u.id === S.store.me()?.id ? "disabled" : ""} style="background:${u.active ? "#DCFCE7;color:#166534" : "#F1F5F9;color:#64748B"}">${u.active ? "Active" : "Disabled"}</button></div>`).join("")}</div></div>
  </div>
  <div class="card"><h3>Email log</h3><p class="help">Latest reminders and nudges${S.store.mode === "demo" ? " · click one to preview the email" : ""}</p><div id="log"><small class="mut">Loading…</small></div></div>`;
}
async function loadLog() {
  try {
    const log = await S.store.reminderLog(); const el = $("log"); if (!el) return; S.log = log;
    el.innerHTML = log.map((m, i) => `<div class="log" ${m.html ? `role="button" tabindex="0" data-mail="${i}" style="cursor:pointer"` : ""}><span>${esc(m.kind)}</span><span><b>${esc(m.subject)}</b><br><small class="mut">to ${esc([].concat(m.to || m.to_email).join(", "))}${m.cc?.length ? " · cc " + esc(m.cc.join(", ")) : ""}</small></span><span>${esc(m.status)}</span><small class="mut">${fmtDT(m.sent_at)}</small></div>`).join("") || `<small class="mut">No emails yet</small>`;
  } catch (e) { const el = $("log"); if (el) el.innerHTML = `<small style="color:var(--red)">${esc(e.message)}</small>`; }
}
function addPayrollDrawer() {
  const specs = S.people.filter((p) => p.active && ["specialist", "lead", "admin"].includes(p.role)), leads = S.people.filter((p) => p.active && p.role === "lead");
  const regions = [...new Set(S.payrolls.map((p) => p.region))].sort(), f = (id, label, input) => `<label for="${id}">${label}</label>${input}`;
  return `<div class="ov" id="ovA"></div><aside class="drawer" aria-label="Add payroll"><button class="x" id="closeA" aria-label="Close">✕</button><h3>Add payroll</h3>
  ${f("nC", "COUNTRY", `<input class="in" id="nC">`)}${f("nPG", "PAYGROUP NAME", `<input class="in" id="nPG" value="Paygroup 1">`)}
  ${f("nReg", "REGION", `<select class="in" id="nReg">${regions.map((r) => `<option>${esc(r)}</option>`).join("")}</select>`)}
  <div class="two"><div>${f("nCcy", "CURRENCY (3 letters)", `<input class="in" id="nCcy" maxlength="3">`)}</div><div>${f("nFreq", "FREQUENCY", `<select class="in" id="nFreq"><option>Monthly</option><option>Semi-monthly</option><option>Bi-weekly</option><option>Weekly</option></select>`)}</div></div>
  ${f("nProv", "PARTNER (ICP / LPP)", `<input class="in" id="nProv" list="provList"><datalist id="provList">${[...new Set(S.payrolls.map((p) => p.provider))].map((p) => `<option value="${esc(p)}">`).join("")}</datalist>`)}
  ${f("nRPS", "PAYROLL SPECIALIST", `<select class="in" id="nRPS">${specs.map((s) => `<option value="${s.id}">${esc(s.full_name)}</option>`).join("")}</select>`)}
  ${f("nRPL", "REGIONAL LEAD", `<select class="in" id="nRPL">${leads.map((s) => `<option value="${s.id}">${esc(s.full_name)}</option>`).join("")}</select>`)}
  ${f("nLive", "EMPLOYEES", `<select class="in" id="nLive"><option>Live</option><option>No employees</option></select>`)}
  <div class="acts"><button class="btn pri" id="saveP">Add payroll</button><button class="btn" id="closeA2">Cancel</button></div></aside>`;
}
function modal() {
  if (S.modal == null || !S.log?.[S.modal]) return "";
  const m = S.log[S.modal];
  return `<div class="ov" id="ovM"></div><div class="modal" role="dialog" aria-label="Email preview"><button class="x" id="closeM" aria-label="Close">✕</button>
  <h3 style="margin-right:40px">${esc(m.subject)}</h3><p class="mut" style="margin:6px 0 0;font-size:13px">To ${esc(m.to.join(", "))}${m.cc?.length ? " · cc " + esc(m.cc.join(", ")) : ""}</p><div class="frame">${m.html}</div></div>`;
}

/* ------------------------------------------------------------------ events */
async function act(fn, okMsg) {
  try { const r = await fn(); if (okMsg) toast(typeof okMsg === "function" ? okMsg(r) : okMsg); await loadAndRender(); if (S.view === "admin") loadLog(); }
  catch (e) { toast(e.message, "err"); }
}
document.addEventListener("click", async (e) => {
  const el = e.target.closest("button,[data-id],[data-mail],#ov,#ovA,#ovM"); if (!el || el.disabled) return;
  const d = el.dataset, id = el.id;
  if (d.view) { S.view = d.view; S.sel = null; render(); if (S.view === "admin") loadLog(); return; }
  if (d.kpi) { drill(d.kpi); return; }
  if (d.partner) { S.partner = d.partner; S.status = "All statuses"; S.mine = false; S.view = "tracker"; render(); return; }
  if (d.id) { S.sel = +d.id; render(); loadHistory(S.sel); return; }
  if (d.mail) { S.modal = +d.mail; render(); loadLog(); return; }
  if (d.send) return act(() => S.store.sendReminders(d.send), (r) => r.length ? `${r.length} email${r.length > 1 ? "s" : ""} ${S.store.mode === "demo" ? "prepared (demo)" : "sent"}` : "Nothing to send: everyone is up to date");
  if (d.pact) { const p = S.payrolls.find((x) => x.id === +d.pact); return act(() => S.store.setPayrollActive(p.id, !p.active), `${p.name} ${p.active ? "deactivated" : "reactivated"}`); }
  if (d.uact) { const u = S.people.find((x) => x.id === +d.uact); return act(() => S.store.updatePerson(u.id, { active: !u.active }), `${u.full_name} ${u.active ? "disabled" : "re-enabled"}`); }
  switch (id) {
    case "mine": S.mine = true; return render();
    case "all": S.mine = false; return render();
    case "refresh": return loadAndRender();
    case "close": case "close2": case "ov": S.sel = null; return render();
    case "save": return save();
    case "nudge": { const t = S.sel; el.disabled = true; return act(() => S.store.nudge(t, $("nNote").value), (r) => `Reminder ${S.store.mode === "demo" ? "prepared (demo)" : "sent"} to ${r[0]?.to?.[0] || "the specialist"}`).then(() => { S.sel = t; render(); loadHistory(t); }); }
    case "createMonth": return act(() => S.store.createMonth(S.newMonth), (n) => `${n} payroll row${n === 1 ? "" : "s"} created for ${monthLabel(S.newMonth)}`);
    case "addP": S.addPayroll = true; return render();
    case "closeA": case "closeA2": case "ovA": S.addPayroll = false; return render();
    case "closeM": case "ovM": S.modal = null; render(); return loadLog();
    case "saveP": {
      const g = (i) => $(i).value.trim(), ccy = g("nCcy").toUpperCase();
      if (!g("nC") || !g("nPG")) return toast("Country and paygroup name are required", "warn");
      if (!/^[A-Z]{3}$/.test(ccy)) return toast("Currency must be a 3-letter code, e.g. EUR", "warn");
      if (!g("nProv")) return toast("Enter the partner (ICP / LPP)", "warn");
      S.addPayroll = false;
      return act(() => S.store.addPayroll({ name: `${g("nC")} - ${g("nPG")}`, country: g("nC"), region: g("nReg"), currency: ccy, frequency: g("nFreq"), provider: g("nProv"),
        specialist_id: +g("nRPS") || null, lead_id: +g("nRPL") || null, live_status: g("nLive") }), "Payroll added. Use Create month to add it to a month.");
    }
    case "addU": {
      const n = $("uName").value.trim(), m = $("uEmail").value.trim().toLowerCase();
      if (!n || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) return toast("Enter a full name and a valid email", "warn");
      return act(() => S.store.addPerson({ full_name: n, email: m, role: $("uRole").value }), `${n} added. They can now sign in with ${m}.`);
    }
    case "resetDemo": S.store.reset(); S.sel = null; S.period = null; toast("Demo data reset"); return loadAndRender();
    case "signOut": return S.store.signOut();
  }
});
document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && (e.target.dataset?.id || e.target.dataset?.mail)) { e.preventDefault(); e.target.click(); }
  if (e.key === "Escape" && (S.sel || S.addPayroll || S.modal != null)) { S.sel = null; S.addPayroll = false; S.modal = null; render(); }
});
document.addEventListener("change", async (e) => {
  const t = e.target, id = t.id;
  if (id === "period") { S.period = t.value; return loadAndRender(); }
  if (id === "fRegion") { S.region = t.value; return render(); }
  if (id === "fPartner") { S.partner = t.value; return render(); }
  if (id === "fStatus") { S.status = t.value; return render(); }
  if (id === "newMonth") { S.newMonth = t.value; return; }
  if (id === "who") { S.store.setMe(+t.value); S.mine = S.store.role() === "specialist"; S.sel = null; S.status = "All statuses"; render(); if (S.view === "admin") loadLog(); return; }
  if (id === "dPS") { const ok = t.value === "Payroll Approved" && can("admin", "specialist", "lead"); $("dPay").disabled = !ok; $("lPay").textContent = ok ? "PAYMENT STATUS" : "PAYMENT STATUS (opens once payroll is approved)"; return; }
  if (t.dataset.rps) { const p = S.payrolls.find((x) => x.id === +t.dataset.rps); return act(() => S.store.reassign(p.id, +t.value, S.period), `${p.name} reassigned to ${person(+t.value)?.full_name}`); }
  if (t.dataset.role) { const u = S.people.find((x) => x.id === +t.dataset.role); return act(() => S.store.updatePerson(u.id, { role: t.value }), `${u.full_name} is now ${ROLES[t.value]}`); }
});
let typing;
document.addEventListener("input", (e) => {
  const id = e.target.id; if (id !== "search" && id !== "pq") return;
  clearTimeout(typing); const pos = e.target.selectionStart;
  if (id === "search") S.search = e.target.value; else S.pq = e.target.value;
  typing = setTimeout(() => { S.focus = { id, pos }; render(); if (S.view === "admin") loadLog(); }, 220);
});

window.__app = { get S() { return S; } };
boot();
