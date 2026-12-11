// Signal catalog: labels, colors, scoring weights, and the sentences shown
// internally ("why call") and to prospects ("what we noticed").
import { money, pct, ordinal, int, plural, fmtDate, stateName } from "./fmt.js";

export const SIGNALS = [
  { id: "rollover", label: "Rollover opportunity", color: "#e11d74", w: 12, tip: "Plan terminating, or 20%+ of participants are former employees still holding balances" },
  { id: "lagging", label: "Lagging returns", color: "#dc2626", w: 10, tip: "Estimated return in the bottom quarter of comparable calendar-year plans in the same state" },
  { id: "fees", label: "High plan fees", color: "#ea580c", w: 10, tip: "Expenses paid from plan assets in the top 10% of plans of the same size and filing type" },
  { id: "noadvisor", label: "No advisor listed", color: "#0891b2", w: 8, tip: "Large plan whose Schedule C lists paid providers but no investment advisor" },
  { id: "compliance", label: "Compliance flag", color: "#f59e0b", w: 6, tip: "Late deposits, no fidelity bond, late filing, party-in-interest, loan default, or a modified audit opinion" },
  { id: "latedep_repeat", label: "Repeat late deposits", color: "#c2410c", w: 4, tip: "Late participant deposits reported in 2+ plan years" },
  { id: "highsaver", label: "High saver", color: "#16a34a", w: 6, tip: "Contributions of $25K+ per active participant" },
  { id: "highsaver2", label: "High saver 2 years", color: "#15803d", w: 2, tip: "High saver in each of the last 2+ plan years" },
  { id: "notsh", label: "Not safe harbor", color: "#eab308", w: 5, tip: "401(k) uses ADP/ACP testing instead of a safe-harbor design" },
  { id: "terminating", label: "Plan terminating", color: "#be185d", w: 14, tip: "Resolution to terminate adopted, or final filing" },
  { id: "cb_candidate", label: "Cash balance candidate", color: "#7c3aed", w: 6, tip: "High saver, 25 or fewer active participants, no DB plan" },
  { id: "solo_large", label: "Solo plan $500K+", color: "#9333ea", w: 6, tip: "Owner-only plan with $500K+ in assets" },
  { id: "payouts", label: "Large distributions", color: "#db2777", w: 4, tip: "Distributions of 20%+ of starting assets" },
  { id: "provider_change", label: "Changed providers", color: "#0284c7", w: 5, tip: "Schedule C providers changed on the latest filing" },
  { id: "broker", label: "Broker commissions", color: "#f97316", w: 4, tip: "Broker fees/commissions paid, or insurance contracts on Schedule A" },
  { id: "lowpart", label: "Low participation", color: "#65a30d", w: 4, tip: "Fewer than 60% of participants have an account balance" },
  { id: "audit_threshold", label: "Near audit threshold", color: "#0d9488", w: 4, tip: "80–120 participants with balances: close to the 100-participant audit requirement" },
  { id: "nobond", label: "No fidelity bond", color: "#ca8a04", w: 3, tip: "Filing answers no to fidelity bond coverage (owner-only plans excluded)" },
  { id: "late_filing", label: "Late filing", color: "#b45309", w: 3, tip: "Filed after the due date (with extension), or filed under DFVC" },
  { id: "loans", label: "Loan-heavy plan", color: "#a16207", w: 2, tip: "Participant loans are 10%+ of plan assets" },
  { id: "growing", label: "Fast-growing plan", color: "#059669", w: 4, tip: "Plan assets up 50%+ over the filings on record" },
  { id: "shrinking", label: "Shrinking workforce", color: "#64748b", w: 2, tip: "Active participants down 20%+" },
  { id: "newplan", label: "New plan", color: "#2563eb", w: 2, tip: "First filing, or plan effective within 3 years" },
  { id: "mature", label: "Mature plan", color: "#475569", w: 2, tip: "Plan in place 15+ years" },
  { id: "dbsponsor", label: "DB / cash balance sponsor", color: "#6d28d9", w: 3, tip: "Sponsors a defined benefit or cash balance plan" },
];
export const SIG = Object.fromEntries(SIGNALS.map((s) => [s.id, s]));
export const DEFAULT_WEIGHTS = Object.fromEntries(SIGNALS.map((s) => [s.id, s.w]));

export const PLAN_TYPES = [
  { id: "solo", label: "Solo 401(k)", color: "#a855f7" },
  { id: "401k", label: "401(k)", color: "#3b82f6" },
  { id: "ps", label: "Profit sharing", color: "#0ea5e9" },
  { id: "cb", label: "Cash balance", color: "#7c3aed" },
  { id: "db", label: "Defined benefit", color: "#8b5cf6" },
  { id: "mp", label: "Money purchase", color: "#14b8a6" },
  { id: "403b", label: "403(b)", color: "#06b6d4" },
  { id: "esop", label: "ESOP / stock bonus", color: "#d946ef" },
  { id: "owner", label: "Owner-only (other)", color: "#a78bfa" },
];
export const PT = Object.fromEntries(PLAN_TYPES.map((p) => [p.id, p]));
export const typeLabel = (t) => PT[t]?.label || t;
const typeLong = { db: "defined benefit", cb: "cash balance", "401k": "401(k)", solo: "solo 401(k)", ps: "profit-sharing", mp: "money purchase", "403b": "403(b)", esop: "ESOP", owner: "owner-only" };

/** Score 0–100: plan size (up to 30) + weighted signals (capped at 55) + contactability (10). */
export function score(lead, weights = DEFAULT_WEIGHTS) {
  const a = lead.a.assets || 0;
  const size = 30 * Math.min(1, Math.max(0, (Math.log10(Math.max(a, 1)) - 4.7) / 3));
  let sig = 0;
  for (const s of lead.sig || []) sig += weights[s] ?? 0;
  const contact = (lead.phone ? 5 : 0) + (lead.dm ? 5 : 0);
  return Math.round(Math.min(100, size + Math.min(55, sig) + contact));
}

// ---------------------------------------------------------------------------
// Internal "why reach out" bullets (advisor-facing, direct)
// ---------------------------------------------------------------------------
const COMPLIANCE_TEXT = {
  lateDep: (f) => `Participant contributions were deposited late (${f.years.join(", ")}${f.amt ? `, ${money(f.amt)} reported` : ""}) — a deposit-timing fix and DOL VFCP correction are an easy door-opener.`,
  nobond: () => `The filing answers “no” to fidelity bond coverage — worth confirming during a review (a reported answer, not a confirmed violation).`,
  pii: () => `Reports a non-exempt party-in-interest transaction — a fiduciary process review is warranted.`,
  loansDefault: () => `Reports participant loans in default — loan policy and payroll processes need attention.`,
  failBenef: () => `Reports a failure to pay benefits when due — an operational review conversation.`,
  loss: () => `Reports a loss from fraud or dishonesty during the year — bonding and controls review.`,
  opinion: () => `The independent auditor issued a modified opinion on the plan's financial statements.`,
  lateFiling: (f) => `The ${f.years.join(", ")} filing was submitted after its due date — penalty exposure; DFVC may apply.`,
};

export function whyCall(lead, det) {
  const d = det?.sigd || {};
  const where = stateName(lead.state);
  const hasDC = (det?.plans || []).some((p) => p.kind === "DC");
  const out = [];
  const push = (id, text) => out.push({ id, color: SIG[id]?.color || "#94a3b8", text });
  const order = [...(lead.sig || [])].sort((a, b) => (SIG[b]?.w || 0) - (SIG[a]?.w || 0));
  for (const id of order) {
    const f = d[id] || {};
    switch (id) {
      case "terminating":
        push(id, `The ${f.lbl || "latest"} filing ${f.final ? "is marked final for" : "reports a resolution to terminate"} ${f.plan} — ${money(f.assets)} in plan assets will need to be distributed or rolled over.`); break;
      case "rollover":
        if (f.why === "separated") push(id, `${int(f.sep)} of ${int(f.partic)} participants (${pct(f.sep / f.partic, 0)}) are former employees still holding balances in ${f.plan} — rollover conversations.`);
        else if (!d.terminating) push(id, `${f.plan} is winding down — ${money(f.assets)} in balances will move.`);
        break;
      case "fees":
        push(id, `Administrative and other expenses paid from plan assets (${money(f.fees)}, about ${pct(f.pct, 2)} of assets) are in the top 10% of comparable ${where} plans of its size and filing type (peer threshold ${pct(f.p90, 2)}). Worth a documented service and fee benchmark; fund expense ratios are not included.`); break;
      case "lagging":
        push(id, `Estimated ${f.lbl} return of ${pct(f.ret)} ranks in the ${ordinal(f.pct)} percentile of ${where} ${f.kind === "DB" ? "defined benefit" : "defined contribution"} plans with calendar plan years — fund lineup and investment policy review.`); break;
      case "noadvisor":
        push(id, `Schedule C lists ${plural(f.providers, "paid service provider")} but no investment advisor — the sponsor may be carrying investment decisions alone.`); break;
      case "compliance":
        for (const it of complianceItems(det)) push(id, it); break;
      case "highsaver":
        push(id, `Contributions average ${money(f.per)} per active participant (${money(f.contrib)} total) — owners are saving heavily${d.highsaver2 ? ", for two-plus years running" : ""}.`); break;
      case "cb_candidate":
        push(id, `High contributions with a small workforce (${plural(f.active, "active participant")}) and no defined benefit plan — a cash balance plan could substantially raise owners' tax-deferred savings.`); break;
      case "notsh":
        push(id, `401(k) relies on ADP/ACP testing rather than a safe-harbor design — highly paid owners may be limited or receive refunds. A safe-harbor redesign is a natural conversation.`); break;
      case "dbsponsor":
        push(id, `Sponsors a ${typeLong[f.type] || "defined benefit"} plan (${money(f.er)} employer contributions last year)${hasDC ? " alongside a defined contribution plan — coordinating the two with the actuary and TPA is a natural conversation" : ""}.`); break;
      case "growing":
        push(id, `Plan net assets grew ${pct(f.growth, 0)} from ${f.frm} to ${f.to} (includes contributions and payouts).`); break;
      case "solo_large":
        push(id, `Owner-only plan holding ${money(f.assets)} — investment management, consolidation and eventual rollover planning.`); break;
      case "payouts":
        push(id, `${money(f.pay)} was distributed in ${f.lbl} — ${pct(f.pay / f.boy, 0)} of starting assets left the plan.`); break;
      case "broker":
        push(id, f.amt ? `Broker fees/commissions of ${money(f.amt)} were paid — compare against a level-fee fiduciary model.` : `Insurance contract(s) reported on Schedule A — often annuity products with embedded commissions.`); break;
      case "provider_change":
        push(id, `Service providers changed on the latest filing — a transition year is when sponsors re-evaluate everything.`); break;
      case "lowpart":
        push(id, `Only ${int(f.withBal)} of ${int(f.partic)} participants (${pct(f.withBal / f.partic, 0)}) have a balance — auto-enrollment and education could lift participation.`); break;
      case "audit_threshold":
        push(id, `${int(f.n)} participants at the start of the year — at 100+ an independent audit is generally required, a cost worth planning for.`); break;
      case "loans":
        push(id, `Participant loans total ${money(f.loans)} (${pct(f.pct, 0)} of assets) — a sign of financial stress among employees.`); break;
      case "shrinking":
        push(id, `Active participants fell from ${int(f.frm)} to ${int(f.to)} — workforce changes bring distributions and a design check.`); break;
      case "newplan":
        push(id, `Plan established ${f.eff ? fmtDate(f.eff, { month: "short", year: "numeric" }) : "recently"} — new sponsors rarely benchmark their first provider.`); break;
      case "mature":
        push(id, `Plan in place since ${f.eff?.slice(0, 4)} — long-tenured plans often have legacy lineups and pricing that haven't been benchmarked.`); break;
      case "late_filing": case "nobond": case "latedep_repeat": case "highsaver2":
        break; // folded into compliance / high saver text
      default:
        push(id, SIG[id]?.label || id);
    }
  }
  return out;
}

function complianceItems(det) {
  const items = [];
  for (const p of det?.plans || []) {
    const ck = p.checks || {};
    const late = (p.yrs || []).filter((y) => y.lateDep).map((y) => y.lbl);
    if (late.length) items.push(COMPLIANCE_TEXT.lateDep({ years: late, amt: ck.lateDepAmt }));
    if (ck.bond === false && !ck.ownerOnly) items.push(COMPLIANCE_TEXT.nobond());
    for (const k of ["pii", "loansDefault", "failBenef", "loss"]) if (ck[k]) items.push(COMPLIANCE_TEXT[k]());
    if (ck.opinion && ck.opinion !== "1") items.push(COMPLIANCE_TEXT.opinion());
    const lf = (p.yrs || []).filter((y) => y.lateFiling).map((y) => y.lbl);
    if (lf.length) items.push(COMPLIANCE_TEXT.lateFiling({ years: lf }));
  }
  return [...new Set(items)];
}

// ---------------------------------------------------------------------------
// Prospect-facing "what we noticed" (neutral, client-safe wording)
// ---------------------------------------------------------------------------
export function noticed(lead, det) {
  const d = det?.sigd || {};
  const where = stateName(lead.state);
  const out = [];
  const add = (id, title, text) => out.push({ id, title, text });
  const order = [...(lead.sig || [])].sort((a, b) => (SIG[b]?.w || 0) - (SIG[a]?.w || 0));
  for (const id of order) {
    const f = d[id] || {};
    switch (id) {
      case "terminating":
        add(id, "Your plan is winding down", `The ${f.lbl || "latest"} filing for the ${f.plan} indicates the plan is being terminated. We help coordinate final distributions, participant rollovers and the final filing so the process is clean for owners and employees.`); break;
      case "rollover":
        if (f.why === "separated") add(id, "Former employees still in the plan", `${int(f.sep)} of ${int(f.partic)} participants are former employees who still hold balances. Helping them consolidate can trim plan costs and your administrative work.`); break;
      case "fees": {
        const rank = (det?.plans || []).find((p) => p.name === f.plan)?.yrs?.slice(-1)[0]?.feeRank;
        add(id, "Plan expenses are on the high side", `In the latest plan year, ${money(f.fees)} in administrative expenses was paid from plan assets — about ${pct(f.pct, 2)} of assets. That is higher than ${rank != null ? `about ${Math.round(rank)}%` : "roughly 90%"} of similar-size ${where} plans filing the same form. A benchmark confirms whether you are getting full value for what participants pay.`); break;
      }
      case "lagging":
        add(id, "Investment results trailed peers", `Based on the plan's reported figures, its estimated ${f.lbl} return was ${pct(f.ret)}, around the ${ordinal(f.pct)} percentile of comparable ${where} plans. A review of the fund lineup and default option can help participants.`); break;
      case "noadvisor":
        add(id, "No investment advisor on file", `The plan's filing doesn't list an investment advisor. Many sponsors add a fiduciary advisor (ERISA 3(21) or 3(38)) to share responsibility for selecting and monitoring investments.`); break;
      case "compliance": {
        const ck = complianceFacts(det);
        if (ck.lateDep) add(id, "Deposit timing", `The filing reports participant contributions deposited late in ${ck.lateDep.join(", ")}. We can help put a reliable deposit process in place and correct it through the DOL's voluntary programs.`);
        if (ck.nobond) add(id, "Fidelity bond", `The filing indicates the plan had no fidelity bond. ERISA generally requires one covering at least 10% of plan assets — usually a quick, inexpensive fix.`);
        if (ck.lateFiling) add(id, "Filing deadlines", `The ${ck.lateFiling.join(", ")} Form 5500 appears to have been filed after its due date. A filing calendar and the DOL's late-filer program can limit penalties.`);
        if (ck.other) add(id, "Operational review", `The filing answers “yes” to one or more operational questions the DOL pays attention to. A confidential review can confirm everything is in order.`);
        break;
      }
      case "highsaver":
        add(id, "You're already saving at a high level", `Contributions average ${money(f.per)} per active participant. At that level, owners can often shelter significantly more income with a cash balance plan alongside the 401(k).`); break;
      case "notsh":
        add(id, "Annual testing may limit owners", `Your 401(k) relies on annual nondiscrimination (ADP/ACP) testing. A safe-harbor design can let owners and key employees contribute the maximum without refund risk.`); break;
      case "solo_large":
        add(id, "A sizeable owner-only plan", `Your solo plan holds ${money(f.assets)}. Investment management, Roth strategy and the Form 5500-EZ/SF requirements all matter more at this size.`); break;
      case "growing":
        add(id, "Your plan has grown fast", `Plan assets grew ${pct(f.growth, 0)} from ${f.frm} to ${f.to}. Pricing usually improves with size — it's worth confirming yours has kept pace.`); break;
      case "broker":
        add(id, "Commission-based arrangements", `The filing reports ${f.amt ? "broker commissions" : "insurance contracts"} paid in connection with the plan. A level-fee arrangement can make costs simpler and more transparent.`); break;
      case "lowpart":
        add(id, "Participation could be higher", `About ${pct(f.withBal / f.partic, 0)} of participants have a balance. Automatic enrollment and education reliably raise participation — and SECURE 2.0 offers tax credits for some auto-enrollment features.`); break;
      case "audit_threshold":
        add(id, "Approaching the audit threshold", `With ${int(f.n)} participants, the plan is near the 100-participant level where an independent audit is generally required. Planning ahead helps manage that cost.`); break;
      case "provider_change":
        add(id, "A provider transition", `The latest filing shows a change in service providers. Transition years are a good time to make sure fees, investments and services are aligned.`); break;
      case "payouts":
        add(id, "Significant distributions", `${money(f.pay)} was paid out of the plan in ${f.lbl}. Departing participants benefit from guidance on rollovers and their options.`); break;
      case "loans":
        add(id, "Participant loans", `Loans make up about ${pct(f.pct, 0)} of plan assets. Financial wellness support can reduce leakage from employees' retirement savings.`); break;
      case "mature":
        add(id, "A long-standing plan", `Your plan has been in place since ${f.eff?.slice(0, 4)}. Plans of this age often carry legacy fund lineups and pricing that haven't been benchmarked recently.`); break;
      case "newplan":
        add(id, "A newer plan", `Your plan was established recently. Early on is the best time to confirm the design, provider and investments fit your goals.`); break;
      case "dbsponsor":
        add(id, "Defined benefit / cash balance plan", `You sponsor a ${typeLong[f.type] || "defined benefit"} plan. Coordinating its funding, investments and the companion 401(k) can improve tax efficiency.`); break;
      case "shrinking":
        add(id, "Workforce changes", `Active participation fell from ${int(f.frm)} to ${int(f.to)}. Workforce changes are a good moment to revisit plan design and distribution support.`); break;
    }
  }
  return out;
}

function complianceFacts(det) {
  const r = {};
  for (const p of det?.plans || []) {
    const ck = p.checks || {};
    const late = (p.yrs || []).filter((y) => y.lateDep).map((y) => y.lbl);
    if (late.length) r.lateDep = late;
    if (ck.bond === false && !ck.ownerOnly) r.nobond = true;
    const lf = (p.yrs || []).filter((y) => y.lateFiling).map((y) => y.lbl);
    if (lf.length) r.lateFiling = lf;
    if (ck.pii || ck.loansDefault || ck.failBenef || ck.loss || (ck.opinion && ck.opinion !== "1")) r.other = true;
  }
  return r;
}

// ---------------------------------------------------------------------------
// Default advisor offerings ("what I have to offer"), matched to signals
// ---------------------------------------------------------------------------
export const DEFAULT_OFFERINGS = [
  { id: "bench", on: true, title: "Fee & service benchmarking", text: "An independent benchmark of recordkeeping, advisory and fund costs against plans your size — documented for your fiduciary file.", sigs: ["fees", "broker", "mature", "growing", "provider_change"] },
  { id: "invest", on: true, title: "Investment lineup & fiduciary oversight", text: "A written investment policy, quarterly monitoring and 3(21)/3(38) fiduciary support so investment decisions aren't yours alone.", sigs: ["lagging", "noadvisor", "mature", "solo_large"] },
  { id: "design", on: true, title: "Plan design that works for owners", text: "Safe-harbor, profit-sharing and auto-enrollment designs that let owners and key employees maximize savings without testing surprises.", sigs: ["notsh", "lowpart", "highsaver", "audit_threshold", "newplan"] },
  { id: "cb", on: true, title: "Cash balance & owner tax strategy", text: "Pairing your 401(k) with a cash balance plan can let owners defer far more income each year. We model it with your CPA and actuary.", sigs: ["cb_candidate", "highsaver", "highsaver2", "dbsponsor"] },
  { id: "comply", on: true, title: "Compliance & operational review", text: "Deposit timing, fidelity bonding, filing deadlines and corrections (VFCP / DFVC) — reviewed and fixed before they become penalties.", sigs: ["compliance", "latedep_repeat", "nobond", "late_filing"] },
  { id: "trans", on: true, title: "Terminations, rollovers & transitions", text: "Smooth plan terminations, mergers and provider changes, with clear rollover guidance for every participant.", sigs: ["terminating", "rollover", "payouts", "shrinking", "provider_change"] },
  { id: "edu", on: true, title: "Participant education & retirement readiness", text: "Enrollment meetings, one-on-one guidance and financial wellness that raise participation and reduce loans and leakage.", sigs: ["lowpart", "loans", "newplan", "rollover"] },
  { id: "wealth", on: true, title: "Owner wealth & exit planning", text: "Coordinated planning for business owners — investments, tax, succession and the eventual rollover of your own balances.", sigs: ["solo_large", "highsaver", "terminating"] },
];

export function matchOfferings(lead, offerings, n = 3) {
  const sig = new Set(lead.sig || []);
  return offerings.filter((o) => o.on)
    .map((o) => ({ o, hits: o.sigs.filter((s) => sig.has(s)).reduce((t, s) => t + (SIG[s]?.w || 1), 0) }))
    .filter((x) => x.hits > 0).sort((a, b) => b.hits - a.hits).slice(0, n).map((x) => x.o);
}

export const START_PLAN_OFFERING = {
  title: "Starting a retirement plan",
  points: [
    "A plan designed around your goals: 401(k), safe harbor, SEP or SIMPLE — we compare the options side by side.",
    "Small employers may qualify for SECURE 2.0 tax credits that offset plan start-up costs and employer contributions for the first years (confirm eligibility with your tax advisor).",
    "A competitive retirement benefit helps you hire and keep good people.",
    "We handle provider selection, setup, enrollment meetings and ongoing fiduciary support.",
  ],
};
