import * as S from "./store.js";
import { QUOTES, VIRTUES, PRINCIPLES, CHALLENGES, PROMPTS, EMOTIONS, PAUSE_REFRAMES, ABOVE_STEPS, RANKS, MEMENTOS } from "./wisdom.js";

/* ============================================================
   State
   ============================================================ */
let data = S.loadData();
let sync = S.loadSync();
const syncState = { status: "off", sha: null, msg: "", lastPull: 0, pending: false, publicRepo: false };
const ui = {
  filter: "all", q: "", quoteShift: 0, kind: "thought", quotesBy: "all",
  open: {}, pause: null, control: null, above: { i: -1, timer: null }, breathTimer: null,
  deferredRender: false,
};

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
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? "" : "s"}`;

function roman(n) {
  const m = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let s = "";
  for (const [v, r] of m) while (n >= v) { s += r; n -= v; }
  return s;
}
const romanDate = (d = new Date()) => `${roman(d.getDate())} · ${roman(d.getMonth() + 1)} · ${roman(d.getFullYear())}`;
const fmtDate = (d, opts = { weekday: "long", day: "numeric", month: "long" }) => d.toLocaleDateString(undefined, opts);
function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - y0) / 864e5 + 1) / 7);
}
const weekStart = (d = new Date()) => addDays(d, -((d.getDay() + 6) % 7)); // Monday

function rel(ms) {
  const d = new Date(ms), now = new Date();
  const diff = dayNum(now) - dayNum(d);
  const t = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  if (diff === 0) return `Today, ${t}`;
  if (diff === 1) return `Yesterday, ${t}`;
  if (diff < 7) return d.toLocaleDateString(undefined, { weekday: "long" });
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}

function toast(msg, ms = 2200) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), ms);
}
const buzz = (p = 8) => { try { navigator.vibrate?.(p); } catch {} };
const isTyping = () => { const a = document.activeElement; return a && (a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && !["checkbox", "radio", "button", "file"].includes(a.type))); };

function download(name, text, type = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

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
  for (let t = 0; t < 7; t++) {
    const ang = 112 + t * 21, rad = (ang * Math.PI) / 180;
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
  if (!S.saveLocal(data)) toast("Couldn't save on this device — storage is full");
  scheduleSync();
}
const liveEntries = () => Object.values(data.entries).filter((e) => !e.del);
const liveLogs = (type) => Object.values(data.logs).filter((l) => !l.del && (!type || l.type === type)).sort((a, b) => b.c - a.c);
const tagsOf = (text) => [...new Set((String(text).match(/#[\p{L}\p{N}_-]+/gu) || []).map((t) => t.toLowerCase()))];

function dayActive(d) {
  if (!d) return false;
  return !!(d.intention || d.premed || d.reflect || d.calm || d.gratitude ||
    (d.review && (d.review.wrong || d.review.right || d.review.undone)) ||
    (d.disc && Object.values(d.disc).some(Boolean)) || (d.virtues && Object.values(d.virtues).some(Boolean)));
}
const morningDone = (d) => !!(d.intention && d.intention.trim());
const eveningDone = (d) => !!(d.review && (d.review.wrong || d.review.right || d.review.undone));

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
const quoteId = (q) => `${q.a}|${q.s}|${q.t.slice(0, 24)}`;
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
function go(r) {
  if (route() === r) { render(); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
  location.hash = r;
}
window.addEventListener("hashchange", () => { stopTimers(); render(); window.scrollTo(0, 0); });

function render() {
  const r = route();
  const [base, sub] = r.split("/");
  let html;
  if (base === "notes") html = viewNotes();
  else if (base === "practice") html = viewPractice();
  else if (base === "path") html = viewPath();
  else if (base === "settings") html = viewSettings();
  else if (base === "tool") html = viewTool(sub);
  else html = viewToday();
  $("#app").innerHTML = `<div class="view">${html}</div>`;
  const tabBase = base === "tool" ? "practice" : base === "settings" ? "path" : base;
  $$(".tab").forEach((t) => t.classList.toggle("on", t.dataset.go === tabBase));
  afterRender(base, sub);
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

function syncDot() {
  if (!S.syncReady(sync)) return "";
  const cls = { ok: "ok", busy: "busy", err: "err" }[syncState.status] || "";
  const label = { ok: "Saved", busy: "Saving…", err: "Offline" }[syncState.status] || "Cloud";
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
  if (h >= 3 && h < 12) return { hi: `Good morning${name}.`, line: `Rise to the work of a <em>human being</em>.` };
  if (h < 18) return { hi: `Good afternoon${name}.`, line: `Confine yourself to the <em>present</em>.` };
  if (h < 22 || h < 3) return { hi: `Good evening${name}.`, line: `Balance the <em>books</em> of the day.` };
  return { hi: `Late hour${name}.`, line: `Rest now. Tomorrow, <em>begin again</em>.` };
}

function quoteCard(q, actions = true) {
  return `<section class="card quote">
    <blockquote class="${q.t.length > 150 ? "long" : ""}">${esc(q.t)}</blockquote>
    <div class="by"><div><b>${esc(q.a)}</b><span>${esc(q.s)}</span></div>
      ${actions ? `<div class="icons">
        <button class="ibtn ${isFav(q) ? "on" : ""}" data-act="fav-today" aria-label="Keep this quote">${I.heart}</button>
        <button class="ibtn" data-act="share-quote" aria-label="Share as image">${I.share}</button>
        <button class="ibtn" data-act="next-quote" aria-label="Another quote">${I.next}</button>
      </div>` : ""}
    </div></section>`;
}

function moriStrip() {
  const p = data.profile;
  if (!p.birth) {
    return `<a class="card mori-strip" href="#tool/mori"><span class="num">∞</span><span class="txt"><b>Memento mori.</b> Add your birth date to see your life in weeks.</span></a>`;
  }
  const lived = weeksLived(), total = Math.round(p.lifespan * 52.1775);
  const left = Math.max(0, total - lived);
  const pct = Math.min(100, (lived / total) * 100);
  return `<a class="card mori-strip" href="#tool/mori"><span class="num">${left.toLocaleString()}</span>
    <span class="txt">Sundays left, if you reach ${p.lifespan}. Spend this week well.<span class="bar"><i style="width:${pct.toFixed(1)}%"></i></span></span></a>`;
}

const chev = `<svg class="chev" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>`;
function folded(id, def) { return ui.open[id] === undefined ? def : !ui.open[id]; }
function cardHead(id, eyebrow, title, badge) {
  return `<div class="card-h fold-h" data-act="fold" data-id="${id}"><div><div class="eyebrow">${eyebrow}</div><h2 class="h3">${title}</h2></div>
    <span class="row" style="flex:0 0 auto;gap:6px">${badge}${chev}</span></div>`;
}

function glance(d) {
  const items = data.disciplines.items, done = items.filter((x) => d.disc?.[x.id]).length;
  const parts = [
    { id: "morning", l: "Morning", v: morningDone(d) ? 1 : d.virtue || d.premed ? 0.4 : 0, sym: "☀" },
    { id: "disc", l: "Disciplines", v: items.length ? done / items.length : 0, sym: `${done}/${items.length}` },
    { id: "reflect", l: "Reflection", v: d.reflect && d.reflect.trim() ? 1 : 0, sym: "?" },
    { id: "evening", l: "Evening", v: eveningDone(d) ? (d.calm ? 1 : 0.7) : 0, sym: "☾" },
  ];
  const C = 2 * Math.PI * 17;
  return `<nav class="glance" aria-label="Today at a glance">${parts.map((x) => `
    <button class="gl ${x.v >= 1 ? "full" : ""}" data-act="jump" data-id="${x.id}">
      <svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="trk"/><circle cx="20" cy="20" r="17" class="val" stroke-dasharray="${(C * x.v).toFixed(1)} ${C.toFixed(1)}"/></svg>
      <span class="sym">${x.v >= 1 ? "✓" : x.sym}</span><span class="l">${x.l}</span></button>`).join("")}</nav>`;
}

function morningCard(d) {
  const v = d.virtue;
  const badge = `<span class="badge ${morningDone(d) ? "done" : isMorning() ? "now" : ""}" data-badge="morning">${morningDone(d) ? "Done" : isMorning() ? "Now" : "Open"}</span>`;
  if (folded("morning", isEvening())) {
    return `<section class="card fold" id="morning">${cardHead("morning", "Mane", "Morning ritual", badge)}
      <p class="fold-sum">${v ? `<b>${VIRTUES[v].sym} ${VIRTUES[v].name}</b> · ` : ""}${d.intention ? esc(d.intention) : "<i>No intention written today.</i>"}</p></section>`;
  }
  return `<section class="card" id="morning">
    ${cardHead("morning", "Mane", "Morning ritual", badge)}
    <div class="field"><span>Today's virtue</span>
      <div class="virtues">${Object.entries(VIRTUES).map(([k, x]) => `
        <button class="virtue ${v === k ? "on" : ""}" data-act="virtue" data-v="${k}"><i>${x.sym}</i><b>${x.name}</b><small>${x.gr}</small></button>`).join("")}
      </div>
      ${v ? `<small class="serif" style="font-size:16px;font-style:italic;margin-top:10px">${esc(VIRTUES[v].ask)}</small>` : ""}
    </div>
    <label class="field"><span>Today I will…</span>
      <textarea class="write" rows="1" data-day="intention" placeholder="…and add: if nothing prevents me.">${esc(d.intention)}</textarea></label>
    <label class="field"><span>What may go wrong — and how will I meet it?</span>
      <textarea class="write" rows="1" data-day="premed" placeholder="Premeditatio malorum">${esc(d.premed)}</textarea></label>
  </section>`;
}

function disciplinesCard(d) {
  const items = data.disciplines.items;
  const disc = d.disc || {};
  const done = items.filter((x) => disc[x.id]).length;
  return `<section class="card" id="disc">
    <div class="card-h"><div><div class="eyebrow">Askesis</div><h2 class="h3">Daily disciplines</h2></div>
      <span class="badge ${done === items.length && items.length ? "done" : ""}">${done}/${items.length}</span></div>
    <div class="checks">${items.map((x) => {
      const s = streak((dd) => dd.disc?.[x.id]);
      return `<button class="check ${disc[x.id] ? "on" : ""}" data-act="disc" data-id="${x.id}">
        <span class="box">${I.check}</span><span class="lbl">${esc(x.name)}</span>
        ${s > 1 ? `<span class="streak"><b>${s}</b> days</span>` : ""}</button>`;
    }).join("") || `<p class="muted small">No disciplines yet. Add some in Path → Settings.</p>`}</div>
  </section>`;
}

function challengeMini() {
  const ch = CHALLENGES[isoWeek() % CHALLENGES.length];
  const done = !!day().challenge;
  return `<section class="card">
    <div class="card-h"><div><div class="eyebrow">This week's challenge</div><h2 class="h3">${esc(ch.t)}</h2></div>
      <a class="badge" href="#tool/challenge" style="text-decoration:none">Week</a></div>
    <p class="small" style="color:var(--ink2)">${esc(ch.d)}</p>
    <div class="checks"><button class="check ${done ? "on" : ""}" data-act="challenge-today"><span class="box">${I.check}</span><span class="lbl">Kept it today</span></button></div>
  </section>`;
}

function reflectCard(d) {
  const p = PROMPTS[dayNum() % PROMPTS.length];
  return `<section class="card" id="reflect">
    <div class="eyebrow">Question for today</div>
    <p class="serif" style="font-size:22px;line-height:1.25;margin:8px 0 4px;font-weight:500">${esc(p)}</p>
    <textarea class="write" rows="1" data-day="reflect" placeholder="Write freely…">${esc(d.reflect)}</textarea>
  </section>`;
}

function eveningCard(d) {
  const r = d.review || {};
  const vs = d.virtues || {};
  const badge = `<span class="badge ${eveningDone(d) ? "done" : isEvening() ? "now" : ""}" data-badge="evening">${eveningDone(d) ? "Done" : isEvening() ? "Now" : "Tonight"}</span>`;
  if (folded("evening", !isEvening() && !dayActiveEvening(d))) {
    return `<section class="card fold" id="evening">${cardHead("evening", "Vespera", "Evening review", badge)}
      <p class="fold-sum"><i>Tonight: three questions, gratitude, and how calm your mind was.</i></p></section>`;
  }
  return `<section class="card" id="evening">
    ${cardHead("evening", "Vespera", "Evening review", badge)}
    <p class="small muted" style="margin:0">Examine the day. Hide nothing from yourself.</p>
    <label class="field"><span>What did I do well?</span><textarea class="write" rows="1" data-review="right" placeholder="…">${esc(r.right)}</textarea></label>
    <label class="field"><span>Where did I go wrong?</span><textarea class="write" rows="1" data-review="wrong" placeholder="…">${esc(r.wrong)}</textarea></label>
    <label class="field"><span>What duty did I leave undone?</span><textarea class="write" rows="1" data-review="undone" placeholder="…">${esc(r.undone)}</textarea></label>
    <label class="field"><span>I am grateful for</span><textarea class="write" rows="1" data-day="gratitude" placeholder="…">${esc(d.gratitude)}</textarea></label>
    <div class="field"><span>Virtues I practised</span>
      <div class="virtues compact">${Object.entries(VIRTUES).map(([k, x]) => `<button class="virtue ${vs[k] ? "on" : ""}" data-act="vpract" data-v="${k}"><i>${x.sym}</i><b>${x.name}</b></button>`).join("")}</div></div>
    <div class="field"><span>Tranquility of mind — ataraxia</span>
      <div class="scale">${[1, 2, 3, 4, 5].map((n) => `<button class="${d.calm === n ? "on" : ""}" data-act="calm" data-n="${n}">${roman(n)}</button>`).join("")}</div>
      <div class="scale-l"><span>Turbulent</span><span>Serene</span></div></div>
  </section>`;
}

const dayActiveEvening = (d) => !!(eveningDone(d) || d.gratitude || d.calm || (d.virtues && Object.values(d.virtues).some(Boolean)));

function viewToday() {
  const d = day();
  const g = greeting();
  const evening = isEvening();
  return `
    <header class="ph"><div class="roman">${romanDate()}</div>${syncDot()}</header>
    <div class="hello"><div class="eyebrow">${esc(fmtDate(new Date()))}</div>
      <p class="serif muted" style="font-size:19px;font-style:italic;margin:10px 0 -2px">${g.hi}</p>
      <h1 class="display">${g.line}</h1></div>
    ${glance(d)}
    ${quoteCard(quoteOfDay())}
    ${evening ? eveningCard(d) : morningCard(d)}
    ${moriStrip()}
    ${disciplinesCard(d)}
    ${reflectCard(d)}
    ${challengeMini()}
    ${evening ? morningCard(d) : eveningCard(d)}
    <div class="meander" style="margin:26px auto 0;width:120px"></div>
  `;
}

/* ============================================================
   NOTEBOOK
   ============================================================ */
const KINDS = { thought: "Thought", idea: "Idea", note: "Note", quote: "Quote" };

function highlight(text) {
  return esc(text).replace(/#[\p{L}\p{N}_-]+/gu, (t) => `<span class="tag">${t}</span>`);
}

function viewNotes() {
  const all = liveEntries();
  const tagCount = {};
  all.forEach((e) => tagsOf(e.text).forEach((t) => (tagCount[t] = (tagCount[t] || 0) + 1)));
  const tags = Object.entries(tagCount).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([t]) => t);
  const q = ui.q.trim().toLowerCase();
  let list = all.filter((e) => {
    if (ui.filter === "pinned" && !e.pinned) return false;
    if (KINDS[ui.filter] && e.kind !== ui.filter) return false;
    if (ui.filter.startsWith("#") && !tagsOf(e.text).includes(ui.filter)) return false;
    if (q && !e.text.toLowerCase().includes(q)) return false;
    return true;
  });
  list.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.c - a.c);
  const chip = (id, label) => `<button class="chip ${ui.filter === id ? "on" : ""}" data-act="filter" data-f="${esc(id)}">${esc(label)}</button>`;

  return `
    ${header("Hypomnemata", "Notebook", syncDot())}
    <section class="card capture">
      <textarea id="quick" rows="1" placeholder="Capture a thought, an idea… use #tags"></textarea>
      <div class="cap-foot">
        <div class="kinds">${Object.entries(KINDS).map(([k, v]) => `<button class="chip sm ${ui.kind === k ? "on" : ""}" data-act="kind" data-k="${k}">${v}</button>`).join("")}</div>
        <button class="send" data-act="quick-save" aria-label="Save">${I.send}</button>
      </div>
    </section>
    <div class="search">${I.search}<input class="input" id="search" type="search" placeholder="Search your notebook" value="${esc(ui.q)}"></div>
    <div class="scroller">${chip("all", `All · ${all.length}`)}${chip("pinned", "Pinned")}${chip("idea", "Ideas")}${chip("thought", "Thoughts")}${chip("note", "Notes")}${chip("quote", "Quotes")}${tags.map((t) => chip(t, t)).join("")}</div>
    <div id="notes-list">${notesList(list, all.length)}</div>
  `;
}
function notesList(list, total) {
  if (!total) return `<div class="empty">“Nothing is ours except time.”<br><span class="small" style="font-style:normal;font-family:var(--sans)">Your notebook is empty. Write the first thought above — or tap ＋ anywhere.</span></div>`;
  if (!list.length) return `<div class="empty">Nothing matches.</div>`;
  return `<div class="notes">${list.map((e) => `
    <button class="note k-${e.kind}" data-act="open-note" data-id="${e.id}">
      <div class="k"><span>${KINDS[e.kind] || "Note"}</span>${e.pinned ? `<span class="pin">●</span>` : ""}</div>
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
  requestAnimationFrame(() => { scrim.classList.add("show"); sheet.classList.add("show"); });
  onMount?.(sheet);
  // swipe down to close
  let y0 = null;
  sheet.addEventListener("touchstart", (e) => { y0 = sheet.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
  sheet.addEventListener("touchmove", (e) => { if (y0 != null && e.touches[0].clientY - y0 > 90) { y0 = null; closeSheet(); } }, { passive: true });
  return sheet;
}
function closeSheet(instant) {
  stopDictation();
  $$(".sheet, .scrim").forEach((el) => {
    if (instant) return el.remove();
    el.classList.remove("show");
    setTimeout(() => el.remove(), 350);
  });
  if (!instant && ui.sheetDirty) { ui.sheetDirty = false; setTimeout(rerender, 360); }
}

function captureSheet(prefill = "", kind = ui.kind) {
  let k = kind;
  const sheet = openSheet(`
    <div class="eyebrow">Capture</div>
    <textarea class="big" id="cap-text" placeholder="What's on your mind?">${esc(prefill)}</textarea>
    <div class="chips" id="cap-kinds">${Object.entries(KINDS).map(([x, v]) => `<button class="chip ${k === x ? "on" : ""}" data-k="${x}">${v}</button>`).join("")}</div>
    <div class="bar-row">
      ${speechOK() ? `<button class="ibtn mic" id="cap-mic" aria-label="Dictate">${I.mic}</button>` : "<span></span>"}
      <div class="row" style="flex:0 0 auto"><button class="btn ghost" id="cap-cancel">Cancel</button><button class="btn primary" id="cap-save">Keep it</button></div>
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
    if (saveEntry(ta.value, k)) { ui.sheetDirty = true; closeSheet(); toast("Kept in your notebook"); }
    else ta.focus();
  };
  $("#cap-mic", sheet)?.addEventListener("click", (e) => toggleDictation(ta, e.currentTarget));
}

function noteSheet(id) {
  const e = data.entries[id];
  if (!e) return;
  const sheet = openSheet(`
    <div class="row" style="justify-content:space-between"><div class="eyebrow" style="flex:0">${esc(KINDS[e.kind])}</div>
      <span class="tiny muted" style="flex:0;white-space:nowrap">${esc(new Date(e.c).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }))}</span></div>
    <textarea class="big" id="ed-text">${esc(e.text)}</textarea>
    <div class="chips" id="ed-kinds">${Object.entries(KINDS).map(([x, v]) => `<button class="chip ${e.kind === x ? "on" : ""}" data-k="${x}">${v}</button>`).join("")}</div>
    <div class="bar-row">
      <div class="icons">
        <button class="ibtn ${e.pinned ? "on" : ""}" id="ed-pin" aria-label="Pin">${I.pin}</button>
        <button class="ibtn" id="ed-share" aria-label="Share">${I.share}</button>
        <button class="ibtn" id="ed-del" aria-label="Delete" style="color:var(--mori)">${I.trash}</button>
      </div>
      <button class="btn primary" id="ed-done">Done</button>
    </div>`);
  const ta = $("#ed-text", sheet);
  const upd = (patch) => { data.entries[id] = { ...data.entries[id], ...patch, _t: Date.now() }; ui.sheetDirty = true; commit(); };
  ta.addEventListener("input", () => upd({ text: ta.value }));
  $("#ed-kinds", sheet).addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-k]"); if (!b) return;
    upd({ kind: b.dataset.k });
    $$("#ed-kinds .chip", sheet).forEach((c) => c.classList.toggle("on", c === b));
  });
  $("#ed-pin", sheet).onclick = (ev) => { upd({ pinned: !data.entries[id].pinned }); ev.currentTarget.classList.toggle("on"); buzz(); };
  $("#ed-share", sheet).onclick = () => shareText(data.entries[id].text);
  $("#ed-del", sheet).onclick = () => {
    if (!confirm("Delete this note?")) return;
    data.entries[id] = { id, del: true, c: e.c, _t: Date.now() };
    ui.sheetDirty = true; commit(); closeSheet(); toast("Deleted");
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
  rec.lang = navigator.language || "en-US";
  const base = ta.value ? ta.value.replace(/\s*$/, " ") : "";
  rec.onresult = (e) => {
    let txt = "";
    for (let i = 0; i < e.results.length; i++) txt += e.results[i][0].transcript;
    ta.value = base + txt;
  };
  rec.onend = () => { btn.classList.remove("on"); rec = null; };
  rec.onerror = () => toast("Dictation isn't available right now");
  try { rec.start(); btn.classList.add("on"); } catch { rec = null; }
}
function stopDictation() { try { rec?.stop(); } catch {} rec = null; }

/* ============================================================
   PRACTICE
   ============================================================ */
function viewPractice() {
  const logs = liveLogs().slice(0, 5);
  const ch = CHALLENGES[isoWeek() % CHALLENGES.length];
  return `
    ${header("Askesis", "Practice")}
    <p class="lead">Philosophy is an exercise, not a theory. Choose one.</p>
    <div class="tiles">
      <a class="tile wide dark" href="#tool/pause"><span class="glyph">${I.pause}</span><span><b>Pause</b><small>A strong emotion rising? Breathe, then examine the impression before you assent to it.</small></span></a>
      <a class="tile" href="#tool/control"><span class="glyph">${I.scales}</span><span><b>Dichotomy of control</b><small>Sort a worry into what is yours and what is not.</small></span></a>
      <a class="tile" href="#tool/above"><span class="glyph">${I.globe}</span><span><b>View from above</b><small>A guided zoom-out. Two minutes.</small></span></a>
      <a class="tile" href="#tool/mori"><span class="glyph">${I.hourglass}</span><span><b>Memento mori</b><small>Your life in weeks.</small></span></a>
      <a class="tile" href="#tool/challenge"><span class="glyph">${I.flame}</span><span><b>${esc(ch.t)}</b><small>This week's voluntary discomfort.</small></span></a>
      <a class="tile" href="#tool/principles"><span class="glyph">${I.column}</span><span><b>Principles</b><small>The thirteen pillars, with practices.</small></span></a>
      <a class="tile" href="#tool/quotes"><span class="glyph">${I.scroll}</span><span><b>Library</b><small>${QUOTES.length} passages · ${data.favs.ids.length} kept</small></span></a>
    </div>
    ${logs.length ? `<div class="rule"><span>Recent practice</span></div>
      <section class="card"><div class="history">${logs.map(logItem).join("")}</div></section>` : ""}
  `;
}
function logItem(l) {
  if (l.type === "pause") {
    return `<div class="h"><div class="dt">Pause · ${esc(l.emotion || "")} · ${rel(l.c)}</div>
      ${l.fact ? `<p>${esc(l.fact)}</p>` : ""}${l.response ? `<p><em>Response</em> ${esc(l.response)}</p>` : ""}</div>`;
  }
  return `<div class="h"><div class="dt">Dichotomy · ${rel(l.c)}</div><p>${esc(l.concern || "")}</p>
    ${l.action ? `<p><em>So I will</em> ${esc(l.action)}</p>` : ""}</div>`;
}

function viewTool(t) {
  const back = `<button class="back" data-act="back">${I.back} Practice</button>`;
  switch (t) {
    case "pause": return back + toolPause();
    case "control": return back + toolControl();
    case "above": return back + toolAbove();
    case "mori": return back + toolMori();
    case "challenge": return back + toolChallenge();
    case "principles": return back + toolPrinciples();
    case "quotes": return back + toolQuotes();
    default: return back + `<div class="empty">Not found.</div>`;
  }
}

/* ---------- Pause ---------- */
function toolPause() {
  const p = (ui.pause ||= { step: 0, emotion: "", fact: "", judgement: "", mine: null, response: "" });
  const steps = `<div class="steps">${[0, 1, 2, 3, 4].map((i) => `<i class="${i <= p.step ? "on" : ""}"></i>`).join("")}</div>`;
  let body = "";
  if (p.step === 0) {
    body = `<p class="lead center">First, breathe. Nothing needs to be decided in the next minute.</p>
      <div class="breath"><span class="ring"></span><span class="orb" id="orb"></span><span class="lbl" id="orb-l">Breathe in</span></div>
      <button class="btn primary block" data-act="pause-next">I am steadier — continue</button>`;
  } else if (p.step === 1) {
    body = `<p class="lead center">Name what you feel. Naming it puts a little distance between you and it.</p>
      <div class="chips" style="justify-content:center">${EMOTIONS.map((e) => `<button class="chip ${p.emotion === e ? "on" : ""}" data-act="pause-emo" data-e="${e}">${e}</button>`).join("")}</div>
      <div class="btns" style="justify-content:center"><button class="btn primary" data-act="pause-next" ${p.emotion ? "" : "disabled style='opacity:.4'"}>Continue</button></div>`;
  } else if (p.step === 2) {
    body = `<p class="lead center">“You are an impression, and not at all what you appear to be.” Separate the fact from the story.</p>
      <section class="card">
      <label class="field" style="margin:0"><span>What happened — the bare fact</span><textarea class="write" rows="1" data-pause="fact" placeholder="He did not reply to my message.">${esc(p.fact)}</textarea></label>
      <label class="field"><span>What I added to it</span><textarea class="write" rows="1" data-pause="judgement" placeholder="He doesn't respect me.">${esc(p.judgement)}</textarea></label>
      </section>
      <button class="btn primary block" data-act="pause-next">Continue</button>`;
  } else if (p.step === 3) {
    body = `<p class="lead center">Is this — the thing itself — up to you?</p>
      <div class="grid2"><button class="btn ${p.mine === true ? "accent" : ""}" data-act="pause-mine" data-m="1">Up to me</button><button class="btn ${p.mine === false ? "accent" : ""}" data-act="pause-mine" data-m="0">Not up to me</button></div>
      ${p.mine != null ? `<section class="card" style="margin-top:16px"><p class="serif" style="font-size:19px;font-style:italic;margin:0">${esc(PAUSE_REFRAMES[p.emotion] || "")}</p>
        <p class="small muted" style="margin:10px 0 0">${p.mine ? "Then act — calmly, and only on the part that is yours." : "Then let it go. Only your response belongs to you."}</p></section>
        <button class="btn primary block" data-act="pause-next">Continue</button>` : ""}`;
  } else {
    body = `<p class="lead center">What would the person you want to become do now?</p>
      <section class="card"><textarea class="write" rows="2" data-pause="response" placeholder="I will…">${esc(p.response)}</textarea></section>
      <div class="grid2"><button class="btn" data-act="pause-reset">Discard</button><button class="btn primary" data-act="pause-save">Keep this</button></div>`;
  }
  return header("Synkatathesis", "Pause") + steps + body;
}
function runBreath() {
  const orb = $("#orb"), lbl = $("#orb-l");
  if (!orb) return;
  const phases = [["in", "Breathe in", 4000], ["hold", "Hold", 4000], ["", "Breathe out", 6000]];
  let i = 0;
  const step = () => {
    if (!$("#orb")) return;
    const [cls, txt, ms] = phases[i % 3];
    orb.className = "orb " + cls;
    orb.style.transitionDuration = (cls === "hold" ? 0.2 : ms / 1000) + "s";
    lbl.textContent = txt;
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
    .map((it) => `<div class="item"><span data-act="ctl-move" data-i="${it.i}">${esc(it.t)}</span><button data-act="ctl-del" data-i="${it.i}" aria-label="Remove">×</button></div>`).join("");
  const past = liveLogs("control").slice(0, 8);
  return `${header("Prohairesis", "What is mine?")}
    <p class="lead">“Some things are within our power, while others are not.” Sort the parts of what troubles you.</p>
    <section class="card">
      <label class="field" style="margin:0"><span>What is troubling you?</span><textarea class="write" rows="1" data-ctl="concern" placeholder="The presentation on Friday…">${esc(c.concern)}</textarea></label>
      <label class="field"><span>Add a part of it</span><input class="input" id="ctl-item" placeholder="e.g. how well I prepare · what my boss thinks"></label>
      <div class="grid2" style="margin-top:10px"><button class="btn accent" data-act="ctl-add" data-m="1">Up to me</button><button class="btn" data-act="ctl-add" data-m="0">Not up to me</button></div>
      <div class="split"><div class="col mine"><h4>Up to me</h4>${col(true) || `<p class="tiny muted">My judgements, effort, words, actions.</p>`}</div>
        <div class="col"><h4>Not up to me</h4>${col(false) || `<p class="tiny muted">Others, outcomes, the past, reputation.</p>`}</div></div>
      <p class="tiny muted" style="margin-top:6px">Tap an item to move it to the other side.</p>
      <label class="field"><span>So I will…</span><textarea class="write" rows="1" data-ctl="action" placeholder="Focus my effort on…">${esc(c.action)}</textarea></label>
      <div class="btns"><button class="btn primary" data-act="ctl-save">Keep this</button><button class="btn ghost" data-act="ctl-reset">Clear</button></div>
    </section>
    ${past.length ? `<div class="rule"><span>Earlier</span></div><section class="card"><div class="history">${past.map((l) => `
      <div class="h"><div class="dt">${rel(l.c)}</div><p>${esc(l.concern)}</p>
      ${l.items?.length ? `<p><em>Mine:</em> ${esc(l.items.filter((x) => x.mine).map((x) => x.t).join(" · ") || "—")}</p><p><em>Not mine:</em> ${esc(l.items.filter((x) => !x.mine).map((x) => x.t).join(" · ") || "—")}</p>` : ""}
      ${l.action ? `<p><em>So I will</em> ${esc(l.action)}</p>` : ""}</div>`).join("")}</div></section>` : ""}`;
}

/* ---------- View from above ---------- */
function toolAbove() {
  const i = ui.above.i;
  const started = i >= 0;
  const zoom = started ? Math.max(0.15, 1 - i * 0.09) : 1;
  return `${header("Kosmos", "The view from above")}
    <div class="cosmos" data-act="${started ? "above-next" : "above-start"}">
      <div class="stars" style="transform:scale(${zoom})"></div>
      ${[1, 2, 3].map((n) => `<div class="orbit" style="width:${(started ? 60 + i * 26 : 40) * n}px;height:${(started ? 60 + i * 26 : 40) * n}px"></div>`).join("")}
      <p>${started ? esc(ABOVE_STEPS[i]) : "Rise above your life for a moment. Tap to begin."}</p>
      <div class="n">${started ? `${roman(i + 1)} / ${roman(ABOVE_STEPS.length)}` : "TWO MINUTES"}</div>
    </div>
    <p class="small muted center" style="margin-top:14px">${started ? "It moves on by itself. Tap to go faster." : "“Look at the multitude of human beings, their armies, farms, weddings, divorces, births, deaths…” — Meditations 7.48"}</p>`;
}
function aboveTick() {
  clearTimeout(ui.above.timer);
  if (ui.above.i >= ABOVE_STEPS.length - 1) {
    ui.above.timer = setTimeout(() => { ui.above.i = -1; if (route() === "tool/above") { render(); toast("Carry the view with you"); } }, 9000);
    return;
  }
  ui.above.timer = setTimeout(() => { ui.above.i++; if (route() === "tool/above") render(); }, 9000);
}

/* ---------- Memento mori ---------- */
function weeksLived() {
  const b = fromKey(data.profile.birth);
  return Math.max(0, Math.floor((Date.now() - b) / (7 * 864e5)));
}
function toolMori() {
  const p = data.profile;
  const form = `<section class="card"><div class="grid2">
      <label class="field" style="margin:0"><span>Born</span><input class="input" type="date" data-prof="birth" value="${esc(p.birth)}" max="${todayKey()}"></label>
      <label class="field" style="margin:0"><span>Expect</span><select class="input" data-prof="lifespan">${[70, 75, 80, 85, 90, 95, 100].map((n) => `<option ${+p.lifespan === n ? "selected" : ""} value="${n}">${n} years</option>`).join("")}</select></label>
    </div><p class="tiny muted" style="margin:10px 0 0">Stays private: only on your device and in your own data file.</p></section>`;
  if (!p.birth) {
    return `${header("Memento mori", "Your life in weeks")}
      <p class="lead">“It is not that we have a short time to live, but that we waste a lot of it.” Add your birth date to see every week of your life on one screen.</p>${form}`;
  }
  const lived = weeksLived(), total = Math.round(p.lifespan * 52.1775), left = Math.max(0, total - lived);
  const age = Math.floor(lived / 52.1775);
  return `${header("Memento mori", "Your life in weeks")}
    <div class="stat-row"><div class="stat"><b>${lived.toLocaleString()}</b><span>weeks lived</span></div>
      <div class="stat mori"><b>${left.toLocaleString()}</b><span>weeks may remain</span></div>
      <div class="stat acc"><b>${((lived / total) * 100).toFixed(1)}%</b><span>of ${p.lifespan} years</span></div></div>
    <section class="card" style="margin-top:14px;padding:16px">
      <div class="row tiny muted" style="justify-content:space-between"><span style="flex:0;white-space:nowrap">Each row is a year · each dot a week</span><span style="flex:0;white-space:nowrap">Age ${age}</span></div>
      <canvas class="life" id="life"></canvas>
    </section>
    <p class="lead center" style="margin-top:18px">This week is one of them. Spend it as you would wish to have spent it.</p>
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
  const w = isoWeek(), ch = CHALLENGES[w % CHALLENGES.length], nx = CHALLENGES[(w + 1) % CHALLENGES.length];
  const ws = weekStart();
  const days = [...Array(7)].map((_, i) => addDays(ws, i));
  const today = todayKey();
  return `${header(`Week ${roman(w)}`, esc(ch.t))}
    <p class="lead">${esc(ch.d)}</p>
    <section class="card"><div class="eyebrow" style="margin-bottom:12px">This week</div>
      <div class="virtues" style="grid-template-columns:repeat(7,1fr)">${days.map((d) => {
        const k = keyOf(d), on = !!day(k).challenge, future = k > today;
        return `<button class="virtue ${on ? "on" : ""}" data-act="challenge-day" data-k="${k}" ${future ? "disabled style='opacity:.35'" : ""}>
          <i>${on ? "✓" : "·"}</i><b>${d.toLocaleDateString(undefined, { weekday: "narrow" })}</b><small>${d.getDate()}</small></button>`;
      }).join("")}</div></section>
    <p class="small muted">“Set aside a certain number of days during which you shall be content with the scantiest and cheapest fare… and say to yourself: ‘Is this the condition that I feared?’” — Seneca</p>
    <div class="rule"><span>Next week</span></div>
    <section class="card flat" style="border-style:dashed"><b class="serif" style="font-size:19px">${esc(nx.t)}</b><p class="small muted" style="margin:4px 0 0">${esc(nx.d)}</p></section>`;
}

/* ---------- Principles ---------- */
function toolPrinciples() {
  return `${header("Dogmata", "Principles")}
    <p class="lead">Keep your principles ready to hand, as a surgeon keeps his instruments.</p>
    ${PRINCIPLES.map((p, i) => `<details class="card principle" ${i === 0 ? "open" : ""}>
      <summary><div><div class="eyebrow">${roman(i + 1)} · ${esc(p.lat)}</div><h3 class="h3">${esc(p.title)}</h3></div><span class="plus">${I.plus}</span></summary>
      <p class="line">${esc(p.line)}</p>
      <div class="body">${esc(p.body)}</div>
      <div class="practice"><b>Practice.</b> ${esc(p.practice)}</div>
      ${p.tool ? `<div class="btns"><a class="btn" href="#tool/${p.tool}">Open the exercise →</a></div>` : ""}
    </details>`).join("")}`;
}

/* ---------- Quotes library ---------- */
function toolQuotes() {
  const authors = [...new Set(QUOTES.map((q) => q.a))];
  const by = ui.quotesBy;
  const list = QUOTES.filter((q) => by === "all" || (by === "kept" ? isFav(q) : q.a === by));
  const chip = (id, l) => `<button class="chip ${by === id ? "on" : ""}" data-act="qby" data-a="${esc(id)}">${esc(l)}</button>`;
  return `${header("Bibliotheca", "Library")}
    <div class="scroller" style="margin-bottom:14px">${chip("all", "All")}${chip("kept", `♥ Kept · ${data.favs.ids.length}`)}${authors.map((a) => chip(a, a)).join("")}</div>
    <section class="card q-list">${list.map((q) => {
      const i = QUOTES.indexOf(q);
      return `<div class="q"><p>${esc(q.t)}</p><div class="by"><span><b style="color:var(--ink2)">${esc(q.a)}</b> · ${esc(q.s)}</span>
        <span class="icons"><button class="ibtn ${isFav(q) ? "on" : ""}" data-act="fav" data-i="${i}" aria-label="Keep">${I.heart}</button><button class="ibtn" data-act="share-q" data-i="${i}" aria-label="Share">${I.share}</button></span></div></div>`;
    }).join("") || `<div class="empty">Tap ♥ on a passage to keep it here.</div>`}</section>`;
}

/* ---------- Share a quote as an image ---------- */
async function shareQuoteImage(q) {
  try { await document.fonts.load("italic 500 60px Cormorant"); await document.fonts.load("600 30px Cormorant"); } catch {}
  const W = 1080, H = 1350;
  const cv = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const x = cv.getContext("2d");
  const dark = document.documentElement.dataset.theme === "dark";
  const bg = dark ? "#100f0d" : "#efebe3", ink = dark ? "#ede7db" : "#1c1a17", acc = dark ? "#c99a62" : "#94643a", mut = dark ? "#968e80" : "#7a7366";
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  x.strokeStyle = acc; x.globalAlpha = 0.35; x.lineWidth = 2; x.strokeRect(60, 60, W - 120, H - 120); x.globalAlpha = 1;
  x.fillStyle = acc; x.globalAlpha = 0.18; x.font = "600 360px Cormorant"; x.fillText("“", 90, 400); x.globalAlpha = 1;
  // wrap text
  let size = q.t.length > 170 ? 54 : q.t.length > 100 ? 64 : 76;
  x.font = `italic 500 ${size}px Cormorant`;
  const words = q.t.split(" "), lines = [];
  let line = "";
  for (const w of words) { const t = line ? line + " " + w : w; if (x.measureText(t).width > W - 240) { lines.push(line); line = w; } else line = t; }
  lines.push(line);
  const lh = size * 1.28, blockH = lines.length * lh;
  let y = (H - blockH) / 2 - 40;
  x.fillStyle = ink; x.textBaseline = "top";
  lines.forEach((l) => { x.fillText(l, 120, y); y += lh; });
  x.fillStyle = acc; x.fillRect(120, y + 40, 60, 2);
  x.font = "600 30px -apple-system, Segoe UI, Roboto, sans-serif"; x.fillStyle = ink;
  x.fillText(q.a.toUpperCase().split("").join(" "), 120, y + 70);
  x.font = "italic 500 34px Cormorant"; x.fillStyle = mut; x.fillText(q.s, 120, y + 112);
  x.font = "600 22px -apple-system, Segoe UI, Roboto, sans-serif"; x.fillStyle = mut; x.globalAlpha = 0.7;
  x.fillText("PROKOPTON", 120, H - 120); x.globalAlpha = 1;
  const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
  const file = new File([blob], "stoic-quote.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: `“${q.t}” — ${q.a}` }); } catch {}
  } else {
    const url = URL.createObjectURL(blob);
    openSheet(`<div class="eyebrow">Share</div><img class="share-canvas" src="${url}" alt="Quote card" style="margin-top:10px">
      <div class="btns"><a class="btn primary" href="${url}" download="stoic-quote.png">Save image</a><button class="btn" id="cp">Copy text</button></div>`,
      (s) => { $("#cp", s).onclick = () => shareText(`“${q.t}” — ${q.a}, ${q.s}`); });
  }
}
async function shareText(text) {
  if (navigator.share) { try { await navigator.share({ text }); return; } catch { return; } }
  try { await navigator.clipboard.writeText(text); toast("Copied"); } catch { toast("Couldn't copy"); }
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
    cells += k > today ? `<i style="opacity:.25"></i>` : `<i class="${lvl ? "l" + lvl : ""} ${k === today ? "today" : ""}" title="${k}"></i>`;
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
    ${header("Iter", "The path", `<a class="ph-act" href="#settings" aria-label="Settings">${I.gear}</a>`)}
    <section class="card rank">${laurel()}
      <div class="eyebrow">Your standing</div>
      <div class="name">${rank.name}</div><div class="en">${rank.en}</div>
      ${next ? `<div class="bar" style="max-width:220px;margin:16px auto 6px;background:var(--line)"><i style="background:var(--accent);width:${(((active - rank.at) / (next.at - rank.at)) * 100).toFixed(0)}%"></i></div>
        <div class="tiny muted">${next.at - active} more days of practice to ${next.name}</div>` : `<div class="tiny muted" style="margin-top:10px">The Sage is an ideal no one reaches. Keep walking.</div>`}
    </section>
    <div class="stat-row">
      <div class="stat acc"><b>${jStreak}</b><span>day journal streak</span></div>
      <div class="stat"><b>${active}</b><span>days practised</span></div>
      <div class="stat"><b>${notes}</b><span>notes & ideas</span></div>
    </div>
    <div class="rule"><span>Eighteen weeks</span></div>
    <section class="card"><div class="heat" style="grid-template-rows:repeat(7,1fr);grid-auto-flow:column;grid-template-columns:none;grid-auto-columns:1fr">${cells}</div>
      <div class="row tiny muted" style="margin-top:10px;justify-content:space-between"><span style="flex:0;white-space:nowrap">Morning · evening · disciplines</span><span style="flex:0;white-space:nowrap">Less <i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:var(--line)"></i> <i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:var(--accent)"></i> More</span></div></section>
    <div class="rule"><span>Last thirty days</span></div>
    <section class="card">
      <div class="eyebrow" style="margin-bottom:8px">Virtues practised</div>
      <div class="vbars">${Object.entries(vc).map(([k, n]) => `<div class="vb"><span>${VIRTUES[k].sym} ${VIRTUES[k].name}</span><span class="t"><i style="width:${(n / vmax) * 100}%"></i></span><b>${n}</b></div>`).join("")}</div>
      <div class="eyebrow" style="margin:18px 0 4px">Tranquility</div>
      ${calmChart(calm)}
    </section>
    ${hist.length ? `<div class="rule"><span>Commentarii</span></div>
    <section class="card"><div class="history">${hist.map(([k, d]) => `<div class="h"><div class="dt">${esc(fmtDate(fromKey(k), { weekday: "short", day: "numeric", month: "short" }))}${d.virtue ? " · " + VIRTUES[d.virtue].name : ""}</div>
      ${d.intention ? `<p><em>Intended</em> ${esc(d.intention)}</p>` : ""}
      ${d.review?.right ? `<p><em>Did well</em> ${esc(d.review.right)}</p>` : ""}
      ${d.review?.wrong ? `<p><em>Went wrong</em> ${esc(d.review.wrong)}</p>` : ""}
      ${d.review?.undone ? `<p><em>Left undone</em> ${esc(d.review.undone)}</p>` : ""}
      ${d.reflect ? `<p><em>Reflected</em> ${esc(d.reflect)}</p>` : ""}</div>`).join("")}</div></section>` : ""}
    <div class="btns" style="justify-content:center;margin-top:20px"><a class="btn" href="#settings">${I.gear} Settings & cloud save</a></div>
  `;
}
function calmChart(vals) {
  const pts = vals.map((v, i) => (v ? [i, v] : null)).filter(Boolean);
  if (pts.length < 2) return `<p class="small muted" style="margin:4px 0 0">Rate your tranquility in the evening review to see it here.</p>`;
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
  return `<button class="back" data-act="go" data-r="path">${I.back} Path</button>
    ${header("Ordo", "Settings")}
    <section class="card">
      <div class="eyebrow">You</div>
      <label class="field"><span>Name</span><input class="input" data-prof="name" value="${esc(p.name)}" placeholder="How should I greet you?" autocomplete="given-name"></label>
      <div class="grid2"><label class="field"><span>Born</span><input class="input" type="date" data-prof="birth" value="${esc(p.birth)}" max="${todayKey()}"></label>
      <label class="field"><span>Life expectancy</span><select class="input" data-prof="lifespan">${[70, 75, 80, 85, 90, 95, 100].map((n) => `<option ${+p.lifespan === n ? "selected" : ""} value="${n}">${n} years</option>`).join("")}</select></label></div>
      <div class="set-row" style="margin-top:12px"><div class="l"><b>Appearance</b><small>Marble by day, stone by night</small></div>
        <div class="seg">${["auto", "light", "dark"].map((t) => `<button class="${p.theme === t ? "on" : ""}" data-act="theme" data-t="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join("")}</div></div>
      <div class="set-row"><div class="l"><b>Opening memento</b><small>A short reminder when you open the app</small></div>
        <div class="seg">${[["on", true], ["off", false]].map(([l, v]) => `<button class="${(p.memento !== false) === v ? "on" : ""}" data-act="memento" data-v="${l}">${l[0].toUpperCase() + l.slice(1)}</button>`).join("")}</div></div>
    </section>

    <section class="card">
      <div class="card-h"><div><div class="eyebrow">Reminders</div><h2 class="h3">${I.bell.replace("<svg", '<svg style="width:20px;height:20px;color:var(--accent)"')} Morning & evening</h2></div></div>
      <p class="small" style="color:var(--ink2)">Web apps can't wake your phone on their own, so Prokopton puts two repeating reminders in your phone's calendar — each with a Stoic line and a link back here.</p>
      <div class="grid2"><label class="field"><span>Morning ritual</span><input class="input" type="time" data-prof="morning" value="${esc(p.morning)}"></label>
        <label class="field"><span>Evening review</span><input class="input" type="time" data-prof="evening" value="${esc(p.evening)}"></label></div>
      <div class="btns"><button class="btn primary" data-act="ics">Add to my calendar</button></div>
      <p class="tiny muted" style="margin:8px 0 0">On iPhone choose “Add All”; on Android open the file with Google Calendar.</p>
    </section>

    <section class="card">
      <div class="eyebrow">Daily disciplines</div>
      <div id="disc-edit">${data.disciplines.items.map((x) => `<div class="row" style="margin-top:8px"><input class="input" data-disc-name="${x.id}" value="${esc(x.name)}"><button class="ibtn" style="flex:0 0 38px;color:var(--mori)" data-act="disc-del" data-id="${x.id}" aria-label="Remove">${I.trash}</button></div>`).join("")}</div>
      <div class="row" style="margin-top:8px"><input class="input" id="disc-new" placeholder="New discipline, e.g. Meditate 10 min"><button class="btn" style="flex:0 0 auto" data-act="disc-add">Add</button></div>
    </section>

    ${syncCard(ready)}

    <section class="card">
      <div class="eyebrow">Your data</div>
      <div class="btns">
        <button class="btn" data-act="export-md">Notebook as Markdown</button>
        <button class="btn" data-act="export-json">Download backup</button>
        <label class="btn">Restore backup<input type="file" accept="application/json,.json" id="import" hidden></label>
      </div>
      <div class="btns"><button class="btn danger" data-act="erase">Erase this device</button></div>
    </section>
    <p class="center tiny muted" style="margin-top:24px">Prokopton — <i class="serif" style="font-size:14px">one who is making progress.</i></p>`;
}

function syncCard(ready) {
  if (ready) {
    const st = { ok: "Up to date", busy: "Saving…", err: "Problem", off: "Connected" }[syncState.status] || "Connected";
    return `<section class="card">
      <div class="card-h"><div><div class="eyebrow">Cloud save</div><h2 class="h3">GitHub</h2></div><span class="badge ${syncState.status === "ok" ? "done" : ""}">${st}</span></div>
      <p class="small" style="color:var(--ink2);margin:0">Saving to <code>${esc(sync.repo)}/${esc(sync.path)}</code>. Every change is committed automatically, and other devices connected to the same file stay in step.</p>
      ${syncState.publicRepo ? `<div class="note-box warn"><b>This repository is public.</b> Anyone can read your journal. On GitHub: repo → Settings → Change visibility → Private.</div>` : ""}
      ${syncState.status === "err" ? `<div class="note-box warn">${esc(syncState.msg)}</div>` : ""}
      <div class="btns"><button class="btn primary" data-act="sync-now">Sync now</button>
        <a class="btn" href="https://github.com/${esc(sync.repo)}/blob/HEAD/${esc(sync.path)}" target="_blank" rel="noopener">Open file ↗</a>
        <button class="btn ghost" data-act="sync-off">Disconnect</button></div>
    </section>`;
  }
  return `<section class="card">
    <div class="eyebrow">Cloud save</div><h2 class="h3">Keep your journal in your own GitHub</h2>
    <p class="small" style="color:var(--ink2)">Right now everything lives only on this device. Connect a <b>private</b> GitHub repository and every entry is saved to a JSON file there — backed up, versioned, and the same on all your devices.</p>
    <ol class="steps-list">
      <li><a href="https://github.com/new?name=prokopton-data&visibility=private&description=My%20Prokopton%20journal" target="_blank" rel="noopener">Create a private repo</a> named <code>prokopton-data</code>.</li>
      <li><a href="https://github.com/settings/personal-access-tokens/new?name=Prokopton&description=Prokopton%20journal%20sync&contents=write" target="_blank" rel="noopener">Create a fine-grained token</a>: <i>Repository access</i> → Only select repositories → <code>prokopton-data</code>; <i>Permissions</i> → Contents → <b>Read and write</b>. Generate and copy it.</li>
      <li>Paste it below.</li>
    </ol>
    <label class="field"><span>Repository</span><input class="input" id="gh-repo" value="${esc(sync.repo || "prokopton-data")}" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="prokopton-data or user/prokopton-data"></label>
    <label class="field"><span>Token</span><input class="input" id="gh-token" type="password" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></label>
    <div class="btns"><button class="btn primary" data-act="sync-connect">Connect & save</button></div>
    <p class="tiny muted" id="gh-msg" style="margin:10px 0 0">The token stays in this browser only. It is never written into your data file.</p>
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
  const fold = (line) => line.match(/.{1,60}/gu).join("\r\n ");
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
    ev("morning", p.morning || "07:00", "☀ Mane — morning ritual", "Choose today's virtue. Set your intention. Foresee what may go wrong.\n“At dawn, tell yourself: I am rising to do the work of a human being.” — Marcus Aurelius", "#today"),
    ev("evening", p.evening || "21:30", "☾ Vespera — evening review", "What did I do well? Where did I go wrong? What duty did I leave undone?\n“Let us balance life's books each day.” — Seneca", "#today"),
    "END:VCALENDAR",
  ].join("\r\n");
}

/* ---------- Markdown export ---------- */
function exportMarkdown() {
  const lines = ["# Prokopton — Notebook", "", `_Exported ${new Date().toLocaleString()}_`, ""];
  const es = liveEntries().sort((a, b) => b.c - a.c);
  if (es.length) {
    lines.push("## Notes & ideas", "");
    for (const e of es) lines.push(`### ${KINDS[e.kind] || "Note"} · ${new Date(e.c).toLocaleString()}${e.pinned ? " · pinned" : ""}`, "", e.text, "");
  }
  const ds = Object.entries(data.days).filter(([, d]) => dayActive(d)).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  if (ds.length) {
    lines.push("## Journal", "");
    for (const [k, d] of ds) {
      lines.push(`### ${k}${d.virtue ? ` · ${VIRTUES[d.virtue].name}` : ""}`, "");
      if (d.intention) lines.push(`- **Intention:** ${d.intention}`);
      if (d.premed) lines.push(`- **Premeditatio:** ${d.premed}`);
      if (d.reflect) lines.push(`- **Reflection:** ${d.reflect}`);
      if (d.review?.right) lines.push(`- **Did well:** ${d.review.right}`);
      if (d.review?.wrong) lines.push(`- **Went wrong:** ${d.review.wrong}`);
      if (d.review?.undone) lines.push(`- **Left undone:** ${d.review.undone}`);
      if (d.gratitude) lines.push(`- **Grateful for:** ${d.gratitude}`);
      if (d.calm) lines.push(`- **Tranquility:** ${d.calm}/5`);
      lines.push("");
    }
  }
  download(`prokopton-notebook-${todayKey()}.md`, lines.join("\n"), "text/markdown");
}

/* ============================================================
   Theme
   ============================================================ */
function applyTheme() {
  let t = data.profile.theme || "auto";
  if (t === "auto") t = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.dataset.theme = t;
  $('meta[name="theme-color"]').setAttribute("content", t === "dark" ? "#100f0d" : "#efebe3");
}
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => { if (data.profile.theme === "auto") { applyTheme(); if (route() === "tool/mori") drawLife(); } });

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
  if (!el) return;
  const a = el.dataset.act;
  const d = day();
  switch (a) {
    case "go": go(el.dataset.r); break;
    case "back": history.length > 1 ? history.back() : go("practice"); break;
    case "capture": captureSheet(); break;
    case "fold": {
      const id = el.dataset.id, isFolded = !!el.closest(".fold");
      ui.open[id] = isFolded; buzz(4); rerender();
      if (isFolded) setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
      break;
    }
    case "jump": {
      const id = el.dataset.id;
      if (id === "morning" || id === "evening") ui.open[id] = true;
      rerender();
      setTimeout(() => {
        const t = document.getElementById(id);
        if (!t) return;
        window.scrollTo({ top: t.getBoundingClientRect().top + window.scrollY - 14, behavior: "smooth" });
        if (id === "reflect" && !t.querySelector("textarea").value) t.querySelector("textarea").focus({ preventScroll: true });
      }, 40);
      break;
    }

    // Today
    case "virtue": setDay({ virtue: d.virtue === el.dataset.v ? null : el.dataset.v }); buzz(); rerender(); break;
    case "disc": {
      const disc = { ...(d.disc || {}) };
      disc[el.dataset.id] = !disc[el.dataset.id];
      setDay({ disc }); buzz(disc[el.dataset.id] ? 14 : 6);
      if (disc[el.dataset.id] && data.disciplines.items.every((x) => disc[x.id])) toast("All disciplines kept today. Well done.");
      rerender(); break;
    }
    case "vpract": { const v = { ...(d.virtues || {}) }; v[el.dataset.v] = !v[el.dataset.v]; setDay({ virtues: v }); buzz(); rerender(); break; }
    case "calm": setDay({ calm: +el.dataset.n === d.calm ? null : +el.dataset.n }); buzz(); rerender(); break;
    case "challenge-today": setDay({ challenge: !d.challenge }); buzz(); rerender(); break;
    case "challenge-day": { const k = el.dataset.k; setDay({ challenge: !day(k).challenge }, k); buzz(); rerender(); break; }
    case "fav-today": toggleFav(quoteOfDay()); rerender(); break;
    case "next-quote": ui.quoteShift++; rerender(); break;
    case "share-quote": shareQuoteImage(quoteOfDay()); break;

    // Notebook
    case "quick-save": {
      const ta = $("#quick");
      if (saveEntry(ta.value, ui.kind)) { ta.value = ""; toast("Kept in your notebook"); ta.blur(); ui.deferredRender = false; rerender(); }
      else ta.focus();
      break;
    }
    case "kind": ui.kind = el.dataset.k; $$('[data-act="kind"]').forEach((c) => c.classList.toggle("on", c === el)); break;
    case "filter": ui.filter = el.dataset.f; rerender(); break;
    case "open-note": noteSheet(el.dataset.id); break;

    // Library
    case "qby": ui.quotesBy = el.dataset.a; rerender(); break;
    case "fav": toggleFav(QUOTES[+el.dataset.i]); el.classList.toggle("on"); break;
    case "share-q": shareQuoteImage(QUOTES[+el.dataset.i]); break;

    // Pause
    case "pause-next": if (el.disabled) break; ui.pause.step++; stopTimers(); render(); break;
    case "pause-emo": ui.pause.emotion = el.dataset.e; buzz(); render(); break;
    case "pause-mine": ui.pause.mine = el.dataset.m === "1"; buzz(); render(); break;
    case "pause-reset": ui.pause = null; go("practice"); break;
    case "pause-save": {
      const p = ui.pause, id = uid();
      data.logs[id] = { id, type: "pause", emotion: p.emotion, fact: p.fact, judgement: p.judgement, mine: p.mine, response: p.response, c: Date.now(), _t: Date.now() };
      commit(); ui.pause = null; toast("Kept. Return to the world calmly."); go("practice"); break;
    }

    // Control
    case "ctl-add": {
      const inp = $("#ctl-item"), t = inp.value.trim();
      if (!t) { inp.focus(); break; }
      ui.control.items.push({ t, mine: el.dataset.m === "1" });
      render(); $("#ctl-item")?.focus(); break;
    }
    case "ctl-move": { const it = ui.control.items[+el.dataset.i]; it.mine = !it.mine; buzz(); render(); break; }
    case "ctl-del": ui.control.items.splice(+el.dataset.i, 1); render(); break;
    case "ctl-reset": ui.control = null; render(); break;
    case "ctl-save": {
      const c = ui.control;
      if (!c.concern.trim() && !c.items.length) { toast("Write what troubles you first"); break; }
      const id = uid();
      data.logs[id] = { id, type: "control", concern: c.concern, items: c.items, action: c.action, c: Date.now(), _t: Date.now() };
      commit(); ui.control = null; toast("Kept. Focus on what is yours."); render(); break;
    }

    // Above
    case "above-start": ui.above.i = 0; render(); break;
    case "above-next": if (ui.above.i < ABOVE_STEPS.length - 1) { ui.above.i++; render(); } break;

    // Settings
    case "theme": setProfile({ theme: el.dataset.t }); applyTheme(); rerender(); break;
    case "memento": setProfile({ memento: el.dataset.v === "on" }); rerender(); break;
    case "ics": download("prokopton-reminders.ics", buildICS(), "text/calendar"); toast("Open the file to add the reminders"); break;
    case "disc-add": {
      const inp = $("#disc-new"), name = inp.value.trim();
      if (!name) { inp.focus(); break; }
      data.disciplines = { items: [...data.disciplines.items, { id: "d" + uid(), name }], _t: Date.now() };
      commit(); rerender(); break;
    }
    case "disc-del":
      if (!confirm("Remove this discipline? Past check-ins are kept.")) break;
      data.disciplines = { items: data.disciplines.items.filter((x) => x.id !== el.dataset.id), _t: Date.now() };
      commit(); rerender(); break;
    case "export-json": download(`prokopton-backup-${todayKey()}.json`, JSON.stringify(data, null, 1)); break;
    case "export-md": exportMarkdown(); break;
    case "erase":
      if (confirm("Erase everything Prokopton stored on this device? (Your GitHub copy, if any, is not touched.)") && confirm("Are you certain?")) {
        localStorage.removeItem("prokopton.data.v1"); localStorage.removeItem("prokopton.sync.v1");
        location.hash = ""; location.reload();
      }
      break;
    case "sync-connect": connectGitHub(); break;
    case "sync-now": syncNow(true); break;
    case "sync-off":
      if (confirm("Disconnect GitHub on this device? Your journal stays here and in the GitHub file.")) {
        sync = { ...sync, token: "" }; S.saveSync(sync); syncState.status = "off"; rerender();
      }
      break;
  }
});

document.addEventListener("input", (e) => {
  const el = e.target;
  if (el.dataset.day) setDay({ [el.dataset.day]: el.value });
  else if (el.dataset.review) setDay({ review: { ...(day().review || {}), [el.dataset.review]: el.value } });
  else if (el.dataset.pause && ui.pause) ui.pause[el.dataset.pause] = el.value;
  else if (el.dataset.ctl && ui.control) ui.control[el.dataset.ctl] = el.value;
  else if (el.dataset.discName) {
    data.disciplines = { items: data.disciplines.items.map((x) => (x.id === el.dataset.discName ? { ...x, name: el.value } : x)), _t: Date.now() };
    commit();
  } else if (el.id === "search") {
    ui.q = el.value;
    const host = $("#notes-list");
    if (host) { // update the list without losing focus
      const tmp = document.createElement("div");
      tmp.innerHTML = viewNotes();
      host.innerHTML = $("#notes-list", tmp).innerHTML;
    }
  }
  if (el.dataset.day || el.dataset.review) refreshBadges();
});

document.addEventListener("change", (e) => {
  const el = e.target;
  if (el.dataset.prof) {
    const v = el.dataset.prof === "lifespan" ? +el.value : el.value;
    setProfile({ [el.dataset.prof]: v });
    if (["birth", "lifespan"].includes(el.dataset.prof) && route() === "tool/mori") render();
  }
  if (el.id === "import" && el.files[0]) {
    el.files[0].text().then((txt) => {
      try {
        const incoming = S.importData(JSON.parse(txt));
        data = S.merge(data, incoming);
        commit(); applyTheme(); render(); toast("Backup restored and merged");
      } catch (err) { toast(err.message || "Couldn't read that file"); }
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
  const g = $(".glance");
  if (g) g.outerHTML = glance(d);
  const m = $('[data-badge="morning"]'), ev = $('[data-badge="evening"]');
  if (m && morningDone(d)) { m.textContent = "Done"; m.className = "badge done"; }
  if (ev && eveningDone(d)) { ev.textContent = "Done"; ev.className = "badge done"; }
}

function stopTimers() {
  clearTimeout(ui.breathTimer);
  clearTimeout(ui.above.timer);
}
function afterRender(base, sub) {
  if (base === "tool" && sub === "pause" && ui.pause?.step === 0) runBreath();
  if (base === "tool" && sub === "mori") drawLife();
  if (base === "tool" && sub === "above" && ui.above.i >= 0) aboveTick();
  if (base !== "tool" || sub !== "above") ui.above.i = -1;
}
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
          data = merged;
          S.saveLocal(data);
          applyTheme();
          rerender();
        }
        if (!remote || S.canonical(merged) !== S.canonical(remote)) {
          try { syncState.sha = await S.push(sync, data, sha); }
          catch (e) { if (e.conflict) continue; throw e; }
        }
        break;
      }
      syncState.pending = false;
      syncState.status = "ok"; syncState.msg = "Saved to GitHub " + new Date().toLocaleTimeString();
      if (manual) toast("In sync with GitHub");
    } catch (e) {
      syncState.status = "err";
      syncState.msg = navigator.onLine ? e.message : "You're offline — changes are kept here and will sync later.";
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
  const msg = (t, bad) => { const m = $("#gh-msg"); if (m) { m.textContent = t; m.style.color = bad ? "var(--mori)" : ""; } };
  let repo = $("#gh-repo").value.trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/+$/, "");
  const token = $("#gh-token").value.trim();
  if (!token) return msg("Paste your token first.", true);
  if (!repo) return msg("Enter the repository name.", true);
  msg("Checking with GitHub…");
  try {
    if (!repo.includes("/")) repo = `${await S.whoAmI(token)}/${repo}`;
    const info = await S.repoInfo(token, repo);
    syncState.publicRepo = !info.private;
    sync = { repo, path: S.DEFAULT_PATH, token };
    S.saveSync(sync);
    await syncNow();
    if (syncState.status === "ok") toast("Connected — your journal is saved to GitHub");
    rerender();
  } catch (e) {
    msg(e.message, true);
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
  const el = document.createElement("div");
  el.className = "memento";
  el.innerHTML = `<div><div class="m-ey">Memento mori</div><p>${esc(MEMENTOS[Math.floor(Math.random() * MEMENTOS.length)])}</p><div class="meander"></div></div>`;
  el.onclick = () => el.remove();
  document.body.append(el);
  setTimeout(() => el.remove(), 3600);
}

["gesturestart", "gesturechange", "gestureend"].forEach((t) => document.addEventListener(t, (e) => e.preventDefault(), { passive: false }));
document.addEventListener("touchmove", (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
window.addEventListener("wheel", (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });

applyTheme();
render();
memento();
if (S.syncReady(sync)) {
  syncNow();
  S.repoInfo(sync.token, sync.repo).then((r) => { syncState.publicRepo = !r.private; }).catch(() => {});
}
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
