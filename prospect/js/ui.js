// Overlay layers (drawer, modals), toasts, small DOM helpers.
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Replace the main area with a new, listener-free view root. */
export function fresh() {
  const d = document.createElement("div");
  d.className = "vroot";
  document.getElementById("main").replaceChildren(d);
  return d;
}

const layers = [];

/** Open a layer. kind: 'drawer' | 'modal' | 'modal small'. Returns the panel element. */
export function openLayer(kind, html, { onClose } = {}) {
  const root = document.getElementById("overlay");
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="scrim" style="z-index:${40 + layers.length * 10}"></div><div class="${kind}" style="z-index:${41 + layers.length * 10}">${html}</div>`;
  root.appendChild(wrap);
  const panel = wrap.lastElementChild;
  const layer = { wrap, panel, onClose };
  layers.push(layer);
  wrap.firstElementChild.addEventListener("click", () => closeLayer(layer));
  return panel;
}
export function closeLayer(layer = layers[layers.length - 1]) {
  if (!layer) return;
  const i = layers.indexOf(layer);
  if (i < 0) return;
  layers.splice(i, 1);
  layer.wrap.remove();
  layer.onClose?.();
}
export const closeAll = () => { while (layers.length) closeLayer(); };
export const layerOf = (el) => layers.find((l) => l.wrap.contains(el));
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && layers.length) closeLayer(); });

let toastTimer;
export function toast(msg) {
  let t = document.querySelector(".toast");
  if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
  t.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 2400);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast("Copied to clipboard"); }
  catch {
    const ta = document.createElement("textarea");
    ta.value = text; document.body.appendChild(ta); ta.select();
    document.execCommand("copy"); ta.remove(); toast("Copied to clipboard");
  }
}

export const ICON = {
  download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v3h16v-3"/></svg>`,
  search: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#7c8596" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
  phone: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>`,
  report: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>`,
  mail: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>`,
  filter: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 5h18l-7 8v6l-4 2v-8z"/></svg>`,
  sort: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#7c8596" stroke-width="2"><path d="M7 4v16m0 0-3-3m3 3 3-3M17 20V4m0 0-3 3m3-3 3 3"/></svg>`,
};
