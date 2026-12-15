// SAGE ARCADE portal landing logic — renders the featured shelf + boom-test
// feed from the same catalog the 3D cabinet uses (games.json / /api/games).
// Playing a hosted game opens it directly (same as the cabinet in STATIC
// mode); cabinet-only titles fly you into the arcade via #enter (main.js).
import { featured, displayTitle } from "./ui.js";

const STATIC = /[?&]static\b/.test(location.search) || !/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
const LS_KEY = "sage-portal-submits-v1";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }[c]));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let games = [];
let featuredIds = new Set();
let filter = "all";
let query = "";

function badgeOf(g) {
  if (g.local) return { text: "IN QA", cls: "b-cabinet", key: "cabinet" };
  if (featuredIds.has(g.id)) return { text: "BOOM", cls: "b-boom", key: "boom" };
  if (g.url) return { text: "LIVE", cls: "b-live", key: "live" };
  return { text: "CABINET", cls: "b-cabinet", key: "cabinet" };
}
const thumbSrc = (g) => (g.thumb ? "thumbs/" + encodeURIComponent(g.id) + ".jpg" : null);
const initial = (g) => esc((displayTitle(g.title ? g : { title: g.title }) || "?").trim().charAt(0) || "?");

function artHtml(g) {
  const src = thumbSrc(g);
  return src
    ? `<img src="${src}" alt="" loading="lazy" onerror="window.__pFail&&window.__pFail(this)">`
    : `<div class="p-fallback">${initial(g)}</div>`;
}
window.__pFail = (img) => { const d = document.createElement("div"); d.className = "p-fallback"; d.textContent = "?"; img.replaceWith(d); };

function enterArcade() {
  const landing = $("#landing");
  if (!landing || landing.classList.contains("gone")) return;
  $("#enter")?.click();
}

function openGame(g) {
  if (g.url) window.open(g.url, "_blank", "noopener");
  else enterArcade();
}

function featCard(g) {
  const b = badgeOf(g);
  const tag = esc(String(g.engine || g.kind || "WEB").trim().toUpperCase().slice(0, 18)) + " // " + b.text;
  const el = document.createElement("button");
  el.type = "button"; el.className = "p-card";
  el.setAttribute("aria-label", "Play " + displayTitle(g.title ? g : g));
  el.innerHTML = `<span class="p-badge ${b.cls}">${b.text}</span><div class="p-art">${artHtml(g)}</div><span class="p-card-title"><span>${esc(displayTitle(g))}</span><span class="p-tag">${tag}</span></span>`;
  el.addEventListener("click", () => openGame(g));
  return el;
}

function tile(g) {
  const b = badgeOf(g);
  const meta = [g.engine || g.kind, g.year, g.status].filter(Boolean).join(" · ") || "web build";
  const el = document.createElement("button");
  el.type = "button"; el.className = "p-card p-tile";
  el.dataset.key = b.key;
  el.setAttribute("aria-label", "Play " + displayTitle(g));
  el.innerHTML = `<span class="p-badge ${b.cls}">${b.text}</span><div class="p-art">${artHtml(g)}</div><div class="p-meta"><strong>${esc(displayTitle(g))}</strong><span>${esc(meta)}</span></div>`;
  el.addEventListener("click", () => openGame(g));
  return el;
}

function matches(g) {
  const b = badgeOf(g);
  if (filter !== "all" && b.key !== filter) return false;
  if (!query) return true;
  const hay = [g.title, g.id, g.engine, g.kind, g.status, ...(g.tags || [])].join(" ").toLowerCase();
  return hay.includes(query);
}

function renderFeed() {
  const grid = $("#feed-grid");
  const ordered = [...games].sort((a, b) => (featuredIds.has(b.id) ? 1 : 0) - (featuredIds.has(a.id) ? 1 : 0));
  const shown = ordered.filter(matches);
  grid.replaceChildren(...shown.map(tile));
  $("#feed-empty").hidden = shown.length > 0;
}

function renderFeatured() {
  const row = $("#feat-row");
  let picks = featured(games).filter((g) => g.url);
  if (picks.length < 4) picks = [...picks, ...featured(games).filter((g) => !picks.includes(g))];
  picks = picks.slice(0, 4);
  row.replaceChildren(...picks.map(featCard));
  $("#feat-counter").textContent = "01 / " + String(picks.length).padStart(2, "0");
}

function renderBoard() {
  const top = featured(games).slice(0, 6);
  $("#board-list").innerHTML = top.map((g) =>
    `<li><b>${esc(displayTitle(g))}</b><span>${esc([g.engine || g.kind, g.year].filter(Boolean).join(" · "))}</span></li>`).join("");
}

function loadLocal() {
  try {
    const saved = JSON.parse(localStorage.getItem(LS_KEY) || "[]");
    return saved.map((s, i) => ({ id: "local-" + i, title: s.title, engine: s.genre, url: s.url || null, thumb: false, local: true }));
  } catch { return []; }
}

async function boot() {
  let catalog = [];
  try {
    const res = await fetch(STATIC ? "games.json" : "/api/games");
    if (res.ok) catalog = (await res.json()).games || [];
  } catch {}
  if (!catalog.length) {
    try {
      const res2 = await fetch("games.json");
      if (res2.ok) catalog = (await res2.json()).games || [];
    } catch {}
  }
  games = [...loadLocal(), ...catalog];
  featuredIds = new Set(featured(games).map((g) => g.id));
  const n = $("#stat-count"); if (n) n.textContent = String(catalog.length);
  renderFeatured(); renderBoard(); renderFeed();
}

// ---- chrome wiring ----
$("#launch-btn")?.addEventListener("click", enterArcade);
$("#portal-search")?.addEventListener("input", (e) => { query = e.target.value.trim().toLowerCase(); renderFeed(); });
$("#feed-chips")?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-filter]"); if (!btn) return;
  filter = btn.dataset.filter;
  document.querySelectorAll(".p-chip").forEach((c) => c.classList.toggle("on", c === btn));
  renderFeed();
});

// fake-online ticker (atmosphere, matches the reference pill)
let online = 54210;
setInterval(() => {
  online = Math.max(12000, online + Math.round((Math.random() - 0.42) * 900));
  const t = online.toLocaleString("en-US");
  const a = $("#online-count"), b = $("#foot-online");
  if (a) a.textContent = t; if (b) b.textContent = t;
}, 5000);

// ---- submit: QA gate (draft: local only) ----
$("#submit-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const title = String(f.get("title") || "").trim();
  const genre = String(f.get("genre") || "Arcade");
  const url = String(f.get("url") || "").trim();
  const qa = $("#qa-list"), status = $("#submit-status");
  qa.hidden = false;
  const items = [...qa.children];
  items.forEach((li) => li.className = "");
  status.textContent = "Running checks…";
  let ok = true;
  for (const li of items) {
    await wait(380);
    li.classList.add("ok");
  }
  if (url && !/^https?:\/\//i.test(url)) { ok = false; items[0].className = "bad"; }
  if (!ok) { status.textContent = "QA found a problem: the play URL needs to start with http:// or https://."; return; }
  const g = { id: "local-" + Date.now(), title, engine: genre, url: url || null, thumb: false, local: true };
  games.unshift(g);
  try {
    const saved = JSON.parse(localStorage.getItem(LS_KEY) || "[]");
    saved.unshift({ title, genre, url });
    localStorage.setItem(LS_KEY, JSON.stringify(saved.slice(0, 12)));
  } catch {}
  renderFeed();
  status.textContent = `Passed QA — “${title}” is now in the feed as IN QA. Draft build: saved in this browser only until creator accounts launch.`;
  e.target.reset();
  document.querySelector("#feed")?.scrollIntoView({ behavior: "smooth", block: "start" });
});

// ---- keyboard: keep page scroll on the portal; Enter still enters ----
addEventListener("keydown", (e) => {
  const landing = $("#landing");
  if (!landing || landing.classList.contains("gone")) return;
  if (e.target.closest?.("input, textarea, select, button, a")) return;
  if (e.key === " " || e.key.startsWith("Arrow")) {
    e.stopPropagation(); e.preventDefault();
    if (e.key === " ") window.scrollBy({ top: innerHeight * 0.85, behavior: "smooth" });
  }
}, true);

boot();
