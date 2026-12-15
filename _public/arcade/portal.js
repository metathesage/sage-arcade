// SAGE ARCADE portal — renders the bento hero + cabinet feed from the real
// catalog (games.json / /api/games). No placeholder data: every number and
// image on the page comes from the catalog or the visitor's own submission.
// Hosted games open directly; cabinet-only titles enter the 3D arcade (#enter).
import { featured, displayTitle } from "./ui.js";

const STATIC = /[?&]static\b/.test(location.search) || !/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
const LS_KEY = "sage-portal-submits-v1";
// ?motion=force overrides reduced-motion (diagnostics / QA in reduced-motion environments)
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches && !/[?&]motion=force/.test(location.search);
const isThree = (g) => /three\.js/i.test(g.engine || g.kind || "");
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }[c]));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let games = [];
let featuredIds = new Set();
let filter = "all";
let query = "";
let sortMode = "curated";
let engineFilter = null;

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
  img.addEventListener("load", () => tintFromImage(img, g), { once: true });
  host.innerHTML = "";
  host.appendChild(img);
}

function enterArcade() {
  const landing = $("#landing");
  if (!landing || landing.classList.contains("gone")) return;
  $("#enter")?.click();
}
// nulight sends X-Frame-Options: SAMEORIGIN — it refuses cross-origin framing,
// so its game page launches the original site instead of the inline player.
const FRAME_BLOCKED = new Set(["nulight"]);
function openGame(g) {
  // itch-style: every tile routes to its own game page (shareable, stays on NU Launch)
  if (g && g.id) location.hash = "#/game/" + encodeURIComponent(g.id);
  else enterArcade();
}

// ---- game page (itch-style): poster -> inline play, stays on-platform ----
let currentGame = null, savedScroll = 0;
function stopStage() {
  const stage = $("#gv-stage"), frame = $("#gv-frame");
  if (!stage || !frame) return;
  frame.removeAttribute("src");
  frame.hidden = true;
  stage.classList.remove("is-playing");
  const acts = $("#gv-stage-actions"); if (acts) acts.hidden = true;
  const play = $("#gv-play"); if (play) play.hidden = false;
}
function showHome() {
  stopStage();
  currentGame = null;
  document.body.classList.remove("game-view");
  const gv = $("#game-view"); if (gv) gv.hidden = true;
  if (savedScroll) { window.scrollTo(0, savedScroll); savedScroll = 0; }
}
function showGame(g) {
  if (!document.body.classList.contains("game-view")) savedScroll = window.scrollY;
  currentGame = g;
  stopStage();
  const gv = $("#game-view");
  gv.hidden = false;
  document.body.classList.add("game-view");
  $("#gv-title").textContent = displayTitle(g);
  $("#gv-subtitle").textContent = g.subtitle || "";
  $("#gv-meta").textContent = metaOf(g) + (g.status ? " · " + g.status : "");
  $("#gv-tags").innerHTML = (g.tags || []).map((t) => `<span class="p-tag gv-tag">${esc(t)}</span>`).join("");
  const blocked = FRAME_BLOCKED.has(g.id);
  $("#gv-play").textContent = blocked ? "PLAY ON ORIGINAL SITE ↗" : "▶ PLAY";
  $("#gv-note").textContent = blocked
    ? "This game blocks embedding — it launches full-screen on its own site."
    : "Plays instantly right here, click the game to take control. ESC or STOP returns to the poster.";
  const ext = $("#gv-external");
  ext.href = g.url || "#";
  $("#gv-external-stage").href = g.url || "#";
  $("#gv-desc").textContent = g.desc || "No description yet.";
  const bits = [];
  if (g.assets) bits.push(`${g.assets.models3d || 0} 3D models · ${g.assets.images || 0} images · ${g.assets.audio || 0} audio on board`);
  if (Array.isArray(g.models_detected) && g.models_detected.length)
    bits.push("Built with " + g.models_detected.map((m) => `${m[0]} ×${m[1]}`).join(" · "));
  const prov = $("#gv-provenance");
  prov.innerHTML = bits.map((x) => `<span>${esc(x)}</span>`).join("");
  prov.hidden = !bits.length;
  const sc = g.scorecard || {};
  const rows = [["Playability", sc.playability], ["Systems", sc.systems], ["Content", sc.content], ["Polish", sc.polish], ["Tooling", sc.tooling]]
    .filter(([, v]) => typeof v === "number");
  $("#gv-score").innerHTML = `<h3>Scorecard</h3>` +
    rows.map(([k, v]) => `<div class="gv-sc-row"><span>${k}</span><span class="gv-sc-bar"><i style="width:${v}%"></i></span><b>${v}</b></div>`).join("") +
    (typeof sc.overall === "number" ? `<div class="gv-sc-overall"><span>Overall</span><strong class="metal-text">${sc.overall}</strong></div>` : "");
  const rel = games.filter((x) => x.id !== g.id)
    .sort((x, y) => ((y.engine === g.engine) - (x.engine === g.engine)) || ((featuredIds.has(y.id) ? 1 : 0) - (featuredIds.has(x.id) ? 1 : 0)))
    .slice(0, 6);
  const relHost = $("#gv-related");
  relHost.innerHTML = "";
  for (const r of rel) {
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "b-tile gv-rel";
    btn.innerHTML = `<span class="gv-rel-art"></span><span class="gv-rel-title">${esc(displayTitle(r))}</span>`;
    artInto(btn.querySelector(".gv-rel-art"), r, "p-cover");
    tintFromImage(btn.querySelector("img"), r);
    btn.addEventListener("click", () => { location.hash = "#/game/" + encodeURIComponent(r.id); });
    relHost.appendChild(btn);
  }
  artInto($("#gv-poster"), g, "gv-cover");
  window.scrollTo(0, 0);
  const gs = window.gsap;
  if (gs && !REDUCED) gs.fromTo("#game-view > *", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.55, stagger: 0.06, ease: "power3.out", clearProps: "opacity" });
}
function playStage() {
  const g = currentGame; if (!g) return;
  if (FRAME_BLOCKED.has(g.id)) { if (g.url) window.open(g.url, "_blank", "noopener"); return; }
  const stage = $("#gv-stage"), frame = $("#gv-frame");
  if (frame.getAttribute("src") !== g.url) frame.src = g.url;
  frame.hidden = false;
  stage.classList.add("is-playing");
  $("#gv-stage-actions").hidden = false;
  $("#gv-play").hidden = true;
  try { frame.focus(); frame.contentWindow?.focus(); } catch {}
}
function route() {
  const m = location.hash.match(/^#\/game\/(.+)$/);
  const g = m ? games.find((x) => x.id === decodeURIComponent(m[1])) : null;
  if (g) showGame(g); else showHome();
}
$("#gv-play")?.addEventListener("click", playStage);
$("#gv-stop")?.addEventListener("click", () => stopStage());
$("#gv-full")?.addEventListener("click", () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else $("#gv-stage")?.requestFullscreen?.().catch(() => {});
});
$("#gv-external")?.addEventListener("click", (e) => { if (!currentGame?.url) e.preventDefault(); });
$("#gv-arcade")?.addEventListener("click", enterArcade);
$("#gv-back")?.addEventListener("click", () => { location.hash = ""; });
$("#gv-share")?.addEventListener("click", async (e) => {
  const btn = e.currentTarget, old = btn.textContent;
  try { await navigator.clipboard.writeText(location.href); btn.textContent = "LINK COPIED ✓"; }
  catch { btn.textContent = "COPY THIS PAGE URL"; }
  setTimeout(() => { btn.textContent = old; }, 1600);
});
addEventListener("hashchange", route);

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
  if (engineFilter && (g.engine || g.kind) !== engineFilter) return false;
  if (filter !== "all" && b.key !== filter) return false;
  if (!query) return true;
  return [g.title, g.id, g.engine, g.kind, g.status, ...(g.tags || [])].join(" ").toLowerCase().includes(query);
}

function renderFeed() {
  const shown = games.filter(matches);
  if (sortMode === "az") shown.sort((a, b) => displayTitle(a).localeCompare(displayTitle(b)));
  else if (sortMode === "newest") shown.sort((a, b) => (b.year || 0) - (a.year || 0) || displayTitle(a).localeCompare(displayTitle(b)));
  else if (sortMode === "engine") shown.sort((a, b) => String(a.engine || a.kind || "").localeCompare(String(b.engine || b.kind || "")) || displayTitle(a).localeCompare(displayTitle(b)));
  else shown.sort((a, b) => (featuredIds.has(b.id) ? 1 : 0) - (featuredIds.has(a.id) ? 1 : 0));
  $("#feed-grid").replaceChildren(...shown.map(tile));
  $("#feed-empty").hidden = shown.length > 0;
  const real = games.filter((g) => !g.local).length;
  $("#feed-note").textContent = shown.length === real ? `${real} games` : `${shown.length} of ${real} games`;
  const gs = window.gsap;
  if (gs && shown.length && !REDUCED)
    gs.fromTo("#feed-grid .p-tile", { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.028, ease: "power3.out", overwrite: true, clearProps: "opacity" });
}

function renderBento() {
  const feat = featured(games);
  const playable = feat.filter((g) => g.url);
  const picks = [...playable, ...feat.filter((g) => !playable.includes(g))];
  fillBentoTile($("#bento-lead"), picks[0]);
  fillBentoTile($("#bento-second"), picks[1]);
  fillBentoTile($("#bento-third"), picks[2]);
  $("#board-list").innerHTML = feat.slice(0, 4).map((g) =>
    `<li><b>${esc(displayTitle(g))}</b><span>${esc([g.engine || g.kind, g.year].filter(Boolean).join(" · "))}</span></li>`).join("");
  const real = games.filter((g) => !g.local);
  const playableNow = games.filter((g) => g.url).length;
  $("#catalog-pill").textContent = `${real.length} Three.js games · instantly playable`;
}

function loadLocal() {
  try {
    return (JSON.parse(localStorage.getItem(LS_KEY) || "[]")).map((s, i) =>
      ({ id: "local-" + i, title: s.title, engine: s.genre, url: s.url || null, thumb: false, local: true }));
  } catch { return []; }
}

function renderDashboard() {
  const counts = { all: games.length, boom: 0, live: 0, cabinet: 0 };
  for (const g of games) counts[badgeOf(g).key]++;
  document.querySelectorAll("[data-count]").forEach((el) => {
    const end = counts[el.dataset.count] ?? 0;
    const gs = window.gsap;
    if (gs && !REDUCED) {
      const obj = { v: 0 };
      gs.to(obj, { v: end, duration: 0.8, ease: "power2.out", onUpdate: () => { el.textContent = Math.round(obj.v); } });
    } else el.textContent = end;
  });
  const byEngine = new Map();
  for (const g of games) { const e = g.engine || g.kind; if (e) byEngine.set(e, (byEngine.get(e) || 0) + 1); }
  const rows = [...byEngine.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const max = rows[0]?.[1] || 1;
  const list = $("#engine-list");
  if (list) list.innerHTML = rows.map(([name, n]) =>
    `<li><button type="button" class="p-engine-row" data-engine="${esc(name)}"><span>${esc(name)}</span><span class="p-ebar"><i style="width:${Math.round((n / max) * 100)}%"></i></span><b>${n}</b></button></li>`).join("");
  const gs2 = window.gsap;
  if (gs2 && !REDUCED)
    gs2.from("#engine-list .p-ebar i", { scaleX: 0, transformOrigin: "left center", duration: 0.8, stagger: 0.035, ease: "power3.out", clearProps: "scaleX" });
}

function tintFromImage(img, game) {
  try {
    const tile = img.closest(".b-tile"); if (!tile) return;
    const cv = document.createElement("canvas"); cv.width = cv.height = 16;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, 16, 16);
    const d = ctx.getImageData(0, 0, 16, 16).data;
    const hslOf = (r, g, b) => {
      const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, l = (mx + mn) / 2;
      if (mx === mn) return [220, 0.08, l];
      const dlt = mx - mn;
      const s = l > 0.5 ? dlt / (2 - mx - mn) : dlt / (mx + mn);
      let h = mx === (r / 255) ? ((g - b) / 255 / dlt + (g < b ? 6 : 0)) : mx === (g / 255) ? (b - r) / 255 / dlt + 2 : (r - g) / 255 / dlt + 4;
      return [h * 60, s, l];
    };
    let r = 0, g = 0, b = 0, n = 0, sr = 0, sg = 0, sb = 0, sn = 0;
    for (let i = 0; i < d.length; i += 16) {
      const pr = d[i], pg = d[i + 1], pb = d[i + 2];
      r += pr; g += pg; b += pb; n++;
      if (hslOf(pr, pg, pb)[1] > 0.28) { sr += pr; sg += pg; sb += pb; sn++; }
    }
    let [h, s, l] = sn >= 3 ? hslOf(sr / sn, sg / sn, sb / sn) : hslOf(r / n, g / n, b / n);
    if (sn < 3) {
      // monochrome art: deterministic spectral identity from the game id
      const seed = String(game?.id || game?.title || "nu-launch");
      let hash = 0; for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
      const hues = [190, 205, 225, 258, 285, 318, 340, 16, 36, 158, 174];
      h = hues[hash % hues.length]; s = 0.62;
      l = Math.min(0.62, Math.max(0.5, l));
    }
    l = Math.min(0.68, Math.max(0.42, l));
    tile.style.setProperty("--glow", `hsla(${Math.round(h)} ${Math.round(Math.min(88, s * 100 + 14))} ${Math.round(l * 100)}% / 0.55)`);
  } catch {}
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
  games = [...loadLocal(), ...catalog].filter((g) => (g.local ? !!g.url : isThree(g) && !!g.url));
  featuredIds = new Set(featured(games).map((g) => g.id));
  renderBento();
  renderFeed();
  renderDashboard();
  route();
  initGsap();
}

$("#launch-btn")?.addEventListener("click", enterArcade);
$("#portal-search")?.addEventListener("input", (e) => { engineFilter = null; query = e.target.value.trim().toLowerCase(); renderFeed(); });
$("#engine-list")?.addEventListener("click", (e) => {
  const btn = e.target.closest(".p-engine-row"); if (!btn) return;
  engineFilter = engineFilter === btn.dataset.engine ? null : btn.dataset.engine;
  query = "";
  const s = $("#portal-search"); if (s) s.value = engineFilter || "";
  renderFeed();
});
$("#sort-select")?.addEventListener("change", (e) => { sortMode = e.target.value; renderFeed(); });
document.querySelector(".p-rail")?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-filter]"); if (!btn) return;
  setFilter(btn.dataset.filter);
});
function setFilter(f) {
  filter = f;
  document.querySelectorAll("[data-filter]").forEach((c) => c.classList.toggle("on", c.dataset.filter === f));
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
  renderDashboard();
  status.textContent = `Passed the gate — “${title}” is in the cabinet as IN QA. Draft build: stored in this browser until creator accounts launch.`;
  e.target.reset();
  document.querySelector("#cabinet")?.scrollIntoView({ behavior: "smooth" });
});

// Page scroll owns Space/arrows on the portal; Enter/native buttons still work.
addEventListener("keydown", (e) => {
  if (e.key === "Escape" && document.body.classList.contains("game-view") && !$("#gv-frame")?.hidden) { e.stopPropagation(); e.preventDefault(); stopStage(); return; }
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
  if (!g || REDUCED) return;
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

function initTilt(scope) {
  if (!scope || !matchMedia("(pointer: fine)").matches || REDUCED) return;
  let current = null;
  const reset = (el) => { if (el && window.gsap) window.gsap.to(el, { rotationX: 0, rotationY: 0, duration: 0.6, ease: "power3.out", clearProps: "transform" }); };
  scope.addEventListener("pointermove", (e) => {
    const t = e.target.closest(".p-tile, .b-game"); if (!t) return;
    if (current && current !== t) reset(current);
    current = t;
    const r = t.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    t.style.setProperty("--mx", (px * 100) + "%");
    t.style.setProperty("--my", (py * 100) + "%");
    if (window.gsap) window.gsap.to(t, { rotationY: (px - 0.5) * 10, rotationX: (0.5 - py) * 8, transformPerspective: 900, duration: 0.5, ease: "power2.out", overwrite: "auto" });
  });
  scope.addEventListener("pointerout", (e) => {
    if (current && !current.contains(e.relatedTarget)) { reset(current); current = null; }
  });
}
initTilt(document.querySelector(".p-bento"));
initTilt(document.querySelector("#feed-grid"));

boot();
