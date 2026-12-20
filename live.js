// Live mode: data lives in Supabase. Security is enforced by the database (row-level security + triggers),
// so this file only reads and writes; it never decides who is allowed to do what.

const SEL = "*, payrolls(name, country, region, currency, provider, lead_id, frequency)";
const flat = (t) => ({ ...t, payroll_name: t.payrolls?.name, country: t.payrolls?.country, region: t.payrolls?.region,
  currency: t.payrolls?.currency, provider: t.payrolls?.provider, lead_id: t.payrolls?.lead_id, frequency: t.payrolls?.frequency });
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

export class LiveStore {
  constructor(cfg) {
    this.mode = "live"; this.tz = cfg.timezone || "Asia/Kolkata";
    this.sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, detectSessionInUrl: true } });
    this.person = null;
  }
  async session() { const { data } = await this.sb.auth.getSession(); return data.session; }
  async signIn(email) {
    const { error } = await this.sb.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true } });
    if (error) throw new Error(error.message);
  }
  async signOut() { await this.sb.auth.signOut(); this.person = null; }
  async loadMe() {
    const s = await this.session(); if (!s) return null;
    const email = s.user.email.toLowerCase();
    this.person = ok(await this.sb.from("people").select("*").eq("email", email).eq("active", true).maybeSingle());
    this.email = email; return this.person;
  }
  me() { return this.person; }
  role() { return this.person?.role || null; }
  async people() { return ok(await this.sb.from("people").select("*").order("full_name")); }
  async payrolls() { return ok(await this.sb.from("payrolls").select("*").order("name")); }
  async tracker(periods) { return ok(await this.sb.from("tracker").select(SEL).in("period", periods)).map(flat); }
  async history(tid) { return ok(await this.sb.from("history").select("*").eq("tracker_id", tid).order("changed_at", { ascending: false }).limit(15)); }
  async update(tid, patch) {
    const rows = ok(await this.sb.from("tracker").update(patch).eq("id", tid).select(SEL));
    if (!rows.length) throw new Error("You don't have permission to update this payroll");
    return flat(rows[0]);
  }
  async createMonth(period) { return ok(await this.sb.rpc("create_month", { p_period: period })); }
  async reassign(payrollId, specialistId, period) { ok(await this.sb.rpc("reassign_payroll", { p_payroll_id: payrollId, p_specialist_id: specialistId, p_period: period })); }
  async addPayroll(p) { ok(await this.sb.from("payrolls").insert(p)); }
  async setPayrollActive(id, active) { ok(await this.sb.from("payrolls").update({ active }).eq("id", id)); }
  async addPerson(p) { ok(await this.sb.from("people").insert(p)); }
  async updatePerson(id, patch) { ok(await this.sb.from("people").update(patch).eq("id", id)); }
  async invoke(name, body) {
    const { data, error } = await this.sb.functions.invoke(name, { body });
    if (error) {
      let msg = error.message;
      try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* keep generic message */ }
      throw new Error(msg);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  }
  async sendReminders(type) { return (await this.invoke("reminders", { type })).results || []; }
  async nudge(tid, note) { return (await this.invoke("nudge", { tracker_id: tid, note })).results || []; }
  async reminderLog() { return ok(await this.sb.from("reminder_log").select("*").order("sent_at", { ascending: false }).limit(60)); }
}
