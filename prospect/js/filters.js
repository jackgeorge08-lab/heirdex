// Filter groups, quick lists, exclusions and faceted counts.
import { SIGNALS, PLAN_TYPES } from "./signals.js";
import { S, leadKey } from "./store.js";
import { stateName } from "./fmt.js";

export const SECTORS = {
  "11": "Agriculture & forestry", "21": "Mining, oil & gas", "22": "Utilities", "23": "Construction",
  "31": "Manufacturing", "42": "Wholesale trade", "44": "Retail trade", "48": "Transportation & warehousing",
  "51": "Information", "52": "Finance & insurance", "53": "Real estate", "54": "Professional services",
  "55": "Management of companies", "56": "Admin & support services", "61": "Education", "62": "Health care",
  "71": "Arts & recreation", "72": "Hospitality & food", "81": "Other services", "92": "Public administration",
};
export const sectorOf = (naics) => {
  const s = (naics || "").slice(0, 2);
  return { "32": "31", "33": "31", "45": "44", "49": "48" }[s] || s;
};

const between = (v, lo, hi) => v != null && v >= lo && v <= hi;

export const GROUPS = [
  { id: "state", title: "State", dynamic: true,
    test: (l, o) => l.state === o },
  { id: "ptype", title: "Plan type", opts: PLAN_TYPES.map((p) => ({ id: p.id, label: p.label, color: p.color })),
    test: (l, o) => (l.a.kinds || []).includes(o) },
  { id: "sig", title: "Opportunity signals", showN: 10,
    info: "Signals computed from the Form 5500 filings. Hover a signal for its definition.",
    opts: SIGNALS.map((s) => ({ id: s.id, label: s.label, color: s.color, tip: s.tip })),
    test: (l, o) => l.sig.includes(o) },
  { id: "prov", title: "Current providers", collapsed: true, dynamic: true, searchable: true, showN: 12,
    info: "Recordkeepers, advisors and administrators named on Schedule C or as plan administrator. Small plans rarely list providers.",
    test: (l, o) => o === "__none" ? !l.prov.length : l.prov.some((p) => p.n === o) },
  { id: "size", title: "Plan size", assets: true, opts: [
      { id: "1-2", label: "1–2 active", lo: 1, hi: 2 }, { id: "3-9", label: "3–9 participants", lo: 3, hi: 9 },
      { id: "10-49", label: "10–49", lo: 10, hi: 49 }, { id: "50-99", label: "50–99", lo: 50, hi: 99 },
      { id: "100+", label: "100+", lo: 100, hi: 1e9 }, { id: "0", label: "No active (0 / unknown)", lo: -1, hi: 0 }],
    test(l, o) { const opt = this.opts.find((x) => x.id === o); const a = l.a.active || 0; return a >= opt.lo && a <= opt.hi; } },
  { id: "ind", title: "Industry", collapsed: true, dynamic: true, searchable: true, showN: 10,
    test: (l, o) => sectorOf(l.naics) === o },
  { id: "city", title: "City",  collapsed: true, dynamic: true, searchable: true, showN: 10,
    test: (l, o) => l.city === o },
  { id: "contact", title: "Contact", collapsed: true, opts: [
      { id: "phone", label: "Has phone number" }, { id: "dm", label: "Named decision-maker" },
      { id: "sunbiz", label: "Officer from state registry" }, { id: "signed", label: "Decision-maker signed filing" }],
    test: (l, o) => o === "phone" ? !!l.phone : o === "dm" ? !!l.dm : o === "sunbiz" ? l.dm?.src === "registry" : !!(l.dm && (l.dm.src === "filing" || l.dm.signedFiling)) },
  { id: "age", title: "Company age", collapsed: true, opts: [
      { id: "a0", label: "Under 3 years", lo: 0, hi: 2 }, { id: "a1", label: "3–9 years", lo: 3, hi: 9 },
      { id: "a2", label: "10–24 years", lo: 10, hi: 24 }, { id: "a3", label: "25+ years", lo: 25, hi: 999 },
      { id: "na", label: "Not found in registry" }],
    test(l, o) { if (o === "na") return !l.ent; const x = this.opts.find((q) => q.id === o); return between(l.ent?.years, x.lo, x.hi); } },
  { id: "rev", title: "Est. revenue", collapsed: true, opts: [
      { id: "r0", label: "Under $1M", lo: 0, hi: 1e6 }, { id: "r1", label: "$1M–$5M", lo: 1e6, hi: 5e6 },
      { id: "r2", label: "$5M–$25M", lo: 5e6, hi: 25e6 }, { id: "r3", label: "$25M–$100M", lo: 25e6, hi: 1e8 },
      { id: "r4", label: "$100M+", lo: 1e8, hi: 1e15 }],
    test(l, o) { if (!l.rev) return false; const x = this.opts.find((q) => q.id === o); const mid = (l.rev[0] + l.rev[1]) / 2; return mid >= x.lo && mid < x.hi; } },
  { id: "score", title: "Priority score", collapsed: true, opts: [
      { id: "s70", label: "70+", lo: 70, hi: 100 }, { id: "s50", label: "50–69", lo: 50, hi: 69 },
      { id: "s30", label: "30–49", lo: 30, hi: 49 }, { id: "s0", label: "Under 30", lo: 0, hi: 29 }],
    test(l, o) { const x = this.opts.find((q) => q.id === o); return between(l.score, x.lo, x.hi); } },
];
export const GROUP = Object.fromEntries(GROUPS.map((g) => [g.id, g]));

const MED = ["6211", "6212", "6213", "5411", "5412"];
export const QUICK = [
  { id: "solo", label: "Solo 401(k) owners", test: (l) => (l.a.kinds || []).includes("solo") },
  { id: "cb", label: "Cash balance candidates", test: (l) => l.sig.includes("cb_candidate") },
  { id: "roll", label: "Rollover opportunities", test: (l) => l.sig.includes("rollover") },
  { id: "lag", label: "Lagging returns", test: (l) => l.sig.includes("lagging") },
  { id: "fees", label: "High plan fees", test: (l) => l.sig.includes("fees") },
  { id: "comp", label: "Compliance issues", test: (l) => l.sig.includes("compliance") },
  { id: "nsh", label: "Not safe harbor", test: (l) => l.sig.includes("notsh") },
  { id: "med", label: "Medical, dental, law & CPA", test: (l) => MED.some((p) => (l.naics || "").startsWith(p)) },
  { id: "db", label: "Cash balance & DB sponsors", test: (l) => l.sig.includes("dbsponsor") },
  { id: "new", label: "New plans", test: (l) => l.sig.includes("newplan") },
  { id: "mature", label: "Mature plans", test: (l) => l.sig.includes("mature") },
  { id: "term", label: "Terminating plans", test: (l) => l.sig.includes("terminating") },
  { id: "short", label: "$1M+ verified shortlist", test: (l) => (l.a.assets || 0) >= 1e6 && !!l.phone && !!l.dm },
];

export function newFilterState() {
  return { sel: {}, assetsMin: null, assetsMax: null, q: "", quick: null, sort: "score", page: 1, show: {}, fsearch: {} };
}

export function exclusionTest() {
  const ex = S().exclude, st = S();
  const inGroups = ex.groups ? new Set(st.groups.flatMap((g) => g.members)) : null;
  const provs = ex.providers.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const names = ex.names.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return (l) => {
    if (ex.hidden && st.hidden[l.id]) return false;
    if (ex.pipeline && st.pipeline[leadKey(l.id)]) return false;
    if (inGroups && inGroups.has(leadKey(l.id))) return false;
    if (provs.length && l.prov.some((p) => provs.some((x) => p.n.toLowerCase().includes(x)))) return false;
    if (names.length && names.some((x) => l.name.toLowerCase().includes(x))) return false;
    return true;
  };
}

function searchTest(q) {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  return terms.length ? (l) => terms.every((t) => l._search.includes(t)) : null;
}

/** Returns {rows, counts:{group:{opt:n}}, base:n} */
export function applyFilters(leads, F) {
  const pre = [exclusionTest()];
  const sq = searchTest(F.q);
  if (sq) pre.push(sq);
  if (F.quick) pre.push(QUICK.find((q) => q.id === F.quick).test);
  const active = GROUPS.filter((g) => (F.sel[g.id]?.size) || (g.assets && (F.assetsMin != null || F.assetsMax != null)));
  const counts = Object.fromEntries(GROUPS.map((g) => [g.id, {}]));
  const rows = [];
  let base = 0;
  const groupPass = (g, l) => {
    const sel = F.sel[g.id];
    if (sel?.size && ![...sel].some((o) => g.test(l, o))) return false;
    if (g.assets) {
      const a = l.a.assets || 0;
      if (F.assetsMin != null && a < F.assetsMin) return false;
      if (F.assetsMax != null && a > F.assetsMax) return false;
    }
    return true;
  };
  for (const l of leads) {
    if (!pre.every((t) => t(l))) continue;
    base++;
    let failed = null, nfail = 0;
    for (const g of active) {
      if (!groupPass(g, l)) { failed = g; if (++nfail > 1) break; }
    }
    if (nfail > 1) continue;
    if (nfail === 0) rows.push(l);
    for (const g of GROUPS) {
      if (nfail === 1 && g !== failed) continue;
      countInto(g, l, counts[g.id]);
    }
  }
  sortRows(rows, F.sort);
  return { rows, counts, base };
}

function countInto(g, l, c) {
  if (g.id === "prov") {
    if (!l.prov.length) c.__none = (c.__none || 0) + 1;
    for (const p of l.prov) c[p.n] = (c[p.n] || 0) + 1;
  } else if (g.id === "ind") {
    const s = sectorOf(l.naics); if (s) c[s] = (c[s] || 0) + 1;
  } else if (g.id === "state") {
    if (l.state) c[l.state] = (c[l.state] || 0) + 1;
  } else if (g.id === "city") {
    if (l.city) c[l.city] = (c[l.city] || 0) + 1;
  } else {
    for (const o of g.opts) if (g.test(l, o.id)) c[o.id] = (c[o.id] || 0) + 1;
  }
}

/** Options for a group: static list, or dynamic list built from counts. */
export function groupOptions(g, counts, F) {
  if (!g.dynamic) return g.opts;
  const c = counts[g.id] || {};
  const sel = F.sel[g.id] || new Set();
  let opts;
  if (g.id === "ind") opts = Object.keys(SECTORS).map((k) => ({ id: k, label: SECTORS[k] }));
  else if (g.id === "state") opts = Object.keys(c).map((k) => ({ id: k, label: stateName(k) }));
  else opts = Object.keys(c).filter((k) => k !== "__none").map((k) => ({ id: k, label: k }));
  for (const s of sel) if (!opts.some((o) => o.id === s)) opts.push({ id: s, label: g.id === "ind" ? SECTORS[s] : s });
  opts.sort((a, b) => (sel.has(b.id) - sel.has(a.id)) || (c[b.id] || 0) - (c[a.id] || 0) || a.label.localeCompare(b.label));
  if (g.id === "prov") opts.push({ id: "__none", label: "None listed (self-administered / small plan)" });
  return opts;
}

export const SORTS = [
  { id: "score", label: "Priority score", f: (a, b) => b.score - a.score || (b.a.assets || 0) - (a.a.assets || 0) },
  { id: "assets", label: "Plan assets", f: (a, b) => (b.a.assets || 0) - (a.a.assets || 0) },
  { id: "partic", label: "Participants", f: (a, b) => (b.a.partic || 0) - (a.a.partic || 0) },
  { id: "fees", label: "Fee % (highest)", f: (a, b) => (b.a.feePct ?? -1) - (a.a.feePct ?? -1) },
  { id: "ret", label: "Est. return (lowest)", f: (a, b) => (a.a.ret ?? 9) - (b.a.ret ?? 9) },
  { id: "signals", label: "Most signals", f: (a, b) => b.sig.length - a.sig.length || b.score - a.score },
  { id: "recent", label: "Newest filing", f: (a, b) => (b.a.latest || "").localeCompare(a.a.latest || "") },
  { id: "name", label: "Company name", f: (a, b) => a.name.localeCompare(b.name) },
];
function sortRows(rows, id) { rows.sort((SORTS.find((s) => s.id === id) || SORTS[0]).f); }

export function quickCounts(leads) {
  const ex = exclusionTest();
  const c = Object.fromEntries(QUICK.map((q) => [q.id, 0]));
  for (const l of leads) {
    if (!ex(l)) continue;
    for (const q of QUICK) if (q.test(l)) c[q.id]++;
  }
  return c;
}
