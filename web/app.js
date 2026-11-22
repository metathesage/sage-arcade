/* SAGE ARCADE — client logic */
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const fmtGB = b => (b / 1e9).toFixed(1) + " GB";
const fmtMB = b => (b / 1e6).toFixed(1) + " MB";
const fmtSize = b => (b >= 1e9 ? fmtGB(b) : fmtMB(b));
const fmtMoney = n => "$" + Math.round(n).toLocaleString();
const RATINGS_KEY = "sage-arcade-ratings-v1";
const UI_KEY = "sage-arcade-ui-v1";
const PLAYED_KEY = "sage-arcade-played-v1";
// Hosted showcase (Cloudflare Pages): no local server, so the catalog is a static file and only games with a public build
// (g.url) can be played; everything else is shown as "plays on Sage's PC". Local (127.0.0.1:8123) behaviour is unchanged.
const STATIC = !/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
const SC_LABELS = [["playability","PLAYABILITY"],["systems","SYSTEMS"],["content","CONTENT"],["polish","POLISH"],["tooling","TOOLING"]];
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function loadUI() { try { return JSON.parse(localStorage.getItem(UI_KEY) || "{}"); } catch { return {}; } }
function saveUI(patch) { try { localStorage.setItem(UI_KEY, JSON.stringify(Object.assign(loadUI(), patch))); } catch {} }
function loadPlayed() { try { return JSON.parse(localStorage.getItem(PLAYED_KEY) || "{}"); } catch { return {}; } }
function lastPlayed(id) { return loadPlayed()[id] || null; }
function markPlayed(id) {
  try {
    const p = loadPlayed(); p[id] = new Date().toISOString();
    localStorage.setItem(PLAYED_KEY, JSON.stringify(p));
  } catch {}
  renderRecent();
}
let _libStats = null;
function libraryStats() {
  if (_libStats && _libStats.total === GAMES.length) return _libStats;
  const dims = SC_LABELS.map(x => x[0]);
  const avg = { overall: 0 }; dims.forEach(d => avg[d] = 0);
  const n = GAMES.length || 1;
  GAMES.forEach(g => { dims.forEach(d => avg[d] += g.scorecard[d] || 0); avg.overall += g.scorecard.overall || 0; });
  dims.forEach(d => avg[d] = Math.round(avg[d] / n)); avg.overall = Math.round(avg.overall / n);
  const rank = {};
  [...GAMES].sort((a, b) => b.scorecard.overall - a.scorecard.overall).forEach((g, i) => rank[g.id] = i + 1);
  _libStats = { avg, rank, total: GAMES.length };
  return _libStats;
}
function rankOf(id) { return libraryStats().rank[id] || 0; }

let GAMES = [];
let state = { filter: "all", search: "", sort: "score" };
let activeGame = null;
let lastFocus = null;

function loadRatings() {
  try { return JSON.parse(localStorage.getItem(RATINGS_KEY) || "{}"); } catch { return {}; }
}
function saveRating(id, stars) {
  const r = loadRatings();
  if (stars === 0) delete r[id]; else r[id] = stars;
  localStorage.setItem(RATINGS_KEY, JSON.stringify(r));
}
function myRating(id) { return loadRatings()[id] || 0; }

function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c])); }
function starsHTML(id, cls = "") {
  const mine = myRating(id);
  let h = `<span class="stars ${cls}" data-stars="${esc(id)}" title="Your rating">`;
  for (let i = 1; i <= 5; i++) h += `<span class="${i <= mine ? "on" : ""}" data-star="${i}">★</span>`;
  return h + `</span>`;
}

function statusOf(g) { return g.status; } // playable | alpha | indev
function kindOf(g) { return g.kind; }      // web | web-single | native | none

function filtered() {
  let list = GAMES.filter(g => {
    if (state.filter === "playable" && g.status !== "playable") return false;
    if (state.filter === "web" && !(g.kind === "web" || g.kind === "web-single")) return false;
    if (state.filter === "native" && g.kind !== "native") return false;
    if (state.filter === "indev" && !["indev", "archived"].includes(g.status)) return false;
    if (state.search) {
      const hay = [g.title, g.subtitle, g.engine, (g.tags || []).join(" "), g.desc].join(" ").toLowerCase();
      if (!state.search.toLowerCase().split(/\s+/).every(w => hay.includes(w))) return false;
    }
    return true;
  });
  const sorters = {
    score: (a, b) => b.scorecard.overall - a.scorecard.overall,
    rating: (a, b) => myRating(b.id) - myRating(a.id) || b.scorecard.overall - a.scorecard.overall,
    title: (a, b) => a.title.localeCompare(b.title),
    year: (a, b) => String(b.year).localeCompare(String(a.year)),
    cost: (a, b) => b.api_cost_est.high - a.api_cost_est.high,
  };
  return list.sort(sorters[state.sort] || sorters.score);
}

function countUp(el, target) {
  if (!el) return;
  if (reducedMotion || !(target > 0)) { el.textContent = target; return; }
  const t0 = performance.now(), dur = 900;
  const tick = t => {
    const p = Math.min(1, (t - t0) / dur);
    el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function renderStats() {
  countUp($("#st-games"), GAMES.length);
  countUp($("#st-playable"), GAMES.filter(g => g.status === "playable").length);
  $("#st-size").textContent = fmtGB(GAMES.reduce((s, g) => s + (g.size_bytes || 0), 0));
  const lo = GAMES.reduce((s, g) => s + g.api_cost_est.low, 0);
  const hi = GAMES.reduce((s, g) => s + g.api_cost_est.high, 0);
  $("#st-cost").textContent = `${fmtMoney(lo)}–${fmtMoney(hi)}`;
  const gen = (window.__generated || "").slice(0, 10);
  $("#st-gen").textContent = gen || "—";
  if (STATIC) {   // hosted showcase: say what a visitor can actually do here
    countUp($("#st-playable"), GAMES.filter(g => g.url).length);
    const lbl = $("#st-playable").nextElementSibling; if (lbl) lbl.textContent = "PLAY ONLINE";
    const mq = document.querySelector(".marquee-top");
    if (mq) mq.innerHTML = '<span class="dia">◆</span>EST. MMXXVI<span class="sep">·</span>THE CABINET<span class="sep">·</span>NOW ONLINE<span class="dia">◆</span>';
  }
}

function tileHTML(g) {
  return `<div class="tile"><span class="t-glyph">◆</span><b>${esc(g.title)}</b><em>${esc(g.engine || "")}</em><small>ENGRAVED TILE — ART PENDING</small></div>`;
}
function cardHTML(g, i = 0) {
  const art = g.thumb
    ? `<img loading="lazy" src="/thumb/${esc(g.id)}" alt="${esc(g.title)}" onerror="this.outerHTML=this.dataset.tile" data-tile='${esc(tileHTML(g)).replace(/'/g, "&#39;")}'>`
    : tileHTML(g);
  return `
  <article class="card" data-id="${esc(g.id)}" tabindex="0" role="button" aria-label="${esc(g.title)}" aria-keyshortcuts="Enter" style="--i:${Math.min(i, 23)}">
    <div class="thumb">
      ${art}
      <span class="status ${g.status}">${g.status === "indev" ? "IN DEV" : g.status.toUpperCase()}</span>
      ${g.bay_live ? `<span class="bay-live" title="A local bay is already running">● LIVE</span>` : ""}
      <span class="score-badge" title="Estimated scorecard (Hermes) — rank #${rankOf(g.id)} of ${GAMES.length}"><b>${g.scorecard.overall}</b><small>/100</small></span>
    </div>
    <div class="card-body">
      <h3>${esc(g.title)}</h3>
      <p class="sub">${esc(g.subtitle || "")}</p>
      <div class="card-foot">
        <span class="engine">${esc(g.engine)}</span>
        ${starsHTML(g.id)}
      </div>
      <p class="meta meta-line">${esc(g.year)} · ${fmtSize(g.size_bytes || 0)} · ${(g.assets && g.assets.models3d) || 0} 3D · ${(g.assets && g.assets.images) || 0} IMG</p>
    </div>
  </article>`;
}
function renderGrid() {
  const list = filtered();
  $("#grid").innerHTML = list.map((g, i) => cardHTML(g, i)).join("");
  $("#empty").hidden = list.length !== 0;
}

function scorecardHTML(sc) {
  const avg = libraryStats().avg;
  return SC_LABELS.map(([k, label]) => {
    const v = sc[k], a = avg[k] || 0, d = v - a;
    const dTxt = d === 0 ? "±0" : (d > 0 ? `+${d}` : `${d}`);
    return `
    <div class="sc-row">
      <span>${label}</span>
      <div class="sc-bar"><div class="sc-fill" style="width:${v}%"></div></div>
      <span class="sc-val">${v}</span>
      <span class="sc-delta ${d > 0 ? "up" : d < 0 ? "down" : ""}" title="vs library average (${a})">${dTxt}</span>
    </div>`;
  }).join("");
}
function openModal(id) {
  const g = GAMES.find(x => x.id === id);
  if (!g) return;
  activeGame = g;
  $("#mTitle").textContent = g.title;
  $("#mSub").textContent = g.subtitle || "";
  $("#mMeta").innerHTML = [g.engine, "EST. " + g.year, fmtSize(g.size_bytes || 0), (g.file_count || 0).toLocaleString() + " FILES"].map(x => `<span>${esc(x)}</span>`).join("");
  $("#mScorecard").innerHTML = scorecardHTML(g.scorecard);
  $("#mOverall").textContent = g.scorecard.overall;
  $("#mRank").textContent = `#${rankOf(g.id)} OF ${GAMES.length}`;
  $("#mTags").innerHTML = (g.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join("");
  $("#mResume").hidden = !lastPlayed(g.id) || g.status === "indev";
  $("#mYear").textContent = g.year + (g.status === "indev" ? " — PRESENT" : "");
  $("#mAssets").innerHTML =
    `<b>${g.assets?.models3d ?? 0}</b> × 3D MODELS (glb/vrm/fbx)<br>` +
    `<b>${g.assets?.images ?? 0}</b> × IMAGES<br>` +
    `<b>${g.assets?.audio ?? 0}</b> × AUDIO TRACKS`;
  // models detected
  const md = g.models_detected || [];
  $("#mModels").innerHTML = md.length
    ? md.map(([label, n]) => `<span class="badge">${esc(label)} <small>×${n}</small></span>`).join("")
    : `<span class="none-found">No AI-model signatures in filenames (hand-authored or unlabeled assets).</span>`;
  // api cost
  $("#mCost").textContent = `${fmtMoney(g.api_cost_est.low)} – ${fmtMoney(g.api_cost_est.high)}`;
  $("#mCostNote").textContent = g.api_cost_est.note;
  $("#mDesc").textContent = g.desc || "";
  const pathShown = g.kind === "web-single" ? g.single_file : (g.path || g.launch || "—");
  $("#mPath").textContent = pathShown;
  // art
  $("#modalArt").innerHTML = g.thumb
    ? `<img src="/thumb/${esc(g.id)}" alt="${esc(g.title)}" onerror="this.outerHTML=this.dataset.tile" data-tile='${esc(tileHTML(g)).replace(/'/g, "&#39;")}'>`
    : tileHTML(g);
  $("#modalRating").innerHTML = starsHTML(g.id);
  // launch buttons
  const play = $("#mPlay"), tab = $("#mOpenTab"), link = $("#mLink"), hint = $("#mHint");
  tab.hidden = true; link.hidden = !g.url; if (g.url) link.href = g.url;
  if (STATIC) {
    play.disabled = !g.url; play.textContent = g.url ? "▶  PLAY ONLINE" : "PLAYS ON SAGE'S PC";
    hint.textContent = g.url ? "Opens the hosted build in a new tab." : (g.status === "indev" ? "In development — not public yet." : "This one runs on Sage's machine for now. Hosted builds roll out one game at a time.");
  } else if (g.status === "indev") {
    play.disabled = false; play.textContent = "OPEN PROJECT ↗";
    hint.textContent = "In development — this opens the project folder on this PC. It'll boot straight from the cabinet when it ships.";
  } else if (g.kind === "native") {
    play.disabled = false; play.textContent = "▶  LAUNCH";
    hint.textContent = "Launches the native build on this PC (UE editor / Unity exe / .bat). May take a minute to warm up.";
  } else {
    play.disabled = false; play.textContent = "▶  PLAY";
    hint.textContent = "Boots an on-demand local instance and drops you straight into the cabinet screen. ESC bails out.";
  }
  $("#modal").hidden = false;
  document.body.style.overflow = "hidden";
  lastFocus = document.activeElement;
  $("#modalClose").focus();
  history.replaceState(null, "", "#game=" + encodeURIComponent(g.id));
}
function closeModal() {
  $("#modal").hidden = true;
  document.body.style.overflow = "";
  history.replaceState(null, "", location.pathname + location.search);
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
}

function toast(msg, isErr = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.toggle("err", isErr);
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 3400);
}

async function playActive(openTab = false) {
  const g = activeGame;
  if (!g) return;
  if (STATIC) { if (g.url) { markPlayed(g.id); window.open(g.url, "_blank", "noopener"); } else toast("PLAYS ON SAGE'S PC — NOT HOSTED YET"); return; }
  try {
    const res = await fetch("/api/launch/" + encodeURIComponent(g.id), { method: "POST" });
    const data = await res.json();
    if (!data.ok) return toast(data.error || "launch failed", true);
    markPlayed(g.id);
    if (g.kind === "native") return toast(`LAUNCHING ${g.title} — watch your taskbar`);
    if (data.kind === "folder") return toast("OPENING PROJECT FOLDER — still on the workbench");
    if (openTab) { window.open(data.url, "_blank", "noopener"); return; }
    $("#cabinetTitle").textContent = "NOW PLAYING — " + g.title;
    $("#booting").hidden = false;
    $("#cabinetFrame").src = data.url;
    $("#cabinetTab").onclick = () => window.open(data.url, "_blank", "noopener");
    $("#cabinetScreen").hidden = false;
    $("#modal").hidden = true;
  } catch (e) {
    toast("launch failed: " + e.message, true);
  }
}
function exitCabinet() {
  $("#cabinetScreen").hidden = true;
  $("#cabinetFrame").src = "about:blank";
  $("#booting").hidden = true;
  document.body.style.overflow = "";
}

/* ============ wire up ============ */
function renderRecent() {
  const played = loadPlayed();
  const ids = Object.keys(played).filter(id => GAMES.some(g => g.id === id))
    .sort((a, b) => played[b].localeCompare(played[a])).slice(0, 5);
  $("#recent").hidden = ids.length === 0;
  $("#recentRow").innerHTML = ids.map(id => {
    const g = GAMES.find(x => x.id === id);
    return `<button class="recent-card" data-id="${esc(id)}">
      <span class="recent-thumb">${g.thumb ? `<img loading="lazy" src="/thumb/${esc(id)}" alt="">` : `<span class="t-glyph">◆</span>`}</span>
      <span class="recent-body"><b>${esc(g.title)}</b><small>${esc(g.engine)} · ${g.scorecard.overall}/100</small></span>
    </button>`;
  }).join("");
}
function paintChipCounts() {
  const counts = {
    all: GAMES.length,
    playable: GAMES.filter(g => g.status === "playable").length,
    web: GAMES.filter(g => g.kind === "web" || g.kind === "web-single").length,
    native: GAMES.filter(g => g.kind === "native").length,
    indev: GAMES.filter(g => ["indev", "archived"].includes(g.status)).length,
  };
  $$(".chip").forEach(c => {
    const label = c.textContent.replace(/\s*\d+\s*$/, "").trim();
    c.innerHTML = `${esc(label)} <small>${counts[c.dataset.filter] ?? 0}</small>`;
  });
}
function paintEmptySuggestions() {
  const engines = {};
  GAMES.forEach(g => { if (g.engine) engines[g.engine] = (engines[g.engine] || 0) + 1; });
  const top = Object.entries(engines).sort((a, b) => b[1] - a[1]).slice(0, 4);
  $("#emptyChips").innerHTML = top.map(([e, n]) =>
    `<button class="empty-chip" data-suggest="${esc(e)}">${esc(e)} <small>${n}</small></button>`).join("");
}
document.addEventListener("click", e => {
  const card = e.target.closest(".card");
  if (card) {
    if (e.target.closest(".stars")) return; // stars handled separately
    openModal(card.dataset.id);
    return;
  }
  const star = e.target.closest(".stars [data-star]");
  if (star) {
    const wrap = star.closest(".stars");
    const id = wrap.dataset.stars;
    const current = myRating(id);
    const picked = Number(star.dataset.star);
    saveRating(id, picked === current ? 0 : picked);
    if (picked !== current) toast(`RATED ${picked}★ — SAVED ON THIS PC`);
    $$(`.stars[data-stars="${CSS.escape(id)}"]`).forEach(w => {
      w.innerHTML = [1,2,3,4,5].map(i => `<span class="${i <= myRating(id) ? "on" : ""}" data-star="${i}">★</span>`).join("");
    });
    if (activeGame && activeGame.id === id) $("#modalRating").innerHTML = starsHTML(id);
    return;
  }
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") {
    if (!$("#shortcuts").hidden) { $("#shortcuts").hidden = true; return; }
    if (!$("#cabinetScreen").hidden) return exitCabinet();
    if (!$("#modal").hidden) return closeModal();
  }
  const typing = /input|select|textarea/i.test(e.target.tagName);
  if (e.key === "/" && !typing) { e.preventDefault(); $("#search").focus(); return; }
  if (e.key === "?" && !typing) { $("#shortcuts").hidden = !$("#shortcuts").hidden; return; }
  if ((e.key === "Enter" || e.key === " ") && e.target.classList && e.target.classList.contains("card")) {
    e.preventDefault(); openModal(e.target.dataset.id); return;
  }
  if (!$("#modal").hidden && (e.key === "ArrowRight" || e.key === "ArrowLeft") && activeGame) {
    const list = filtered();
    const idx = list.findIndex(g => g.id === activeGame.id);
    const next = list[(idx + (e.key === "ArrowRight" ? 1 : -1) + list.length) % list.length];
    if (next) openModal(next.id);
    return;
  }
  if (!$("#modal").hidden && !typing && activeGame && /^[1-5]$/.test(e.key)) {
    const id = activeGame.id, picked = Number(e.key);
    saveRating(id, myRating(id) === picked ? 0 : picked);
    $$(`.stars[data-stars="${CSS.escape(id)}"]`).forEach(w => {
      w.innerHTML = [1,2,3,4,5].map(i => `<span class="${i <= myRating(id) ? "on" : ""}" data-star="${i}">★</span>`).join("");
    });
    $("#modalRating").innerHTML = starsHTML(id);
    toast(`RATED ${picked}★ — SAVED ON THIS PC`);
  }
});
$("#chips").addEventListener("click", e => {
  const btn = e.target.closest(".chip"); if (!btn) return;
  state.filter = btn.dataset.filter;
  $$(".chip").forEach(c => c.classList.toggle("active", c === btn));
  saveUI({ filter: state.filter });
  renderGrid();
});
$("#search").addEventListener("input", e => { state.search = e.target.value.trim(); renderGrid(); });
$("#sort").addEventListener("change", e => { state.sort = e.target.value; saveUI({ sort: state.sort }); renderGrid(); });
$("#modalClose").addEventListener("click", closeModal);
$("#modal").addEventListener("click", e => { if (e.target === $("#modal")) closeModal(); });
$("#mPlay").addEventListener("click", () => playActive(false));
$("#mResume").addEventListener("click", () => playActive(false));
$("#mOpenTab").addEventListener("click", () => playActive(true));
$("#shortcutsClose").addEventListener("click", () => { $("#shortcuts").hidden = true; });
$("#shortcuts").addEventListener("click", e => { if (e.target === $("#shortcuts")) $("#shortcuts").hidden = true; });
$("#emptyClear").addEventListener("click", () => {
  state.filter = "all"; state.search = "";
  state.sort = loadUI().sort || "score";
  $("#search").value = "";
  $("#sort").value = state.sort;
  $$(".chip").forEach(c => c.classList.toggle("active", c.dataset.filter === "all"));
  saveUI({ filter: "all" });
  renderGrid();
});
$("#emptyChips").addEventListener("click", e => {
  const chip = e.target.closest("[data-suggest]"); if (!chip) return;
  state.search = chip.dataset.suggest;
  $("#search").value = state.search;
  renderGrid();
});
$("#recentRow").addEventListener("click", e => {
  const c = e.target.closest(".recent-card"); if (c) openModal(c.dataset.id);
});
$("#cabinetFrame").addEventListener("load", () => { $("#booting").hidden = true; });
$("#cabinetExit").addEventListener("click", exitCabinet);
$("#mCopy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("#mPath").textContent); toast("PATH COPIED"); }
  catch { toast("clipboard blocked — select the path manually", true); }
});

(async function init() {
  try {
    const res = await fetch(STATIC ? "games.json" : "/api/games");
    const data = await res.json();
    window.__generated = data.generated || "";
    GAMES = data.games || [];
    const ui = loadUI();
    if (ui.filter && $$(".chip").some(c => c.dataset.filter === ui.filter)) state.filter = ui.filter;
    if (ui.sort) state.sort = ui.sort;
    $("#sort").value = state.sort;
    $$(".chip").forEach(c => c.classList.toggle("active", c.dataset.filter === state.filter));
    renderStats(); renderGrid();
    paintChipCounts(); paintEmptySuggestions(); renderRecent();
    const m = location.hash.match(/^#game=(.+)$/);
    if (m) {
      const id = decodeURIComponent(m[1]);
      if (GAMES.some(g => g.id === id)) openModal(id);
    }
  } catch (e) {
    $("#grid").innerHTML = `<div id="empty" style="display:block">CATALOG FAILED TO LOAD — is arcade.py running?<br><br>${esc(e.message)}</div>`;
  }
})();
