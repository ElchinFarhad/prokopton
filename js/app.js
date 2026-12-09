import * as S from "./store.js";
import { QUOTES, VIRTUES, CHALLENGES, PROMPTS, EMOTIONS, RANKS } from "./wisdom.js";
import {
  t, tErr, setLang, lang, detectLang, num, pct, weekday, dShort, dWdShort, dTime, dDateTime, dNarrow,
  Q, authorName, virtue, principles, challenge, prompt, emotion, reframe, aboveSteps, rankSub, mementos, discName,
} from "./i18n.js";

/* ============================================================
   State
   ============================================================ */
let data = S.loadData();
let sync = S.loadSync();
const syncState = { status: "off", sha: null, msg: "", lastPull: 0, pending: false, publicRepo: false };
const ui = {
  filter: "all", q: "", quoteShift: 0, kind: "thought", quotesBy: "all",
  open: {}, pause: null, control: null, above: { i: -1, timer: null }, breathTimer: null,
  deferredRender: false, scroll: {},
};
const VKEYS = Object.keys(VIRTUES);
const TABS = ["today", "notes", "practice", "path"];

/* ============================================================
   Helpers
   ============================================================ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = (n) => String(n).padStart(2, "0");
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayKey = () => keyOf(new Date());
const fromKey = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const dayNum = (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
const hour = () => new Date().getHours();
const isEvening = () => hour() >= 18 || hour() < 3;
const isMorning = () => hour() >= 3 && hour() < 12;
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const EASE = "cubic-bezier(.2,.7,.2,1)";

function roman(n) {
  const m = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let s = "";
  for (const [v, r] of m) while (n >= v) { s += r; n -= v; }
  return s;
}
const romanDate = (d = new Date()) => `${roman(d.getDate())} · ${roman(d.getMonth() + 1)} · ${roman(d.getFullYear())}`;
function isoWeek(d = new Date()) {
  const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const wd = x.getUTCDay() || 7;
  x.setUTCDate(x.getUTCDate() + 4 - wd);
  const y0 = new Date(Date.UTC(x.getUTCFullYear(), 0, 1));
  return Math.ceil(((x - y0) / 864e5 + 1) / 7);
}
const weekStart = (d = new Date()) => addDays(d, -((d.getDay() + 6) % 7)); // Monday

function rel(ms) {
  const d = new Date(ms), now = new Date();
  const diff = dayNum(now) - dayNum(d);
  if (diff === 0) return t("Today, {time}", { time: dTime(d) });
  if (diff === 1) return t("Yesterday, {time}", { time: dTime(d) });
  if (diff < 7) return weekday(d);
  return dShort(d, d.getFullYear() !== now.getFullYear());
}

function toast(msg, ms = 2200) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), ms);
}
const buzz = (p = 8) => { try { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(p); } catch {} };
const isTyping = () => { const a = document.activeElement; return a && (a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && !["checkbox", "radio", "button", "file"].includes(a.type))); };

function download(name, text, type = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ---------- Motion helpers ---------- */
function anim(el, frames, opts) {
  if (!el || reduced() || !el.animate) return Promise.resolve();
  return el.animate(frames, { easing: EASE, ...opts }).finished.catch(() => {});
}
const fadeIn = (el, ms = 280, dy = 4) => anim(el, [{ opacity: 0, transform: `translateY(${dy}px)` }, { opacity: 1, transform: "none" }], { duration: ms });
function pop(el) {
  if (!el) return;
  el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
}
const toEl = (html) => { const tmp = document.createElement("div"); tmp.innerHTML = html.trim(); return tmp.firstElementChild; };
// Replace an element and animate the height change, so content never jumps.
function morph(old, html) {
  const h0 = old.offsetHeight;
  const n = toEl(html);
  old.replaceWith(n);
  autosizeAll(n);
  if (reduced()) return n;
  const h1 = n.offsetHeight;
  if (Math.abs(h1 - h0) < 2) return n;
  n.style.overflow = "hidden";
  anim(n, [{ height: h0 + "px" }, { height: h1 + "px" }], { duration: 340 }).then(() => { n.style.overflow = ""; });
  return n;
}
function segOn(el) { $$("button", el.parentElement).forEach((b) => b.classList.toggle("on", b === el)); }

/* ---------- Textareas grow with their content (iOS has no field-sizing) ---------- */
const FIELD_SIZING = !!(window.CSS && CSS.supports && CSS.supports("field-sizing", "content"));
function autosize(el) {
  if (FIELD_SIZING || !el || el.tagName !== "TEXTAREA" || !el.offsetParent) return;
  el.style.height = "auto";
  el.style.height = el.scrollHeight + (el.offsetHeight - el.clientHeight) + "px";
}
function autosizeAll(root = document) { if (!FIELD_SIZING) $$("textarea", root).forEach(autosize); }

/* ============================================================
   Icons
   ============================================================ */
const I = {
  heart: `<svg class="fillable" viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>`,
  share: `<svg viewBox="0 0 24 24"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 13v7h14v-7"/></svg>`,
  next: `<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4"/></svg>`,
  check: `<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>`,
  back: `<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>`,
  gear: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>`,
  search: `<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>`,
  send: `<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>`,
  mic: `<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>`,
  pin: `<svg class="fillable" viewBox="0 0 24 24"><path d="M9 3h6l-1 6 3 3v2H7v-2l3-3zM12 14v7"/></svg>`,
  trash: `<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>`,
  plus: `<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>`,
  // practice glyphs
  pause: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/></svg>`,
  scales: `<svg viewBox="0 0 24 24"><path d="M12 4v16M7 20h10M4 7h16M7 7l-3 7a3 3 0 0 0 6 0zM17 7l-3 7a3 3 0 0 0 6 0z"/></svg>`,
  globe: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5M12 3.5C9.5 6.1 8.5 8.9 8.5 12s1 5.9 3.5 8.5"/></svg>`,
  hourglass: `<svg viewBox="0 0 24 24"><path d="M6 3h12M6 21h12M7 3c0 5 10 6 10 9s-10 4-10 9M17 3c0 5-10 6-10 9s10 4 10 9"/></svg>`,
  flame: `<svg viewBox="0 0 24 24"><path d="M12 21c-4 0-6.5-2.7-6.5-6.2 0-4.3 4.2-6 4.2-10.3 3 1.6 4.2 4.3 4.2 6.4 1-1 1.6-2.2 1.8-3.3 1.6 1.7 2.8 4 2.8 6.6 0 4-2.7 6.8-6.5 6.8z"/></svg>`,
  column: `<svg viewBox="0 0 24 24"><path d="M5 5h14M7 5.5c-1.4 0-1.4 2 0 2M17 5.5c1.4 0 1.4 2 0 2M8.5 8v10M12 8v10M15.5 8v10M6.5 18.5h11M5 20.5h14"/></svg>`,
  scroll: `<svg viewBox="0 0 24 24"><path d="M7 4h11a2 2 0 0 1 0 4h-2v10a2 2 0 0 1-2 2H6a2 2 0 0 1 0-4h2V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v1h3M11 10h3M11 13h3"/></svg>`,
  bell: `<svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/></svg>`,
};

function laurel() {
  let s = "";
  for (let k = 0; k < 7; k++) {
    const ang = 112 + k * 21, rad = (ang * Math.PI) / 180;
    const x = 40 + 27 * Math.cos(rad), y = 42 + 27 * Math.sin(rad), rot = ang + 90 + 28;
    const e = (cx, r) => `<ellipse cx="${cx.toFixed(1)}" cy="${y.toFixed(1)}" rx="2.4" ry="6.2" transform="rotate(${r.toFixed(0)} ${cx.toFixed(1)} ${y.toFixed(1)})"/>`;
    s += e(x, rot) + e(80 - x, -rot);
  }
  return `<svg class="laurel" viewBox="0 0 80 80" stroke-width="1.1"><path d="M35.3 68.6A27 27 0 0 1 30.8 16.6M44.7 68.6A27 27 0 0 0 49.2 16.6"/>${s}</svg>`;
}

/* ============================================================
   Data mutations
   ============================================================ */
const day = (k = todayKey()) => data.days[k] || {};
function setDay(patch, k = todayKey()) {
  data.days[k] = { ...day(k), ...patch, _t: Date.now() };
  commit();
}
function commit() {
  data.updatedAt = Date.now();
  if (!S.saveLocal(data)) toast(t("Couldn't save on this device — storage is full"));
  scheduleSync();
}
const liveEntries = () => Object.values(data.entries).filter((e) => !e.del);
const liveLogs = (type) => Object.values(data.logs).filter((l) => !l.del && (!type || l.type === type)).sort((a, b) => b.c - a.c);
const tagsOf = (text) => [...new Set((String(text).match(/#[\p{L}\p{N}_-]+/gu) || []).map((x) => x.toLowerCase()))];

function dayActive(d) {
  if (!d) return false;
  return !!(d.intention || d.premed || d.reflect || d.calm || d.gratitude ||
    (d.review && (d.review.wrong || d.review.right || d.review.undone)) ||
    (d.disc && Object.values(d.disc).some(Boolean)) || (d.virtues && Object.values(d.virtues).some(Boolean)));
}
const morningDone = (d) => !!(d.intention && d.intention.trim());
const eveningDone = (d) => !!(d.review && (d.review.wrong || d.review.right || d.review.undone));
const dayActiveEvening = (d) => !!(eveningDone(d) || d.reflect || d.calm || (d.virtues && Object.values(d.virtues).some(Boolean)));

function streak(test) {
  let n = 0;
  let d = new Date();
  if (!test(day(keyOf(d)))) d = addDays(d, -1); // today not done yet doesn't break the streak
  while (test(day(keyOf(d)))) { n++; d = addDays(d, -1); }
  return n;
}
const activeDaysCount = () => Object.values(data.days).filter(dayActive).length;

/* ============================================================
   Quotes
   ============================================================ */
const quoteId = (q) => `${q.a}|${q.s}|${q.t.slice(0, 24)}`; // keyed on the original, so favourites survive a language change
function quoteOfDay() {
  const i = ((dayNum() * 37 + ui.quoteShift * 11) % QUOTES.length + QUOTES.length) % QUOTES.length;
  return QUOTES[i];
}
const isFav = (q) => data.favs.ids.includes(quoteId(q));
function toggleFav(q) {
  const id = quoteId(q);
  const ids = isFav(q) ? data.favs.ids.filter((x) => x !== id) : [...data.favs.ids, id];
  data.favs = { ids, _t: Date.now() };
  commit();
  buzz();
}

/* ============================================================
   Routing & rendering
   ============================================================ */
const route = () => (location.hash.slice(1) || "today");
let current = route();
function go(r) {
  if (route() === r) { window.scrollTo({ top: 0, behavior: reduced() ? "auto" : "smooth" }); return; }
  location.hash = r;
}
window.addEventListener("hashchange", () => {
  ui.scroll[current] = window.scrollY;
  current = route();
  stopTimers();
  closeSheet(true);
  render(true);
  window.scrollTo(0, TABS.includes(current) ? ui.scroll[current] || 0 : 0);
});

function render(enter = false) {
  const r = route();
  const [base, sub] = r.split("/");
  let html;
  if (base === "notes") html = viewNotes();
  else if (base === "practice") html = viewPractice();
  else if (base === "path") html = viewPath();
  else if (base === "settings") html = viewSettings();
  else if (base === "tool") html = viewTool(sub);
  else html = viewToday(enter);
  const app = $("#app");
  app.innerHTML = `<div class="view${enter && !reduced() ? " enter" : ""}">${html}</div>`;
  const tabBase = base === "tool" ? "practice" : base === "settings" ? "path" : base;
  $$(".tab").forEach((x) => x.classList.toggle("on", x.dataset.go === tabBase));
  autosizeAll(app);
  afterRender(base, sub, enter);
}
function rerender() {
  if (isTyping()) { ui.deferredRender = true; return; }
  const y = window.scrollY;
  render();
  window.scrollTo(0, y);
}
document.addEventListener("focusout", () => setTimeout(() => {
  if (ui.deferredRender && !isTyping()) { ui.deferredRender = false; rerender(); }
}, 250));

function labelTabs() {
  const L = { today: "Today", notes: "Notebook", practice: "Practice", path: "Path" };
  $$(".tab").forEach((b) => { const l = t(L[b.dataset.go]); b.querySelector("span").textContent = l; b.setAttribute("aria-label", l); });
  $(".fab")?.setAttribute("aria-label", t("Capture a thought"));
  $(".tabbar")?.setAttribute("aria-label", t("Sections"));
}

function syncDot() {
  if (!S.syncReady(sync)) return "";
  const cls = { ok: "ok", busy: "busy", err: "err" }[syncState.status] || "";
  const label = { ok: t("Saved"), busy: t("Saving…"), err: t("Offline") }[syncState.status] || t("Cloud");
  return `<span class="sync ${cls}" title="${esc(syncState.msg)}"><i></i>${label}</span>`;
}
function header(eyebrow, title, right = "") {
  return `<header class="ph"><div><div class="eyebrow">${eyebrow}</div><h1 class="display">${title}</h1></div><div>${right}</div></header>`;
}

/* ============================================================
   TODAY
   ============================================================ */
function greeting() {
  const h = hour();
  const name = data.profile.name ? `, ${esc(data.profile.name)}` : "";
  if (h >= 3 && h < 12) return { hi: t("Good morning{name}.", { name }), line: t("Rise to the work of a <em>human being</em>.") };
  if (h < 18 && h >= 3) return { hi: t("Good afternoon{name}.", { name }), line: t("Confine yourself to the <em>present</em>.") };
  if (h >= 18 && h < 22) return { hi: t("Good evening{name}.", { name }), line: t("Balance the <em>books</em> of the day.") };
  return { hi: t("Late hour{name}.", { name }), line: t("Rest now. Tomorrow, <em>begin again</em>.") };
}

function quoteCard(q, actions = true) {
  const L = Q(q);
  return `<section class="card quote">
    <blockquote class="${L.t.length > 150 ? "long" : ""}">${esc(L.t)}</blockquote>
    <div class="by"><div><b>${esc(L.a)}</b><span>${esc(L.s)}</span></div>
      ${actions ? `<div class="icons">
        <button class="ibtn ${isFav(q) ? "on" : ""}" data-act="fav-today" aria-label="${t("Keep this quote")}">${I.heart}</button>
        <button class="ibtn" data-act="share-quote" aria-label="${t("Share as image")}">${I.share}</button>
        <button class="ibtn" data-act="next-quote" aria-label="${t("Another quote")}">${I.next}</button>
      </div>` : ""}
    </div></section>`;
}

function moriStrip() {
  const p = data.profile;
  if (!p.birth) return `<a class="mori-line" href="#tool/mori">${t("<b>Memento mori.</b> Add your birth date to see your life in weeks →")}</a>`;
  const lived = weeksLived(), total = Math.round(p.lifespan * 52.1775);
  const left = Math.max(0, total - lived);
  const w = Math.min(100, (lived / total) * 100);
  return `<a class="mori-line" href="#tool/mori">${t("<b>{n}</b> Sundays left. Spend this week well.", { n: num(left) })}<span class="bar"><i style="width:${w.toFixed(1)}%"></i></span></a>`;
}

const chev = `<svg class="chev" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>`;
function folded(id, def) { return ui.open[id] === undefined ? def : !ui.open[id]; }
function cardHead(id, eyebrow, title, badge) {
  return `<div class="card-h fold-h" data-act="fold" data-id="${id}"><div><div class="eyebrow">${eyebrow}</div><h2 class="h3">${title}</h2></div>
    <span class="row" style="flex:0 0 auto;gap:6px">${badge}${chev}</span></div>`;
}

const RING = 2 * Math.PI * 17;
function glanceParts(d) {
  const items = data.disciplines.items, done = items.filter((x) => d.disc?.[x.id]).length;
  return [
    { id: "morning", l: t("Morning"), v: morningDone(d) ? 1 : d.virtue || d.premed ? 0.4 : 0, sym: "☀" },
    { id: "disc", l: t("Disciplines"), v: items.length ? done / items.length : 0, sym: `${done}/${items.length}` },
    { id: "evening", l: t("Evening"), v: eveningDone(d) ? (d.calm ? 1 : 0.7) : 0, sym: "☾" },
  ];
}
const dash = (v) => `${(RING * v).toFixed(1)} ${RING.toFixed(1)}`;
function glance(d, fromZero = false) {
  return `<nav class="glance" aria-label="${t("Today at a glance")}">${glanceParts(d).map((x) => `
    <button class="gl ${x.v >= 1 ? "full" : ""}" data-act="jump" data-id="${x.id}">
      <svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="trk"/><circle cx="20" cy="20" r="17" class="val" style="stroke-dasharray:${dash(fromZero ? 0 : x.v)}"/></svg>
      <span class="sym">${x.v >= 1 ? "✓" : x.sym}</span><span class="l">${x.l}</span></button>`).join("")}</nav>`;
}
// Update the rings in place so they animate instead of jumping.
function refreshGlance() {
  const g = $(".glance");
  if (!g) return;
  for (const x of glanceParts(day())) {
    const b = $(`[data-id="${x.id}"]`, g);
    if (!b) continue;
    b.classList.toggle("full", x.v >= 1);
    $(".val", b).style.strokeDasharray = dash(x.v);
    const sym = x.v >= 1 ? "✓" : x.sym, s = $(".sym", b);
    if (s.textContent !== sym) { s.textContent = sym; fadeIn(s, 220, 0); }
  }
}

function morningBadge(d) {
  const done = morningDone(d);
  return `<span class="badge ${done ? "done" : isMorning() ? "now" : ""}" data-badge="morning">${done ? t("Done") : isMorning() ? t("Now") : t("Open")}</span>`;
}
function eveningBadge(d) {
  const done = eveningDone(d);
  return `<span class="badge ${done ? "done" : isEvening() ? "now" : ""}" data-badge="evening">${done ? t("Done") : isEvening() ? t("Now") : t("Tonight")}</span>`;
}

function morningCard(d) {
  const v = d.virtue;
  if (folded("morning", isEvening())) {
    return `<section class="card fold" id="morning">${cardHead("morning", "Mane", t("Morning ritual"), morningBadge(d))}
      <p class="fold-sum">${v ? `<b>${VIRTUES[v].sym} ${esc(virtue(v).name)}</b> · ` : ""}${d.intention ? esc(d.intention) : `<i>${t("No intention written today.")}</i>`}</p></section>`;
  }
  return `<section class="card" id="morning">
    ${cardHead("morning", "Mane", t("Morning ritual"), morningBadge(d))}
    <div class="field"><span>${t("Today's virtue")}</span>
      <div class="virtues">${VKEYS.map((k) => { const x = virtue(k); return `
        <button class="virtue ${v === k ? "on" : ""}" data-act="virtue" data-v="${k}"><i>${x.sym}</i><b>${esc(x.name)}</b><small>${x.gr}</small></button>`; }).join("")}
      </div>
      <p class="v-ask" id="virtue-ask">${v ? esc(virtue(v).ask) : ""}</p>
    </div>
    <label class="field"><span>${t("Today I will…")}</span>
      <textarea class="write" rows="1" data-day="intention" placeholder="${t("…and add: if nothing prevents me.")}">${esc(d.intention)}</textarea></label>
    <label class="field"><span>${t("What may go wrong — and how will I meet it?")}</span>
      <textarea class="write" rows="1" data-day="premed" placeholder="Premeditatio malorum">${esc(d.premed)}</textarea></label>
  </section>`;
}

const discStreak = (id) => { const s = streak((dd) => dd.disc?.[id]); return s > 1 ? t("<b>{n}</b> days", { n: s }) : ""; };
function disciplinesCard(d) {
  const items = data.disciplines.items;
  const disc = d.disc || {};
  const done = items.filter((x) => disc[x.id]).length;
  return `<section class="card" id="disc">
    <div class="card-h"><div><div class="eyebrow">Askesis</div><h2 class="h3">${t("Daily disciplines")}</h2></div>
      <span class="badge ${done === items.length && items.length ? "done" : ""}" data-badge="disc">${done}/${items.length}</span></div>
    <div class="checks">${items.map((x) => `<button class="check ${disc[x.id] ? "on" : ""}" data-act="disc" data-id="${x.id}">
        <span class="box">${I.check}</span><span class="lbl">${esc(discName(x.name))}</span>
        <span class="streak">${discStreak(x.id)}</span></button>`).join("") || `<p class="muted small">${t("No disciplines yet. Add some in Path → Settings.")}</p>`}</div>
  </section>`;
}

function eveningCard(d) {
  const r = d.review || {};
  const vs = d.virtues || {};
  if (folded("evening", !isEvening() && !dayActiveEvening(d))) {
    return `<section class="card fold" id="evening">${cardHead("evening", "Vespera", t("Evening review"), eveningBadge(d))}
      <p class="fold-sum"><i>${t("Tonight: three questions, and how calm your mind was.")}</i></p></section>`;
  }
  return `<section class="card" id="evening">
    ${cardHead("evening", "Vespera", t("Evening review"), eveningBadge(d))}
    <p class="small muted" style="margin:0">${t("Examine the day. Hide nothing from yourself.")}</p>
    <label class="field"><span>${t("What did I do well?")}</span><textarea class="write" rows="1" data-review="right" placeholder="…">${esc(r.right)}</textarea></label>
    <label class="field"><span>${t("Where did I go wrong?")}</span><textarea class="write" rows="1" data-review="wrong" placeholder="…">${esc(r.wrong)}</textarea></label>
    <label class="field"><span>${t("What duty did I leave undone?")}</span><textarea class="write" rows="1" data-review="undone" placeholder="…">${esc(r.undone)}</textarea></label>
    <label class="field"><span>${t("Question for today")}</span><p class="serif" style="font-size:18px;line-height:1.3;margin:0 0 2px;font-style:italic;color:var(--ink2)">${esc(prompt(dayNum() % PROMPTS.length))}</p><textarea class="write" rows="1" data-day="reflect" placeholder="${t("Optional…")}">${esc(d.reflect)}</textarea></label>
    <div class="field"><span>${t("Virtues I practised")}</span>
      <div class="virtues compact">${VKEYS.map((k) => { const x = virtue(k); return `<button class="virtue ${vs[k] ? "on" : ""}" data-act="vpract" data-v="${k}"><i>${x.sym}</i><b>${esc(x.name)}</b></button>`; }).join("")}</div></div>
    <div class="field"><span>${t("Tranquility of mind — ataraxia")}</span>
      <div class="scale">${[1, 2, 3, 4, 5].map((n) => `<button class="${d.calm === n ? "on" : ""}" data-act="calm" data-n="${n}">${roman(n)}</button>`).join("")}</div>
      <div class="scale-l"><span>${t("Turbulent")}</span><span>${t("Serene")}</span></div></div>
  </section>`;
}

function viewToday(enter) {
  const d = day();
  const g = greeting();
  const evening = isEvening();
  return `
    <header class="ph"><div class="roman">${esc(weekday(new Date()))} · ${romanDate()}</div>${syncDot()}</header>
    <div class="hello"><p class="serif muted" style="font-size:18px;font-style:italic;margin:0 0 -4px">${g.hi}</p>
      <h1 class="display">${g.line}</h1></div>
    ${glance(d, enter)}
    ${quoteCard(quoteOfDay())}
    ${evening ? eveningCard(d) : morningCard(d)}
    ${disciplinesCard(d)}
    ${evening ? morningCard(d) : eveningCard(d)}
    ${moriStrip()}
  `;
}

/* ============================================================
   NOTEBOOK
   ============================================================ */
const KINDS = ["thought", "idea", "note", "quote"];
const kindLabel = (k) => t({ thought: "Thought", idea: "Idea", note: "Note", quote: "Quote" }[k] || "Note");

function highlight(text) {
  return esc(text).replace(/#[\p{L}\p{N}_-]+/gu, (x) => `<span class="tag">${x}</span>`);
}

function noteQuery() {
  const all = liveEntries();
  const q = ui.q.trim().toLowerCase();
  const list = all.filter((e) => {
    if (ui.filter === "pinned" && !e.pinned) return false;
    if (KINDS.includes(ui.filter) && e.kind !== ui.filter) return false;
    if (ui.filter.startsWith("#") && !tagsOf(e.text).includes(ui.filter)) return false;
    if (q && !e.text.toLowerCase().includes(q)) return false;
    return true;
  });
  list.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.c - a.c);
  return { all, list };
}
function refreshNotes(animate = true) {
  const host = $("#notes-list");
  if (!host) return;
  const { all, list } = noteQuery();
  host.innerHTML = notesList(list, all.length);
  if (animate) fadeIn(host, 240, 3);
}

function viewNotes() {
  const { all, list } = noteQuery();
  const tagCount = {};
  all.forEach((e) => tagsOf(e.text).forEach((x) => (tagCount[x] = (tagCount[x] || 0) + 1)));
  const tags = Object.entries(tagCount).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([x]) => x);
  const chip = (id, label) => `<button class="chip ${ui.filter === id ? "on" : ""}" data-act="filter" data-f="${esc(id)}">${esc(label)}</button>`;

  return `
    ${header("Hypomnemata", t("Notebook"), syncDot())}
    <section class="card capture">
      <textarea id="quick" rows="1" placeholder="${t("Capture a thought, an idea… use #tags")}"></textarea>
      <div class="cap-foot">
        <div class="kinds">${KINDS.map((k) => `<button class="chip sm ${ui.kind === k ? "on" : ""}" data-act="kind" data-k="${k}">${kindLabel(k)}</button>`).join("")}</div>
        <button class="send" data-act="quick-save" aria-label="${t("Save")}">${I.send}</button>
      </div>
    </section>
    <div class="search">${I.search}<input class="input" id="search" type="search" placeholder="${t("Search your notebook")}" value="${esc(ui.q)}"></div>
    <div class="scroller" id="note-filters">${chip("all", `${t("All")} · ${all.length}`)}${chip("pinned", t("Pinned"))}${chip("idea", t("Ideas"))}${chip("thought", t("Thoughts"))}${chip("note", t("Notes"))}${chip("quote", t("Quotes"))}${tags.map((x) => chip(x, x)).join("")}</div>
    <div id="notes-list">${notesList(list, all.length)}</div>
  `;
}
function notesList(list, total) {
  if (!total) return `<div class="empty">“${t("Nothing is ours except time.")}”<br><span class="small" style="font-style:normal;font-family:var(--sans)">${t("Your notebook is empty. Write the first thought above — or tap ＋ anywhere.")}</span></div>`;
  if (!list.length) return `<div class="empty">${t("Nothing matches.")}</div>`;
  return `<div class="notes">${list.map((e) => `
    <button class="note k-${e.kind}" data-act="open-note" data-id="${e.id}">
      <div class="k"><span>${kindLabel(e.kind)}</span>${e.pinned ? `<span class="pin">●</span>` : ""}</div>
      <div class="t">${highlight(e.text)}</div>
      <div class="d">${rel(e.c)}</div>
    </button>`).join("")}</div>`;
}

function saveEntry(text, kind, extra = {}) {
  text = text.trim();
  if (!text) return null;
  const e = { id: uid(), kind: kind || "thought", text, pinned: false, c: Date.now(), _t: Date.now(), ...extra };
  data.entries[e.id] = e;
  commit();
  buzz(12);
  return e;
}

/* ---------- Sheets ---------- */
function openSheet(html, onMount) {
  closeSheet(true);
  const scrim = Object.assign(document.createElement("div"), { className: "scrim" });
  const sheet = Object.assign(document.createElement("div"), { className: "sheet", role: "dialog" });
  sheet.innerHTML = `<div class="grab"></div><div class="sheet-in">${html}</div>`;
  scrim.addEventListener("click", () => closeSheet());
  document.body.append(scrim, sheet);
  document.documentElement.classList.add("sheet-open");
  requestAnimationFrame(() => { scrim.classList.add("show"); sheet.classList.add("show"); });
  onMount?.(sheet);
  autosizeAll(sheet);
  // drag down to close: the sheet follows the finger
  let y0 = null, dy = 0;
  sheet.addEventListener("touchstart", (e) => { y0 = sheet.scrollTop <= 0 ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  sheet.addEventListener("touchmove", (e) => {
    if (y0 == null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    if (dy > 4) { sheet.style.transition = "none"; sheet.style.transform = `translateY(${dy}px)`; }
  }, { passive: true });
  sheet.addEventListener("touchend", () => {
    if (y0 == null) return;
    sheet.style.transition = ""; sheet.style.transform = "";
    if (dy > 110) closeSheet();
    y0 = null; dy = 0;
  });
  return sheet;
}
function closeSheet(instant) {
  stopDictation();
  const els = $$(".sheet, .scrim");
  if (!els.length) return;
  document.documentElement.classList.remove("sheet-open");
  els.forEach((el) => {
    if (instant) return el.remove();
    el.classList.remove("show");
    setTimeout(() => el.remove(), 350);
  });
  if (!instant && ui.sheetDirty) { ui.sheetDirty = false; setTimeout(rerender, 360); }
}

function kindChips(id, sel) {
  return `<div class="chips" id="${id}">${KINDS.map((x) => `<button class="chip ${sel === x ? "on" : ""}" data-k="${x}">${kindLabel(x)}</button>`).join("")}</div>`;
}

function captureSheet(prefill = "", kind = ui.kind) {
  let k = kind;
  const sheet = openSheet(`
    <div class="eyebrow">${t("Capture")}</div>
    <textarea class="big" id="cap-text" placeholder="${t("What's on your mind?")}">${esc(prefill)}</textarea>
    ${kindChips("cap-kinds", k)}
    <div class="bar-row">
      ${speechOK() ? `<button class="ibtn mic" id="cap-mic" aria-label="${t("Dictate")}">${I.mic}</button>` : "<span></span>"}
      <div class="row" style="flex:0 0 auto"><button class="btn ghost" id="cap-cancel">${t("Cancel")}</button><button class="btn primary" id="cap-save">${t("Keep it")}</button></div>
    </div>`);
  const ta = $("#cap-text", sheet);
  setTimeout(() => ta.focus(), 320);
  $("#cap-kinds", sheet).addEventListener("click", (e) => {
    const b = e.target.closest("[data-k]"); if (!b) return;
    k = b.dataset.k;
    $$("#cap-kinds .chip", sheet).forEach((c) => c.classList.toggle("on", c === b));
  });
  $("#cap-cancel", sheet).onclick = () => closeSheet();
  $("#cap-save", sheet).onclick = () => {
    if (saveEntry(ta.value, k)) { ui.sheetDirty = true; closeSheet(); toast(t("Kept in your notebook")); }
    else ta.focus();
  };
  $("#cap-mic", sheet)?.addEventListener("click", (e) => toggleDictation(ta, e.currentTarget));
}

function noteSheet(id) {
  const e = data.entries[id];
  if (!e) return;
  const sheet = openSheet(`
    <div class="row" style="justify-content:space-between"><div class="eyebrow" style="flex:0">${esc(kindLabel(e.kind))}</div>
      <span class="tiny muted" style="flex:0;white-space:nowrap">${esc(dDateTime(new Date(e.c)))}</span></div>
    <textarea class="big" id="ed-text">${esc(e.text)}</textarea>
    ${kindChips("ed-kinds", e.kind)}
    <div class="bar-row">
      <div class="icons">
        <button class="ibtn ${e.pinned ? "on" : ""}" id="ed-pin" aria-label="${t("Pin")}">${I.pin}</button>
        <button class="ibtn" id="ed-share" aria-label="${t("Share")}">${I.share}</button>
        <button class="ibtn" id="ed-del" aria-label="${t("Delete")}" style="color:var(--mori)">${I.trash}</button>
      </div>
      <button class="btn primary" id="ed-done">${t("Done")}</button>
    </div>`);
  const ta = $("#ed-text", sheet);
  const upd = (patch) => { data.entries[id] = { ...data.entries[id], ...patch, _t: Date.now() }; ui.sheetDirty = true; commit(); };
  ta.addEventListener("input", () => upd({ text: ta.value }));
  $("#ed-kinds", sheet).addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-k]"); if (!b) return;
    upd({ kind: b.dataset.k });
    $$("#ed-kinds .chip", sheet).forEach((c) => c.classList.toggle("on", c === b));
  });
  $("#ed-pin", sheet).onclick = (ev) => { upd({ pinned: !data.entries[id].pinned }); ev.currentTarget.classList.toggle("on"); pop(ev.currentTarget); buzz(); };
  $("#ed-share", sheet).onclick = () => shareText(data.entries[id].text);
  $("#ed-del", sheet).onclick = () => {
    if (!confirm(t("Delete this note?"))) return;
    data.entries[id] = { id, del: true, c: e.c, _t: Date.now() };
    ui.sheetDirty = true; commit(); closeSheet(); toast(t("Deleted"));
  };
  $("#ed-done", sheet).onclick = () => {
    if (!ta.value.trim()) { data.entries[id] = { id, del: true, c: e.c, _t: Date.now() }; commit(); }
    ui.sheetDirty = true; closeSheet();
  };
}

/* ---------- Dictation ---------- */
const speechOK = () => !!(window.SpeechRecognition || window.webkitSpeechRecognition);
let rec = null;
function toggleDictation(ta, btn) {
  if (rec) { stopDictation(); return; }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  rec = new SR();
  rec.continuous = true;
  rec.interimResults = true;
  rec.lang = lang() === "az" ? "az-AZ" : navigator.language || "en-US";
  const base = ta.value ? ta.value.replace(/\s*$/, " ") : "";
  rec.onresult = (e) => {
    let txt = "";
    for (let i = 0; i < e.results.length; i++) txt += e.results[i][0].transcript;
    ta.value = base + txt;
    autosize(ta);
  };
  rec.onend = () => { btn.classList.remove("on"); rec = null; };
  rec.onerror = () => toast(t("Dictation isn't available right now"));
  try { rec.start(); btn.classList.add("on"); } catch { rec = null; }
}
function stopDictation() { try { rec?.stop(); } catch {} rec = null; }

/* ============================================================
   PRACTICE
   ============================================================ */
function viewPractice() {
  const logs = liveLogs().slice(0, 5);
  const ch = challenge(isoWeek() % CHALLENGES.length);
  return `
    ${header("Askesis", t("Practice"))}
    <p class="lead">${t("Philosophy is an exercise, not a theory. Choose one.")}</p>
    <div class="tiles">
      <a class="tile wide dark" href="#tool/pause"><span class="glyph">${I.pause}</span><span><b>${t("Pause")}</b><small>${t("A strong emotion rising? Breathe, then examine the impression before you assent to it.")}</small></span></a>
      <a class="tile" href="#tool/control"><span class="glyph">${I.scales}</span><span><b>${t("Dichotomy of control")}</b><small>${t("Sort a worry into what is yours and what is not.")}</small></span></a>
      <a class="tile" href="#tool/above"><span class="glyph">${I.globe}</span><span><b>${t("View from above")}</b><small>${t("A guided zoom-out. Two minutes.")}</small></span></a>
      <a class="tile" href="#tool/mori"><span class="glyph">${I.hourglass}</span><span><b>Memento mori</b><small>${t("Your life in weeks.")}</small></span></a>
      <a class="tile" href="#tool/challenge"><span class="glyph">${I.flame}</span><span><b>${esc(ch.t)}</b><small>${t("This week's voluntary discomfort.")}</small></span></a>
      <a class="tile" href="#tool/principles"><span class="glyph">${I.column}</span><span><b>${t("Principles")}</b><small>${t("The thirteen pillars, with practices.")}</small></span></a>
      <a class="tile" href="#tool/quotes"><span class="glyph">${I.scroll}</span><span><b>${t("Library")}</b><small>${t("{n} passages · {k} kept", { n: QUOTES.length, k: data.favs.ids.length })}</small></span></a>
    </div>
    ${logs.length ? `<div class="rule"><span>${t("Recent practice")}</span></div>
      <section class="card"><div class="history">${logs.map(logItem).join("")}</div></section>` : ""}
  `;
}
function logItem(l) {
  if (l.type === "pause") {
    return `<div class="h"><div class="dt">${t("Pause")} · ${esc(l.emotion ? emotion(l.emotion) : "")} · ${rel(l.c)}</div>
      ${l.fact ? `<p>${esc(l.fact)}</p>` : ""}${l.response ? `<p><em>${t("Response")}</em> ${esc(l.response)}</p>` : ""}</div>`;
  }
  return `<div class="h"><div class="dt">${t("Dichotomy")} · ${rel(l.c)}</div><p>${esc(l.concern || "")}</p>
    ${l.action ? `<p><em>${t("So I will")}</em> ${esc(l.action)}</p>` : ""}</div>`;
}

function viewTool(x) {
  const back = `<button class="back" data-act="back">${I.back} ${t("Practice")}</button>`;
  switch (x) {
    case "pause": return back + toolPause();
    case "control": return back + toolControl();
    case "above": return back + toolAbove();
    case "mori": return back + toolMori();
    case "challenge": return back + toolChallenge();
    case "principles": return back + toolPrinciples();
    case "quotes": return back + toolQuotes();
    default: return back + `<div class="empty">${t("Not found.")}</div>`;
  }
}

/* ---------- Pause ---------- */
function toolPause() {
  const p = (ui.pause ||= { step: 0, emotion: "", fact: "", judgement: "", mine: null, response: "" });
  const steps = `<div class="steps">${[0, 1, 2, 3, 4].map((i) => `<i class="${i <= p.step ? "on" : ""}"></i>`).join("")}</div>`;
  let body = "";
  if (p.step === 0) {
    body = `<p class="lead center">${t("First, breathe. Nothing needs to be decided in the next minute.")}</p>
      <div class="breath"><span class="ring"></span><span class="orb" id="orb"></span><span class="lbl" id="orb-l">${t("Breathe in")}</span></div>
      <button class="btn primary block" data-act="pause-next">${t("I am steadier — continue")}</button>`;
  } else if (p.step === 1) {
    body = `<p class="lead center">${t("Name what you feel. Naming it puts a little distance between you and it.")}</p>
      <div class="chips" style="justify-content:center">${EMOTIONS.map((e) => `<button class="chip ${p.emotion === e ? "on" : ""}" data-act="pause-emo" data-e="${e}">${esc(emotion(e))}</button>`).join("")}</div>
      <div class="btns" style="justify-content:center"><button class="btn primary" id="emo-next" data-act="pause-next" ${p.emotion ? "" : "disabled"}>${t("Continue")}</button></div>`;
  } else if (p.step === 2) {
    body = `<p class="lead center">${t("“You are an impression, and not at all what you appear to be.” Separate the fact from the story.")}</p>
      <section class="card">
      <label class="field" style="margin:0"><span>${t("What happened — the bare fact")}</span><textarea class="write" rows="1" data-pause="fact" placeholder="${t("He did not reply to my message.")}">${esc(p.fact)}</textarea></label>
      <label class="field"><span>${t("What I added to it")}</span><textarea class="write" rows="1" data-pause="judgement" placeholder="${t("He doesn't respect me.")}">${esc(p.judgement)}</textarea></label>
      </section>
      <button class="btn primary block" data-act="pause-next">${t("Continue")}</button>`;
  } else if (p.step === 3) {
    body = `<p class="lead center">${t("Is this — the thing itself — up to you?")}</p>
      <div class="grid2"><button class="btn ${p.mine === true ? "accent" : ""}" data-act="pause-mine" data-m="1">${t("Up to me")}</button><button class="btn ${p.mine === false ? "accent" : ""}" data-act="pause-mine" data-m="0">${t("Not up to me")}</button></div>
      <div id="pause-verdict">${pauseVerdict(p)}</div>`;
  } else {
    body = `<p class="lead center">${t("What would the person you want to become do now?")}</p>
      <section class="card"><textarea class="write" rows="2" data-pause="response" placeholder="${t("I will…")}">${esc(p.response)}</textarea></section>
      <div class="grid2"><button class="btn" data-act="pause-reset">${t("Discard")}</button><button class="btn primary" data-act="pause-save">${t("Keep this")}</button></div>`;
  }
  return header("Synkatathesis", t("Pause")) + steps + `<div id="pause-body">${body}</div>`;
}
function pauseVerdict(p) {
  if (p.mine == null) return "";
  return `<section class="card" style="margin-top:16px"><p class="serif" style="font-size:19px;font-style:italic;margin:0">${esc(reframe(p.emotion))}</p>
    <p class="small muted" style="margin:10px 0 0">${p.mine ? t("Then act — calmly, and only on the part that is yours.") : t("Then let it go. Only your response belongs to you.")}</p></section>
    <button class="btn primary block" data-act="pause-next">${t("Continue")}</button>`;
}
function runBreath() {
  const orb = $("#orb"), lbl = $("#orb-l");
  if (!orb) return;
  const phases = [["in", t("Breathe in"), 4000], ["hold", t("Hold"), 4000], ["", t("Breathe out"), 6000]];
  let i = 0;
  const step = () => {
    if (!$("#orb")) return;
    const [cls, txt, ms] = phases[i % 3];
    orb.className = "orb " + cls;
    orb.style.transitionDuration = (cls === "hold" ? 0.2 : ms / 1000) + "s";
    if (lbl.textContent !== txt) { lbl.textContent = txt; fadeIn(lbl, 500, 0); }
    if (cls === "in") buzz(6);
    i++;
    ui.breathTimer = setTimeout(step, ms);
  };
  requestAnimationFrame(() => requestAnimationFrame(step));
}

/* ---------- Dichotomy of control ---------- */
function toolControl() {
  const c = (ui.control ||= { concern: "", items: [], action: "" });
  const col = (mine) => c.items.map((it, i) => ({ ...it, i })).filter((it) => it.mine === mine)
    .map((it) => `<div class="item"><span data-act="ctl-move" data-i="${it.i}">${esc(it.t)}</span><button data-act="ctl-del" data-i="${it.i}" aria-label="${t("Remove")}">×</button></div>`).join("");
  const past = liveLogs("control").slice(0, 8);
  return `${header("Prohairesis", t("What is mine?"))}
    <p class="lead">${t("“Some things are within our power, while others are not.” Sort the parts of what troubles you.")}</p>
    <section class="card">
      <label class="field" style="margin:0"><span>${t("What is troubling you?")}</span><textarea class="write" rows="1" data-ctl="concern" placeholder="${t("The presentation on Friday…")}">${esc(c.concern)}</textarea></label>
      <label class="field"><span>${t("Add a part of it")}</span><input class="input" id="ctl-item" placeholder="${t("e.g. how well I prepare · what my boss thinks")}"></label>
      <div class="grid2" style="margin-top:10px"><button class="btn accent" data-act="ctl-add" data-m="1">${t("Up to me")}</button><button class="btn" data-act="ctl-add" data-m="0">${t("Not up to me")}</button></div>
      <div class="split" id="ctl-split">${ctlSplit(col)}</div>
      <p class="tiny muted" style="margin-top:6px">${t("Tap an item to move it to the other side.")}</p>
      <label class="field"><span>${t("So I will…")}</span><textarea class="write" rows="1" data-ctl="action" placeholder="${t("Focus my effort on…")}">${esc(c.action)}</textarea></label>
      <div class="btns"><button class="btn primary" data-act="ctl-save">${t("Keep this")}</button><button class="btn ghost" data-act="ctl-reset">${t("Clear")}</button></div>
    </section>
    ${past.length ? `<div class="rule"><span>${t("Earlier")}</span></div><section class="card"><div class="history">${past.map((l) => `
      <div class="h"><div class="dt">${rel(l.c)}</div><p>${esc(l.concern)}</p>
      ${l.items?.length ? `<p><em>${t("Mine:")}</em> ${esc(l.items.filter((x) => x.mine).map((x) => x.t).join(" · ") || "—")}</p><p><em>${t("Not mine:")}</em> ${esc(l.items.filter((x) => !x.mine).map((x) => x.t).join(" · ") || "—")}</p>` : ""}
      ${l.action ? `<p><em>${t("So I will")}</em> ${esc(l.action)}</p>` : ""}</div>`).join("")}</div></section>` : ""}`;
}
function ctlSplit(col) {
  return `<div class="col mine"><h4>${t("Up to me")}</h4>${col(true) || `<p class="tiny muted">${t("My judgements, effort, words, actions.")}</p>`}</div>
    <div class="col"><h4>${t("Not up to me")}</h4>${col(false) || `<p class="tiny muted">${t("Others, outcomes, the past, reputation.")}</p>`}</div>`;
}
function refreshCtl() {
  const host = $("#ctl-split");
  if (!host) return render();
  const c = ui.control;
  const col = (mine) => c.items.map((it, i) => ({ ...it, i })).filter((it) => it.mine === mine)
    .map((it) => `<div class="item"><span data-act="ctl-move" data-i="${it.i}">${esc(it.t)}</span><button data-act="ctl-del" data-i="${it.i}" aria-label="${t("Remove")}">×</button></div>`).join("");
  host.innerHTML = ctlSplit(col);
}

/* ---------- View from above ---------- */
function aboveState() {
  const i = ui.above.i, started = i >= 0, steps = aboveSteps();
  return {
    i, started, steps,
    zoom: started ? Math.max(0.15, 1 - i * 0.09) : 1,
    orbit: (n) => (started ? 60 + i * 26 : 40) * n,
    text: started ? steps[i] : t("Rise above your life for a moment. Tap to begin."),
    count: started ? `${roman(i + 1)} / ${roman(steps.length)}` : t("TWO MINUTES"),
    hint: started ? t("It moves on by itself. Tap to go faster.") : t("“Look at the multitude of human beings, their armies, farms, weddings, divorces, births, deaths…” — Meditations 7.48"),
  };
}
function toolAbove() {
  const s = aboveState();
  return `${header("Kosmos", t("The view from above"))}
    <div class="cosmos" data-act="${s.started ? "above-next" : "above-start"}">
      <div class="stars" style="transform:scale(${s.zoom})"></div>
      ${[1, 2, 3].map((n) => `<div class="orbit" style="width:${s.orbit(n)}px;height:${s.orbit(n)}px"></div>`).join("")}
      <p>${esc(s.text)}</p>
      <div class="n">${s.count}</div>
    </div>
    <p class="small muted center" id="above-hint" style="margin-top:14px">${esc(s.hint)}</p>`;
}
// Advance in place, so the slow zoom of the stars and orbits actually animates.
function aboveApply() {
  const c = $(".cosmos");
  if (!c) return;
  const s = aboveState();
  c.dataset.act = s.started ? "above-next" : "above-start";
  $(".stars", c).style.transform = `scale(${s.zoom})`;
  $$(".orbit", c).forEach((o, n) => { o.style.width = o.style.height = s.orbit(n + 1) + "px"; });
  const p = $("p", c), np = p.cloneNode();
  np.textContent = s.text;
  p.replaceWith(np);
  $(".n", c).textContent = s.count;
  const h = $("#above-hint");
  if (h) h.textContent = s.hint;
  if (s.started) aboveTick();
}
function aboveTick() {
  clearTimeout(ui.above.timer);
  if (ui.above.i >= aboveSteps().length - 1) {
    ui.above.timer = setTimeout(() => { ui.above.i = -1; if (route() === "tool/above") { aboveApply(); toast(t("Carry the view with you")); } }, 9000);
    return;
  }
  ui.above.timer = setTimeout(() => { ui.above.i++; if (route() === "tool/above") aboveApply(); }, 9000);
}

/* ---------- Memento mori ---------- */
function weeksLived() {
  const b = fromKey(data.profile.birth);
  return Math.max(0, Math.floor((Date.now() - b) / (7 * 864e5)));
}
const lifespanOptions = (p) => [70, 75, 80, 85, 90, 95, 100].map((n) => `<option ${+p.lifespan === n ? "selected" : ""} value="${n}">${t("{n} years", { n })}</option>`).join("");
function toolMori() {
  const p = data.profile;
  const form = `<section class="card"><div class="grid2">
      <label class="field" style="margin:0"><span>${t("Born")}</span><input class="input" type="date" data-prof="birth" value="${esc(p.birth)}" max="${todayKey()}"></label>
      <label class="field" style="margin:0"><span>${t("Expect")}</span><select class="input" data-prof="lifespan">${lifespanOptions(p)}</select></label>
    </div><p class="tiny muted" style="margin:10px 0 0">${t("Stays private: only on your device and in your own data file.")}</p></section>`;
  if (!p.birth) {
    return `${header("Memento mori", t("Your life in weeks"))}
      <p class="lead">${t("“It is not that we have a short time to live, but that we waste a lot of it.” Add your birth date to see every week of your life on one screen.")}</p>${form}`;
  }
  const lived = weeksLived(), total = Math.round(p.lifespan * 52.1775), left = Math.max(0, total - lived);
  const age = Math.floor(lived / 52.1775);
  return `${header("Memento mori", t("Your life in weeks"))}
    <div class="stat-row"><div class="stat"><b>${num(lived)}</b><span>${t("weeks lived")}</span></div>
      <div class="stat mori"><b>${num(left)}</b><span>${t("weeks may remain")}</span></div>
      <div class="stat acc"><b>${pct((lived / total) * 100)}</b><span>${t("of {n} years", { n: p.lifespan })}</span></div></div>
    <section class="card" style="margin-top:14px;padding:16px">
      <div class="legend"><span>${t("Each row is a year · each dot a week")}</span><span>${t("Age {n}", { n: age })}</span></div>
      <canvas class="life" id="life"></canvas>
    </section>
    <p class="lead center" style="margin-top:18px">${t("This week is one of them. Spend it as you would wish to have spent it.")}</p>
    ${form}`;
}
function drawLife() {
  const cv = $("#life");
  if (!cv) return;
  const p = data.profile, cols = 52, rows = +p.lifespan;
  const lived = weeksLived();
  const w = cv.clientWidth, gap = Math.max(1.5, w / 260), cell = (w - gap * (cols - 1)) / cols;
  const h = rows * (cell + gap) - gap;
  const dpr = window.devicePixelRatio || 1;
  cv.width = w * dpr; cv.height = h * dpr; cv.style.height = h + "px";
  const ctx = cv.getContext("2d");
  ctx.scale(dpr, dpr);
  const css = getComputedStyle(document.documentElement);
  const cLived = css.getPropertyValue("--ink").trim(), cLeft = css.getPropertyValue("--line2").trim(), cNow = css.getPropertyValue("--mori").trim();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      ctx.fillStyle = i < lived ? cLived : i === lived ? cNow : cLeft;
      ctx.globalAlpha = i < lived ? 0.82 : 1;
      ctx.beginPath();
      ctx.arc(c * (cell + gap) + cell / 2, r * (cell + gap) + cell / 2, cell / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/* ---------- Weekly challenge ---------- */
function toolChallenge() {
  const w = isoWeek(), ch = challenge(w % CHALLENGES.length), nx = challenge((w + 1) % CHALLENGES.length);
  const ws = weekStart();
  const days = [...Array(7)].map((_, i) => addDays(ws, i));
  const today = todayKey();
  return `${header(t("Week {n}", { n: roman(w) }), esc(ch.t))}
    <p class="lead">${esc(ch.d)}</p>
    <section class="card"><div class="eyebrow" style="margin-bottom:12px">${t("This week")}</div>
      <div class="virtues week">${days.map((d) => {
        const k = keyOf(d), on = !!day(k).challenge, future = k > today;
        return `<button class="virtue ${on ? "on" : ""}" data-act="challenge-day" data-k="${k}" ${future ? "disabled" : ""}>
          <i>${on ? "✓" : "·"}</i><b>${dNarrow(d)}</b><small>${d.getDate()}</small></button>`;
      }).join("")}</div></section>
    <p class="small muted">${t("“Set aside a certain number of days during which you shall be content with the scantiest and cheapest fare… and say to yourself: ‘Is this the condition that I feared?’” — Seneca")}</p>
    <div class="rule"><span>${t("Next week")}</span></div>
    <section class="card flat" style="border-style:dashed"><b class="serif" style="font-size:19px">${esc(nx.t)}</b><p class="small muted" style="margin:4px 0 0">${esc(nx.d)}</p></section>`;
}

/* ---------- Principles ---------- */
function toolPrinciples() {
  return `${header("Dogmata", t("Principles"))}
    <p class="lead">${t("Keep your principles ready to hand, as a surgeon keeps his instruments.")}</p>
    ${principles().map((p, i) => `<details class="card principle" ${i === 0 ? "open" : ""}>
      <summary><div><div class="eyebrow">${roman(i + 1)} · ${esc(p.lat)}</div><h3 class="h3">${esc(p.title)}</h3></div><span class="plus">${I.plus}</span></summary>
      <div class="p-body"><p class="line">${esc(p.line)}</p>
      <div class="body">${esc(p.body)}</div>
      <div class="practice"><b>${t("Practice.")}</b> ${esc(p.practice)}</div>
      ${p.tool ? `<div class="btns"><a class="btn" href="#tool/${p.tool}">${t("Open the exercise →")}</a></div>` : ""}</div>
    </details>`).join("")}`;
}

/* ---------- Quotes library ---------- */
function toolQuotes() {
  const authors = [...new Set(QUOTES.map((q) => q.a))];
  const by = ui.quotesBy;
  const chip = (id, l) => `<button class="chip ${by === id ? "on" : ""}" data-act="qby" data-a="${esc(id)}">${esc(l)}</button>`;
  return `${header("Bibliotheca", t("Library"))}
    <div class="scroller" id="q-filters" style="margin-bottom:14px">${chip("all", t("All"))}${chip("kept", `♥ ${t("Kept")} · ${data.favs.ids.length}`)}${authors.map((a) => chip(a, authorName(a))).join("")}</div>
    <section class="card q-list" id="q-list">${quoteList()}</section>`;
}
function quoteList() {
  const by = ui.quotesBy;
  const list = QUOTES.filter((q) => by === "all" || (by === "kept" ? isFav(q) : q.a === by));
  return list.map((q) => {
    const i = QUOTES.indexOf(q), L = Q(q);
    return `<div class="q"><p>${esc(L.t)}</p><div class="by"><span><b style="color:var(--ink2)">${esc(L.a)}</b> · ${esc(L.s)}</span>
      <span class="icons"><button class="ibtn ${isFav(q) ? "on" : ""}" data-act="fav" data-i="${i}" aria-label="${t("Keep")}">${I.heart}</button><button class="ibtn" data-act="share-q" data-i="${i}" aria-label="${t("Share")}">${I.share}</button></span></div></div>`;
  }).join("") || `<div class="empty">${t("Tap ♥ on a passage to keep it here.")}</div>`;
}

/* ---------- Share a quote as an image ---------- */
async function shareQuoteImage(q) {
  const L = Q(q);
  try { await Promise.all([document.fonts.load("italic 500 60px Cormorant", L.t + L.s), document.fonts.load("600 30px Cormorant", "“")]); } catch {}
  const W = 1080, H = 1350;
  const cv = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const x = cv.getContext("2d");
  const dark = document.documentElement.dataset.theme === "dark";
  const bg = dark ? "#100f0d" : "#efebe3", ink = dark ? "#ede7db" : "#1c1a17", acc = dark ? "#c99a62" : "#94643a", mut = dark ? "#968e80" : "#7a7366";
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  x.strokeStyle = acc; x.globalAlpha = 0.35; x.lineWidth = 2; x.strokeRect(60, 60, W - 120, H - 120); x.globalAlpha = 1;
  x.fillStyle = acc; x.globalAlpha = 0.18; x.font = "600 360px Cormorant"; x.fillText("“", 90, 400); x.globalAlpha = 1;
  // wrap text
  const size = L.t.length > 170 ? 54 : L.t.length > 100 ? 64 : 76;
  x.font = `italic 500 ${size}px Cormorant`;
  const words = L.t.split(" "), lines = [];
  let line = "";
  for (const w of words) { const s = line ? line + " " + w : w; if (x.measureText(s).width > W - 240) { lines.push(line); line = w; } else line = s; }
  lines.push(line);
  const lh = size * 1.28, blockH = lines.length * lh;
  let y = (H - blockH) / 2 - 40;
  x.fillStyle = ink; x.textBaseline = "top";
  lines.forEach((l) => { x.fillText(l, 120, y); y += lh; });
  x.fillStyle = acc; x.fillRect(120, y + 40, 60, 2);
  x.font = "600 30px -apple-system, Segoe UI, Roboto, sans-serif"; x.fillStyle = ink;
  x.fillText(L.a.toLocaleUpperCase(lang() === "az" ? "az" : "en").split("").join(" "), 120, y + 70);
  x.font = "italic 500 34px Cormorant"; x.fillStyle = mut; x.fillText(L.s, 120, y + 112);
  x.font = "600 22px -apple-system, Segoe UI, Roboto, sans-serif"; x.fillStyle = mut; x.globalAlpha = 0.7;
  x.fillText("PROKOPTON", 120, H - 120); x.globalAlpha = 1;
  const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
  const file = new File([blob], "stoic-quote.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: `“${L.t}” — ${L.a}` }); } catch {}
  } else {
    const url = URL.createObjectURL(blob);
    openSheet(`<div class="eyebrow">${t("Share")}</div><img class="share-canvas" src="${url}" alt="${t("Quote card")}" style="margin-top:10px">
      <div class="btns"><a class="btn primary" href="${url}" download="stoic-quote.png">${t("Save image")}</a><button class="btn" id="cp">${t("Copy text")}</button></div>`,
      (s) => { $("#cp", s).onclick = () => shareText(`“${L.t}” — ${L.a}, ${L.s}`); });
  }
}
async function shareText(text) {
  if (navigator.share) { try { await navigator.share({ text }); return; } catch { return; } }
  try { await navigator.clipboard.writeText(text); toast(t("Copied")); } catch { toast(t("Couldn't copy")); }
}

/* ============================================================
   PATH (insights)
   ============================================================ */
function viewPath() {
  const active = activeDaysCount();
  const ri = RANKS.reduce((acc, r, i) => (active >= r.at ? i : acc), 0);
  const rank = RANKS[ri], next = RANKS[ri + 1];
  const jStreak = streak((d) => morningDone(d) || eveningDone(d));
  const notes = liveEntries().length;

  // heatmap: last 18 weeks, columns = weeks (Mon..Sun)
  const start = addDays(weekStart(), -17 * 7);
  const today = todayKey();
  let cells = "";
  for (let i = 0; i < 18 * 7; i++) {
    const d = addDays(start, i), k = keyOf(d), dd = data.days[k];
    let lvl = 0;
    if (dd) lvl = (morningDone(dd) ? 1 : 0) + (eveningDone(dd) ? 1 : 0) + (dd.disc && Object.values(dd.disc).some(Boolean) ? 1 : 0);
    if (!lvl && dayActive(dd)) lvl = 1;
    cells += k > today ? `<i class="future"></i>` : `<i class="${lvl ? "l" + lvl : ""} ${k === today ? "today" : ""}" title="${k}"></i>`;
  }

  // virtues & calm over 30 days
  const vc = { wisdom: 0, courage: 0, justice: 0, temperance: 0 };
  const calm = [];
  for (let i = 29; i >= 0; i--) {
    const dd = day(keyOf(addDays(new Date(), -i)));
    for (const k in vc) if (dd.virtues?.[k]) vc[k]++;
    calm.push(dd.calm || null);
  }
  const vmax = Math.max(1, ...Object.values(vc));

  const hist = Object.entries(data.days).filter(([, d]) => morningDone(d) || eveningDone(d) || d.reflect).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 10);

  return `
    ${header("Iter", t("The path"), `<a class="ph-act" href="#settings" aria-label="${t("Settings")}">${I.gear}</a>`)}
    <section class="card rank">${laurel()}
      <div class="eyebrow">${t("Your standing")}</div>
      <div class="name">${rank.name}</div><div class="en">${esc(rankSub(ri))}</div>
      ${next ? `<div class="bar" style="max-width:220px;margin:16px auto 6px;background:var(--line)"><i style="background:var(--accent);width:${(((active - rank.at) / (next.at - rank.at)) * 100).toFixed(0)}%"></i></div>
        <div class="tiny muted">${t("{n} more days of practice to {rank}", { n: next.at - active, rank: next.name })}</div>` : `<div class="tiny muted" style="margin-top:10px">${t("The Sage is an ideal no one reaches. Keep walking.")}</div>`}
    </section>
    <div class="stat-row">
      <div class="stat acc"><b>${jStreak}</b><span>${t("day journal streak")}</span></div>
      <div class="stat"><b>${active}</b><span>${t("days practised")}</span></div>
      <div class="stat"><b>${notes}</b><span>${t("notes & ideas")}</span></div>
    </div>
    <div class="rule"><span>${t("Eighteen weeks")}</span></div>
    <section class="card"><div class="heat">${cells}</div>
      <div class="legend"><span>${t("Morning · evening · disciplines")}</span><span class="key">${t("Less")} <i></i><i class="l1"></i><i class="l2"></i><i class="l3"></i> ${t("More")}</span></div></section>
    <div class="rule"><span>${t("Last thirty days")}</span></div>
    <section class="card">
      <div class="eyebrow" style="margin-bottom:8px">${t("Virtues practised")}</div>
      <div class="vbars">${Object.entries(vc).map(([k, n]) => `<div class="vb"><span>${VIRTUES[k].sym} ${esc(virtue(k).name)}</span><span class="t"><i style="width:${(n / vmax) * 100}%"></i></span><b>${n}</b></div>`).join("")}</div>
      <div class="eyebrow" style="margin:18px 0 4px">${t("Tranquility")}</div>
      ${calmChart(calm)}
    </section>
    ${hist.length ? `<div class="rule"><span>Commentarii</span></div>
    <section class="card"><div class="history">${hist.map(([k, d]) => `<div class="h"><div class="dt">${esc(dWdShort(fromKey(k)))}${d.virtue ? " · " + esc(virtue(d.virtue).name) : ""}</div>
      ${d.intention ? `<p><em>${t("Intended")}</em> ${esc(d.intention)}</p>` : ""}
      ${d.review?.right ? `<p><em>${t("Did well")}</em> ${esc(d.review.right)}</p>` : ""}
      ${d.review?.wrong ? `<p><em>${t("Went wrong")}</em> ${esc(d.review.wrong)}</p>` : ""}
      ${d.review?.undone ? `<p><em>${t("Left undone")}</em> ${esc(d.review.undone)}</p>` : ""}
      ${d.reflect ? `<p><em>${t("Reflected")}</em> ${esc(d.reflect)}</p>` : ""}</div>`).join("")}</div></section>` : ""}
    <div class="btns" style="justify-content:center;margin-top:20px"><a class="btn" href="#settings">${I.gear} ${t("Settings & cloud save")}</a></div>
  `;
}
function calmChart(vals) {
  const pts = vals.map((v, i) => (v ? [i, v] : null)).filter(Boolean);
  if (pts.length < 2) return `<p class="small muted" style="margin:4px 0 0">${t("Rate your tranquility in the evening review to see it here.")}</p>`;
  const W = 300, H = 90, X = (i) => 6 + (i / 29) * (W - 12), Y = (v) => H - 8 - ((v - 1) / 4) * (H - 16);
  const path = pts.map(([i, v], n) => `${n ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(" ");
  return `<svg class="calm-line" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
    ${[1, 3, 5].map((v) => `<line x1="0" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" stroke-width="1" vector-effect="non-scaling-stroke"/>`).join("")}
    <path d="${path}" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/>
    ${pts.map(([i, v]) => `<circle cx="${X(i)}" cy="${Y(v)}" r="2.6" fill="var(--accent)" stroke="none"/>`).join("")}
  </svg>`;
}

/* ============================================================
   SETTINGS
   ============================================================ */
function viewSettings() {
  const p = data.profile;
  const ready = S.syncReady(sync);
  return `<button class="back" data-act="go" data-r="path">${I.back} ${t("Path")}</button>
    ${header("Ordo", t("Settings"))}
    <section class="card">
      <div class="eyebrow">${t("You")}</div>
      <label class="field"><span>${t("Name")}</span><input class="input" data-prof="name" value="${esc(p.name)}" placeholder="${t("How should I greet you?")}" autocomplete="given-name"></label>
      <div class="grid2"><label class="field"><span>${t("Born")}</span><input class="input" type="date" data-prof="birth" value="${esc(p.birth)}" max="${todayKey()}"></label>
      <label class="field"><span>${t("Life expectancy")}</span><select class="input" data-prof="lifespan">${lifespanOptions(p)}</select></label></div>
      <div class="set-row" style="margin-top:12px"><div class="l"><b>${t("Language")}</b><small>${lang() === "az" ? "Language" : "Dil"}</small></div>
        <div class="seg">${[["en", "English"], ["az", "Azərbaycanca"]].map(([k, l]) => `<button class="${lang() === k ? "on" : ""}" data-act="lang" data-l="${k}" lang="${k}">${l}</button>`).join("")}</div></div>
      <div class="set-row"><div class="l"><b>${t("Appearance")}</b><small>${t("Marble by day, stone by night")}</small></div>
        <div class="seg">${[["auto", "Auto"], ["light", "Light"], ["dark", "Dark"]].map(([k, l]) => `<button class="${p.theme === k ? "on" : ""}" data-act="theme" data-t="${k}">${t(l)}</button>`).join("")}</div></div>
      <div class="set-row"><div class="l"><b>${t("Opening memento")}</b><small>${t("A short reminder when you open the app")}</small></div>
        <div class="seg">${[["on", true, "On"], ["off", false, "Off"]].map(([k, v, l]) => `<button class="${(p.memento !== false) === v ? "on" : ""}" data-act="memento" data-v="${k}">${t(l)}</button>`).join("")}</div></div>
    </section>

    <section class="card">
      <div class="card-h"><div><div class="eyebrow">${t("Reminders")}</div><h2 class="h3">${I.bell.replace("<svg", '<svg style="width:20px;height:20px;color:var(--accent)"')} ${t("Morning & evening")}</h2></div></div>
      <p class="small" style="color:var(--ink2)">${t("Web apps can't wake your phone on their own, so Prokopton puts two repeating reminders in your phone's calendar — each with a Stoic line and a link back here.")}</p>
      <div class="grid2"><label class="field"><span>${t("Morning ritual")}</span><input class="input" type="time" data-prof="morning" value="${esc(p.morning)}"></label>
        <label class="field"><span>${t("Evening review")}</span><input class="input" type="time" data-prof="evening" value="${esc(p.evening)}"></label></div>
      <div class="btns"><button class="btn primary" data-act="ics">${t("Add to my calendar")}</button></div>
      <p class="tiny muted" style="margin:8px 0 0">${t("On iPhone choose “Add All”; on Android open the file with Google Calendar.")}</p>
    </section>

    <section class="card">
      <div class="eyebrow">${t("Daily disciplines")}</div>
      <div id="disc-edit">${data.disciplines.items.map((x) => `<div class="row" style="margin-top:8px"><input class="input" data-disc-name="${x.id}" value="${esc(discName(x.name))}"><button class="ibtn" style="flex:0 0 38px;color:var(--mori)" data-act="disc-del" data-id="${x.id}" aria-label="${t("Remove")}">${I.trash}</button></div>`).join("")}</div>
      <div class="row" style="margin-top:8px"><input class="input" id="disc-new" placeholder="${t("New discipline, e.g. Meditate 10 min")}"><button class="btn" style="flex:0 0 auto" data-act="disc-add">${t("Add")}</button></div>
    </section>

    ${syncCard(ready)}

    <section class="card">
      <div class="eyebrow">${t("Your data")}</div>
      <div class="btns">
        <button class="btn" data-act="export-md">${t("Notebook as Markdown")}</button>
        <button class="btn" data-act="export-json">${t("Download backup")}</button>
        <label class="btn">${t("Restore backup")}<input type="file" accept="application/json,.json" id="import" hidden></label>
      </div>
      <div class="btns"><button class="btn danger" data-act="erase">${t("Erase this device")}</button></div>
    </section>
    <p class="center tiny muted" style="margin-top:24px">Prokopton — <i class="serif" style="font-size:14px">${t("one who is making progress.")}</i></p>`;
}

function syncCard(ready) {
  if (ready) {
    const st = { ok: t("Up to date"), busy: t("Saving…"), err: t("Problem"), off: t("Connected") }[syncState.status] || t("Connected");
    return `<section class="card">
      <div class="card-h"><div><div class="eyebrow">${t("Cloud save")}</div><h2 class="h3">GitHub</h2></div><span class="badge ${syncState.status === "ok" ? "done" : ""}">${st}</span></div>
      <p class="small" style="color:var(--ink2);margin:0">${t("Saving to {file}. Every change is committed automatically, and other devices connected to the same file stay in step.", { file: `<code>${esc(sync.repo)}/${esc(sync.path)}</code>` })}</p>
      ${syncState.publicRepo ? `<div class="note-box warn">${t("<b>This repository is public.</b> Anyone can read your journal. On GitHub: repo → Settings → Change visibility → Private.")}</div>` : ""}
      ${syncState.status === "err" ? `<div class="note-box warn">${esc(syncState.msg)}</div>` : ""}
      <div class="btns"><button class="btn primary" data-act="sync-now">${t("Sync now")}</button>
        <a class="btn" href="https://github.com/${esc(sync.repo)}/blob/HEAD/${esc(sync.path)}" target="_blank" rel="noopener">${t("Open file ↗")}</a>
        <button class="btn ghost" data-act="sync-off">${t("Disconnect")}</button></div>
    </section>`;
  }
  return `<section class="card">
    <div class="eyebrow">${t("Cloud save")}</div><h2 class="h3">${t("Keep your journal in your own GitHub")}</h2>
    <p class="small" style="color:var(--ink2)">${t("Right now everything lives only on this device. Connect a <b>private</b> GitHub repository and every entry is saved to a JSON file there — backed up, versioned, and the same on all your devices.")}</p>
    <ol class="steps-list">
      <li>${t("<a {link}>Create a private repo</a> named <code>prokopton-data</code>.", { link: `href="https://github.com/new?name=prokopton-data&visibility=private&description=My%20Prokopton%20journal" target="_blank" rel="noopener"` })}</li>
      <li>${t("<a {link}>Create a fine-grained token</a>: <i>Repository access</i> → Only select repositories → <code>prokopton-data</code>; <i>Permissions</i> → Contents → <b>Read and write</b>. Generate and copy it.", { link: `href="https://github.com/settings/personal-access-tokens/new?name=Prokopton&description=Prokopton%20journal%20sync&contents=write" target="_blank" rel="noopener"` })}</li>
      <li>${t("Paste it below.")}</li>
    </ol>
    <label class="field"><span>${t("Repository")}</span><input class="input" id="gh-repo" value="${esc(sync.repo || "prokopton-data")}" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="${t("prokopton-data or user/prokopton-data")}"></label>
    <label class="field"><span>${t("Token")}</span><input class="input" id="gh-token" type="password" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></label>
    <div class="btns"><button class="btn primary" data-act="sync-connect">${t("Connect & save")}</button></div>
    <p class="tiny muted" id="gh-msg" style="margin:10px 0 0">${t("The token stays in this browser only. It is never written into your data file.")}</p>
  </section>`;
}

/* ---------- Calendar reminders (.ics) ---------- */
function buildICS() {
  const p = data.profile;
  const url = location.href.split("#")[0];
  const now = new Date();
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const ymd = keyOf(now).replace(/-/g, "");
  const esc2 = (s) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
  // fold at 73 bytes (RFC 5545 limit is 75 octets), never inside a character
  const enc = new TextEncoder();
  const fold = (line) => {
    const out = []; let cur = "", n = 0;
    for (const ch of line) {
      const b = enc.encode(ch).length;
      if (n + b > 73) { out.push(cur); cur = ""; n = 1; }
      cur += ch; n += b;
    }
    out.push(cur);
    return out.join("\r\n ");
  };
  const ev = (id, time, title, desc, hash) => {
    const [h, m] = time.split(":");
    return [
      "BEGIN:VEVENT", `UID:prokopton-${id}@prokopton`, `DTSTAMP:${stamp}`,
      `DTSTART:${ymd}T${h}${m}00`, "DURATION:PT10M", "RRULE:FREQ=DAILY",
      fold(`SUMMARY:${esc2(title)}`), fold(`DESCRIPTION:${esc2(desc + "\n\n" + url + hash)}`), fold(`URL:${url}${hash}`),
      "BEGIN:VALARM", "ACTION:DISPLAY", fold(`DESCRIPTION:${esc2(title)}`), "TRIGGER:PT0M", "END:VALARM",
      "END:VEVENT",
    ].join("\r\n");
  };
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Prokopton//Stoic companion//EN", "CALSCALE:GREGORIAN",
    ev("morning", p.morning || "07:00", t("☀ Mane — morning ritual"), t("Choose today's virtue. Set your intention. Foresee what may go wrong.\n“At dawn, tell yourself: I am rising to do the work of a human being.” — Marcus Aurelius"), "#today"),
    ev("evening", p.evening || "21:30", t("☾ Vespera — evening review"), t("What did I do well? Where did I go wrong? What duty did I leave undone?\n“Let us balance life's books each day.” — Seneca"), "#today"),
    "END:VCALENDAR",
  ].join("\r\n");
}

/* ---------- Markdown export ---------- */
function exportMarkdown() {
  const lines = [`# Prokopton — ${t("Notebook")}`, "", `_${t("Exported {date}", { date: dDateTime(new Date()) })}_`, ""];
  const es = liveEntries().sort((a, b) => b.c - a.c);
  if (es.length) {
    lines.push(`## ${t("Notes & ideas")}`, "");
    for (const e of es) lines.push(`### ${kindLabel(e.kind)} · ${dDateTime(new Date(e.c))}${e.pinned ? ` · ${t("pinned")}` : ""}`, "", e.text, "");
  }
  const ds = Object.entries(data.days).filter(([, d]) => dayActive(d)).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  if (ds.length) {
    lines.push(`## ${t("Journal")}`, "");
    for (const [k, d] of ds) {
      lines.push(`### ${k}${d.virtue ? ` · ${virtue(d.virtue).name}` : ""}`, "");
      if (d.intention) lines.push(`- **${t("Intention")}:** ${d.intention}`);
      if (d.premed) lines.push(`- **Premeditatio:** ${d.premed}`);
      if (d.reflect) lines.push(`- **${t("Reflection")}:** ${d.reflect}`);
      if (d.review?.right) lines.push(`- **${t("Did well")}:** ${d.review.right}`);
      if (d.review?.wrong) lines.push(`- **${t("Went wrong")}:** ${d.review.wrong}`);
      if (d.review?.undone) lines.push(`- **${t("Left undone")}:** ${d.review.undone}`);
      if (d.gratitude) lines.push(`- **${t("Grateful for")}:** ${d.gratitude}`);
      if (d.calm) lines.push(`- **${t("Tranquility")}:** ${d.calm}/5`);
      lines.push("");
    }
  }
  download(`prokopton-notebook-${todayKey()}.md`, lines.join("\n"), "text/markdown");
}

/* ============================================================
   Theme & language
   ============================================================ */
function applyTheme(smooth = false) {
  let th = data.profile.theme || "auto";
  if (th === "auto") th = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  const root = document.documentElement;
  if (smooth && root.dataset.theme !== th && !reduced()) {
    root.classList.add("theming");
    clearTimeout(applyTheme._t);
    applyTheme._t = setTimeout(() => root.classList.remove("theming"), 600);
  }
  root.dataset.theme = th;
  $('meta[name="theme-color"]').setAttribute("content", th === "dark" ? "#100f0d" : "#efebe3");
}
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => { if (data.profile.theme === "auto") { applyTheme(true); if (route() === "tool/mori") drawLife(); } });

function applyLang() {
  setLang(data.profile.lang || detectLang());
  labelTabs();
}

/* ============================================================
   Events
   ============================================================ */
function setProfile(patch) {
  data.profile = { ...data.profile, ...patch, _t: Date.now() };
  commit();
}

document.addEventListener("click", (e) => {
  const goBtn = e.target.closest("[data-go]");
  if (goBtn) { go(goBtn.dataset.go); return; }
  const el = e.target.closest("[data-act]");
  if (!el || el.disabled) return;
  const a = el.dataset.act;
  const d = day();
  switch (a) {
    case "go": go(el.dataset.r); break;
    case "back": history.length > 1 ? history.back() : go("practice"); break;
    case "capture": captureSheet(); break;
    case "fold": {
      const id = el.dataset.id, opening = !!el.closest(".fold");
      ui.open[id] = opening; buzz(4);
      const sec = document.getElementById(id);
      if (!sec) break;
      const n = morph(sec, id === "morning" ? morningCard(day()) : eveningCard(day()));
      if (opening) {
        $$(".card-h ~ *", n).forEach((c, i) => anim(c, [{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 320, delay: 60 + i * 25, fill: "backwards" }));
        setTimeout(() => {
          const top = n.getBoundingClientRect().top;
          if (top < 0 || top > innerHeight * 0.55) window.scrollTo({ top: top + scrollY - 14, behavior: reduced() ? "auto" : "smooth" });
        }, 80);
      }
      break;
    }
    case "jump": {
      const id = el.dataset.id;
      let target = document.getElementById(id);
      if (!target) break;
      if ((id === "morning" || id === "evening") && target.classList.contains("fold")) {
        ui.open[id] = true;
        target = morph(target, id === "morning" ? morningCard(day()) : eveningCard(day()));
      }
      buzz(4);
      setTimeout(() => window.scrollTo({ top: target.getBoundingClientRect().top + scrollY - 14, behavior: reduced() ? "auto" : "smooth" }), 40);
      break;
    }

    // Today — updated in place so the taps feel immediate and the transitions play
    case "virtue": {
      const v = d.virtue === el.dataset.v ? null : el.dataset.v;
      setDay({ virtue: v }); buzz();
      $$('[data-act="virtue"]').forEach((b) => b.classList.toggle("on", b.dataset.v === v));
      if (v) pop(el);
      const ask = $("#virtue-ask");
      if (ask) { ask.textContent = v ? virtue(v).ask : ""; if (v) fadeIn(ask, 300, -3); }
      refreshGlance();
      break;
    }
    case "disc": {
      const id = el.dataset.id;
      const disc = { ...(d.disc || {}) };
      disc[id] = !disc[id];
      setDay({ disc }); buzz(disc[id] ? 14 : 6);
      el.classList.toggle("on", disc[id]);
      if (disc[id]) pop(el);
      const st = $(".streak", el);
      if (st) st.innerHTML = discStreak(id);
      const items = data.disciplines.items, done = items.filter((x) => disc[x.id]).length;
      const badge = $('[data-badge="disc"]');
      if (badge) { badge.textContent = `${done}/${items.length}`; badge.classList.toggle("done", done === items.length); }
      if (disc[id] && done === items.length) toast(t("All disciplines kept today. Well done."));
      refreshGlance();
      break;
    }
    case "vpract": {
      const v = { ...(d.virtues || {}) };
      v[el.dataset.v] = !v[el.dataset.v];
      setDay({ virtues: v }); buzz();
      el.classList.toggle("on", v[el.dataset.v]);
      if (v[el.dataset.v]) pop(el);
      break;
    }
    case "calm": {
      const n = +el.dataset.n === d.calm ? null : +el.dataset.n;
      setDay({ calm: n }); buzz();
      $$('[data-act="calm"]').forEach((b) => b.classList.toggle("on", +b.dataset.n === n));
      if (n) pop(el);
      refreshGlance();
      break;
    }
    case "challenge-day": {
      const k = el.dataset.k, on = !day(k).challenge;
      setDay({ challenge: on }, k); buzz();
      el.classList.toggle("on", on);
      $("i", el).textContent = on ? "✓" : "·";
      if (on) pop(el);
      break;
    }
    case "fav-today": { const q = quoteOfDay(); toggleFav(q); el.classList.toggle("on", isFav(q)); pop(el); break; }
    case "next-quote": {
      ui.quoteShift++; buzz(4);
      const card = el.closest(".quote");
      const parts = $$("blockquote, .by > div:first-child", card);
      Promise.all(parts.map((p) => anim(p, [{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: "forwards" }))).then(() => {
        const n = morph(card, quoteCard(quoteOfDay()));
        $$("blockquote, .by > div:first-child", n).forEach((p, i) => anim(p, [{ opacity: 0, transform: "translateY(5px)" }, { opacity: 1, transform: "none" }], { duration: 360, delay: i * 60, fill: "backwards" }));
      });
      break;
    }
    case "share-quote": shareQuoteImage(quoteOfDay()); break;

    // Notebook
    case "quick-save": {
      const ta = $("#quick");
      if (saveEntry(ta.value, ui.kind)) {
        ta.value = ""; autosize(ta); toast(t("Kept in your notebook")); ta.blur(); ui.deferredRender = false;
        rerender();
        const first = $("#notes-list .note");
        if (first) anim(first, [{ opacity: 0, transform: "scale(.96)" }, { opacity: 1, transform: "none" }], { duration: 360 });
      } else ta.focus();
      break;
    }
    case "kind": ui.kind = el.dataset.k; segChips(el, '[data-act="kind"]'); break;
    case "filter": ui.filter = el.dataset.f; segChips(el, '[data-act="filter"]'); buzz(4); refreshNotes(); break;
    case "open-note": noteSheet(el.dataset.id); break;

    // Library
    case "qby": {
      ui.quotesBy = el.dataset.a; segChips(el, '[data-act="qby"]'); buzz(4);
      const host = $("#q-list");
      if (host) { host.innerHTML = quoteList(); fadeIn(host, 240, 3); }
      break;
    }
    case "fav": {
      toggleFav(QUOTES[+el.dataset.i]); el.classList.toggle("on"); pop(el);
      const kept = $('[data-act="qby"][data-a="kept"]');
      if (kept) kept.textContent = `♥ ${t("Kept")} · ${data.favs.ids.length}`;
      break;
    }
    case "share-q": shareQuoteImage(QUOTES[+el.dataset.i]); break;

    // Pause
    case "pause-next": ui.pause.step++; stopTimers(); pauseStep(); break;
    case "pause-emo": {
      ui.pause.emotion = el.dataset.e; buzz();
      segChips(el, '[data-act="pause-emo"]'); pop(el);
      const nx = $("#emo-next");
      if (nx) nx.disabled = false;
      break;
    }
    case "pause-mine": {
      const first = ui.pause.mine == null;
      ui.pause.mine = el.dataset.m === "1"; buzz();
      $$('[data-act="pause-mine"]').forEach((b) => b.classList.toggle("accent", b === el));
      const host = $("#pause-verdict");
      if (host) { host.innerHTML = pauseVerdict(ui.pause); if (first) fadeIn(host, 320, 6); else fadeIn($("p", host), 240, 0); }
      break;
    }
    case "pause-reset": ui.pause = null; go("practice"); break;
    case "pause-save": {
      const p = ui.pause, id = uid();
      data.logs[id] = { id, type: "pause", emotion: p.emotion, fact: p.fact, judgement: p.judgement, mine: p.mine, response: p.response, c: Date.now(), _t: Date.now() };
      commit(); ui.pause = null; toast(t("Kept. Return to the world calmly.")); go("practice"); break;
    }

    // Control
    case "ctl-add": {
      const inp = $("#ctl-item"), v = inp.value.trim();
      if (!v) { inp.focus(); break; }
      ui.control.items.push({ t: v, mine: el.dataset.m === "1" });
      inp.value = ""; buzz(); refreshCtl();
      const items = $$("#ctl-split .item");
      const added = items.find((x) => +$("span", x).dataset.i === ui.control.items.length - 1);
      if (added) anim(added, [{ opacity: 0, transform: "scale(.9)" }, { opacity: 1, transform: "none" }], { duration: 280 });
      break;
    }
    case "ctl-move": {
      const i = +el.dataset.i, it = ui.control.items[i]; it.mine = !it.mine; buzz(); refreshCtl();
      const moved = $(`#ctl-split [data-act="ctl-move"][data-i="${i}"]`)?.parentElement;
      if (moved) anim(moved, [{ opacity: 0, transform: `translateX(${it.mine ? 14 : -14}px)` }, { opacity: 1, transform: "none" }], { duration: 300 });
      break;
    }
    case "ctl-del": ui.control.items.splice(+el.dataset.i, 1); refreshCtl(); break;
    case "ctl-reset": ui.control = null; render(); break;
    case "ctl-save": {
      const c = ui.control;
      if (!c.concern.trim() && !c.items.length) { toast(t("Write what troubles you first")); break; }
      const id = uid();
      data.logs[id] = { id, type: "control", concern: c.concern, items: c.items, action: c.action, c: Date.now(), _t: Date.now() };
      commit(); ui.control = null; toast(t("Kept. Focus on what is yours.")); render(true); window.scrollTo(0, 0); break;
    }

    // Above
    case "above-start": ui.above.i = 0; aboveApply(); break;
    case "above-next": if (ui.above.i < aboveSteps().length - 1) { ui.above.i++; aboveApply(); } break;

    // Settings
    case "lang": {
      if (lang() === el.dataset.l) break;
      setProfile({ lang: el.dataset.l }); segOn(el); buzz();
      applyLang();
      const y = scrollY;
      const app = $("#app");
      anim(app, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: "forwards" }).then(() => {
        render(); window.scrollTo(0, y);
        app.getAnimations().forEach((x) => x.cancel());
        anim(app, [{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
      });
      break;
    }
    case "theme": setProfile({ theme: el.dataset.t }); segOn(el); applyTheme(true); break;
    case "memento": setProfile({ memento: el.dataset.v === "on" }); segOn(el); break;
    case "ics": download("prokopton-reminders.ics", buildICS(), "text/calendar"); toast(t("Open the file to add the reminders")); break;
    case "disc-add": {
      const inp = $("#disc-new"), name = inp.value.trim();
      if (!name) { inp.focus(); break; }
      data.disciplines = { items: [...data.disciplines.items, { id: "d" + uid(), name }], _t: Date.now() };
      commit(); inp.blur(); ui.deferredRender = false; rerender();
      const rows = $$("#disc-edit .row");
      if (rows.length) fadeIn(rows[rows.length - 1], 300, 4);
      break;
    }
    case "disc-del": {
      if (!confirm(t("Remove this discipline? Past check-ins are kept."))) break;
      const row = el.closest(".row");
      data.disciplines = { items: data.disciplines.items.filter((x) => x.id !== el.dataset.id), _t: Date.now() };
      commit();
      anim(row, [{ opacity: 1, height: row.offsetHeight + "px" }, { opacity: 0, height: "0px", marginTop: "0px" }], { duration: 240 }).then(() => row.remove());
      break;
    }
    case "export-json": download(`prokopton-backup-${todayKey()}.json`, JSON.stringify(data, null, 1)); break;
    case "export-md": exportMarkdown(); break;
    case "erase":
      if (confirm(t("Erase everything Prokopton stored on this device? (Your GitHub copy, if any, is not touched.)")) && confirm(t("Are you certain?"))) {
        localStorage.removeItem("prokopton.data.v1"); localStorage.removeItem("prokopton.sync.v1");
        location.hash = ""; location.reload();
      }
      break;
    case "sync-connect": connectGitHub(); break;
    case "sync-now": syncNow(true); break;
    case "sync-off":
      if (confirm(t("Disconnect GitHub on this device? Your journal stays here and in the GitHub file."))) {
        sync = { ...sync, token: "" }; S.saveSync(sync); syncState.status = "off"; rerender();
      }
      break;
  }
});
function segChips(el, sel) { $$(sel).forEach((c) => c.classList.toggle("on", c === el)); }

// Move between the steps of the Pause with a soft transition rather than a jump.
function pauseStep() {
  const body = $("#pause-body");
  if (!body) return render();
  anim(body, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-6px)" }], { duration: 150, fill: "forwards" }).then(() => {
    render();
    window.scrollTo(0, 0);
    fadeIn($("#pause-body"), 360, 10);
  });
}

document.addEventListener("input", (e) => {
  const el = e.target;
  if (el.tagName === "TEXTAREA") autosize(el);
  if (el.dataset.day) setDay({ [el.dataset.day]: el.value });
  else if (el.dataset.review) setDay({ review: { ...(day().review || {}), [el.dataset.review]: el.value } });
  else if (el.dataset.pause && ui.pause) ui.pause[el.dataset.pause] = el.value;
  else if (el.dataset.ctl && ui.control) ui.control[el.dataset.ctl] = el.value;
  else if (el.dataset.discName) {
    data.disciplines = { items: data.disciplines.items.map((x) => (x.id === el.dataset.discName ? { ...x, name: el.value } : x)), _t: Date.now() };
    commit();
  } else if (el.id === "search") {
    ui.q = el.value;
    refreshNotes(false);
  }
  if (el.dataset.day || el.dataset.review) refreshBadges();
});

document.addEventListener("change", (e) => {
  const el = e.target;
  if (el.dataset.prof) {
    const v = el.dataset.prof === "lifespan" ? +el.value : el.value;
    setProfile({ [el.dataset.prof]: v });
    if (["birth", "lifespan"].includes(el.dataset.prof) && route() === "tool/mori") { const y = scrollY; render(); scrollTo(0, y); }
  }
  if (el.id === "import" && el.files[0]) {
    el.files[0].text().then((txt) => {
      try {
        const incoming = S.importData(JSON.parse(txt));
        data = S.merge(data, incoming);
        commit(); applyTheme(true); applyLang(); render(); toast(t("Backup restored and merged"));
      } catch (err) { toast(tErr(err.message) || t("Couldn't read that file")); }
    });
  }
});

document.addEventListener("keydown", (e) => {
  if (e.target.id === "quick" && e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); $('[data-act="quick-save"]').click(); }
  if (e.target.id === "ctl-item" && e.key === "Enter") { e.preventDefault(); $('[data-act="ctl-add"][data-m="1"]').click(); }
  if (e.target.id === "disc-new" && e.key === "Enter") { e.preventDefault(); $('[data-act="disc-add"]').click(); }
  if (e.key === "Escape") closeSheet();
});

function refreshBadges() {
  const d = day();
  refreshGlance();
  const m = $('[data-badge="morning"]'), ev = $('[data-badge="evening"]');
  if (m && morningDone(d) && !m.classList.contains("done")) { m.textContent = t("Done"); m.className = "badge done"; pop(m); }
  if (ev && eveningDone(d) && !ev.classList.contains("done")) { ev.textContent = t("Done"); ev.className = "badge done"; pop(ev); }
}

function stopTimers() {
  clearTimeout(ui.breathTimer);
  clearTimeout(ui.above.timer);
}
function afterRender(base, sub, enter) {
  if (base === "tool" && sub === "pause" && ui.pause?.step === 0) runBreath();
  if (base === "tool" && sub === "mori") drawLife();
  if (base === "tool" && sub === "above" && ui.above.i >= 0) aboveTick();
  if (base !== "tool" || sub !== "above") ui.above.i = -1;
  if (base === "today" && enter) requestAnimationFrame(() => requestAnimationFrame(refreshGlance)); // rings fill in on arrival
}
// Smooth open/close for the principles.
document.addEventListener("toggle", (e) => {
  const d = e.target;
  if (d.tagName === "DETAILS" && d.open) fadeIn($(".p-body", d), 320, -4);
}, true);
window.addEventListener("resize", () => { if (route() === "tool/mori") drawLife(); });

/* ============================================================
   GitHub sync
   ============================================================ */
let pushTimer = null;
function scheduleSync() {
  if (!S.syncReady(sync)) return;
  syncState.pending = true;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => syncNow(), 2500);
}

let syncing = null;
async function syncNow(manual = false) {
  if (!S.syncReady(sync)) return;
  if (syncing) return syncing;
  syncing = (async () => {
    clearTimeout(pushTimer);
    syncState.status = "busy"; updateSyncDot();
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const { data: remote, sha } = await S.pull(sync);
        syncState.sha = sha;
        syncState.lastPull = Date.now();
        const merged = remote ? S.merge(data, remote) : data;
        if (S.canonical(merged) !== S.canonical(data)) {
          const langBefore = lang();
          data = merged;
          S.saveLocal(data);
          applyTheme(true);
          applyLang();
          if (langBefore !== lang()) labelTabs();
          rerender();
        }
        if (!remote || S.canonical(merged) !== S.canonical(remote)) {
          try { syncState.sha = await S.push(sync, data, sha); }
          catch (e) { if (e.conflict) continue; throw e; }
        }
        break;
      }
      syncState.pending = false;
      syncState.status = "ok"; syncState.msg = t("Saved to GitHub {time}", { time: dTime(new Date()) });
      if (manual) toast(t("In sync with GitHub"));
    } catch (e) {
      syncState.status = "err";
      syncState.msg = navigator.onLine ? tErr(e.message) : t("You're offline — changes are kept here and will sync later.");
      if (manual) toast(syncState.msg, 4000);
    } finally {
      syncing = null;
      updateSyncDot();
      if (route() === "settings") rerender();
    }
  })();
  return syncing;
}
function updateSyncDot() {
  $$(".sync").forEach((s) => { s.outerHTML = syncDot(); });
}

async function connectGitHub() {
  const msg = (m, bad) => { const el = $("#gh-msg"); if (el) { el.textContent = m; el.style.color = bad ? "var(--mori)" : ""; } };
  let repo = $("#gh-repo").value.trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/+$/, "");
  const token = $("#gh-token").value.trim();
  if (!token) return msg(t("Paste your token first."), true);
  if (!repo) return msg(t("Enter the repository name."), true);
  msg(t("Checking with GitHub…"));
  try {
    if (!repo.includes("/")) repo = `${await S.whoAmI(token)}/${repo}`;
    const info = await S.repoInfo(token, repo);
    syncState.publicRepo = !info.private;
    sync = { repo, path: S.DEFAULT_PATH, token };
    S.saveSync(sync);
    await syncNow();
    if (syncState.status === "ok") toast(t("Connected — your journal is saved to GitHub"));
    rerender();
  } catch (e) {
    msg(tErr(e.message), true);
  }
}

window.addEventListener("online", () => { if (syncState.pending || syncState.status === "err") syncNow(); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    if (syncState.pending) syncNow();
  } else {
    if (Date.now() - syncState.lastPull > 15000) syncNow();
    if (route() === "today" && !isTyping()) rerender(); // the day may have changed
  }
});

/* ============================================================
   Boot
   ============================================================ */
function memento() {
  if (data.profile.memento === false || sessionStorage.getItem("prokopton.m")) return;
  sessionStorage.setItem("prokopton.m", "1");
  const list = mementos();
  const el = document.createElement("div");
  el.className = "memento";
  el.innerHTML = `<div><div class="m-ey">Memento mori</div><p>${esc(list[Math.floor(Math.random() * list.length)])}</p><div class="meander"></div><div class="m-tap">${t("Tap to continue")}</div></div>`;
  el.onclick = () => { el.classList.add("out"); setTimeout(() => el.remove(), 600); };
  document.body.append(el);
  setTimeout(() => el.remove(), 7200);
}

["gesturestart", "gesturechange", "gestureend"].forEach((x) => document.addEventListener(x, (e) => e.preventDefault(), { passive: false }));
document.addEventListener("touchmove", (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
window.addEventListener("wheel", (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });

applyTheme();
applyLang();
render(true);
memento();
if (S.syncReady(sync)) {
  syncNow();
  S.repoInfo(sync.token, sync.repo).then((r) => { syncState.publicRepo = !r.private; }).catch(() => {});
}
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
