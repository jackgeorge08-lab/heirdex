// Prospect-facing one-page report (print / PDF / standalone HTML) and outreach copy.
import { esc, money, pct, int, ordinal, fmtDate, bars, stateName } from "./fmt.js";
import { noticed, matchOfferings, typeLabel, START_PLAN_OFFERING } from "./signals.js";

const REPORT_CSS = `
*{box-sizing:border-box}body{margin:0;background:#e9ecf1;font:11.5px/1.42 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#1f2937}
.page{width:8.5in;min-height:11in;margin:20px auto;background:#fff;box-shadow:0 4px 24px rgba(0,0,0,.12);padding:.5in .55in .45in;position:relative;display:flex;flex-direction:column}
@media print{body{background:#fff}.page{margin:0;box-shadow:none;width:auto;min-height:auto;padding:0;page-break-after:always;break-after:page}.page:last-child{page-break-after:auto;break-after:auto}}
@page{size:letter;margin:.5in}
.band{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid var(--c);padding-bottom:10px;margin-bottom:12px}
.firm{font-weight:700;font-size:15px;color:var(--c)}.firm small{display:block;font-weight:400;color:#6b7280;font-size:11px}
.kind{text-align:right;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:#6b7280}
h1{font-size:21px;margin:0 0 2px;color:#111827;letter-spacing:-.01em}
.prep{color:#4b5563;margin-bottom:8px}
.intro{font-size:12px;color:#374151;margin:0 0 4px}
h2{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--c);margin:13px 0 6px}
.kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.kpi{border:1px solid #e5e7eb;border-radius:8px;padding:6px 10px}
.kpi b{display:block;font-size:15.5px;color:#111827}.kpi span{font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:#6b7280}.kpi small{display:block;color:#6b7280;font-size:10.5px}
.charts{display:grid;grid-template-columns:1.1fr 1fr;gap:12px;align-items:stretch;margin-top:8px}
.chartbox{border:1px solid #e5e7eb;border-radius:8px;padding:8px 12px}
.chartbox .t{font-size:11px;font-weight:600;color:#374151;margin-bottom:4px}
.gauge{margin:12px 0 2px}.gauge .lab{display:flex;justify-content:space-between;font-size:10px;color:#6b7280;margin-top:5px}
.gauge .track{position:relative;height:8px;border-radius:4px;background:linear-gradient(90deg,#fecaca,#fde68a 45%,#bbf7d0)}
.gauge .mk{position:absolute;top:-4px;width:16px;height:16px;border-radius:50%;background:#111827;border:3px solid #fff;margin-left:-8px;box-shadow:0 0 0 1px #9ca3af}
.gauge .cap{font-size:11px;margin-top:2px;color:#374151}
.n{list-style:none;margin:0;padding:0}.n li{padding:4px 0 4px 14px;border-bottom:1px solid #f1f5f9;position:relative}
.n li:before{content:"";position:absolute;left:0;top:10px;width:6px;height:6px;border-radius:50%;background:var(--c)}
.n b{color:#111827}
.offers{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.offer{background:#f8fafc;border-left:3px solid var(--c);border-radius:4px;padding:6px 9px;font-size:10.8px;line-height:1.38}.offer b{display:block;color:#111827;margin-bottom:2px;font-size:11.5px}
.cta{margin-top:12px;background:var(--c);color:#fff;border-radius:10px;padding:10px 14px;display:flex;justify-content:space-between;gap:16px;align-items:center}
.cta p{margin:0;font-size:13px;max-width:60%}.cta .who{text-align:right;font-size:12px;line-height:1.45}.cta .who b{font-size:13.5px}
.foot{margin-top:auto;padding-top:10px;font-size:8.6px;color:#6b7280;line-height:1.45}
.pts{margin:0;padding-left:18px}.pts li{margin:4px 0}
.facts{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
`;

// Shrinks any page whose content would run past one letter sheet (10in of content inside 0.5in margins).
const FIT = `(function(){var H=960;document.querySelectorAll(".page").forEach(function(p){p.style.minHeight="0";var k=p.children,h=k[k.length-1].getBoundingClientRect().bottom-k[0].getBoundingClientRect().top;p.style.minHeight="";if(h>H)p.style.zoom=Math.max(.75,H/h).toFixed(3);});})();`;

function shell(title, color, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{--c:${esc(color || "#1d4ed8")}}${REPORT_CSS}</style></head><body>${body}<script>${FIT}</script></body></html>`;
}

function header(profile, kind) {
  return `<div class="band"><div class="firm">${esc(profile.firm || profile.name || "Your firm name")}<small>${esc(profile.tagline || "")}</small></div><div class="kind">${esc(kind)}<br>${fmtDate(new Date().toISOString().slice(0, 10))}</div></div>`;
}

function ctaBox(profile) {
  const lines = [profile.title, profile.phone, profile.email, profile.website].filter(Boolean).map(esc).join("<br>");
  return `<div class="cta"><p>${esc(profile.cta || "")}</p><div class="who"><b>${esc(profile.name || "Your name")}</b><br>${lines}</div></div>`;
}

function gauge(pctile, { leftLabel, rightLabel, caption }) {
  if (pctile == null) return "";
  return `<div class="gauge"><div class="track"><div class="mk" style="left:${Math.max(2, Math.min(98, pctile))}%"></div></div><div class="lab"><span>${esc(leftLabel)}</span><span>${esc(rightLabel)}</span></div><div class="cap">${caption}</div></div>`;
}

/**
 * opts: {noticedIds:Set|null, offeringIds:Set|null, sections:{glance,charts,noticed,help}}
 */
export function leadReportSection(lead, det, profile, offerings, opts = {}) {
  const a = lead.a;
  const sec = { glance: true, charts: true, noticed: true, help: true, ...(opts.sections || {}) };
  const allNoticed = noticed(lead, det);
  const items = opts.noticedIds ? allNoticed.filter((n, i) => opts.noticedIds.has(i)) : allNoticed.slice(0, 4);
  const offers = opts.offeringIds ? offerings.filter((o) => opts.offeringIds.has(o.id)) : matchOfferings(lead, offerings, 3);
  const dm = lead.dm?.name;
  const primary = (det.plans || [])[0];
  const yrs = primary?.yrs || [];
  const lastY = yrs[yrs.length - 1] || {};
  const fy = lastY.lbl || a.retLbl || "";
  let body = header(profile, "Retirement plan snapshot");
  body += `<h1>${esc(lead.name)}</h1><div class="prep">Prepared for ${dm ? `<b>${esc(dm)}</b>${lead.dm?.title && lead.dm.src === "registry" ? ", " + esc(lead.dm.title) : ""} · ` : ""}${esc(lead.city || "")}${lead.state ? ", " + esc(lead.state) : ""}</div>`;
  body += `<p class="intro">${esc(profile.intro || "")}</p>`;
  if (sec.glance) {
    const plansLine = (det.plans || []).map((p) => typeLabel(p.type)).join(" + ");
    body += `<h2>Your plan at a glance${fy ? ` · plan year ${esc(fy)}` : ""}</h2><div class="kpis">
      <div class="kpi"><span>Plan assets</span><b>${money(a.assets)}</b><small>${esc(plansLine)}</small></div>
      <div class="kpi"><span>Participants</span><b>${int(a.partic)}</b><small>${int(a.active)} active</small></div>
      <div class="kpi"><span>Annual contributions</span><b>${money(a.contrib)}</b><small>Employer ${money(a.er)} · Employees ${money(a.ee)}</small></div>
      <div class="kpi"><span>Est. investment return</span><b>${a.ret != null ? pct(a.ret) : "n/a"}</b><small>${a.retPct != null ? `${ordinal(a.retPct)} percentile of ${esc(stateName(lead.state))} peers` : "peer comparison not available"}</small></div>
      <div class="kpi"><span>Expenses paid by plan</span><b>${a.feePct != null ? pct(a.feePct, 2) : "n/a"}</b><small>${money(a.fees)} in the latest year</small></div>
      <div class="kpi"><span>Plan since</span><b>${esc(a.since || "—")}</b><small>${int(a.n)} plan${a.n === 1 ? "" : "s"} on file</small></div></div>`;
  }
  if (sec.charts && (a.hist || []).length) {
    const feeRank = lastY.feeRank;
    body += `<div class="charts"><div class="chartbox"><div class="t">Plan net assets at year end</div>${bars(a.hist.map(([y, v]) => ({ label: String(y), v })), { color: profile.color || "#1d4ed8", w: 300, h: 122 })}</div><div class="chartbox"><div class="t">How the plan compares (${esc(stateName(lead.state))} peers)</div>
      ${gauge(a.retPct, { leftLabel: "Lower return", rightLabel: "Higher return", caption: `Estimated return ranks in the <b>${a.retPct != null ? ordinal(a.retPct) : ""} percentile</b> of comparable plans.` })}
      ${feeRank != null ? gauge(100 - feeRank, { leftLabel: "Higher cost", rightLabel: "Lower cost", caption: `Plan-paid expenses are higher than <b>${Math.round(feeRank)}%</b> of plans its size.` }) : ""}
      ${a.retPct == null && feeRank == null ? `<p style="color:#6b7280;font-size:11.5px">Peer rankings need a calendar plan year and enough comparable plans; the figures at left come straight from the plan's filings.</p>` : ""}
      </div></div>`;
  }
  if (sec.noticed && items.length) {
    body += `<h2>What we noticed in your public filing</h2><ul class="n">${items.map((n) => `<li><b>${esc(n.title)}.</b> ${esc(n.text)}</li>`).join("")}</ul>`;
  }
  if (sec.help && offers.length) {
    body += `<h2>How I can help</h2><div class="offers">${offers.map((o) => `<div class="offer"><b>${esc(o.title)}</b>${esc(o.text)}</div>`).join("")}</div>`;
  }
  body += ctaBox(profile);
  const years = [...new Set(yrs.map((y) => y.lbl))].join(", ");
  body += `<div class="foot">Sources: Form 5500 / 5500-SF filings${years ? ` (plan years ${esc(years)})` : ""} published by the U.S. Department of Labor; ${esc(det.ent?.src || "state business registry")}; U.S. Census Bureau. Estimated return = investment and other income ÷ (beginning assets + half of net contributions, distributions and expenses). Peer comparisons use ${esc(stateName(lead.state))} plans of the same type and size. ${esc(profile.disclosure || "")}${profile.address ? "<br>" + esc(profile.firm || profile.name) + " · " + esc(profile.address) : ""}</div>`;
  return `<section class="page">${body}</section>`;
}

export function noplanReportSection(row, profile) {
  const off = (row.off || [])[0];
  let body = header(profile, "Retirement plan opportunity");
  body += `<h1>${esc(row.name)}</h1><div class="prep">Prepared for ${off ? `<b>${esc(off.n)}</b>, ${esc(off.t)} · ` : ""}${esc(row.city || "")}, ${esc(row.state || "")}</div>`;
  body += `<p class="intro">${esc(profile.intro?.replace(/I reviewed your plan's public Form 5500 filing and a few things stood out that may be worth a conversation\.?/i, "Public records show your company has been operating for several years without a company retirement plan on file — here is why many owners at this stage add one.") || "")}</p>`;
  body += `<h2>About your business</h2><div class="facts">
    <div class="kpi"><span>In business since</span><b>${esc(row.filed?.slice(0, 4) || "—")}</b><small>${row.years != null ? int(row.years) + " years" : ""}</small></div>
    <div class="kpi"><span>Entity</span><b>${esc(row.type || "—")}</b><small>${esc(row.src || "State business registry")}</small></div>
    <div class="kpi"><span>Retirement plan on file</span><b>None found</b><small>No Form 5500 filing located</small></div></div>`;
  body += `<h2>${esc(START_PLAN_OFFERING.title)}</h2><ul class="pts">${START_PLAN_OFFERING.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>`;
  body += ctaBox(profile);
  body += `<div class="foot">Sources: ${esc(row.src || "State business registry")} public records; U.S. Department of Labor Form 5500 filings (no filing located for this employer — some small plans, such as SEP and SIMPLE IRAs, do not file). ${esc(profile.disclosure || "")}</div>`;
  return `<section class="page">${body}</section>`;
}

export const reportDoc = (title, profile, sections) => shell(title, profile.color, sections.join(""));

// ---------------------------------------------------------------------------
// Outreach copy
// ---------------------------------------------------------------------------
const first = (name) => (name || "").split(" ")[0] || "there";

export function outreach(lead, det, profile, offerings) {
  const items = noticed(lead, det).slice(0, 3);
  const offers = matchOfferings(lead, offerings, 2);
  const fn = first(lead.dm?.name);
  const year = (det.plans?.[0]?.yrs || []).slice(-1)[0]?.lbl || "";
  const subjBase = items[0] ? items[0].title.toLowerCase() : "your retirement plan";
  const subject = `${lead.name.replace(/,? (INC\.?|LLC|P\.A\.|PLLC|Inc\.?)$/i, "")} 401(k) — ${subjBase}`;
  const bullets = items.map((n) => `• ${n.title}: ${n.text}`).join("\n\n");
  const sig = [profile.name, profile.title, profile.firm, profile.phone, profile.email].filter(Boolean).join("\n");
  const email = `Hi ${fn},

${profile.intro}

A few things from the ${year ? year + " " : ""}filing:

${bullets}

${offers.length ? `This is the kind of work I do every day — ${offers.map((o) => o.title.toLowerCase()).join(" and ")}. ` : ""}${profile.cta}

I've attached a one-page summary of what the filing shows.

${sig || "[Your name]"}`;

  const top = items[0];
  const call = `OPENER
"Hi ${fn}, this is ${profile.name || "[your name]"}${profile.firm ? ` with ${profile.firm}` : ""}. I work with business owners in ${stateName(lead.state)} on their company retirement plans — do you have a minute?"

WHY I'M CALLING
"I was reviewing public Form 5500 filings for plans in ${lead.city || "your area"}, and ${lead.name}'s plan stood out${top ? ` — ${top.title.toLowerCase()}` : ""}."
${items.map((n) => `  – ${n.text}`).join("\n")}

QUESTIONS
  1. "When did you last benchmark the plan's fees and investments?"
  2. "Who helps you with the plan today — and how often do you hear from them?"
  3. "What would you change about the plan if you could?"

ASK
"I put together a one-page summary of what the filing shows. Could I send it over and set 20 minutes to walk through it?"`;
  return { subject, email, call };
}

export function noplanOutreach(row, profile) {
  const off = (row.off || [])[0];
  const fn = first(off?.n);
  const sig = [profile.name, profile.title, profile.firm, profile.phone, profile.email].filter(Boolean).join("\n");
  const subject = `Retirement plan for ${row.name.replace(/,? (INC\.?|LLC|P\.A\.|PLLC|Inc\.?)$/i, "")}`;
  const email = `Hi ${fn},

I work with ${stateName(row.state)} business owners on company retirement plans. ${row.name} has been operating since ${row.filed?.slice(0, 4) || "several years ago"}, and I didn't find a retirement plan filing on record.

Many owners at your stage add a plan to save on taxes and to compete for good employees — and small employers may qualify for SECURE 2.0 tax credits that offset start-up costs for the first years.

${profile.cta}

${sig || "[Your name]"}`;
  const call = `OPENER
"Hi ${fn}, this is ${profile.name || "[your name]"}${profile.firm ? ` with ${profile.firm}` : ""}. I help ${stateName(row.state)} business owners set up company retirement plans."

WHY I'M CALLING
"${row.name} has been in business since ${row.filed?.slice(0, 4) || "a while"} and I didn't see a retirement plan on file. Is that something you've looked at?"

QUESTIONS
  1. "How are you saving for your own retirement through the business today?"
  2. "How many employees do you have — is a benefit like this coming up when you hire?"
  3. "Has your CPA mentioned the SECURE 2.0 start-up credits?"

ASK
"Could I send a one-page overview of the options and set 15 minutes to talk through them?"`;
  return { subject, email, call };
}
