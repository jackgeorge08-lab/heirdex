// Prospect Finder — entry point and hash router.
import { DB, loadLeads } from "./data.js";
import { S } from "./store.js";
import { $, $$, closeAll } from "./ui.js";
import { int, fmtDate, esc } from "./fmt.js";
import { renderLeads } from "./leads.js";
import { renderNoplan, renderPipeline, renderGroups, renderSettings } from "./views.js";

const main = document.getElementById("main");

function navCounts() {
  $("#nav-leads").textContent = int(DB.leads.length);
  $("#nav-noplan").textContent = DB.noplan ? int(DB.noplan.length) : "";
  const p = Object.keys(S().pipeline).length;
  $("#nav-pipeline").textContent = p ? int(p) : "";
  $("#nav-groups").textContent = S().groups.length ? int(S().groups.length) : "";
}

function route() {
  closeAll();
  const [view, arg] = (location.hash.slice(1) || "leads").split("/");
  $$(".navlink").forEach((n) => n.classList.toggle("on", n.dataset.view === view));
  if (view === "noplan") renderNoplan(main).then(navCounts);
  else if (view === "pipeline") renderPipeline(main);
  else if (view === "groups") renderGroups(main, arg);
  else if (view === "settings") renderSettings(main);
  else renderLeads(main);
  navCounts();
}

async function start() {
  const ok = await loadLeads();
  if (!ok) {
    main.innerHTML = `<div class="page"><h1 style="font-size:19px">No lead data found</h1>
      <p>Serve this folder over HTTP (browsers block <code>fetch</code> from <code>file://</code>):</p>
      <pre class="code">cd prospect && python3 -m http.server 8000</pre>
      <p>Then open <a href="http://localhost:8000">http://localhost:8000</a>. To build data, see <code>prospect/README.md</code>.</p></div>`;
    return;
  }
  const m = DB.meta;
  $("#brand-sub").textContent = `${(m.states || []).join(" + ")} · Form 5500${Object.keys(m.sources?.registry || {}).length ? " × registries" : ""}`;
  $("#side-foot").innerHTML = `<span class="dot ${m.demo ? "demo" : ""}"></span>${m.demo ? "<b>Demo data</b> — fictional companies<br>" : "Data current"} · filings to ${esc(fmtDate(m.filingsThrough))}`;
  $$(".navlink").forEach((n) => n.addEventListener("click", () => { location.hash = "#" + n.dataset.view; }));
  window.addEventListener("hashchange", route);
  window.addEventListener("pf:nav", navCounts);
  route();
}
start();
