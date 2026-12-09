// Storage. Data lives in localStorage and, optionally, in a JSON file in a
// private GitHub repository of your own, so it is the same on every device.

import { DEFAULT_DISCIPLINES } from "./wisdom.js";

const KEY = "prokopton.data.v1";
const SYNC_KEY = "prokopton.sync.v1"; // token + repo — stays in this browser, never synced
export const DEFAULT_PATH = "prokopton.json";

export function emptyData() {
  return {
    app: "Prokopton",
    version: 1,
    updatedAt: 0,
    profile: { name: "", birth: "", lifespan: 80, theme: "auto", morning: "07:00", evening: "21:30", _t: 0 },
    disciplines: { items: DEFAULT_DISCIPLINES.map((d) => ({ ...d })), _t: 0 },
    favs: { ids: [], _t: 0 },
    days: {},    // "YYYY-MM-DD" -> { intention, premed, virtue, review:{wrong,right,undone}, virtues:{}, calm, disc:{}, challenge, _t }
    entries: {}, // id -> { id, kind, text, pinned, c, _t, del }
    logs: {},    // id -> { id, type: "control" | "pause", ..., c, _t, del }
  };
}

function normalise(d) {
  const b = emptyData();
  if (!d || typeof d !== "object") return b;
  return {
    ...b,
    ...d,
    profile: { ...b.profile, ...(d.profile || {}) },
    disciplines: d.disciplines?.items ? d.disciplines : b.disciplines,
    favs: d.favs?.ids ? d.favs : b.favs,
    days: d.days || {},
    entries: d.entries || {},
    logs: d.logs || {},
  };
}

export function loadData() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return normalise(JSON.parse(raw));
  } catch (e) {
    console.warn("load failed", e);
  }
  return emptyData();
}

export function saveLocal(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    console.warn("save failed", e);
    return false;
  }
}

export function importData(obj) {
  if (!obj || obj.app !== "Prokopton") throw new Error("This isn't a Prokopton backup file.");
  return normalise(obj);
}

// Merge two copies: every day, note and log keeps whichever version was edited last.
// Deleted notes are kept as small "deleted" markers so a deletion syncs too.
export function merge(a, b) {
  a = normalise(a);
  b = normalise(b);
  const byTime = (x, y) => {
    const out = { ...x };
    for (const [k, v] of Object.entries(y)) if (!out[k] || (v?._t || 0) > (out[k]?._t || 0)) out[k] = v;
    return out;
  };
  const newer = (x, y) => ((y?._t || 0) > (x?._t || 0) ? y : x);
  return {
    ...a,
    updatedAt: Math.max(a.updatedAt || 0, b.updatedAt || 0),
    profile: newer(a.profile, b.profile),
    disciplines: newer(a.disciplines, b.disciplines),
    favs: newer(a.favs, b.favs),
    days: byTime(a.days, b.days),
    entries: byTime(a.entries, b.entries),
    logs: byTime(a.logs, b.logs),
  };
}

// Stable string for change detection (sorted keys, ignores updatedAt).
export function canonical(obj) {
  const sort = (v) =>
    Array.isArray(v) ? v.map(sort) : v && typeof v === "object"
      ? Object.fromEntries(Object.keys(v).filter((k) => k !== "updatedAt").sort().map((k) => [k, sort(v[k])]))
      : v;
  return JSON.stringify(sort(obj));
}

/* ---------------- GitHub file sync ---------------- */

export function loadSync() {
  const base = { repo: "", path: DEFAULT_PATH, token: "" };
  try {
    return { ...base, ...JSON.parse(localStorage.getItem(SYNC_KEY) || "{}") };
  } catch {
    return base;
  }
}
export function saveSync(s) {
  try { localStorage.setItem(SYNC_KEY, JSON.stringify(s)); } catch {}
}
export function syncReady(s) {
  return !!(s.token && s.path && /^[\w.-]+\/[\w.-]+$/.test(s.repo));
}

function b64encode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function b64decode(b64) {
  const bin = atob(b64.replace(/\n/g, ""));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

async function api(token, path, opts = {}) {
  return fetch("https://api.github.com" + path, {
    cache: "no-store",
    ...opts,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      ...(opts.body ? { "Content-Type": "application/json" } : {}),
    },
  });
}
const filePath = (s) => `/repos/${s.repo}/contents/${s.path.split("/").map(encodeURIComponent).join("/")}`;

async function errText(res) {
  let msg = `GitHub ${res.status}`;
  try { const j = await res.json(); if (j.message) msg += `: ${j.message}`; } catch {}
  if (res.status === 401) msg += " — the key was not accepted";
  if (res.status === 403 || res.status === 404) msg += " — check the repo name and that the key can read & write its contents";
  return msg;
}

// -> { data, sha } ; data is null if the file does not exist yet
export async function pull(s) {
  const res = await api(s.token, filePath(s));
  if (res.status === 404) {
    // Distinguish "no file yet" from "no access to the repo"
    const repo = await api(s.token, `/repos/${s.repo}`);
    if (!repo.ok) throw new Error(await errText(repo));
    return { data: null, sha: null };
  }
  if (!res.ok) throw new Error(await errText(res));
  const j = await res.json();
  return { data: JSON.parse(b64decode(j.content)), sha: j.sha };
}

export async function push(s, data, sha) {
  const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
  const body = { message: `Prokopton: journal update ${stamp}`, content: b64encode(JSON.stringify(data, null, 1)) };
  if (sha) body.sha = sha;
  const res = await api(s.token, filePath(s), { method: "PUT", body: JSON.stringify(body) });
  if (res.status === 409 || res.status === 422) {
    const e = new Error("conflict");
    e.conflict = true;
    throw e;
  }
  if (!res.ok) throw new Error(await errText(res));
  return (await res.json()).content.sha;
}

export async function whoAmI(token) {
  const res = await api(token, "/user");
  if (res.status === 401) throw new Error("GitHub did not accept this key. Copy it again — it starts with github_pat_.");
  if (!res.ok) throw new Error(`GitHub error ${res.status}`);
  return (await res.json()).login;
}

export async function repoInfo(token, repo) {
  const res = await api(token, `/repos/${repo}`);
  if (res.status === 401) throw new Error("GitHub did not accept this key. Copy it again — it starts with github_pat_.");
  if (res.status === 404) throw new Error(`Can't find "${repo}" with this key. Check the name, and that the key was given access to this repository.`);
  if (!res.ok) throw new Error(`GitHub error ${res.status}`);
  return res.json();
}
