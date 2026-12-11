// "No plan yet", "My pipeline", "Campaign groups", "Data & settings" views.
import { esc, money, int, fmtDate, csvCell, download, telHref, stateName } from "./fmt.js";
import { $, $$, toast, ICON, fresh, openLayer, closeLayer, layerOf } from "./ui.js";
import { DB, loadNoplan, rescore } from "./data.js";
import { SIGNALS, DEFAULT_WEIGHTS, DEFAULT_OFFERINGS } from "./signals.js";
import { S, save, STAGES, npKey, leadKey, updatePipeline, removeFromPipeline, removeFromGroup, deleteGroup,
  createGroup, replaceAll, resetKey } from "./store.js";
import { openLead } from "./detail.js";
import { exportCSV } from "./leads.js";
import { openNoplanReport, openBatchReport, pickGroup, noplanSnapshot, pipelineAdd, leadSnapshot } from "./modals.js";

const nav = () => window.dispatchEvent(new Event("pf:nav"));

// ===========================================================================
// No plan yet
// ===========================================================================
const NP = { q: "", state: "", city: "", type: "", minYears: 3, page: 1, hidePipe: false };
let npSel = new Set();

export async function renderNoplan(el) {
  el = fresh();
  el.innerHTML = `<div class="view"><div class="page muted">Loading…</div></div>`;
  const rows = await loadNoplan();
  const states = [...new Set(rows.map((r) => r.state).filter(Boolean))].sort();
  const cities = [...new Set(rows.filter((r) => !NP.state || r.state === NP.state).map((r) => r.city).filter(Boolean))].sort();
  const types = [...new Set(rows.map((r) => r.type).filter(Boolean))].sort();
  el.innerHTML = `<div class="view"><div class="page">
    <div class="ptop"><div><h1>No plan yet</h1><div class="sub">Active registered companies${states.length ? " in " + states.map(stateName).join(" and ") : ""}${DB.meta.demo ? " (demo, fictional)" : ""} in business ${NP.minYears}+ years with an EIN on file and no retirement-plan filing — start-up plan prospects.</div></div>
      <div class="act"><label class="search">${ICON.search}<input id="npq" placeholder="Search company, officer, city, ZIP" value="${esc(NP.q)}"></label>
      <button class="btn" id="npexport">${ICON.download} Export</button></div></div>
    <div class="stats" style="border-radius:8px;margin-top:14px">
      ${states.length > 1 ? `<label>State <select id="npstate"><option value="">All states</option>${states.map((c) => `<option value="${c}" ${c === NP.state ? "selected" : ""}>${esc(stateName(c))}</option>`).join("")}</select></label>` : ""}
      <label>City <select id="npcity"><option value="">All cities</option>${cities.map((c) => `<option ${c === NP.city ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
      <label>Entity <select id="nptype"><option value="">All types</option>${types.map((c) => `<option ${c === NP.type ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
      <label>In business at least <select id="npyears">${[3, 5, 10, 20].map((y) => `<option value="${y}" ${y === NP.minYears ? "selected" : ""}>${y} years</option>`).join("")}</select></label>
      <label class="opt"><input type="checkbox" id="nphide" ${NP.hidePipe ? "checked" : ""}> Hide ones in my pipeline</label>
      <span class="sort" id="npcount"></span></div>
    <div id="npbulk" style="margin-top:8px"></div><div id="nptable" style="margin-top:8px"></div>
    <p class="note">Some small employers offer SEP or SIMPLE IRAs, which don't file a Form 5500 — confirm on the first call. ${rows.length ? "" : "Add a state business-registry file (Sunbiz for Florida, a registry CSV for Pennsylvania) to the data pipeline to fill this list."}</p></div></div>`;
  const filtered = () => {
    const terms = NP.q.toLowerCase().split(/\s+/).filter(Boolean);
    return rows.filter((r) => (!NP.state || r.state === NP.state) && (!NP.city || r.city === NP.city) && (!NP.type || r.type === NP.type) && (r.years ?? 99) >= NP.minYears
      && terms.every((t) => r._search.includes(t)) && !(NP.hidePipe && S().pipeline[npKey(r.doc)]))
      .sort((a, b) => (b.years || 0) - (a.years || 0));
  };
  const draw = () => {
    const list = filtered();
    $("#npcount", el).innerHTML = `<b>${int(list.length)}</b>&nbsp;companies`;
    const shown = list.slice(0, NP.page * 50);
    $("#npbulk", el).innerHTML = npSel.size ? `<div class="bulk" style="border:1px solid #cfe0ff;border-radius:8px"><b>${npSel.size} selected</b>
      <button class="btn sm" data-b="group">+ Campaign group</button><button class="btn sm" data-b="pipe">☆ Save to pipeline</button>
      <button class="btn sm" data-b="report">${ICON.report} Reports</button><button class="btn sm ghost" data-b="clear" style="margin-left:auto">Clear</button></div>` : "";
    $("#nptable", el).innerHTML = list.length ? `<table class="leads" style="border-top:1px solid var(--line);border-radius:8px"><thead><tr><th style="width:26px"></th><th>Company</th><th>Officer</th><th>Location</th><th>Entity</th><th>In business since</th><th></th></tr></thead><tbody>
      ${shown.map((r) => {
        const o = (r.off || [])[0], inP = !!S().pipeline[npKey(r.doc)];
        return `<tr class="row" data-doc="${esc(r.doc)}"><td><input type="checkbox" data-sel ${npSel.has(r.doc) ? "checked" : ""}></td>
          <td class="co"><b>${esc(r.name)}</b><div class="meta">${esc(r.state || "")} registry ID ${esc(r.doc)}</div></td>
          <td class="dm">${o ? `${esc(o.n)}<div class="meta">${esc(o.t)}${r.off.length > 1 ? ` · +${r.off.length - 1} officer${r.off.length > 2 ? "s" : ""}` : ""}</div>` : "—"}</td>
          <td>${esc(r.addr || "")}<div class="meta">${esc(r.city || "")}, ${esc(r.state || "")} ${esc(r.zip || "")}</div></td>
          <td>${esc(r.type)}</td><td>${esc(r.filed?.slice(0, 4) || "—")}<div class="meta">${r.years != null ? r.years + " years" : ""}</div></td>
          <td style="white-space:nowrap"><button class="btn sm" data-a="report">${ICON.report} Report</button> <button class="star ${inP ? "on" : ""}" data-a="star">${inP ? "★" : "☆"}</button></td></tr>`;
      }).join("")}</tbody></table>${list.length > shown.length ? `<div class="pager"><button class="btn sm" id="npmore">Show more</button></div>` : ""}`
      : `<div class="empty" style="border-top:1px solid var(--line)">No companies match.</div>`;
  };
  draw();
  let t;
  $("#npq", el).addEventListener("input", (e) => { clearTimeout(t); t = setTimeout(() => { NP.q = e.target.value; NP.page = 1; draw(); }, 150); });
  $("#npstate", el)?.addEventListener("change", (e) => { NP.state = e.target.value; NP.city = ""; renderNoplan(); });
  $("#npcity", el).addEventListener("change", (e) => { NP.city = e.target.value; NP.page = 1; draw(); });
  $("#nptype", el).addEventListener("change", (e) => { NP.type = e.target.value; NP.page = 1; draw(); });
  $("#npyears", el).addEventListener("change", (e) => { NP.minYears = +e.target.value; NP.page = 1; draw(); });
  $("#nphide", el).addEventListener("change", (e) => { NP.hidePipe = e.target.checked; draw(); });
  $("#npexport", el).addEventListener("click", () => {
    const list = npSel.size ? rows.filter((r) => npSel.has(r.doc)) : filtered();
    const lines = [["Company", "Registry ID", "Registry", "Entity", "Formed", "Years", "Officer", "Title", "Other officers", "Address", "City", "State", "ZIP"].join(",")];
    for (const r of list) { const o = (r.off || [])[0]; lines.push([r.name, r.doc, r.src, r.type, r.filed, r.years, o?.n, o?.t, (r.off || []).slice(1).map((x) => `${x.n} (${x.t})`).join("; "), r.addr, r.city, r.state, r.zip].map(csvCell).join(",")); }
    download(`no-plan-yet-${new Date().toISOString().slice(0, 10)}.csv`, lines.join("\n")); toast(`Exported ${list.length}`);
  });
  el.addEventListener("click", (e) => {
    if (e.target.id === "npmore") { NP.page++; draw(); return; }
    const b = e.target.closest("[data-b]")?.dataset.b;
    if (b) {
      const chosen = rows.filter((r) => npSel.has(r.doc));
      if (b === "clear") npSel.clear();
      if (b === "group") pickGroup(chosen.map((r) => npKey(r.doc)));
      if (b === "pipe") { chosen.forEach((r) => pipelineAdd(noplanSnapshot(r))); nav(); }
      if (b === "report") openBatchReport(chosen.map((r) => npKey(r.doc)), "Start-a-plan reports");
      draw(); return;
    }
    const tr = e.target.closest("tr.row");
    if (!tr) return;
    const r = rows.find((x) => x.doc === tr.dataset.doc);
    if (e.target.matches("[data-sel]")) { e.target.checked ? npSel.add(r.doc) : npSel.delete(r.doc); draw(); return; }
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a === "star") { const k = npKey(r.doc); if (S().pipeline[k]) removeFromPipeline(k); else pipelineAdd(noplanSnapshot(r)); nav(); draw(); return; }
    openNoplanReport(r);
  });
}

// ===========================================================================
// My pipeline (kanban)
// ===========================================================================
export function renderPipeline(el) {
  el = fresh();
  const items = Object.values(S().pipeline);
  const today = new Date().toISOString().slice(0, 10);
  const due = items.filter((i) => i.next && i.next <= today && !["Won", "Lost"].includes(i.stage)).sort((a, b) => a.next.localeCompare(b.next));
  el.innerHTML = `<div class="view"><div class="page">
    <div class="ptop"><div><h1>My pipeline</h1><div class="sub">${int(items.length)} prospects · drag cards between stages · click to open</div></div>
      <div class="act"><button class="btn" id="pexport">${ICON.download} Export</button><button class="btn" id="preport">${ICON.report} Reports for open stages</button></div></div>
    ${due.length ? `<div class="banner" style="margin-top:12px"><b>${due.length} follow-up${due.length > 1 ? "s" : ""} due:</b> ${due.slice(0, 8).map((i) => `<a href="#" data-open="${esc(i.key)}">${esc(i.name)}</a> (${fmtDate(i.next, { month: "short", day: "numeric" })})`).join(", ")}</div>` : ""}
    ${items.length ? `<div class="board">${STAGES.map((s) => {
      const col = items.filter((i) => i.stage === s).sort((a, b) => (a.next || "9").localeCompare(b.next || "9"));
      return `<div class="col" data-stage="${s}"><h6>${s}<span class="muted">${col.length}</span></h6>${col.map((i) => `<div class="pc" draggable="true" data-open="${esc(i.key)}">
        <b>${esc(i.name)}</b><div class="meta">${esc(i.sub || "")}</div>${i.contact ? `<div class="meta">${esc(i.contact)}</div>` : ""}
        ${i.phone ? `<div class="meta"><a href="${telHref(i.phone)}" data-stop>${esc(i.phone)}</a></div>` : ""}
        ${i.next ? `<div class="due ${i.next <= today && !["Won", "Lost"].includes(i.stage) ? "over" : ""}">Follow up ${fmtDate(i.next, { month: "short", day: "numeric" })}</div>` : ""}
        ${i.notes ? `<div class="meta" style="margin-top:3px">${esc(i.notes.slice(0, 80))}${i.notes.length > 80 ? "…" : ""}</div>` : ""}</div>`).join("")}</div>`;
    }).join("")}</div>` : `<div class="empty" style="border:1px solid var(--line);border-radius:8px;margin-top:14px">Your pipeline is empty. Star ☆ leads in <a href="#leads">Find leads</a> or <a href="#noplan">No plan yet</a> to track them here.</div>`}
  </div></div>`;
  let dragKey = null;
  el.addEventListener("dragstart", (e) => { dragKey = e.target.closest(".pc")?.dataset.open; });
  el.addEventListener("dragover", (e) => { const c = e.target.closest(".col"); if (c) { e.preventDefault(); $$(".col", el).forEach((x) => x.classList.toggle("drop", x === c)); } });
  el.addEventListener("drop", (e) => {
    const c = e.target.closest(".col");
    $$(".col", el).forEach((x) => x.classList.remove("drop"));
    if (c && dragKey) { updatePipeline(dragKey, { stage: c.dataset.stage }); renderPipeline(el); }
  });
  el.addEventListener("click", (e) => {
    if (e.target.closest("[data-stop]")) return;
    if (e.target.id === "pexport") {
      const lines = [["Name", "Type", "Stage", "Contact", "Phone", "Plan assets", "Score", "Next follow-up", "Notes", "Added"].join(",")];
      for (const i of items) lines.push([i.name, i.kind === "lead" ? "Plan sponsor" : "No plan yet", i.stage, i.contact, i.phone, i.assets, i.score, i.next, i.notes, i.added?.slice(0, 10)].map(csvCell).join(","));
      download(`pipeline-${new Date().toISOString().slice(0, 10)}.csv`, lines.join("\n")); return;
    }
    if (e.target.id === "preport") { loadNoplan().then(() => openBatchReport(items.filter((i) => !["Won", "Lost"].includes(i.stage)).map((i) => i.key), "Pipeline reports")); return; }
    const k = e.target.closest("[data-open]")?.dataset.open;
    if (!k) return;
    e.preventDefault();
    openPipelineItem(k, () => renderPipeline(el));
  });
}

async function openPipelineItem(key, refresh) {
  const it = S().pipeline[key];
  if (!it) return;
  if (it.kind === "lead" && DB.byId.has(it.id)) { openLead(it.id, { onChange: () => { refresh(); nav(); } }); return; }
  const rows = await loadNoplan();
  const r = rows.find((x) => x.doc === it.id);
  if (r) openNoplanPipe(r, it, refresh);
  else toast("This prospect is not in the current dataset");
}

function openNoplanPipe(r, it, refresh) {
  // Simple editor for no-plan prospects, then the start-a-plan report.
  {
    const p = openLayer("modal small", `<div class="mhead"><h3>${esc(r.name)}</h3><div class="acts"><button class="btn" data-a="report">${ICON.report} Start-a-plan report</button><button class="btn ghost" data-a="close">✕</button></div></div>
      <div class="mbody pad"><div class="muted">${esc(it.contact || "")} · ${esc(r.addr || "")}, ${esc(r.city || "")} · ${esc(r.type)} since ${esc(r.filed?.slice(0, 4) || "")}</div>
      <div class="pipebox" style="grid-template-columns:1fr 1fr;margin-top:12px"><div><label class="f">Stage</label><select class="inp" data-pf="stage">${STAGES.map((s) => `<option ${s === it.stage ? "selected" : ""}>${s}</option>`).join("")}</select></div>
      <div><label class="f">Next follow-up</label><input class="inp" type="date" data-pf="next" value="${esc(it.next || "")}"></div></div>
      <label class="f" style="margin-top:10px">Notes</label><textarea class="inp" data-pf="notes" rows="5">${esc(it.notes || "")}</textarea>
      <div style="margin-top:12px;display:flex;justify-content:space-between"><button class="btn danger sm" data-a="remove">Remove from pipeline</button><button class="btn primary" data-a="close">Done</button></div></div>`, { onClose: refresh });
    p.addEventListener("change", (e) => { const f = e.target.dataset.pf; if (f) updatePipeline(it.key, { [f]: e.target.value }); });
    p.addEventListener("click", (e) => {
      const a = e.target.closest("[data-a]")?.dataset.a;
      if (a === "close") closeLayer(layerOf(p));
      if (a === "report") openNoplanReport(r);
      if (a === "remove") { removeFromPipeline(it.key); closeLayer(layerOf(p)); nav(); }
    });
  }
}

// ===========================================================================
// Campaign groups
// ===========================================================================
export async function renderGroups(el, gid) {
  el = fresh();
  const groups = S().groups;
  if (gid) {
    const g = groups.find((x) => x.id === gid);
    if (!g) { location.hash = "#groups"; return; }
    if (g.members.some((k) => k.startsWith("N:"))) await loadNoplan();
    return renderGroup(el, g);
  }
  el.innerHTML = `<div class="view"><div class="page">
    <div class="ptop"><div><h1>Campaign groups</h1><div class="sub">Named lists for a mailer, call block or email sequence. Add leads from Find leads (select rows → + Campaign group).</div></div>
      <div class="act"><input class="inp" id="gname" placeholder="New group name" style="width:220px"><button class="btn primary" id="gnew">Create group</button></div></div>
    ${groups.length ? `<div class="glist">${groups.map((g) => {
      const leads = g.members.filter((k) => k.startsWith("L:")).map((k) => DB.byId.get(k.slice(2))).filter(Boolean);
      const assets = leads.reduce((t, l) => t + (l.a.assets || 0), 0);
      return `<div class="gcard" data-g="${g.id}"><b>${esc(g.name)}</b><div class="muted" style="margin-top:4px">${int(g.members.length)} prospects · ${money(assets)} plan assets</div><div class="muted" style="font-size:11px;margin-top:6px">Created ${fmtDate(g.created.slice(0, 10))}</div></div>`;
    }).join("")}</div>` : `<div class="empty" style="border:1px solid var(--line);border-radius:8px;margin-top:14px">No campaign groups yet.</div>`}
  </div></div>`;
  $("#gnew", el).addEventListener("click", () => {
    const n = $("#gname", el).value.trim();
    if (!n) { toast("Name the group"); return; }
    const g = createGroup(n); nav(); location.hash = "#groups/" + g.id;
  });
  el.addEventListener("click", (e) => { const g = e.target.closest("[data-g]")?.dataset.g; if (g) location.hash = "#groups/" + g; });
}

function renderGroup(el, g) {
  el = fresh();
  const npRows = DB.noplan || [];
  const members = g.members.map((k) => {
    if (k.startsWith("L:")) { const l = DB.byId.get(k.slice(2)); return l ? { k, kind: "lead", l, name: l.name, contact: l.dm?.name, phone: l.phone, city: l.city, assets: l.a.assets, score: l.score } : null; }
    const r = npRows.find((x) => x.doc === k.slice(2));
    return r ? { k, kind: "noplan", r, name: r.name, contact: r.off?.[0]?.n, phone: "", city: r.city, assets: 0, score: null } : null;
  }).filter(Boolean);
  el.innerHTML = `<div class="view"><div class="page">
    <div><a href="#groups">← Campaign groups</a></div>
    <div class="ptop" style="margin-top:6px"><div style="flex:1"><input class="inp" id="gtitle" value="${esc(g.name)}" style="font-size:18px;font-weight:650;border-color:transparent;padding-left:0;max-width:520px">
      <div class="sub">${int(members.length)} prospects</div></div>
      <div class="act"><button class="btn" data-a="export">${ICON.download} Export CSV</button><button class="btn" data-a="pipe">☆ Save all to pipeline</button>
      <button class="btn primary" data-a="reports">${ICON.report} Reports for all</button><button class="btn danger" data-a="delete">Delete group</button></div></div>
    <textarea class="inp" id="gnote" placeholder="Campaign notes — offer, script, mail date…" style="margin-top:10px;min-height:56px">${esc(g.note || "")}</textarea>
    ${members.length ? `<table class="leads" style="border-top:1px solid var(--line);border-radius:8px;margin-top:12px"><thead><tr><th>Company</th><th>Contact</th><th>Phone</th><th>City</th><th style="text-align:right">Plan assets</th><th>Score</th><th>Stage</th><th></th></tr></thead><tbody>
      ${members.map((m) => `<tr class="row" data-k="${esc(m.k)}"><td class="co"><b>${esc(m.name)}</b><div class="meta">${m.kind === "lead" ? "Plan sponsor" : "No plan yet"}</div></td><td>${esc(m.contact || "—")}</td>
        <td>${m.phone ? `<a class="ph" href="${telHref(m.phone)}" data-stop>${esc(m.phone)}</a>` : "—"}</td><td>${esc(m.city || "")}</td>
        <td class="assets">${m.assets ? money(m.assets) : "—"}</td><td>${m.score ?? "—"}</td><td>${esc(S().pipeline[m.k]?.stage || "—")}</td>
        <td><button class="btn sm ghost" data-rm>Remove</button></td></tr>`).join("")}</tbody></table>` : `<div class="empty" style="border:1px solid var(--line);border-radius:8px;margin-top:12px">No one in this group yet. Select leads in <a href="#leads">Find leads</a> and choose “+ Campaign group”.</div>`}
  </div></div>`;
  $("#gtitle", el).addEventListener("change", (e) => { g.name = e.target.value.trim() || g.name; save(); nav(); });
  $("#gnote", el).addEventListener("change", (e) => { g.note = e.target.value; save(); toast("Saved"); });
  el.addEventListener("click", (e) => {
    if (e.target.closest("[data-stop]")) return;
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a === "export") {
      const leads = members.filter((m) => m.kind === "lead").map((m) => m.l);
      if (leads.length) exportCSV(leads, `group-${g.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`);
      const np = members.filter((m) => m.kind === "noplan");
      if (np.length) {
        const lines = [["Company", "Officer", "City", "State", "Registry ID"].join(",")].concat(np.map((m) => [m.name, m.contact, m.city, m.r.state, m.r.doc].map(csvCell).join(",")));
        download(`group-${g.id}-no-plan.csv`, lines.join("\n"));
      }
      return;
    }
    if (a === "pipe") { members.forEach((m) => pipelineAdd(m.kind === "lead" ? leadSnapshot(m.l) : noplanSnapshot(m.r))); toast(`Saved ${members.length} to pipeline`); nav(); renderGroup(el, g); return; }
    if (a === "reports") { openBatchReport(g.members, `${g.name} — reports`); return; }
    if (a === "delete") { if (confirm(`Delete “${g.name}”? Leads stay in your data and pipeline.`)) { deleteGroup(g.id); nav(); location.hash = "#groups"; } return; }
    const tr = e.target.closest("tr.row");
    if (!tr) return;
    if (e.target.closest("[data-rm]")) { removeFromGroup(g.id, tr.dataset.k); nav(); renderGroup(el, g); return; }
    const m = members.find((x) => x.k === tr.dataset.k);
    if (m.kind === "lead") openLead(m.l.id, { onChange: () => renderGroup(el, g) }); else openNoplanReport(m.r);
  });
}

// ===========================================================================
// Data & settings
// ===========================================================================
export function renderSettings(el) {
  el = fresh();
  const st = S(), m = DB.meta, p = st.profile;
  const field = (k, label, type = "text", ph = "") => `<div><label class="f">${label}</label><input class="inp" data-p="${k}" type="${type}" value="${esc(p[k] || "")}" placeholder="${esc(ph)}"></div>`;
  const area = (k, label, rows = 3) => `<div style="grid-column:1/-1"><label class="f">${label}</label><textarea class="inp" data-p="${k}" rows="${rows}">${esc(p[k] || "")}</textarea></div>`;
  el.innerHTML = `<div class="view"><div class="page settings">
    <h1 style="font-size:19px;margin:0 0 12px">Data &amp; settings</h1>
    <div class="card"><h4>Dataset</h4>
      ${m.demo ? `<div class="banner"><b>You're looking at fictional demo data.</b> Every company, person and provider name is made up and phone numbers are in the reserved 555-01xx range. Build the real Florida dataset with the pipeline below.</div>` : ""}
      <dl class="kv" style="max-width:520px;margin:0"><dt>Plan sponsors</dt><dd>${int(m.leads)}</dd><dt>States</dt><dd>${esc((m.states || []).join(", "))}</dd>
      <dt>Form 5500 dataset years</dt><dd>${esc((m.years || []).join(", "))}</dd><dt>Filings received through</dt><dd>${fmtDate(m.filingsThrough)}</dd>
      <dt>Built</dt><dd>${fmtDate(m.generated)}</dd><dt>Officer / entity data</dt><dd>${Object.entries(m.sources?.registry || {}).map(([s, v]) => `${esc(s)}: ${esc(v)}`).join("<br>") || "None — contacts come from plan filings"}</dd>
      <dt>Census revenue estimates</dt><dd>${(m.sources?.susb || []).join(", ") || "No"}</dd>
      <dt>Loaded from</dt><dd><code>${esc(DB.base)}</code></dd></dl>
      <h4 style="margin-top:16px">Load the real data</h4>
      <pre class="code">cd prospect/pipeline
python3 fetch_dol.py                 # downloads Form 5500, 5500-SF and schedules for ${esc((m.years || []).join(", "))}
# FL officers: Sunbiz cordata*.txt -> raw/sunbiz/    PA officers: registry CSV -> raw/registry/PA/
# revenue: Census SUSB file -> raw/susb/              (see README)
python3 build.py --states PA FL                         # writes ../data/live/ — this app picks it up automatically
cd .. &amp;&amp; python3 -m http.server 8000   # then open http://localhost:8000</pre>
      ${(m.warnings || []).length && !m.demo ? `<details style="margin-top:8px"><summary>${m.warnings.length} column warning(s) from the last build</summary><ul>${m.warnings.map((w) => `<li class="mono" style="font-size:11px">${esc(w)}</li>`).join("")}</ul></details>` : ""}
    </div>

    <div class="card"><h4>Advisor profile — appears on prospect reports and email drafts</h4><div class="grid2">
      ${field("name", "Your name", "text", "Jane Advisor")}${field("title", "Title")}${field("firm", "Firm")}${field("phone", "Phone", "tel")}
      ${field("email", "Email", "email")}${field("website", "Website")}${field("address", "Office address")}
      <div><label class="f">Brand color</label><input class="inp" data-p="color" type="color" value="${esc(p.color || "#1d4ed8")}" style="height:32px;padding:2px"></div>
      ${area("tagline", "Tagline (report header)", 1)}${area("intro", "Opening paragraph (reports and emails)", 3)}${area("cta", "Call to action", 2)}${area("disclosure", "Disclosure (report footer) — have compliance review", 4)}
    </div></div>

    <div class="card"><h4>What I offer — matched to each lead's signals on reports</h4>
      ${st.offerings.map((o, i) => `<div class="offer"><label class="opt" style="font-weight:600"><input type="checkbox" data-of="${i}" data-k="on" ${o.on ? "checked" : ""}> <input class="inp" data-of="${i}" data-k="title" value="${esc(o.title)}" style="font-weight:600"></label>
        <textarea class="inp" data-of="${i}" data-k="text" rows="2" style="margin-top:6px">${esc(o.text)}</textarea>
        <div class="muted" style="font-size:11px;margin-top:4px">Shown when a lead has: ${o.sigs.map((s) => esc(SIGNALS.find((x) => x.id === s)?.label || s)).join(", ")}</div></div>`).join("")}
      <button class="btn sm" id="ofreset">Reset offerings to defaults</button></div>

    <div class="card"><h4>Priority score weights</h4>
      <p class="muted" style="margin-top:0">Score = plan size (up to 30) + the weights of a lead's signals (capped at 55) + 5 for a phone and 5 for a named contact.</p>
      <div class="wgrid">${SIGNALS.map((s) => `<label><span><span class="dot" style="background:${s.color}"></span> ${esc(s.label)}</span><input type="number" min="0" max="30" data-w="${s.id}" value="${st.weights[s.id] ?? s.w}"></label>`).join("")}</div>
      <div style="margin-top:10px"><button class="btn sm" id="wreset">Reset weights</button></div></div>

    <div class="card"><h4>Your saved work</h4>
      <p class="muted" style="margin-top:0">Pipeline, groups, notes and settings live in this browser only. Back them up or move them to another computer:</p>
      <button class="btn" id="backup">${ICON.download} Download backup</button>
      <label class="btn">Restore backup<input type="file" id="restore" accept=".json" class="hidden"></label>
      <button class="btn danger" id="unhide">Unhide all hidden leads (${Object.keys(st.hidden).length})</button></div>
  </div></div>`;
  el.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.p) { st.profile[t.dataset.p] = t.value; save(); toast("Profile saved"); }
    if (t.dataset.of !== undefined) { const o = st.offerings[+t.dataset.of]; o[t.dataset.k] = t.type === "checkbox" ? t.checked : t.value; save(); toast("Saved"); }
    if (t.dataset.w) { st.weights[t.dataset.w] = Math.max(0, +t.value || 0); save(); rescore(); toast("Scores updated"); }
    if (t.id === "restore" && t.files[0]) {
      t.files[0].text().then((txt) => { try { replaceAll(JSON.parse(txt)); rescore(); nav(); renderSettings(el); toast("Backup restored"); } catch { toast("That file isn't a Prospect Finder backup"); } });
    }
  });
  el.addEventListener("click", (e) => {
    if (e.target.id === "ofreset") { st.offerings = DEFAULT_OFFERINGS.map((o) => ({ ...o })); save(); renderSettings(el); }
    if (e.target.id === "wreset") { st.weights = { ...DEFAULT_WEIGHTS }; save(); rescore(); renderSettings(el); }
    if (e.target.id === "backup") download(`prospect-finder-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(S(), null, 1), "application/json");
    if (e.target.id === "unhide") { resetKey("hidden"); renderSettings(el); toast("All leads unhidden"); }
  });
}
