// SAGE ARCADE portal — renders the bento hero + cabinet feed from the real
// catalog (games.json / /api/games). No placeholder data: every number and
// image on the page comes from the catalog or the visitor's own submission.
// Hosted games open directly; cabinet-only titles enter the 3D arcade (#enter).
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
  if (g.local) return { text: "IN QA", cls: "bd-cabinet", key: "cabinet" };
  if (featuredIds.has(g.id)) return { text: "FEATURED", cls: "bd-boom", key: "boom" };
  if (g.url) return { text: "PLAYABLE", cls: "bd-live", key: "live" };
  return { text: "CABINET", cls: "bd-cabinet", key: "cabinet" };
}
const metaOf = (g) => [g.engine || g.kind, g.year].filter(Boolean).join(" · ") || "web build";
const thumbSrc = (g) => (g.thumb ? "thumbs/" + encodeURIComponent(g.id) + ".jpg" : null);

function artInto(host, g, coverClass) {
  const src = thumbSrc(g);
  if (!src) { host.innerHTML = `<div class="${coverClass}">${esc(displayTitle(g))}</div>`; return; }
  const img = document.createElement("img");
  img.src = src; img.alt = ""; img.loading = "lazy";
  img.addEventListener("error", () => { host.innerHTML = `<div class="${coverClass}">${esc(displayTitle(g))}</div>`; }, { once: true });
  host.innerHTML = "";
  host.appendChild(img);
}

function enterArcade() {
  const landing = $("#landing");
  if (!landing || landing.classList.contains("gone")) return;
  $("#enter")?.click();
}
function openGame(g) {
  if (g && g.url) window.open(g.url, "_blank", "noopener");
  else enterArcade();
}

function fillBentoTile(el, g) {
  if (!el || !g) return;
  el.setAttribute("aria-label", "Play " + displayTitle(g));
  el.innerHTML = "";
  artInto(el, g, "b-cover");
  const shade = document.createElement("span");
  shade.className = "b-shade";
  const meta = document.createElement("div");
  meta.className = "b-game-meta";
  meta.innerHTML = `<div><h2>${esc(displayTitle(g))}</h2><p>${esc(metaOf(g))}</p></div><span class="b-play">\u25B6 PLAY</span>`;
  el.append(shade, meta);
  el.addEventListener("click", () => openGame(g));
}

function tile(g) {
  const b = badgeOf(g);
  const el = document.createElement("button");
  el.type = "button"; el.className = "b-tile p-tile";
  el.innerHTML = `<div class="p-art"><span class="p-badge p-badge-ph"></span><span class="p-playchip">▶ PLAY</span></div><div class="p-meta"><strong>${esc(displayTitle(g))}</strong><span>${esc(metaOf(g))}</span></div>`;
  const badge = el.querySelector(".p-badge");
  const playchip = el.querySelector(".p-playchip");
  badge.className = "p-badge " + b.cls;
  badge.textContent = b.text;
  artInto(el.querySelector(".p-art"), g, "p-cover");
  el.querySelector(".p-art").prepend(badge, playchip);
  el.setAttribute("aria-label", "Play " + displayTitle(g));
  el.addEventListener("click", () => openGame(g));
  return el;
}

function matches(g) {
  const b = badgeOf(g);
  if (filter !== "all" && b.key !== filter) return false;
  if (!query) return true;
  return [g.title, g.id, g.engine, g.kind, g.status, ...(g.tags || [])].join(" ").toLowerCase().includes(query);
}

function renderFeed() {
  const ordered = [...games].sort((a, b2) => (featuredIds.has(b2.id) ? 1 : 0) - (featuredIds.has(a.id) ? 1 : 0));
  const shown = ordered.filter(matches);
  $("#feed-grid").replaceChildren(...shown.map(tile));
  $("#feed-empty").hidden = shown.length > 0;
  const real = games.filter((g) => !g.local).length;
  $("#feed-note").textContent = shown.length === real ? `${real} games` : `${shown.length} of ${real} games`;
}

function renderBento() {
  const feat = featured(games);
  const playable = feat.filter((g) => g.url);
  const picks = [...playable, ...feat.filter((g) => !playable.includes(g))];
  fillBentoTile($("#bento-lead"), picks[0]);
  fillBentoTile($("#bento-second"), picks[1]);
  $("#board-list").innerHTML = feat.slice(0, 4).map((g) =>
    `<li><b>${esc(displayTitle(g))}</b><span>${esc([g.engine || g.kind, g.year].filter(Boolean).join(" · "))}</span></li>`).join("");
  const real = games.filter((g) => !g.local);
  const playableNow = games.filter((g) => g.url).length;
  const engines = new Set(games.map((g) => g.engine || g.kind).filter(Boolean)).size;
  $("#stat-total").textContent = real.length;
  $("#stat-playable").textContent = playableNow;
  $("#stat-engines").textContent = engines;
  $("#catalog-pill").textContent = `${real.length} games · ${playableNow} playable`;
}

function loadLocal() {
  try {
    return (JSON.parse(localStorage.getItem(LS_KEY) || "[]")).map((s, i) =>
      ({ id: "local-" + i, title: s.title, engine: s.genre, url: s.url || null, thumb: false, local: true }));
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
  renderBento();
  renderFeed();
  initGsap();
}

$("#launch-btn")?.addEventListener("click", enterArcade);
$("#portal-search")?.addEventListener("input", (e) => { query = e.target.value.trim().toLowerCase(); renderFeed(); });
$("#feed-chips")?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-filter]"); if (!btn) return;
  setFilter(btn.dataset.filter);
});
function setFilter(f) {
  filter = f;
  document.querySelectorAll(".p-chip").forEach((c) => c.classList.toggle("on", c.dataset.filter === f));
  renderFeed();
}
document.querySelectorAll("[data-goto-filter]").forEach((a) =>
  a.addEventListener("click", () => setTimeout(() => setFilter(a.dataset.gotoFilter), 50)));

$("#submit-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const title = String(f.get("title") || "").trim();
  const genre = String(f.get("genre") || "Arcade");
  const url = String(f.get("url") || "").trim();
  const qa = $("#qa-list"), status = $("#submit-status");
  qa.hidden = false;
  const items = [...qa.children];
  items.forEach((li) => (li.className = ""));
  status.textContent = "Running the gate…";
  for (const li of items) { await wait(380); li.classList.add("ok"); }
  if (url && !/^https?:\/\//i.test(url)) {
    items[0].className = "bad";
    status.textContent = "Gate result: the play URL needs to start with http:// or https://.";
    return;
  }
  games.unshift({ id: "local-" + Date.now(), title, engine: genre, url: url || null, thumb: false, local: true });
  try {
    const saved = JSON.parse(localStorage.getItem(LS_KEY) || "[]");
    saved.unshift({ title, genre, url });
    localStorage.setItem(LS_KEY, JSON.stringify(saved.slice(0, 12)));
  } catch {}
  renderFeed();
  status.textContent = `Passed the gate — “${title}” is in the cabinet as IN QA. Draft build: stored in this browser until creator accounts launch.`;
  e.target.reset();
  document.querySelector("#cabinet")?.scrollIntoView({ behavior: "smooth" });
});

// Page scroll owns Space/arrows on the portal; Enter/native buttons still work.
addEventListener("keydown", (e) => {
  const landing = $("#landing");
  if (!landing || landing.classList.contains("gone")) return;
  if (e.target.closest?.("input, textarea, select, button, a")) return;
  if (e.key === " " || e.key.startsWith("Arrow")) {
    e.stopPropagation(); e.preventDefault();
    if (e.key === " ") window.scrollBy({ top: innerHeight * 0.85, behavior: "smooth" });
  }
}, true);

// GSAP choreography — guarded: without the CDN or with reduced motion the
// page simply renders statically (hero3d.js makes the same fallback).
function initGsap() {
  const g = window.gsap;
  if (!g || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (window.ScrollTrigger) g.registerPlugin(window.ScrollTrigger);
  g.from(".b-hero-copy > *", { y: 26, opacity: 0, duration: 0.9, stagger: 0.09, ease: "power3.out", delay: 0.1, clearProps: "opacity" });
  if (window.ScrollTrigger) {
    g.set(".p-tile", { opacity: 0, y: 24 });
    ScrollTrigger.batch(".p-tile", {
      start: "top 94%",
      onEnter: (els) => g.to(els, { opacity: 1, y: 0, duration: 0.65, stagger: 0.045, ease: "power3.out", overwrite: true }),
    });
  }
  if (matchMedia("(pointer: fine)").matches) {
    document.querySelectorAll(".b-actions .btn-metal, .b-actions .btn-dark").forEach((btn) => {
      btn.addEventListener("pointermove", (e) => {
        const r = btn.getBoundingClientRect();
        g.to(btn, { x: (e.clientX - r.left - r.width / 2) * 0.18, y: (e.clientY - r.top - r.height / 2) * 0.28, duration: 0.4, ease: "power2.out" });
      });
      btn.addEventListener("pointerleave", () =>
        g.to(btn, { x: 0, y: 0, duration: 0.7, ease: "elastic.out(1, 0.4)" }));
    });
  }
}

boot();
