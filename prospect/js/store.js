// Local persistence (this browser only): pipeline, groups, hidden leads, settings.
import { DEFAULT_WEIGHTS, DEFAULT_OFFERINGS } from "./signals.js";

const KEY = "prospectFinder.v1";
export const STAGES = ["New", "Contacted", "Meeting set", "Proposal", "Won", "Lost"];

const DEFAULTS = () => ({
  pipeline: {},   // key -> {key, kind:'lead'|'noplan', id, name, sub, phone, contact, assets, score, stage, notes, next, added, updated}
  groups: [],     // {id, name, note, members:[key], created}
  hidden: {},     // lead id -> true
  profile: {
    name: "", title: "Retirement Plan Advisor", firm: "", phone: "", email: "", website: "",
    address: "", color: "#1d4ed8", tagline: "Helping Florida businesses run better retirement plans.",
    intro: "I work with business owners in Florida on their company retirement plans. I reviewed your plan's public Form 5500 filing and a few things stood out that may be worth a conversation.",
    cta: "I'd welcome 20 minutes to walk through these findings — no cost and no obligation.",
    disclosure: "This report is based solely on information the plan sponsor filed publicly with the U.S. Department of Labor (Form 5500) and on public business records. Figures are estimates for discussion and have not been audited or verified; they are not investment, tax or legal advice. Please request plan statements and fee disclosures for a complete review.",
  },
  offerings: DEFAULT_OFFERINGS.map((o) => ({ ...o })),
  weights: { ...DEFAULT_WEIGHTS },
  exclude: { hidden: true, pipeline: false, groups: false, providers: "", names: "" },
});

let state = load();

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!s) return DEFAULTS();
    const d = DEFAULTS();
    // keep offerings list in sync with any new defaults
    const have = new Set((s.offerings || []).map((o) => o.id));
    const offerings = [...(s.offerings || []), ...d.offerings.filter((o) => !have.has(o.id))];
    return { ...d, ...s, profile: { ...d.profile, ...s.profile }, weights: { ...d.weights, ...s.weights },
      exclude: { ...d.exclude, ...s.exclude }, offerings };
  } catch { return DEFAULTS(); }
}
export function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
export const S = () => state;
export function replaceAll(obj) { state = { ...DEFAULTS(), ...obj }; save(); }
export function resetKey(k) { state[k] = DEFAULTS()[k]; save(); }

export const leadKey = (id) => "L:" + id;
export const npKey = (doc) => "N:" + doc;

export function inPipeline(key) { return !!state.pipeline[key]; }
export function addToPipeline(item) {
  const now = new Date().toISOString();
  const cur = state.pipeline[item.key];
  state.pipeline[item.key] = { stage: "New", notes: "", next: "", added: now, ...cur, ...item, updated: now };
  save();
}
export function updatePipeline(key, patch) {
  if (!state.pipeline[key]) return;
  Object.assign(state.pipeline[key], patch, { updated: new Date().toISOString() });
  save();
}
export function removeFromPipeline(key) { delete state.pipeline[key]; save(); }

export function createGroup(name) {
  const g = { id: "g" + Date.now().toString(36), name, note: "", members: [], created: new Date().toISOString() };
  state.groups.push(g); save(); return g;
}
export function addToGroup(gid, keys) {
  const g = state.groups.find((g) => g.id === gid);
  if (!g) return 0;
  const set = new Set(g.members); let n = 0;
  for (const k of keys) if (!set.has(k)) { set.add(k); n++; }
  g.members = [...set]; save(); return n;
}
export function removeFromGroup(gid, key) {
  const g = state.groups.find((g) => g.id === gid);
  if (g) { g.members = g.members.filter((k) => k !== key); save(); }
}
export function deleteGroup(gid) { state.groups = state.groups.filter((g) => g.id !== gid); save(); }
export function groupsOf(key) { return state.groups.filter((g) => g.members.includes(key)); }

export function toggleHidden(id, on) { if (on) state.hidden[id] = true; else delete state.hidden[id]; save(); }
