// Loads the lead list (data/live first, falling back to the demo set) and
// per-lead detail shards on demand.
import { score } from "./signals.js";
import { S } from "./store.js";

export const DB = { meta: null, leads: [], byId: new Map(), industries: {}, noplan: null, base: null };
const shardCache = new Map();

async function tryJSON(url) {
  try {
    const r = await fetch(url, { cache: "no-cache" });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

export async function loadLeads() {
  const want = new URLSearchParams(location.search).get("data");
  const bases = want ? [`data/${want}/`] : ["data/live/", "data/demo/"];
  for (const base of bases) {
    const d = await tryJSON(base + "leads.json");
    if (d) {
      DB.base = base;
      DB.meta = d.meta;
      DB.industries = d.industries || {};
      DB.leads = d.leads;
      for (const l of DB.leads) {
        l.a ||= {}; l.sig ||= []; l.prov ||= [];
        l.ind = DB.industries[l.naics] || "";
        l._search = [l.name, l.dba, l.dm?.name, l.city, l.zip, l.id, l.naics, l.ind, ...l.prov.map((p) => p.n)]
          .filter(Boolean).join(" ").toLowerCase();
        DB.byId.set(l.id, l);
      }
      rescore();
      return true;
    }
  }
  return false;
}

export function rescore() {
  const w = S().weights;
  for (const l of DB.leads) l.score = score(l, w);
}

export async function loadNoplan() {
  if (DB.noplan) return DB.noplan;
  const d = await tryJSON(DB.base + "noplan.json");
  DB.noplan = (d?.rows || []).map((r) => ({ ...r, _search: [r.name, r.city, r.zip, r.doc, ...(r.off || []).map((o) => o.n)].join(" ").toLowerCase() }));
  return DB.noplan;
}

export async function detail(id) {
  const n = String(parseInt(id.slice(-4), 10) % (DB.meta?.shards || 64)).padStart(2, "0");
  if (!shardCache.has(n)) shardCache.set(n, tryJSON(`${DB.base}detail/${n}.json`));
  const shard = await shardCache.get(n);
  return shard?.[id] || null;
}

/** Lead merged with its detail record. */
export async function full(id) {
  const l = DB.byId.get(id);
  if (!l) return null;
  const d = await detail(id);
  return { lead: l, det: d || { plans: [], sigd: {} } };
}
