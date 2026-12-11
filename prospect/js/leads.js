// "Find leads" view: filter panel, quick lists, exclusions, stats, lead table.
import { esc, money, pct, int, ordinal, sparkline, telHref, median, csvCell, download } from "./fmt.js";
import { $, $$, toast, ICON, fresh } from "./ui.js";
import { DB } from "./data.js";
import { SIG, PT, typeLabel } from "./signals.js";
import { GROUPS, GROUP, QUICK, SORTS, SECTORS, applyFilters, groupOptions, quickCounts, newFilterState } from "./filters.js";
import { S, save, leadKey, toggleHidden, removeFromPipeline } from "./store.js";
import { openLead, tag } from "./detail.js";
import { pickGroup, openBatchReport, leadSnapshot, pipelineAdd } from "./modals.js";

const F = newFilterState();
const PAGE = 50;
let res = null;
let selected = new Set();
let root;

export function renderLeads(el, { preset } = {}) {
  root = el = fresh();
  if (preset) Object.assign(F, newFilterState(), preset);
  const m = DB.meta;
  el.innerHTML = `
    <aside class="filters" id="fpanel"></aside>
    <div class="view"><div class="page">
      <div class="ptop"><div><h1>Find leads</h1>
        <div class="sub">${int(DB.leads.length)} ${esc((m.states || []).join(", "))} retirement-plan sponsors · Form 5500 ${esc(String(m.years?.[0] || ""))}–${esc(String(m.years?.slice(-1)[0] || ""))} filings${Object.keys(m.sources?.registry || {}).length ? " joined to state business registries" : ""}${m.demo ? ` · <b style="color:#b45309">DEMO DATA (fictional)</b>` : ""}</div></div>
        <div class="act"><button class="btn" id="ftoggle" title="Show/hide filters">${ICON.filter} Filters</button>
          <label class="search">${ICON.search}<input id="q" placeholder="Search company, person, city, ZIP, EIN, provider" value="${esc(F.q)}"></label>
          <button class="btn" id="export">${ICON.download} Export <span id="export-n"></span></button></div></div>
      <div class="qtitle">Quick lists</div><div class="quick" id="quick"></div>
      <details class="excl" id="excl"><summary>Exclude from this list</summary><div class="eb">
        <label class="opt"><input type="checkbox" data-ex="hidden"> Leads I've hidden</label>
        <label class="opt"><input type="checkbox" data-ex="pipeline"> Already in my pipeline</label>
        <label class="opt"><input type="checkbox" data-ex="groups"> Already in a campaign group</label>
        <label>Providers containing <input type="text" data-ex="providers" placeholder="e.g. Atlas, Meridian"></label>
        <label>Company names containing <input type="text" data-ex="names" placeholder="comma-separated"></label>
      </div></details>
      <div class="stats" id="stats"></div><div id="bulk"></div>
      <div id="tablewrap"></div>
    </div></div>`;
  const ex = S().exclude;
  $$("[data-ex]", el).forEach((i) => { if (i.type === "checkbox") i.checked = !!ex[i.dataset.ex]; else i.value = ex[i.dataset.ex] || ""; });
  if (ex.pipeline || ex.groups || ex.providers || ex.names) $("#excl", el).open = true;
  bind(el);
  update();
}

function update({ keepPage = false } = {}) {
  if (!keepPage) F.page = 1;
  res = applyFilters(DB.leads, F);
  renderFilterPanel();
  renderQuick();
  renderStats();
  renderTable();
}

// ---------------------------------------------------------------------------
function renderFilterPanel() {
  const panel = $("#fpanel", root);
  const scrollTop = panel.scrollTop;
  let h = `<div class="fhead">Filters <button id="fclear">Clear all</button></div>
    <div class="fnote">Within a group, a lead can match <b>any</b> checked item. Across groups, it must match <b>all</b>. Counts update as you filter.</div>`;
  for (const g of GROUPS) {
    const sel = F.sel[g.id] || new Set();
    const collapsed = F.show[g.id + ":open"] === undefined ? g.collapsed : !F.show[g.id + ":open"];
    const nOn = sel.size + (g.assets && (F.assetsMin != null || F.assetsMax != null) ? 1 : 0);
    h += `<div class="fgroup ${collapsed ? "collapsed" : ""}" data-g="${g.id}"><div class="gt"><span class="car">▼</span>${esc(g.title)}${g.info ? ` <span class="muted" title="${esc(g.info)}">ⓘ</span>` : ""}${nOn ? `<span class="on-ct">${nOn}</span>` : ""}</div><div class="gb">`;
    if (g.searchable) h += `<input class="fsearch" data-fs="${g.id}" placeholder="Search ${esc(g.title.toLowerCase())}" value="${esc(F.fsearch[g.id] || "")}">`;
    let opts = groupOptions(g, res.counts, F);
    const fs = (F.fsearch[g.id] || "").toLowerCase();
    if (fs) opts = opts.filter((o) => o.label.toLowerCase().includes(fs));
    const showAll = F.show[g.id] || fs;
    const visible = g.showN && !showAll ? opts.slice(0, Math.max(g.showN, [...sel].length)) : opts;
    for (const o of visible) {
      const c = res.counts[g.id][o.id] || 0;
      h += `<label class="opt ${c ? "" : "zero"}" ${o.tip ? `title="${esc(o.tip)}"` : ""}><input type="checkbox" data-o="${esc(o.id)}" ${sel.has(o.id) ? "checked" : ""}>${o.color ? `<span class="dot" style="background:${o.color}"></span>` : ""}<span class="lbl">${esc(o.label)}</span><span class="ct">${int(c)}</span></label>`;
    }
    if (g.showN && opts.length > g.showN && !fs) h += `<button class="showall" data-showall="${g.id}">${showAll ? "Show fewer" : `Show all ${opts.length}`}</button>`;
    if (g.assets) {
      const chips = [1e5, 2.5e5, 5e5, 1e6, 5e6];
      h += `<div class="chips">${chips.map((v) => `<button class="chip ${F.assetsMin === v && F.assetsMax == null ? "on" : ""}" data-chip="${v}">${money(v)}+</button>`).join("")}</div>
        <div class="sublbl">Plan assets ($)</div><div class="range"><input type="number" data-amin placeholder="$ Min" value="${F.assetsMin ?? ""}"><input type="number" data-amax placeholder="$ Max" value="${F.assetsMax ?? ""}"></div>`;
    }
    h += `</div></div>`;
  }
  panel.innerHTML = h;
  panel.scrollTop = scrollTop;
}

function renderQuick() {
  const qc = quickCounts(DB.leads);
  $("#quick", root).innerHTML = QUICK.map((q) => `<button class="ql ${F.quick === q.id ? "on" : ""}" data-q="${q.id}"><b>${esc(q.label)}</b><span>${int(qc[q.id])} leads</span></button>`).join("");
}

function renderStats() {
  const rows = res.rows;
  const assets = rows.reduce((t, l) => t + (l.a.assets || 0), 0);
  const med = median(rows.map((l) => l.a.assets || 0));
  const phones = rows.filter((l) => l.phone).length, named = rows.filter((l) => l.dm).length;
  $("#stats", root).innerHTML = `<span><span class="big">${int(rows.length)}</span> leads</span>
    <span><b>${money(assets)}</b> plan assets</span><span>median <b>${money(med)}</b></span>
    <span><b>${int(phones)}</b> with phone</span><span><b>${int(named)}</b> with a named contact</span>
    <span class="sort">${ICON.sort}<select id="sort">${SORTS.map((s) => `<option value="${s.id}" ${F.sort === s.id ? "selected" : ""}>${s.label}</option>`).join("")}</select></span>`;
  $("#export-n", root).textContent = selected.size ? `${int(selected.size)} selected` : int(rows.length);
  renderBulk();
}

function renderBulk() {
  const b = $("#bulk", root);
  if (!selected.size) { b.innerHTML = ""; return; }
  b.innerHTML = `<div class="bulk"><b>${int(selected.size)} selected</b>
    ${selected.size < res.rows.length ? `<button class="btn sm ghost" data-bulk="all">Select all ${int(res.rows.length)}</button>` : ""}
    <button class="btn sm" data-bulk="group">+ Campaign group</button><button class="btn sm" data-bulk="pipe">☆ Save to pipeline</button>
    <button class="btn sm" data-bulk="report">${ICON.report} Reports${selected.size > 150 ? " (first 150)" : ""}</button>
    <button class="btn sm" data-bulk="export">${ICON.download} Export</button><button class="btn sm ghost" data-bulk="hide">Hide</button>
    <button class="btn sm ghost" data-bulk="clear" style="margin-left:auto">Clear selection</button></div>`;
}

function provLine(l) {
  const adv = l.prov.find((p) => p.r === "Advisor"), rk = l.prov.find((p) => p.r === "Recordkeeper"), ad = l.prov.find((p) => p.r === "Administrator");
  if (adv) return `Advisor: ${adv.n}`;
  if (rk) return `RK: ${rk.n}`;
  if (ad) return `TPA: ${ad.n}`;
  return "";
}

function peerColor(p) { return p <= 25 ? "#dc2626" : p <= 50 ? "#94a3b8" : p <= 75 ? "#64748b" : "#16a34a"; }

function row(l) {
  const a = l.a, pt = PT[a.type] || { label: a.type, color: "#64748b" };
  const pipe = !!S().pipeline[leadKey(l.id)];
  const sig = [...l.sig].sort((x, y) => (SIG[y]?.w || 0) - (SIG[x]?.w || 0));
  const pl = provLine(l);
  return `<tr class="row ${selected.has(l.id) ? "sel" : ""}" data-id="${l.id}">
    <td><input type="checkbox" data-sel ${selected.has(l.id) ? "checked" : ""}></td>
    <td class="co"><b>${esc(l.name)}</b><div class="meta">${esc(l.city || "")}${l.ent ? ` · ${esc(l.ent.type)}${l.ent.years != null ? ` · ${l.ent.years} yrs` : ""}` : ""}</div></td>
    <td class="dm">${l.dm ? `${esc(l.dm.name)}<div class="meta">${esc(l.dm.title)}</div>` : `<span class="muted">—</span>`}${l.phone ? `<div><a class="ph" href="${telHref(l.phone)}" data-stop>${ICON.phone} ${esc(l.phone)}</a></div>` : ""}</td>
    <td class="ind">${esc((l.ind || "").length > 38 ? l.ind.slice(0, 36) + "…" : l.ind || "—")}<div class="meta">NAICS ${esc(l.naics || "—")}</div>${l.rev ? `<div class="meta">Revenue ${money(l.rev[0])}–${money(l.rev[1])}</div>` : ""}</td>
    <td class="score">${l.score}<small>/100</small></td>
    <td class="plan"><span class="ptag" style="border-color:${pt.color}55;color:${pt.color};background:${pt.color}12"><span class="dot" style="background:${pt.color}"></span>${esc(pt.label)}</span>
      <div class="meta" style="margin-top:3px">${int(a.partic)} participant${a.partic === 1 ? "" : "s"}${a.n > 1 ? ` · ${a.n} plans` : ""}</div>${pl ? `<div class="meta" title="${esc(pl)}">${esc(pl.length > 34 ? pl.slice(0, 33) + "…" : pl)}</div>` : ""}</td>
    <td class="assets"><b>${money(a.assets)}</b><div>${sparkline((a.hist || []).map((h) => h[1]))}</div></td>
    <td class="ret">${a.ret != null ? `<b class="${a.retPct != null && a.retPct <= 25 ? "bad" : ""}">${pct(a.ret)}</b> <span class="muted" style="font-size:11px">${esc(a.retLbl || "")}</span>` : `<span class="muted">n/a</span>`}
      ${a.retPct != null ? `<div class="prank"><span class="bar"><i style="left:${a.retPct}%;background:${peerColor(a.retPct)}"></i></span>${ordinal(a.retPct)}</div>` : a.ret != null ? `<div class="prank">No peer rank</div>` : ""}</td>
    <td><div class="tags">${sig.slice(0, 3).map(tag).join("")}${sig.length > 3 ? `<span class="more">+${sig.length - 3}</span>` : ""}</div></td>
    <td><button class="star ${pipe ? "on" : ""}" data-star title="${pipe ? "In pipeline" : "Save to pipeline"}">${pipe ? "★" : "☆"}</button></td></tr>`;
}

function renderTable() {
  const rows = res.rows.slice(0, F.page * PAGE);
  const w = $("#tablewrap", root);
  if (!res.rows.length) {
    w.innerHTML = `<div class="empty">No leads match these filters.${res.base ? "" : " Check your exclusions."}</div>`;
    return;
  }
  const allSel = rows.length && rows.every((l) => selected.has(l.id));
  w.innerHTML = `<table class="leads"><thead><tr><th style="width:26px"><input type="checkbox" id="selpage" ${allSel ? "checked" : ""}></th><th>Company</th><th>Decision-maker</th><th>Industry · NAICS</th><th>Score</th><th>Plan</th><th style="text-align:right">Plan assets</th><th>Est. return</th><th>Why call</th><th></th></tr></thead>
    <tbody>${rows.map(row).join("")}</tbody></table>
    ${res.rows.length > rows.length ? `<div class="pager">Showing ${int(rows.length)} of ${int(res.rows.length)} <button class="btn sm" id="more">Show ${Math.min(PAGE, res.rows.length - rows.length)} more</button><button class="btn sm ghost" id="more-all">Show all</button></div>` : `<div class="pager">${int(rows.length)} leads</div>`}`;
}

// ---------------------------------------------------------------------------
function bind(el) {
  let qTimer;
  $("#q", el).addEventListener("input", (e) => { clearTimeout(qTimer); qTimer = setTimeout(() => { F.q = e.target.value; update(); }, 160); });
  $("#ftoggle", el).addEventListener("click", () => $("#fpanel", el).classList.toggle("closed"));
  $("#export", el).addEventListener("click", () => exportCSV(selected.size ? res.rows.filter((l) => selected.has(l.id)) : res.rows));

  const fp = $("#fpanel", el);
  fp.addEventListener("click", (e) => {
    const gt = e.target.closest(".gt");
    if (gt) { const g = gt.parentElement.dataset.g; const was = gt.parentElement.classList.contains("collapsed"); F.show[g + ":open"] = was; gt.parentElement.classList.toggle("collapsed"); return; }
    const sa = e.target.closest("[data-showall]");
    if (sa) { F.show[sa.dataset.showall] = !F.show[sa.dataset.showall]; renderFilterPanel(); return; }
    const chip = e.target.closest("[data-chip]");
    if (chip) { const v = +chip.dataset.chip; F.assetsMin = F.assetsMin === v && F.assetsMax == null ? null : v; F.assetsMax = null; update(); return; }
    if (e.target.id === "fclear") { Object.assign(F, { sel: {}, assetsMin: null, assetsMax: null, quick: null, fsearch: {} }); update(); }
  });
  fp.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.o !== undefined) {
      const g = t.closest("[data-g]").dataset.g;
      const s = F.sel[g] ||= new Set();
      t.checked ? s.add(t.dataset.o) : s.delete(t.dataset.o);
      update();
    } else if (t.hasAttribute("data-amin") || t.hasAttribute("data-amax")) {
      const v = t.value === "" ? null : +t.value;
      if (t.hasAttribute("data-amin")) F.assetsMin = v; else F.assetsMax = v;
      update();
    }
  });
  fp.addEventListener("input", (e) => {
    const g = e.target.dataset.fs;
    if (g) {
      F.fsearch[g] = e.target.value;
      renderFilterPanel();
      const inp = $(`[data-fs="${g}"]`, fp); inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  });

  $("#quick", el).addEventListener("click", (e) => {
    const q = e.target.closest("[data-q]");
    if (q) { F.quick = F.quick === q.dataset.q ? null : q.dataset.q; update(); }
  });
  $("#excl", el).addEventListener("change", (e) => {
    const k = e.target.dataset.ex;
    if (!k) return;
    S().exclude[k] = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    save(); update();
  });
  $("#stats", el).addEventListener("change", (e) => { if (e.target.id === "sort") { F.sort = e.target.value; update(); } });
  $("#bulk", el).addEventListener("click", (e) => {
    const a = e.target.closest("[data-bulk]")?.dataset.bulk;
    if (!a) return;
    const chosen = res.rows.filter((l) => selected.has(l.id));
    if (a === "all") { res.rows.forEach((l) => selected.add(l.id)); renderStats(); renderTable(); }
    if (a === "clear") { selected.clear(); renderStats(); renderTable(); }
    if (a === "group") pickGroup(chosen.map((l) => leadKey(l.id)), () => update({ keepPage: true }));
    if (a === "pipe") { chosen.forEach((l) => pipelineAdd(leadSnapshot(l))); toast(`Saved ${chosen.length} to your pipeline`); window.dispatchEvent(new Event("pf:nav")); renderTable(); }
    if (a === "report") openBatchReport(chosen.map((l) => leadKey(l.id)), `Prospect reports (${Math.min(150, chosen.length)})`);
    if (a === "export") exportCSV(chosen);
    if (a === "hide") { chosen.forEach((l) => toggleHidden(l.id, true)); selected.clear(); toast(`Hid ${chosen.length} leads`); update({ keepPage: true }); }
  });
  $("#tablewrap", el).addEventListener("click", (e) => {
    if (e.target.id === "more") { F.page++; renderTable(); return; }
    if (e.target.id === "more-all") { F.page = Math.ceil(res.rows.length / PAGE); renderTable(); return; }
    if (e.target.id === "selpage") {
      const rows = res.rows.slice(0, F.page * PAGE);
      rows.forEach((l) => e.target.checked ? selected.add(l.id) : selected.delete(l.id));
      renderStats(); renderTable(); return;
    }
    if (e.target.closest("[data-stop]")) return;
    const tr = e.target.closest("tr.row");
    if (!tr) return;
    const id = tr.dataset.id, l = DB.byId.get(id);
    if (e.target.matches("[data-sel]")) {
      e.target.checked ? selected.add(id) : selected.delete(id);
      tr.classList.toggle("sel", e.target.checked); renderStats(); return;
    }
    if (e.target.closest("[data-star]")) {
      const k = leadKey(id);
      if (S().pipeline[k]) { removeFromPipeline(k); toast("Removed from pipeline"); } else pipelineAdd(leadSnapshot(l));
      tr.outerHTML = row(l); window.dispatchEvent(new Event("pf:nav")); return;
    }
    openLead(id, { onChange: () => { window.dispatchEvent(new Event("pf:nav")); update({ keepPage: true }); } });
  });
}

export function exportCSV(rows, name = "leads") {
  const head = ["Company", "DBA", "EIN", "Decision-maker", "Title", "Contact source", "Phone", "City", "ZIP", "NAICS", "Industry",
    "Score", "Primary plan type", "Plan types", "Plans", "Participants", "Active", "Plan assets", "Contributions", "Plan fees", "Fee %",
    "Est. return", "Return year", "Peer percentile", "Signals", "Providers", "Est. revenue low", "Est. revenue high", "Entity type", "Years in business", "Latest filing received"];
  const lines = [head.join(",")];
  for (const l of rows) {
    const a = l.a;
    lines.push([l.name, l.dba, l.id, l.dm?.name, l.dm?.title, l.dm?.src, l.phone, l.city, l.zip, l.naics, l.ind, l.score,
      typeLabel(a.type), (a.kinds || []).map(typeLabel).join("; "), a.n, a.partic, a.active, a.assets, a.contrib, a.fees,
      a.feePct != null ? (a.feePct * 100).toFixed(2) + "%" : "", a.ret != null ? (a.ret * 100).toFixed(1) + "%" : "", a.retLbl, a.retPct,
      l.sig.map((s) => SIG[s]?.label || s).join("; "), l.prov.map((p) => `${p.n} (${p.r})`).join("; "),
      l.rev?.[0], l.rev?.[1], l.ent?.type, l.ent?.years, a.latest].map(csvCell).join(","));
  }
  download(`${name}-${new Date().toISOString().slice(0, 10)}.csv`, lines.join("\n"));
  toast(`Exported ${rows.length} leads`);
}
