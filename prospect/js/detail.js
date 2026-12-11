// Lead detail drawer.
import { esc, money, moneyFull, pct, int, ordinal, fmtDate, bars, telHref, plural, stateName } from "./fmt.js";
import { openLayer, closeLayer, layerOf, toast, $, ICON } from "./ui.js";
import { full, DB } from "./data.js";
import { whyCall, typeLabel, PT, SIG } from "./signals.js";
import { S, STAGES, leadKey, updatePipeline, removeFromPipeline, toggleHidden, groupsOf } from "./store.js";
import { openReport, openOutreach, pickGroup, leadSnapshot, pipelineAdd } from "./modals.js";

const TYPE_DESC = { "401k": "401(k)", solo: "Solo 401(k)", ps: "Profit sharing", cb: "Cash balance (defined benefit)", db: "Defined benefit (pension/annuity)", mp: "Money purchase", "403b": "403(b)", esop: "ESOP / stock bonus", owner: "Owner-only plan" };

export async function openLead(id, { onChange } = {}) {
  const f = await full(id);
  if (!f) return;
  const { lead, det } = f;
  const panel = openLayer("drawer", `<div class="dhead"></div><div class="dbody"></div>`, { onClose: onChange });
  const render = () => {
    $(".dhead", panel).innerHTML = head(lead);
    $(".dbody", panel).innerHTML = body(lead, det);
  };
  render();
  panel.addEventListener("click", (e) => {
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (!a) return;
    const key = leadKey(lead.id);
    if (a === "close") closeLayer(layerOf(panel));
    if (a === "report") openReport(lead.id);
    if (a === "email") openOutreach(lead.id);
    if (a === "group") pickGroup([key], render);
    if (a === "save") { pipelineAdd(leadSnapshot(lead)); render(); }
    if (a === "unsave") { removeFromPipeline(key); toast("Removed from pipeline"); render(); }
    if (a === "hide") { toggleHidden(lead.id, !S().hidden[lead.id]); toast(S().hidden[lead.id] ? "Hidden from lead lists" : "Unhidden"); render(); }
  });
  panel.addEventListener("change", (e) => {
    const f = e.target.dataset.pf;
    if (f) { updatePipeline(leadKey(lead.id), { [f]: e.target.value }); toast("Saved"); }
  });
}

function head(l) {
  const key = leadKey(l.id);
  const p = S().pipeline[key];
  const groups = groupsOf(key);
  return `<div style="min-width:0"><h2>${esc(l.name)}</h2>
    <div class="sub">${[l.dba && "DBA " + esc(l.dba), esc(l.city), l.ent ? esc(l.ent.type) + (l.ent.years != null ? ` · ${l.ent.years} yrs` : "") : "", "EIN " + l.id.slice(0, 2) + "-" + l.id.slice(2)].filter(Boolean).join(" · ")}</div>
    <div style="margin-top:6px">${(l.sig || []).map((s) => tag(s)).join(" ")}</div>
    ${groups.length ? `<div class="sub" style="margin-top:4px">Groups: ${groups.map((g) => esc(g.name)).join(", ")}</div>` : ""}</div>
    <div class="acts">
      <button class="btn primary" data-a="report">${ICON.report} Prospect report</button>
      <button class="btn" data-a="email">${ICON.mail} Email / call script</button>
      ${p ? `<button class="btn" data-a="unsave">★ In pipeline</button>` : `<button class="btn" data-a="save">☆ Save to pipeline</button>`}
      <button class="btn" data-a="group">+ Group</button>
      <button class="btn ghost" data-a="hide" title="Hide from lead lists">${S().hidden[l.id] ? "Unhide" : "Hide"}</button></div>
    <button class="btn ghost x" data-a="close" title="Close">✕</button>`;
}

export const tag = (id) => {
  const s = SIG[id]; if (!s) return "";
  return `<span class="tag" style="border-color:${s.color}33;background:${s.color}10;color:${s.color}" title="${esc(s.tip)}"><span class="dot" style="background:${s.color}"></span>${esc(s.label)}</span>`;
};

function body(l, det) {
  const a = l.a;
  const plans = det.plans || [];
  const key = leadKey(l.id);
  const p = S().pipeline[key];
  const why = whyCall(l, det);
  const dm = l.dm;
  let h = "";
  if (p) {
    h += `<div class="card"><h4>My pipeline</h4><div class="pipebox">
      <div><label class="f">Stage</label><select class="inp" data-pf="stage">${STAGES.map((s) => `<option ${s === p.stage ? "selected" : ""}>${s}</option>`).join("")}</select></div>
      <div><label class="f">Next follow-up</label><input class="inp" type="date" data-pf="next" value="${esc(p.next || "")}"></div>
      <div><label class="f">Notes</label><textarea data-pf="notes" placeholder="Call notes, who you spoke with…">${esc(p.notes || "")}</textarea></div></div></div>`;
  }
  // decision-maker + why
  const offs = (det.off || []);
  h += `<div class="two"><div class="card"><h4>Decision-maker</h4>
    ${dm ? `<div class="dm-name">${esc(dm.name)}</div><div class="soft">${esc(dm.title)}</div>
      ${dm.src === "registry" && dm.signedFiling ? `<div class="muted" style="margin-top:4px">Plan filing signed by ${esc(det.signer || dm.name)}</div>` : ""}
      ${dm.src === "registry" && !dm.signedFiling && det.signer ? `<div class="muted" style="margin-top:4px">Plan filing signed by ${esc(det.signer)}</div>` : ""}` : `<div class="muted">No named contact found</div>`}
    <div style="margin-top:12px;display:grid;gap:6px">
      ${l.phone ? `<div>${ICON.phone} <a href="${telHref(l.phone)}">${esc(l.phone)}</a> <span class="muted">(from plan filing)</span></div>` : `<div class="muted">No phone on the filing</div>`}
      <div class="soft">${esc(det.addr || "")}${det.addr ? ", " : ""}${esc(l.city || "")}, ${esc(det.state || l.state || "")} ${esc(l.zip || "")}</div></div>
    ${offs.length ? `<details style="margin-top:12px"><summary class="muted" style="cursor:pointer;color:var(--blue)">Other officers (${offs.length})</summary>${offs.map((o) => `<div style="margin-top:4px">${esc(o.n)} <span class="muted">· ${esc(o.t)}</span></div>`).join("")}</details>` : ""}
    ${det.ent?.doc ? `<div class="note">${esc(det.ent.src || "State registry")} · ID ${esc(det.ent.doc)} · formed ${fmtDate(det.ent.filed)} · ${det.ent.status === "A" ? "Active" : "Status " + esc(det.ent.status || "?")}</div>` : `<div class="note">Not matched to a state business-registry record — contact is from the plan filing.</div>`}
    </div>
    <div class="card"><h4>Why reach out</h4>${why.length ? `<ul class="why">${why.map((w) => `<li><span class="dot" style="background:${w.color}"></span>${esc(w.text)}</li>`).join("")}</ul>` : `<div class="muted">No signals — a general plan review conversation.</div>`}</div></div>`;
  // KPIs
  const ly = plans[0]?.yrs?.slice(-1)[0] || {};
  const feeWarn = l.sig.includes("fees");
  h += `<div class="three" style="margin-bottom:12px">
    ${kpi("Plan assets", money(a.assets), a.n > 1 ? `${a.n} plans combined` : typeLabel(a.type))}
    ${kpi("Active participants", int(a.active), `${int(a.partic)} total participants`)}
    ${kpi("Annual contributions", money(a.contrib), `Employer ${money(a.er)} · Employees ${money(a.ee)}`)}
    ${kpi("Est. return " + (a.retLbl || ""), a.ret != null ? pct(a.ret) : "n/a", a.retPct != null ? `${ordinal(a.retPct)} percentile of ${esc(l.state)} peers` : a.ret != null ? "No calendar-year peer group" : "Not enough reported data", a.retPct != null && a.retPct <= 25 ? "bad" : "")}
    ${kpi("Plan-paid fees", a.feePct != null ? pct(a.feePct, 2) : "n/a", `${moneyFull(a.fees)} from plan assets`, feeWarn ? "warn" : "")}
    ${kpi("Plan since", a.since || "—", a.since ? `${new Date().getFullYear() - +a.since} years · latest year ended ${fmtDate(plans[0]?.end)}` : "")}
  </div>`;
  // industry & revenue
  const rv = det.rev;
  h += `<div class="card"><h4>Industry (NAICS) &amp; estimated revenue</h4>
    <div><b class="mono">${esc(l.naics || "—")}</b> &nbsp;${esc(l.ind || "")}</div>
    ${rv ? `<div class="three" style="margin-top:10px">
      <div><div class="muted">Est. annual revenue</div><div style="font-size:17px;font-weight:650">${money(rv.lo)}–${money(rv.hi)}</div><div class="muted">${plural(rv.emp, "active participant")}</div></div>
      <div><div class="muted">${esc(stateName(l.state))} receipts per employee</div><div style="font-size:15px;font-weight:600">${money(Math.min(rv.rpeSize, rv.rpeAll))}–${money(Math.max(rv.rpeSize, rv.rpeAll))}</div><div class="muted">Firms with ${esc(rv.sizeLabel)} ${moneyFull(rv.rpeSize)} · all sizes ${moneyFull(rv.rpeAll)}</div></div>
      <div><div class="muted">Typical ${esc(stateName(l.state))} peer</div><div style="font-size:15px;font-weight:600">${rv.peerRev ? money(rv.peerRev) + " revenue" : "—"}</div><div class="muted">${rv.peerFirms ? `Average of ${int(rv.peerFirms)} firms with ${esc(rv.sizeLabel)} · NAICS ${esc(rv.naics)}` : ""}</div></div></div>
      <p class="note">Estimate = Form 5500 active participants × ${esc(stateName(l.state))} receipts per employee for this industry, from the U.S. Census Bureau's Statistics of U.S. Businesses. The range spans firms of this size and the industry across all sizes. Receipts are total revenue, not profit; employees not in the plan are not counted.</p>`
      : `<p class="note">${(DB.meta?.sources?.susb || []).includes?.(l.state) ? "No Census receipts data for this industry code." : "Add the Census SUSB file for this state to the data pipeline to estimate revenue."}</p>`}</div>`;
  // providers
  const provs = plans.flatMap((p) => (p.prov || []).map((x) => ({ ...x, plan: p.name })));
  h += `<div class="card"><h4>Current providers</h4>`;
  if (provs.length) {
    h += `<table class="yrs"><tr><th>Provider</th><th>Role</th><th>Paid (direct + indirect)</th></tr>${provs.map((x) => `<tr><td>${esc(x.n)}</td><td>${esc((x.roles || []).join(", "))}</td><td>${moneyFull(x.comp)}</td></tr>`).join("")}</table>`;
  } else {
    const admins = [...new Set(plans.filter((p) => !p.adminSelf && p.admin).map((p) => p.admin))];
    h += admins.length ? `<div>Plan administrator named on the filing: <b>${admins.map(esc).join(", ")}</b></div>` : `<div>The employer administers the plan (no outside administrator named on the filing).</div>`;
    h += `<div class="note">Schedule C (provider names and pay) is filed only by large plans — generally 100+ participants. Ask who the recordkeeper and advisor are on the first call.</div>`;
  }
  h += `</div>`;
  // performance
  for (const pl of plans.slice(0, 3)) h += perfCard(pl, l);
  // plans
  h += `<h4 style="margin:18px 0 8px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-2)">Plans (${plans.length})</h4>`;
  for (const pl of plans) h += planCard(pl);
  h += `<p class="note">Data: Form 5500 filings (U.S. DOL EFAST2)${det.ent?.src ? ", " + esc(det.ent.src) : ""}${l.rev ? ", Census SUSB" : ""}. Signals are conversation starters from reported figures — not audited findings.</p>`;
  return h;
}

const kpi = (t, v, s, cls = "") => `<div class="kpi"><h5>${esc(t)}</h5><div class="v ${cls}">${v}</div><div class="s">${s || ""}</div></div>`;

function perfCard(p, l) {
  const ys = p.yrs || [];
  if (!ys.length) return "";
  const anyCal = ys.some((y) => y.cal);
  const last = ys[ys.length - 1];
  let txt;
  if (!anyCal) txt = "Plan years are not calendar years, so peer and index comparisons are not shown. See the table below.";
  else if (last.ret != null && last.retPct != null) txt = `${last.lbl}: an estimated ${pct(last.ret)} — ${ordinal(last.retPct)} percentile of ${stateName(l.state)} ${p.kind === "DB" ? "defined benefit" : "defined contribution"} plans with calendar plan years.`;
  else txt = "Not enough reported data for a peer comparison in the latest year.";
  return `<div class="card"><div style="display:flex;justify-content:space-between"><h4>Investment performance &amp; growth</h4><span class="muted" style="font-size:12px">${esc(p.name)}</span></div>
    <div class="two" style="grid-template-columns:1fr 1fr;align-items:center"><div><b>Estimated annual return</b><p class="soft" style="margin:4px 0 0">${esc(txt)}</p></div>
    <div><b>Plan net assets at year end</b>${bars(ys.map((y) => ({ label: y.lbl.replace("FY ", ""), v: y.eoy })))}</div></div>
    <table class="yrs" style="margin-top:8px"><tr><th>Plan year</th><th>Start</th><th>Contrib.</th><th>Payouts</th><th>Plan fees</th><th>Inv. income</th><th>End</th><th>Est. return</th><th>Peer rank</th></tr>
    ${[...ys].reverse().map((y) => `<tr><td>${esc(y.lbl)}</td><td>${money(y.boy)}</td><td>${money(y.contrib)}</td><td>${money(y.pay)}</td><td>${money(y.fees)}${y.feePct != null ? ` <span class="${y.feeP90 != null && y.feePct >= y.feeP90 ? "warnc" : "muted"}">(${pct(y.feePct, 2)})</span>` : ""}</td><td>${money(y.inv)}</td><td>${money(y.eoy)}</td><td>${y.ret != null ? pct(y.ret) : "—"}</td><td>${y.retPct != null ? ordinal(y.retPct) : "—"}</td></tr>`).join("")}</table>
    <p class="note">Estimated return = investment &amp; other income ÷ (start assets + half of net contributions, payouts and fees). Peer rank compares calendar-year plans of the same kind (DC vs DB) filed by sponsors in the same state. These are conversation starters, not audited performance — request statements to confirm.</p></div>`;
}

function planCard(p) {
  const ck = p.checks || {};
  const li = (state, text) => `<li><span class="ic ${state === "ok" ? "ok" : state === "warn" ? "warnc" : "na"}">${state === "ok" ? "✓" : state === "warn" ? "⚠" : "○"}</span><span>${text}</span></li>`;
  const checks = [];
  checks.push(ck.lateDep ? li("warn", `Late employee deposits${ck.lateDepAmt ? ` (${moneyFull(ck.lateDepAmt)})` : ""}`) : ck.lateDep === false ? li("ok", "Employee deposits on time") : li("na", "Deposit timing not reported"));
  checks.push(ck.bond ? li("ok", `Fidelity bond${ck.bondAmt ? ` (${money(ck.bondAmt)})` : ""}`) : ck.bond === false ? (ck.ownerOnly ? li("na", "No bond (generally not required for owner-only plans)") : li("warn", "No fidelity bond reported")) : li("na", "Bond not reported"));
  checks.push(ck.onTime === false ? li("warn", `Filed late${ck.dfvc ? " (DFVC)" : ""}`) : li("ok", "Filed on time"));
  if (ck.broker != null || ck.schA) checks.push(ck.broker || ck.schA ? li("warn", ck.broker ? `Broker commissions${ck.brokerAmt ? ` (${moneyFull(ck.brokerAmt)})` : ""}` : `${ck.schA} insurance contract(s) on Schedule A`) : li("ok", "No broker commissions"));
  if (ck.terminate || p.final) checks.push(li("warn", p.final ? "Final filing" : "Resolution to terminate adopted"));
  if (p.sh) checks.push(p.sh === "design" ? li("ok", "Safe-harbor 401(k) design") : li("warn", "401(k) uses ADP/ACP testing (not safe harbor)"));
  for (const [k, t] of [["pii", "Party-in-interest transaction reported"], ["loansDefault", "Participant loans in default"], ["failBenef", "Failed to pay benefits when due"], ["loss", "Loss from fraud/dishonesty"]]) if (ck[k]) checks.push(li("warn", t));
  if (ck.opinion) checks.push(ck.opinion === "1" ? li("ok", "Unmodified audit opinion") : li("warn", "Modified audit opinion"));
  const last = (p.yrs || []).slice(-1)[0] || {};
  return `<div class="card"><div style="display:flex;justify-content:space-between;gap:10px"><div><b style="font-size:14px">${esc(p.name)}</b>
      <div class="muted">Plan ${esc(p.pn)} · Form ${esc(p.form)} · year ended ${fmtDate(p.end)}${p.received ? ` · received ${fmtDate(p.received)}` : ""}</div></div>
      <div style="text-align:right"><b style="font-size:15px">${money(last.eoy)}</b><div class="muted">${int(p.active)} active</div></div></div>
    <div style="margin:8px 0"><span class="pill">${esc(TYPE_DESC[p.type] || p.type)}</span>${p.preapproved ? `<span class="pill">Pre-approved plan document</span>` : ""}${p.large ? `<span class="pill">Large plan (audited)</span>` : ""}</div>
    <div class="two" style="grid-template-columns:1fr 1fr"><dl class="kv" style="margin:0">
      <dt>Effective date</dt><dd>${fmtDate(p.eff)}</dd>
      <dt>Administrator</dt><dd>${p.adminSelf ? "The employer" : esc(p.admin || "—")}</dd>
      <dt>Signed by</dt><dd>${esc(p.signer || "—")}</dd>
      <dt>Contributions</dt><dd>${money(last.er)} employer · ${last.ee ? money(last.ee) : "—"} employee</dd>
      <dt>Participants</dt><dd>${int(p.partic)} total · ${int(p.withBal)} with balances</dd>
    </dl><ul class="checks">${checks.join("")}</ul></div></div>`;
}
