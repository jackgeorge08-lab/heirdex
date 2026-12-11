// Report builder, outreach drafts, group picker, pipeline snapshot helpers.
import { esc, money, slug, download } from "./fmt.js";
import { openLayer, closeLayer, layerOf, toast, copyText, $, $$, ICON } from "./ui.js";
import { full, DB, loadNoplan } from "./data.js";
import { S, createGroup, addToGroup, addToPipeline, leadKey, npKey } from "./store.js";
import { noticed, matchOfferings } from "./signals.js";
import { leadReportSection, noplanReportSection, reportDoc, outreach, noplanOutreach } from "./report.js";

const profileBanner = () => !S().profile.name
  ? `<div class="banner">Add your name, firm and contact details under <b>Data &amp; settings → Advisor profile</b> so they appear on reports.</div>` : "";

function printFrame(frame) {
  frame.contentWindow.focus();
  frame.contentWindow.print();
}

// ---------------------------------------------------------------------------
export async function openReport(id) {
  const { lead, det } = await full(id);
  const st = S();
  const items = noticed(lead, det);
  const selN = new Set(items.slice(0, 4).map((_, i) => i));
  const offerings = st.offerings.filter((o) => o.on);
  const selO = new Set(matchOfferings(lead, offerings, 4).map((o) => o.id));
  const sec = { glance: true, charts: true, noticed: true, help: true };
  const panel = openLayer("modal", `
    <div class="mhead"><h3>Prospect report · ${esc(lead.name)}</h3>
      <div class="acts">
        <button class="btn" data-a="email">${ICON.mail} Email draft</button>
        <button class="btn" data-a="html">${ICON.download} Download HTML</button>
        <button class="btn primary" data-a="print">Print / Save PDF</button>
        <button class="btn ghost" data-a="close">✕</button></div></div>
    <div class="mbody"><div class="rep-side">${profileBanner()}
      <h5>Sections</h5>
      ${Object.entries({ glance: "Plan at a glance", charts: "Charts & peer comparison", noticed: "What we noticed", help: "How I can help" })
        .map(([k, l]) => `<label class="opt"><input type="checkbox" data-sec="${k}" checked><span class="lbl">${l}</span></label>`).join("")}
      <h5>What we noticed <span class="muted">(${items.length})</span></h5>
      ${items.length ? items.map((n, i) => `<label class="opt"><input type="checkbox" data-n="${i}" ${selN.has(i) ? "checked" : ""}><span class="lbl"><b>${esc(n.title)}</b><br><span class="muted">${esc(n.text.slice(0, 110))}…</span></span></label>`).join("")
        : `<div class="muted">No client-facing findings for this plan — the report will lead with the plan snapshot.</div>`}
      <h5>How I can help</h5>
      ${offerings.map((o) => `<label class="opt"><input type="checkbox" data-o="${o.id}" ${selO.has(o.id) ? "checked" : ""}><span class="lbl">${esc(o.title)}</span></label>`).join("")}
      <p class="note">Wording comes from your profile and offerings in Data &amp; settings. Every figure is from public filings; the footer carries your disclosure.</p>
    </div><iframe class="rep-frame" title="Report preview"></iframe></div>`);
  const frame = $("iframe", panel);
  const html = () => reportDoc(`${lead.name} — retirement plan snapshot`, st.profile,
    [leadReportSection(lead, det, st.profile, st.offerings, { noticedIds: selN, offeringIds: selO, sections: sec })]);
  const render = () => { frame.srcdoc = html(); };
  render();
  panel.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.sec) sec[t.dataset.sec] = t.checked;
    if (t.dataset.n) t.checked ? selN.add(+t.dataset.n) : selN.delete(+t.dataset.n);
    if (t.dataset.o) t.checked ? selO.add(t.dataset.o) : selO.delete(t.dataset.o);
    render();
  });
  panel.addEventListener("click", (e) => {
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a === "close") closeLayer(layerOf(panel));
    if (a === "print") printFrame(frame);
    if (a === "html") download(`${slug(lead.name)}-plan-snapshot.html`, html(), "text/html");
    if (a === "email") openOutreach(id);
  });
}

export async function openBatchReport(ids, title = "Prospect reports") {
  ids = ids.slice(0, 150);
  if (ids.some((k) => k.startsWith("N:"))) await loadNoplan();
  const st = S();
  const sections = [];
  for (const k of ids) {
    if (k.startsWith("N:")) {
      const rows = DB.noplan || [];
      const r = rows.find((x) => x.doc === k.slice(2));
      if (r) sections.push(noplanReportSection(r, st.profile));
    } else {
      const f = await full(k.replace(/^L:/, ""));
      if (f) sections.push(leadReportSection(f.lead, f.det, st.profile, st.offerings));
    }
  }
  const doc = reportDoc(title, st.profile, sections);
  const panel = openLayer("modal", `
    <div class="mhead"><h3>${esc(title)} · ${sections.length} page${sections.length === 1 ? "" : "s"}</h3>
      <div class="acts"><button class="btn" data-a="html">${ICON.download} Download HTML</button>
      <button class="btn primary" data-a="print">Print / Save PDF</button><button class="btn ghost" data-a="close">✕</button></div></div>
    <div class="mbody">${S().profile.name ? "" : `<div class="rep-side" style="width:240px">${profileBanner()}</div>`}<iframe class="rep-frame" title="Reports"></iframe></div>`);
  const frame = $("iframe", panel);
  frame.srcdoc = doc;
  panel.addEventListener("click", (e) => {
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a === "close") closeLayer(layerOf(panel));
    if (a === "print") printFrame(frame);
    if (a === "html") download(`${slug(title)}.html`, doc, "text/html");
  });
}

export function openNoplanReport(row) {
  const st = S();
  const doc = reportDoc(`${row.name} — retirement plan opportunity`, st.profile, [noplanReportSection(row, st.profile)]);
  const panel = openLayer("modal", `
    <div class="mhead"><h3>Start-a-plan report · ${esc(row.name)}</h3>
      <div class="acts"><button class="btn" data-a="email">${ICON.mail} Email draft</button>
      <button class="btn" data-a="html">${ICON.download} Download HTML</button>
      <button class="btn primary" data-a="print">Print / Save PDF</button><button class="btn ghost" data-a="close">✕</button></div></div>
    <div class="mbody">${st.profile.name ? "" : `<div class="rep-side" style="width:240px">${profileBanner()}</div>`}<iframe class="rep-frame"></iframe></div>`);
  const frame = $("iframe", panel);
  frame.srcdoc = doc;
  panel.addEventListener("click", (e) => {
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a === "close") closeLayer(layerOf(panel));
    if (a === "print") printFrame(frame);
    if (a === "html") download(`${slug(row.name)}-start-a-plan.html`, doc, "text/html");
    if (a === "email") showOutreach(row.name, noplanOutreach(row, st.profile));
  });
}

// ---------------------------------------------------------------------------
export async function openOutreach(id) {
  const { lead, det } = await full(id);
  showOutreach(lead.name, outreach(lead, det, S().profile, S().offerings));
}

function showOutreach(name, o) {
  const panel = openLayer("modal small", `
    <div class="mhead"><h3>Outreach · ${esc(name)}</h3><div class="acts"><button class="btn ghost" data-a="close">✕</button></div></div>
    <div class="mbody pad">${profileBanner()}
      <div style="display:flex;gap:6px;margin-bottom:10px"><button class="btn sm primary" data-tab="email">Email</button><button class="btn sm" data-tab="call">Call script</button></div>
      <div data-pane="email"><label class="f">Subject</label><input class="inp" data-f="subject" value="${esc(o.subject)}">
        <label class="f" style="margin-top:8px">Body</label><textarea class="inp" data-f="email" rows="16">${esc(o.email)}</textarea>
        <div style="display:flex;gap:6px;margin-top:8px"><button class="btn sm" data-a="copy-email">Copy email</button><button class="btn sm" data-a="mailto">Open in email app</button></div></div>
      <div data-pane="call" class="hidden"><textarea class="inp" data-f="call" rows="20" style="font-size:12.5px">${esc(o.call)}</textarea>
        <div style="margin-top:8px"><button class="btn sm" data-a="copy-call">Copy script</button></div></div>
    </div>`);
  panel.addEventListener("click", (e) => {
    const tab = e.target.closest("[data-tab]")?.dataset.tab;
    if (tab) {
      $$("[data-tab]", panel).forEach((b) => b.classList.toggle("primary", b.dataset.tab === tab));
      $$("[data-pane]", panel).forEach((p) => p.classList.toggle("hidden", p.dataset.pane !== tab));
    }
    const a = e.target.closest("[data-a]")?.dataset.a;
    const v = (f) => $(`[data-f=${f}]`, panel).value;
    if (a === "close") closeLayer(layerOf(panel));
    if (a === "copy-email") copyText(`Subject: ${v("subject")}\n\n${v("email")}`);
    if (a === "copy-call") copyText(v("call"));
    if (a === "mailto") location.href = `mailto:?subject=${encodeURIComponent(v("subject"))}&body=${encodeURIComponent(v("email"))}`;
  });
}

// ---------------------------------------------------------------------------
export function pickGroup(keys, done) {
  const groups = S().groups;
  const panel = openLayer("modal small", `
    <div class="mhead"><h3>Add ${keys.length} to a campaign group</h3><div class="acts"><button class="btn ghost" data-a="close">✕</button></div></div>
    <div class="mbody pad">
      ${groups.length ? groups.map((g, i) => `<label class="opt"><input type="radio" name="g" value="${g.id}" ${i === 0 ? "checked" : ""}><span class="lbl">${esc(g.name)}</span><span class="ct">${g.members.length}</span></label>`).join("") : `<p class="muted">No groups yet.</p>`}
      <label class="opt" style="margin-top:6px"><input type="radio" name="g" value="__new" ${groups.length ? "" : "checked"}><span class="lbl">New group:</span></label>
      <input class="inp" data-f="name" placeholder="e.g. Tampa dental — Q1 mailer">
      <div style="margin-top:14px;display:flex;justify-content:flex-end;gap:8px"><button class="btn" data-a="close">Cancel</button><button class="btn primary" data-a="add">Add</button></div>
    </div>`);
  $("[data-f=name]", panel).addEventListener("focus", () => { $("input[value=__new]", panel).checked = true; });
  panel.addEventListener("click", (e) => {
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a === "close") closeLayer(layerOf(panel));
    if (a === "add") {
      let gid = $("input[name=g]:checked", panel)?.value;
      if (gid === "__new") {
        const name = $("[data-f=name]", panel).value.trim();
        if (!name) { toast("Name the new group"); return; }
        gid = createGroup(name).id;
      }
      const n = addToGroup(gid, keys);
      closeLayer(layerOf(panel));
      toast(`Added ${n} to “${S().groups.find((g) => g.id === gid).name}”`);
      done?.();
    }
  });
}

export function leadSnapshot(l) {
  return {
    key: leadKey(l.id), kind: "lead", id: l.id, name: l.name, sub: `${l.city || ""} · ${money(l.a.assets)} plan assets`,
    phone: l.phone, contact: l.dm ? `${l.dm.name}${l.dm.src === "registry" ? ", " + l.dm.title : ""}` : "", assets: l.a.assets, score: l.score,
  };
}
export function noplanSnapshot(r) {
  const o = (r.off || [])[0];
  return { key: npKey(r.doc), kind: "noplan", id: r.doc, name: r.name, sub: `${r.city || ""} · no plan on file`,
    phone: "", contact: o ? `${o.n}, ${o.t}` : "", assets: 0, score: null };
}
export function pipelineAdd(snap) { addToPipeline(snap); toast(`Saved “${snap.name}” to your pipeline`); }
