// Formatting helpers and tiny SVG charts (no dependencies).

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function money(v, { dash = "—" } = {}) {
  if (v == null || Number.isNaN(v)) return dash;
  const a = Math.abs(v), s = v < 0 ? "-" : "";
  if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(a >= 1e10 ? 0 : 1)}B`;
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
  if (a >= 1e3) return `${s}$${Math.round(a / 1e3)}K`;
  return `${s}$${Math.round(a)}`;
}
export const moneyFull = (v) => v == null ? "—" : "$" + Math.round(v).toLocaleString("en-US");
export const pct = (v, d = 1) => v == null || Number.isNaN(v) ? "—" : `${(v * 100).toFixed(d)}%`;
export const int = (v) => v == null ? "—" : Math.round(v).toLocaleString("en-US");
export function ordinal(n) {
  n = Math.round(n);
  const t = n % 100;
  if (t >= 11 && t <= 13) return n + "th";
  return n + ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th");
}
export function plural(n, word, pl) { return `${int(n)} ${n === 1 ? word : (pl || word + "s")}`; }
export function fmtDate(iso, opts = { month: "short", day: "numeric", year: "numeric" }) {
  if (!iso) return "—";
  const d = new Date(iso + (iso.length === 10 ? "T12:00:00" : ""));
  return d.toLocaleDateString("en-US", opts);
}
export function yearsSince(iso, today = new Date()) {
  if (!iso) return null;
  const d = new Date(iso + "T12:00:00");
  return Math.floor((today - d) / (365.25 * 864e5));
}
export const median = (arr) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const telHref = (p) => "tel:" + String(p || "").replace(/\D/g, "");
export function csvCell(v) {
  if (v == null) return "";
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function download(name, text, type = "text/csv") {
  const blob = new Blob([text], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
export const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

// ---- charts ---------------------------------------------------------------
export function sparkline(values, { w = 56, h = 20, color = "#2563eb" } = {}) {
  const v = values.filter((x) => x != null);
  if (v.length < 2) return `<svg width="${w}" height="${h}"></svg>`;
  const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  const pts = v.map((x, i) => [2 + (i * (w - 4)) / (v.length - 1), h - 3 - ((x - lo) / span) * (h - 6)]);
  const d = pts.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ");
  const [ex, ey] = pts[pts.length - 1];
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline points="${d}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${ex}" cy="${ey}" r="2.4" fill="${color}"/></svg>`;
}

/** Vertical bars with value labels on top and category labels below. */
export function bars(items, { w = 330, h = 170, color = "#2b72d6", fmt = money, highlight = -1, hlColor = "#ea580c" } = {}) {
  if (!items.length) return "";
  const max = Math.max(...items.map((i) => i.v || 0)) || 1;
  const top = 22, bottom = 24, ih = h - top - bottom;
  const slot = w / items.length, bw = Math.min(26, slot * 0.4);
  let s = `<svg width="100%" viewBox="0 0 ${w} ${h}" style="max-width:${w}px;font-family:inherit">`;
  s += `<line x1="0" x2="${w}" y1="${top + ih}" y2="${top + ih}" stroke="#e5e7eb"/>`;
  items.forEach((it, i) => {
    const bh = Math.max(1, ((it.v || 0) / max) * ih), x = slot * i + slot / 2;
    const c = i === highlight ? hlColor : (it.color || color);
    s += `<rect x="${x - bw / 2}" y="${top + ih - bh}" width="${bw}" height="${bh}" rx="2" fill="${c}"/>`;
    s += `<text x="${x}" y="${top + ih - bh - 6}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#111827">${esc(fmt(it.v))}</text>`;
    s += `<text x="${x}" y="${h - 7}" text-anchor="middle" font-size="10" fill="#6b7280">${esc(it.label)}</text>`;
  });
  return s + "</svg>";
}

/** Horizontal comparison bars: [{label, v, color}] */
export function hbars(items, { w = 420, fmt = (v) => pct(v, 2), max } = {}) {
  const rowH = 30, h = items.length * rowH + 6, lw = 150;
  max = max || Math.max(...items.map((i) => i.v || 0)) * 1.15 || 1;
  let s = `<svg width="100%" viewBox="0 0 ${w} ${h}" style="max-width:${w}px;font-family:inherit">`;
  items.forEach((it, i) => {
    const y = i * rowH + 6, bw = Math.max(2, ((it.v || 0) / max) * (w - lw - 60));
    s += `<text x="0" y="${y + 13}" font-size="11" fill="#374151">${esc(it.label)}</text>`;
    s += `<rect x="${lw}" y="${y + 2}" width="${bw}" height="15" rx="3" fill="${it.color || "#94a3b8"}"/>`;
    s += `<text x="${lw + bw + 6}" y="${y + 14}" font-size="11" font-weight="600" fill="#111827">${esc(fmt(it.v))}</text>`;
  });
  return s + "</svg>";
}

export const STATE_NAMES = { AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado",
  CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho",
  IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska",
  NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina",
  ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island",
  SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia",
  WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming" };
export const stateName = (st) => STATE_NAMES[st] || st || "";
