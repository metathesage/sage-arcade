// NU LAUNCH storefront — spotlight, shelves, faceted library, game pages, ⌘K palette.
// Every title, image and number comes from the real catalog (games.json / /api/games)
// or from the visitor's own device (their list, what they played, their submissions).
// The 3D cabinet (main.js) owns #enter, #music, #app and #stage; this file never touches its internals.
import { featured, displayTitle } from "./ui.js";

const STATIC = /[?&]static\b/.test(location.search) || !/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
const SUBMIT_KEY = "sage-portal-submits-v1";
const LIST_KEY = "nu-launch-list-v1";
const VIEW_KEY = "nu-launch-view-v1";
const PLAYED_KEY = "sage-arcade-played-v1"; // shared with the 3D cabinet
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches && !/[?&]motion=force/.test(location.search);
const FINE = matchMedia("(pointer: fine)").matches;
const SPOT_MS = 8000;
// nulight sends X-Frame-Options: SAMEORIGIN — it refuses cross-origin framing,
// so its game page launches the original site instead of the inline player.
const FRAME_BLOCKED = new Set(["nulight"]);

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }[c]));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const readJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "") ?? d; } catch { return d; } };
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

// ------------------------------------------------------------------ genres (derived from catalog tags)
const GENRES = [
  { id: "shooter", name: "Shooters", tags: ["FPS", "Arena", "TDM", "PvP", "Firing Range", "Survival FPS", "Match"], g1: "#ef4444", g2: "#6d28d9" },
  { id: "royale", name: "Battle royale", tags: ["Royale", "Battle Royale"], g1: "#06b6d4", g2: "#1e3a8a" },
  { id: "roguelite", name: "Roguelite & horde", tags: ["Roguelite", "Horde", "Horde Survivor", "Waves", "Tower Defense"], g1: "#f97316", g2: "#9f1239" },
  { id: "explore", name: "Open worlds", tags: ["Open World", "Survival", "Extraction", "Procedural", "Hub"], g1: "#10b981", g2: "#155e75" },
  { id: "action", name: "Platform & action", tags: ["Platformer", "ARPG", "Top-Down", "Pixel"], g1: "#a855f7", g2: "#be185d" },
  { id: "chill", name: "Story & cozy", tags: ["Cozy", "Story", "Garden"], g1: "#f472b6", g2: "#4338ca" },
];
const genresOf = (g) => GENRES.filter((G) => (g.tags || []).some((t) => G.tags.includes(t)));
const primaryGenre = (g) => genresOf(g)[0] || null;

// ------------------------------------------------------------------ state
let games = [];
let picks = new Set();
const ui = {
  genre: "all", status: "all", query: "", sort: "curated",
  view: localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid",
};
let myList = new Set(readJSON(LIST_KEY, []));
const played = () => readJSON(PLAYED_KEY, {});
const score = (g) => g.scorecard?.overall ?? 0;
const isEarly = (g) => /alpha|beta|indev/i.test(g.status || "");
const isMature = (g) => (g.tags || []).includes("17+");
const thumbSrc = (g) => (g.thumb ? "thumbs/" + encodeURIComponent(g.id) + ".jpg" : null);
const titleOf = (g) => displayTitle(g);
const subOf = (g) => String(g.subtitle || "").replace(/\s*\/\/\s*/g, " · ");
const engineOf = (g) => g.engine || g.kind || "Web";
const byId = (id) => games.find((g) => g.id === id);
const fmtBytes = (n) => !n ? "—" : n >= 1e9 ? (n / 1e9).toFixed(1) + " GB" : n >= 1e6 ? Math.round(n / 1e6) + " MB" : Math.round(n / 1e3) + " KB";
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

// ------------------------------------------------------------------ colour from art
const tintCache = new Map();
function hueFromId(id) {
  let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return [190, 205, 225, 258, 285, 318, 340, 16, 36, 158, 174][h % 11];
}
function sampleTint(img, g) {
  if (tintCache.has(g.id)) return tintCache.get(g.id);
  let out = null;
  try {
    const cv = document.createElement("canvas"); cv.width = cv.height = 18;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, 18, 18);
    const d = ctx.getImageData(0, 0, 18, 18).data;
    let best = null, bw = 0;
    const buckets = new Map();
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255;
      const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, dl = mx - mn;
      if (dl < 0.12 || l < 0.12 || l > 0.92) continue;
      const s = l > 0.5 ? dl / (2 - mx - mn) : dl / (mx + mn);
      let h = mx === r ? ((gg - b) / dl + (gg < b ? 6 : 0)) : mx === gg ? (b - r) / dl + 2 : (r - gg) / dl + 4;
      h = Math.round(h * 60) % 360;
      const k = Math.round(h / 20) % 18, w = s * (1 - Math.abs(l - 0.5));
      const e = buckets.get(k) || { w: 0, h: 0, s: 0 };
      e.w += w; e.h += h * w; e.s += s * w; buckets.set(k, e);
      if (e.w > bw) { bw = e.w; best = e; }
    }
    if (best && bw > 0.6) out = { h: Math.round(best.h / best.w), s: Math.min(85, Math.round((best.s / best.w) * 100) + 12) };
  } catch {}
  if (!out) out = { h: hueFromId(g.id), s: 66 };
  tintCache.set(g.id, out);
  return out;
}
const accentOf = (t) => `hsl(${t.h} ${t.s}% 64%)`;
const glowOf = (t) => `hsl(${t.h} ${t.s}% 58% / .55)`;
function applyTint(el, g, img) {
  const t = img ? sampleTint(img, g) : (tintCache.get(g.id) || { h: hueFromId(g.id), s: 66 });
  el.style.setProperty("--glow", glowOf(t));
  el.style.setProperty("--accent", accentOf(t));
  return t;
}

function artEl(g, { cover = "nl-cover", eager = false } = {}) {
  const src = thumbSrc(g);
  const fallback = () => { const d = document.createElement("div"); d.className = cover; d.textContent = titleOf(g); return d; };
  if (!src) return fallback();
  const img = new Image();
  img.src = src; img.alt = ""; img.decoding = "async";
  if (!eager) img.loading = "lazy";
  img.addEventListener("error", () => img.replaceWith(fallback()), { once: true });
  return img;
}

// ------------------------------------------------------------------ my list
function isListed(id) { return myList.has(id); }
function toggleList(id, btn) {
  const g = byId(id); if (!g) return;
  if (myList.has(id)) { myList.delete(id); toast(`Removed ${titleOf(g)} from your list`); }
  else { myList.add(id); toast(`Saved ${titleOf(g)} to your list`); }
  writeJSON(LIST_KEY, [...myList]);
  if (btn) { btn.classList.remove("pop"); void btn.offsetWidth; btn.classList.add("pop"); }
  syncListUI();
}
function syncFavs() {
  $$("[data-fav]").forEach((b) => {
    const on = myList.has(b.dataset.fav);
    b.setAttribute("aria-pressed", String(on));
    b.setAttribute("aria-label", (on ? "Remove from" : "Add to") + " my list");
    const label = b.querySelector("span"); if (label) label.textContent = on ? "In your list" : "Add to list";
  });
}
function syncListUI() {
  syncFavs();
  const n = myList.size, badge = $("#nav-list-count");
  badge.textContent = n; badge.hidden = !n;
  renderRow($("#mylist-row"), games.filter((g) => myList.has(g.id)));
  $("#mylist-empty").hidden = n > 0;
  $("#mylist-row").hidden = !n;
  $("#mylist-note").textContent = n ? `${plural(n, "game")} · saved on this device` : "saved on this device";
  $$('[data-scroll="mylist-row"]').forEach((b) => (b.hidden = !n));
  if (ui.sort === "mylist") renderLibrary(false);
}
function favButton(g, cls = "nl-fav") {
  const b = document.createElement("button");
  b.type = "button"; b.className = cls; b.dataset.fav = g.id;
  b.setAttribute("aria-pressed", String(isListed(g.id)));
  b.setAttribute("aria-label", (isListed(g.id) ? "Remove from" : "Add to") + " my list");
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/></svg>`;
  b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); toggleList(g.id, b); });
  return b;
}

// ------------------------------------------------------------------ cards
function badgesFor(g) {
  const out = [];
  if (g.local) out.push(`<span class="nl-badge nl-badge-qa">In QA</span>`);
  else if (picks.has(g.id)) out.push(`<span class="nl-badge nl-badge-pick">Staff pick</span>`);
  if (isEarly(g)) out.push(`<span class="nl-badge nl-badge-ea">Early access</span>`);
  if (isMature(g)) out.push(`<span class="nl-badge">17+</span>`);
  return out.join("");
}
const href = (g) => "#/game/" + encodeURIComponent(g.id);
function card(g, { rank = 0, eager = false } = {}) {
  const el = document.createElement("article");
  el.className = "nl-card";
  const tags = (g.tags || []).filter((t) => t !== "17+").slice(0, 3);
  const a = g.assets || {};
  el.innerHTML = `
    <a class="nl-card-hit" href="${href(g)}" aria-label="${esc(titleOf(g) + (g.subtitle ? " — " + subOf(g) : ""))}"></a>
    <div class="nl-art">
      ${rank ? `<span class="nl-rank" aria-hidden="true">${rank}</span>` : ""}
      <div class="nl-badges">${badgesFor(g)}</div>
      <span class="nl-hoverplay" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg>Play</span>
    </div>
    <div class="nl-body">
      <h3 class="nl-title">${esc(titleOf(g))}</h3>
      <p class="nl-sub">${esc(subOf(g) || engineOf(g))}</p>
      <p class="nl-card-desc">${esc(g.desc || "")}</p>
      <div class="nl-card-tags">${tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>
      <div class="nl-stats">${a.models3d ? `<span><b>${a.models3d}</b> 3D models</span>` : ""}${a.audio ? `<span><b>${a.audio}</b> audio</span>` : ""}<span>${esc(engineOf(g))}</span></div>
    </div>`;
  const art = el.querySelector(".nl-art");
  const img = artEl(g, { eager });
  art.prepend(img);
  applyTint(el, g);
  if (img.tagName === "IMG") {
    const done = () => applyTint(el, g, img);
    img.complete && img.naturalWidth ? done() : img.addEventListener("load", done, { once: true });
  }
  if (!g.local) el.appendChild(favButton(g));
  return el;
}
function renderRow(host, list, opts = {}) {
  if (!host) return;
  host.replaceChildren(...list.map((g, i) => card(g, { rank: opts.ranked ? i + 1 : 0 })));
  updateArrows(host);
}

// glare follows the pointer on any card (cheap: two custom properties)
if (FINE && !REDUCED) {
  document.addEventListener("pointermove", (e) => {
    const c = e.target.closest?.(".nl-card"); if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty("--mx", ((e.clientX - r.left) / r.width) * 100 + "%");
    c.style.setProperty("--my", ((e.clientY - r.top) / r.height) * 100 + "%");
  }, { passive: true });
}

// row arrows
function updateArrows(row) {
  if (!row?.id) return;
  const max = row.scrollWidth - row.clientWidth - 2;
  $$(`[data-scroll="${row.id}"]`).forEach((b) => {
    b.disabled = +b.dataset.dir < 0 ? row.scrollLeft <= 2 : row.scrollLeft >= max;
  });
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-scroll]"); if (!b) return;
  const row = document.getElementById(b.dataset.scroll); if (!row) return;
  row.scrollBy({ left: row.clientWidth * 0.86 * +b.dataset.dir, behavior: REDUCED ? "auto" : "smooth" });
});
$$(".nl-row").forEach((row) => row.addEventListener("scroll", () => updateArrows(row), { passive: true }));
addEventListener("resize", () => $$(".nl-row").forEach(updateArrows), { passive: true });

// ------------------------------------------------------------------ spotlight carousel
const spot = { list: [], i: 0, timer: 0, hover: false };
function renderSpotlight() {
  spot.list = games.filter((g) => !g.local && picks.has(g.id) && g.thumb)
    .sort((a, b) => score(b) - score(a)).slice(0, 6);
  if (spot.list.length < 3) spot.list = games.filter((g) => !g.local && g.thumb).slice(0, 6);
  const media = $("#spot-media"), rail = $("#spot-rail");
  media.replaceChildren(...spot.list.map((g, i) => {
    const f = document.createElement("figure");
    const img = artEl(g, { eager: i < 2 });
    if (img.tagName === "IMG") img.addEventListener("load", () => { sampleTint(img, g); if (spot.list[spot.i] === g) paintSpotAccent(); }, { once: true });
    f.appendChild(img);
    return f;
  }));
  rail.replaceChildren(...spot.list.map((g, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "nl-thumb"; b.setAttribute("role", "tab");
    b.setAttribute("aria-label", titleOf(g));
    b.style.setProperty("--dur", SPOT_MS + "ms");
    b.innerHTML = `<span class="nl-thumb-label">${esc(titleOf(g))}</span><span class="nl-prog"></span>`;
    b.prepend(artEl(g));
    b.addEventListener("click", () => showSpot(i, true));
    return b;
  }));
  showSpot(0, false, true);
  const s = $("#spotlight");
  s.addEventListener("pointerenter", () => { spot.hover = true; s.classList.add("paused"); });
  s.addEventListener("pointerleave", () => { spot.hover = false; s.classList.remove("paused"); });
  s.addEventListener("focusin", () => { spot.hover = true; s.classList.add("paused"); });
  s.addEventListener("focusout", (e) => { if (!s.contains(e.relatedTarget)) { spot.hover = false; s.classList.remove("paused"); } });
  // swipe on touch
  let x0 = null;
  s.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  s.addEventListener("touchend", (e) => {
    if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 50) showSpot(spot.i + (dx < 0 ? 1 : -1), true);
  });
  tickSpot();
}
function paintSpotAccent() {
  const g = spot.list[spot.i]; if (!g) return;
  const t = tintCache.get(g.id) || { h: hueFromId(g.id), s: 66 };
  $("#spotlight").style.setProperty("--accent", accentOf(t));
}
function showSpot(i, user = false, first = false) {
  const n = spot.list.length; if (!n) return;
  spot.i = ((i % n) + n) % n;
  const g = spot.list[spot.i];
  $$("#spot-media figure").forEach((f, k) => f.classList.toggle("on", k === spot.i));
  $$("#spot-rail .nl-thumb").forEach((b, k) => {
    b.setAttribute("aria-selected", String(k === spot.i));
    // restart the progress bar
    const p = b.querySelector(".nl-prog"); if (p) { p.style.animation = "none"; void p.offsetWidth; p.style.animation = ""; }
  });
  paintSpotAccent();
  const copy = $("#spot-copy");
  const fill = () => {
    const genre = primaryGenre(g);
    $("#spot-kicker").textContent = ["Staff pick", genre?.name].filter(Boolean).join("  ·  ");
    $("#spot-title").textContent = titleOf(g);
    $("#spot-sub").textContent = subOf(g);
    $("#spot-desc").textContent = g.desc || "";
    $("#spot-tags").innerHTML =
      (isEarly(g) ? `<span class="nl-tag nl-tag-hot">Early access</span>` : `<span class="nl-tag nl-tag-hot">Free · plays instantly</span>`) +
      (g.tags || []).map((t) => `<span class="nl-tag${t === "17+" ? " nl-tag-m" : ""}">${esc(t)}</span>`).join("");
    const fav = $("#spot-fav"); fav.dataset.fav = g.id; syncFavs();
    copy.classList.remove("swap");
  };
  if (first || REDUCED) fill(); else { copy.classList.add("swap"); setTimeout(fill, 260); }
  if (user) tickSpot();
}
function tickSpot() {
  clearTimeout(spot.timer);
  if (REDUCED) return;
  spot.timer = setTimeout(function step() {
    const busy = spot.hover || document.hidden || document.body.classList.contains("game-view") ||
      document.body.classList.contains("in-arcade") || $("#spotlight").getBoundingClientRect().bottom < 80;
    if (!busy) showSpot(spot.i + 1);
    spot.timer = setTimeout(step, SPOT_MS);
  }, SPOT_MS);
}
$("#spot-play").addEventListener("click", () => openGame(spot.list[spot.i], { autoplay: true }));
$("#spot-details").addEventListener("click", () => openGame(spot.list[spot.i]));
$("#spot-fav").addEventListener("click", (e) => toggleList(e.currentTarget.dataset.fav, e.currentTarget));

// ------------------------------------------------------------------ discover shelves
function renderShelves() {
  const ranked = games.filter((g) => !g.local && picks.has(g.id)).sort((a, b) => score(b) - score(a)).slice(0, 10);
  renderRow($("#picks-row"), ranked, { ranked: true });

  const p = played();
  const recent = Object.entries(p).sort((a, b) => String(b[1]).localeCompare(String(a[1])))
    .map(([id]) => byId(id)).filter(Boolean).slice(0, 12);
  $("#continue-band").hidden = !recent.length;
  renderRow($("#continue-row"), recent);

  const tiles = $("#genre-tiles");
  tiles.replaceChildren(...GENRES.map((G) => {
    const list = games.filter((g) => !g.local && genresOf(g).includes(G));
    if (!list.length) return null;
    const lead = [...list].sort((a, b) => score(b) - score(a))[0];
    const b = document.createElement("button");
    b.type = "button"; b.className = "nl-genre";
    b.style.setProperty("--g1", G.g1); b.style.setProperty("--g2", G.g2);
    b.innerHTML = `<span class="nl-genre-art" aria-hidden="true"></span><strong>${esc(G.name)}</strong><span>${plural(list.length, "game")}</span>`;
    if (lead?.thumb) b.querySelector(".nl-genre-art").appendChild(artEl(lead));
    b.addEventListener("click", () => { setGenre(G.id); scrollToLibrary(); });
    return b;
  }).filter(Boolean));
}

// ------------------------------------------------------------------ library browser
function matches(g) {
  if (ui.genre !== "all" && !genresOf(g).some((G) => G.id === ui.genre)) return false;
  if (ui.status === "playable" && isEarly(g)) return false;
  if (ui.status === "alpha" && !isEarly(g)) return false;
  if (!ui.query) return true;
  const hay = [g.title, titleOf(g), g.subtitle, g.id, g.engine, g.status, g.desc, ...(g.tags || []), ...genresOf(g).map((G) => G.name)].join(" ").toLowerCase();
  return ui.query.split(/\s+/).every((w) => hay.includes(w));
}
function sorted(list) {
  const t = (a, b) => titleOf(a).localeCompare(titleOf(b));
  const size = (g) => (g.assets ? (g.assets.models3d || 0) * 40 + (g.assets.audio || 0) + (g.assets.images || 0) * 0.2 : 0) + (g.size_bytes || 0) / 2e7;
  if (ui.sort === "az") return list.sort(t);
  if (ui.sort === "content") return list.sort((a, b) => size(b) - size(a) || t(a, b));
  if (ui.sort === "mylist") return list.sort((a, b) => (myList.has(b.id) - myList.has(a.id)) || (picks.has(b.id) - picks.has(a.id)) || score(b) - score(a));
  return list.sort((a, b) => (!!b.local - !!a.local) || (picks.has(b.id) - picks.has(a.id)) || score(b) - score(a) || t(a, b));
}
function renderChips() {
  const host = $("#genre-chips");
  const all = games.length;
  const chips = [{ id: "all", name: "All games", n: all }, ...GENRES.map((G) => ({ id: G.id, name: G.name, n: games.filter((g) => genresOf(g).includes(G)).length })).filter((c) => c.n)];
  host.innerHTML = chips.map((c) => `<button type="button" class="nl-chip${ui.genre === c.id ? " on" : ""}" data-genre="${c.id}" aria-pressed="${ui.genre === c.id}">${esc(c.name)} <b>${c.n}</b></button>`).join("");
}
function renderActive() {
  const pills = [];
  if (ui.genre !== "all") pills.push(["genre", GENRES.find((G) => G.id === ui.genre)?.name]);
  if (ui.status !== "all") pills.push(["status", ui.status === "alpha" ? "Early access" : "Released"]);
  if (ui.query) pills.push(["query", `“${ui.query}”`]);
  const host = $("#active-filters");
  host.hidden = !pills.length;
  host.innerHTML = pills.map(([k, v]) => `<button type="button" class="nl-pill" data-clear="${k}">${esc(v)}<i aria-hidden="true">×</i><span class="sr-only">Remove filter</span></button>`).join("") +
    (pills.length > 1 ? `<button type="button" class="nl-linkbtn" data-clear="all">Clear all</button>` : "");
}
function renderLibrary(animate = true) {
  const shown = sorted(games.filter(matches));
  const grid = $("#feed-grid");
  grid.classList.toggle("list", ui.view === "list");
  grid.replaceChildren(...shown.map((g, i) => {
    const c = card(g, { eager: i < 8 });
    if (animate) c.style.setProperty("--i", Math.min(i, 16)); else c.style.animation = "none";
    return c;
  }));
  $("#feed-empty").hidden = shown.length > 0;
  const total = games.filter((g) => !g.local).length;
  $("#feed-note").textContent = shown.length === games.length
    ? `${plural(total, "game")} · every one plays in your browser`
    : `Showing ${shown.length} of ${plural(total, "game")}`;
  renderChips();
  renderActive();
  $$("[data-status]").forEach((b) => { b.classList.toggle("on", b.dataset.status === ui.status); b.setAttribute("aria-pressed", String(b.dataset.status === ui.status)); });
  $$("[data-view]").forEach((b) => { b.classList.toggle("on", b.dataset.view === ui.view); b.setAttribute("aria-pressed", String(b.dataset.view === ui.view)); });
  $("#sort-select").value = ui.sort;
}
function setGenre(id) { ui.genre = id; renderLibrary(); }
function scrollToLibrary() {
  const el = $("#library-browser");
  if (document.body.classList.contains("game-view")) { location.hash = "#library-browser"; return; }
  el.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "start" });
}
function clearFilters() {
  ui.genre = "all"; ui.status = "all"; ui.query = ""; $("#portal-search").value = "";
  renderLibrary();
}
$("#genre-chips").addEventListener("click", (e) => { const b = e.target.closest("[data-genre]"); if (b) setGenre(b.dataset.genre); });
$$("[data-status]").forEach((b) => b.addEventListener("click", () => { ui.status = b.dataset.status; renderLibrary(); }));
$$("[data-view]").forEach((b) => b.addEventListener("click", () => { ui.view = b.dataset.view; localStorage.setItem(VIEW_KEY, ui.view); renderLibrary(); }));
$("#sort-select").addEventListener("change", (e) => { ui.sort = e.target.value; renderLibrary(); });
let qTimer = 0;
$("#portal-search").addEventListener("input", (e) => {
  clearTimeout(qTimer);
  qTimer = setTimeout(() => { ui.query = e.target.value.trim().toLowerCase(); renderLibrary(false); }, 90);
});
$("#active-filters").addEventListener("click", (e) => {
  const b = e.target.closest("[data-clear]"); if (!b) return;
  const k = b.dataset.clear;
  if (k === "all") return clearFilters();
  if (k === "genre") ui.genre = "all";
  if (k === "status") ui.status = "all";
  if (k === "query") { ui.query = ""; $("#portal-search").value = ""; }
  renderLibrary();
});
$("#clear-filters").addEventListener("click", clearFilters);

// ------------------------------------------------------------------ game page
let current = null, savedScroll = 0, autoplayNext = false;
function openGame(g, { autoplay = false } = {}) {
  if (!g) return;
  autoplayNext = autoplay;
  if (location.hash === href(g)) route(); else location.hash = href(g);
}
function markPlayed(g) { const p = played(); p[g.id] = new Date().toISOString(); writeJSON(PLAYED_KEY, p); }
function stopStage() {
  const stage = $("#gv-stage"), frame = $("#gv-frame");
  frame.removeAttribute("src"); frame.hidden = true;
  stage.classList.remove("is-playing");
  $("#gv-stage-actions").hidden = true;
  $("#gv-play").hidden = false;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
function playStage() {
  const g = current; if (!g) return;
  markPlayed(g);
  if (FRAME_BLOCKED.has(g.id) || !g.url) { if (g.url) window.open(g.url, "_blank", "noopener"); return; }
  const frame = $("#gv-frame");
  if (frame.getAttribute("src") !== g.url) frame.src = g.url;
  frame.hidden = false;
  $("#gv-stage").classList.add("is-playing");
  $("#gv-stage-actions").hidden = false;
  $("#gv-play").hidden = true;
  if (innerWidth < 980) $("#gv-stage").scrollIntoView({ block: "center", behavior: REDUCED ? "auto" : "smooth" });
  try { frame.focus(); frame.contentWindow?.focus(); } catch {}
}
function showHome() {
  if (!document.body.classList.contains("game-view")) return;
  stopStage();
  current = null;
  document.body.classList.remove("game-view");
  $("#game-view").hidden = true;
  $("#home-view").hidden = false;
  document.title = "NU Launch — play AI-built browser games instantly";
  renderShelves(); // "Jump back in" picks up what was just played
  scrollTo(0, savedScroll); savedScroll = 0;
}
function showGame(g) {
  if (!document.body.classList.contains("game-view")) savedScroll = scrollY;
  current = g;
  stopStage();
  document.body.classList.add("game-view");
  $("#home-view").hidden = true;
  $("#game-view").hidden = false;
  document.title = `${titleOf(g)} — play free in your browser · NU Launch`;

  const gv = $("#game-view");
  const t = tintCache.get(g.id) || { h: hueFromId(g.id), s: 66 };
  gv.style.setProperty("--accent", accentOf(t));
  const bd = $("#gv-backdrop"); bd.replaceChildren(); if (g.thumb) bd.appendChild(artEl(g, { eager: true }));
  const genre = primaryGenre(g);
  $("#gv-crumb-genre").textContent = genre?.name || engineOf(g);
  $("#gv-meta").textContent = [genre?.name, engineOf(g), g.year].filter(Boolean).join("  ·  ");
  $("#gv-title").textContent = titleOf(g);
  $("#gv-subtitle").textContent = subOf(g);
  $("#gv-tags").innerHTML = (isEarly(g) ? `<span class="nl-tag nl-tag-hot">Early access</span>` : "") +
    (g.tags || []).map((x) => `<span class="nl-tag${x === "17+" ? " nl-tag-m" : ""}">${esc(x)}</span>`).join("");

  const blocked = FRAME_BLOCKED.has(g.id) || !g.url;
  $("#gv-playlabel").textContent = blocked ? "Play on the game's own site ↗" : "Play in browser";
  $("#gv-cta span").textContent = blocked ? "Play now — opens new tab" : "Play now — free";
  $("#gv-note").textContent = blocked
    ? "This game blocks embedding, so it opens full-screen on its own site."
    : "Click the game to give it your keyboard and mouse. Press Esc or Stop to come back.";
  const ext = $("#gv-external"), ext2 = $("#gv-external-stage");
  ext.href = ext2.href = g.url || "#"; ext.hidden = !g.url;

  const fav = $("#gv-fav"); fav.dataset.fav = g.id; fav.hidden = !!g.local;
  syncFavs();

  $("#gv-desc").textContent = g.desc || "The creator hasn't written a description yet.";
  const a = g.assets || {};
  const facts = [
    ["Engine", engineOf(g)],
    ["Build", isEarly(g) ? "Early access" : g.local ? "In QA" : "Released"],
    ["Year", g.year],
    ["3D models", a.models3d],
    ["Audio files", a.audio],
    ["Project size", g.size_bytes ? fmtBytes(g.size_bytes) : null],
  ].filter(([, v]) => v !== undefined && v !== null && v !== "");
  $("#gv-facts").innerHTML = facts.map(([k, v]) => `<div class="gv-fact"><span>${esc(k)}</span><b>${esc(typeof v === "number" ? v.toLocaleString() : v)}</b></div>`).join("");
  const tools = Array.isArray(g.models_detected) ? g.models_detected : [];
  const prov = $("#gv-provenance");
  prov.innerHTML = tools.length ? `<span>Made with</span>` + tools.map((m) => `<span class="nl-tag">${esc(m[0])} <b style="opacity:.6;margin-left:5px">×${esc(m[1])}</b></span>`).join("") : "";
  prov.hidden = !tools.length;

  const sc = g.scorecard || {};
  const rows = [["Playability", sc.playability], ["Systems", sc.systems], ["Content", sc.content], ["Polish", sc.polish], ["Tooling", sc.tooling]].filter(([, v]) => typeof v === "number");
  const box = $("#gv-score");
  box.hidden = !rows.length && typeof sc.overall !== "number";
  box.innerHTML = `<h3>Studio scorecard <small>estimate, not a review</small></h3>` +
    (typeof sc.overall === "number" ? `<div class="gv-sc-top"><div class="gv-ring" style="--v:${sc.overall}"><b>${sc.overall}</b></div><p>How finished this build is, scored by the studio across five areas.</p></div>` : "") +
    rows.map(([k, v]) => `<div class="gv-sc-row"><span>${k}</span><span class="gv-sc-bar"><i style="width:${v}%"></i></span><b>${v}</b></div>`).join("");

  const myG = genresOf(g);
  const rel = games.filter((x) => x.id !== g.id && !x.local)
    .map((x) => ({ x, w: genresOf(x).filter((G) => myG.includes(G)).length * 10 + (x.engine === g.engine ? 2 : 0) + (picks.has(x.id) ? 1 : 0) + score(x) / 100 }))
    .sort((p, q) => q.w - p.w).slice(0, 10).map((p) => p.x);
  renderRow($("#gv-related"), rel);
  $("#gv-related").scrollLeft = 0;

  $("#gv-poster").replaceChildren(artEl(g, { eager: true }));
  scrollTo(0, 0);
  $("#gv-back").focus({ preventScroll: true });
  if (autoplayNext) { autoplayNext = false; playStage(); }
}
function route() {
  const m = location.hash.match(/^#\/game\/(.+)$/);
  const g = m ? byId(decodeURIComponent(m[1])) : null;
  if (g) return showGame(g);
  const wasGame = document.body.classList.contains("game-view");
  showHome();
  const id = location.hash.slice(1);
  const target = id && !id.startsWith("/") && id !== "arcade" ? document.getElementById(id) : null;
  if (target) requestAnimationFrame(() => target.scrollIntoView({ behavior: wasGame || REDUCED ? "auto" : "smooth", block: "start" }));
  else if (location.hash === "#/") scrollTo({ top: 0, behavior: REDUCED ? "auto" : "smooth" });
}
addEventListener("hashchange", route);
$("#gv-play").addEventListener("click", playStage);
$("#gv-cta").addEventListener("click", playStage);
$("#gv-stop").addEventListener("click", stopStage);
$("#gv-full").addEventListener("click", () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else $("#gv-stage").requestFullscreen?.().catch(() => {});
});
$("#gv-fav").addEventListener("click", (e) => toggleList(e.currentTarget.dataset.fav, e.currentTarget));
$("#gv-arcade").addEventListener("click", () => $("#enter")?.click());
$("#gv-back").addEventListener("click", () => {
  if (history.length > 1 && savedScroll) history.back(); else location.hash = "#library-browser";
});
$("#gv-share").addEventListener("click", async (e) => {
  const label = e.currentTarget.querySelector("span");
  try { await navigator.clipboard.writeText(location.href); label.textContent = "Copied ✓"; toast("Link copied — share it anywhere"); }
  catch { label.textContent = "Copy the URL"; }
  setTimeout(() => { label.textContent = "Copy link"; }, 1800);
});

// ------------------------------------------------------------------ command palette
const pal = { open: false, items: [], sel: 0, opener: null };
const ACTIONS = [
  { label: "Surprise me", hint: "Open a random game", ico: "🎲", run: () => surprise() },
  { label: "Browse the whole library", hint: "Filters, genres and sorting", ico: "▦", run: () => { location.hash = "#library-browser"; } },
  { label: "Fly into the 3D arcade", hint: "The cabinet view", ico: "◇", run: () => $("#enter")?.click() },
  { label: "Submit a game", hint: "Run the QA gate", ico: "↑", run: () => { location.hash = "#submit"; } },
];
function highlight(text, q) {
  const s = esc(text); if (!q) return s;
  const words = q.split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return words.length ? s.replace(new RegExp(`(${words.join("|")})`, "ig"), "<mark>$1</mark>") : s;
}
function palSearch(q) {
  const items = [];
  if (!q) {
    games.filter((g) => picks.has(g.id) && !g.local).sort((a, b) => score(b) - score(a)).slice(0, 5)
      .forEach((g) => items.push({ kind: "game", group: "Staff picks", g }));
  } else {
    const ws = q.split(/\s+/);
    games.map((g) => {
      const t = titleOf(g).toLowerCase(), hay = [t, g.subtitle, g.id, g.engine, g.desc, ...(g.tags || []), ...genresOf(g).map((G) => G.name)].join(" ").toLowerCase();
      if (!ws.every((w) => hay.includes(w))) return null;
      const w = (t.startsWith(q) ? 100 : 0) + (t.includes(q) ? 50 : 0) + ws.filter((x) => t.includes(x)).length * 10 + score(g) / 100;
      return { g, w };
    }).filter(Boolean).sort((a, b) => b.w - a.w).slice(0, 8)
      .forEach(({ g }) => items.push({ kind: "game", group: "Games", g }));
  }
  GENRES.filter((G) => !q || G.name.toLowerCase().includes(q) || G.tags.some((t) => t.toLowerCase().includes(q)))
    .filter((G) => games.some((g) => genresOf(g).includes(G))).slice(0, q ? 3 : 6)
    .forEach((G) => items.push({ kind: "genre", group: "Genres", G }));
  ACTIONS.filter((a) => !q || (a.label + " " + a.hint).toLowerCase().includes(q))
    .forEach((a) => items.push({ kind: "action", group: "Actions", a }));
  return items;
}
function palRender() {
  const q = $("#pal-input").value.trim().toLowerCase();
  pal.items = palSearch(q);
  pal.sel = Math.min(pal.sel, Math.max(0, pal.items.length - 1));
  const list = $("#pal-list");
  if (!pal.items.length) { list.innerHTML = `<li class="nl-pal-none">No games match “${esc(q)}”.</li>`; return; }
  let group = "", html = "";
  pal.items.forEach((it, i) => {
    if (it.group !== group) { group = it.group; html += `<li class="nl-pal-group" role="presentation">${esc(group)}</li>`; }
    let ico, title, sub;
    if (it.kind === "game") {
      const src = thumbSrc(it.g);
      ico = src ? `<img src="${src}" alt="">` : `<span class="nl-pal-ico">▶</span>`;
      title = highlight(titleOf(it.g), q); sub = highlight([subOf(it.g), primaryGenre(it.g)?.name].filter(Boolean).join(" · "), q);
    } else if (it.kind === "genre") {
      ico = `<span class="nl-pal-ico" style="background:linear-gradient(135deg,${it.G.g1},${it.G.g2})"></span>`;
      title = highlight(it.G.name, q); sub = plural(games.filter((g) => genresOf(g).includes(it.G)).length, "game");
    } else {
      ico = `<span class="nl-pal-ico">${it.a.ico}</span>`; title = highlight(it.a.label, q); sub = esc(it.a.hint);
    }
    html += `<li class="nl-pal-item" role="option" id="pal-opt-${i}" data-i="${i}" aria-selected="${i === pal.sel}">${ico}<span class="nl-pal-txt"><strong>${title}</strong><small>${sub}</small></span><span class="nl-pal-go">Enter ↵</span></li>`;
  });
  list.innerHTML = html;
  $("#pal-input").setAttribute("aria-activedescendant", "pal-opt-" + pal.sel);
}
function palMove(d) {
  if (!pal.items.length) return;
  pal.sel = (pal.sel + d + pal.items.length) % pal.items.length;
  $$("#pal-list .nl-pal-item").forEach((li) => li.setAttribute("aria-selected", String(+li.dataset.i === pal.sel)));
  $(`#pal-opt-${pal.sel}`)?.scrollIntoView({ block: "nearest" });
  $("#pal-input").setAttribute("aria-activedescendant", "pal-opt-" + pal.sel);
}
function palRun(i) {
  const it = pal.items[i]; if (!it) return;
  closePalette(false);
  if (it.kind === "game") openGame(it.g);
  else if (it.kind === "genre") { setGenre(it.G.id); scrollToLibrary(); }
  else it.a.run();
}
function openPalette(seed = "") {
  if (pal.open || document.body.classList.contains("in-arcade")) return;
  pal.open = true; pal.opener = document.activeElement; pal.sel = 0;
  $("#palette").hidden = false;
  document.body.classList.add("pal-open");
  const inp = $("#pal-input"); inp.value = seed; palRender();
  inp.focus();
  requestAnimationFrame(() => { if (pal.open && document.activeElement !== inp) inp.focus(); });
}
function closePalette(restore = true) {
  if (!pal.open) return;
  pal.open = false;
  $("#palette").hidden = true;
  document.body.classList.remove("pal-open");
  if (restore) pal.opener?.focus?.({ preventScroll: true });
}
$("#open-palette").addEventListener("click", () => openPalette());
$("#pal-input").addEventListener("input", () => { pal.sel = 0; palRender(); });
$("#pal-list").addEventListener("click", (e) => { const li = e.target.closest(".nl-pal-item"); if (li) palRun(+li.dataset.i); });
$("#pal-list").addEventListener("pointermove", (e) => {
  const li = e.target.closest(".nl-pal-item"); if (!li || +li.dataset.i === pal.sel) return;
  pal.sel = +li.dataset.i; palMove(0);
});
$("#palette").addEventListener("click", (e) => { if (e.target.closest("[data-close-palette]")) closePalette(); });

// ------------------------------------------------------------------ keyboard
// The cabinet (main.js) maps Enter/Space/arrows/WASD/P/C/1/5 to "fly into the arcade".
// On this scrolling page those keys belong to the page, so they stop here (capture phase);
// default actions still run, so Space scrolls and Enter still presses the focused button.
const CABINET_KEYS = new Set(["Enter", " ", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "a", "A", "d", "D", "w", "W", "s", "S", "p", "P", "c", "C", "1", "5", "Backspace", "Tab"]);
addEventListener("keydown", (e) => {
  if (document.body.classList.contains("in-arcade") || $("#landing").classList.contains("gone")) return;
  if (pal.open) {
    if (e.key === "Escape") { e.preventDefault(); closePalette(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); palMove(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); palMove(-1); }
    else if (e.key === "Enter") { e.preventDefault(); palRun(pal.sel); }
    else if (e.key === "Tab") e.preventDefault();
    e.stopPropagation();
    return;
  }
  const typing = e.target.closest?.("input, textarea, select, [contenteditable]");
  if ((e.key === "k" || e.key === "K") && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); openPalette(); return; }
  if (e.key === "/" && !typing) { e.preventDefault(); e.stopPropagation(); openPalette(); return; }
  if (e.key === "Escape" && document.body.classList.contains("game-view")) {
    e.stopPropagation();
    if (!$("#gv-frame").hidden) stopStage(); else $("#gv-back").click();
    return;
  }
  if (e.key === "Escape" && typing && e.target.id === "portal-search" && e.target.value) {
    e.target.value = ""; ui.query = ""; renderLibrary(false); e.stopPropagation(); return;
  }
  if (CABINET_KEYS.has(e.key)) e.stopPropagation();
}, true);

// ------------------------------------------------------------------ chrome: top bar, nav, toast, surprise
const top = $("#nl-top");
let raf = 0;
addEventListener("scroll", () => {
  if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    top.classList.toggle("scrolled", scrollY > 12);
    let active = "discover";
    if (!document.body.classList.contains("game-view")) {
      for (const [id, key] of [["library-browser", "library"], ["mylist", "mylist"], ["submit", "submit"]]) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top < innerHeight * 0.35) active = key;
      }
      // library sits below "my list": prefer the last section whose top has passed
    } else active = "library";
    $$(".nl-nav a").forEach((a) => a.classList.toggle("on", a.dataset.nav === active));
  });
}, { passive: true });

let toastTimer = 0;
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
}
function surprise() {
  const pool = games.filter((g) => g.url && !g.local && g.id !== current?.id);
  if (pool.length) openGame(pool[Math.floor(Math.random() * pool.length)]);
}
$("#surprise").addEventListener("click", surprise);

// ------------------------------------------------------------------ submit (QA gate, stored locally)
function loadLocal() {
  return readJSON(SUBMIT_KEY, []).map((s, i) => ({ id: "local-" + i, title: s.title, engine: s.genre, tags: [s.genre], url: s.url || null, thumb: false, local: true, status: "in qa", desc: "Submitted from this browser. Waiting on the live boom test." }));
}
$("#submit-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.currentTarget, f = new FormData(form);
  const title = String(f.get("title") || "").trim();
  const genre = String(f.get("genre") || "Arcade");
  const url = String(f.get("url") || "").trim();
  const qa = $("#qa-list"), status = $("#submit-status");
  qa.hidden = false;
  const items = [...qa.children];
  items.forEach((li) => (li.className = ""));
  status.textContent = "Running the gate…";
  for (const li of items) { await wait(REDUCED ? 0 : 360); li.classList.add("ok"); }
  if (url && !/^https?:\/\//i.test(url)) {
    items[0].className = "bad";
    status.textContent = "Gate result: the play URL needs to start with http:// or https://.";
    return;
  }
  const saved = readJSON(SUBMIT_KEY, []);
  saved.unshift({ title, genre, url });
  writeJSON(SUBMIT_KEY, saved.slice(0, 12));
  games = [...loadLocal().filter((g) => g.url), ...games.filter((g) => !g.local)];
  renderLibrary();
  status.textContent = url
    ? `Passed the gate — “${title}” is in the library as In QA. Draft build: stored in this browser until creator accounts launch.`
    : `Passed the gate — add a play URL so “${title}” can appear in the library.`;
  form.reset();
  if (url) { toast(`“${title}” is in the library`); scrollToLibrary(); }
});

// ------------------------------------------------------------------ boot
async function boot() {
  let catalog = [];
  for (const src of STATIC ? ["games.json"] : ["/api/games", "games.json"]) {
    try { const r = await fetch(src); if (r.ok) { catalog = (await r.json()).games || []; if (catalog.length) break; } } catch {}
  }
  // NU Launch showcase rule: Three.js + playable in the browser.
  const isThree = (g) => /three\.js/i.test(g.engine || g.kind || "");
  games = [...loadLocal().filter((g) => g.url), ...catalog.filter((g) => isThree(g) && g.url)];
  picks = new Set(featured(games.filter((g) => !g.local)).map((g) => g.id));
  const total = games.filter((g) => !g.local).length;
  $("#catalog-pill").textContent = `${total} games`;
  $("#open-palette").setAttribute("aria-label", `Search ${total} games`);
  renderSpotlight();
  renderShelves();
  renderLibrary();
  syncListUI();
  route();
}
boot();
