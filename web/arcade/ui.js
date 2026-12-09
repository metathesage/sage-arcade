// SAGE ARCADE — the full-screen arcade you land in after entering the cabinet.
// Featured games (the best work) get a splash and a Play button; everything else is listed by name in the Archive.
"use strict";

export const FEATURE_MIN = 60; // catalog scorecard cut-off for the featured shelf (scores are never shown)
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const isMature = (g) => (g.tags || []).includes("17+");
const KEEP_UPPER = /^(NU|NYX|AGI|TFPFL|FPS|UE|UE5|II|III|IV|AI|BR|TDM)$/;
export const displayTitle = (g) => String(g.title || "")
  .replace(/\s*\/\/\s*/g, " · ")
  .split(/(\s+|-)/).map((w) => (KEEP_UPPER.test(w.replace(/[^A-Z0-9]/g, "")) ? w : w.charAt(0) + w.slice(1).toLowerCase())).join("")
  .replace(/:\s*(\w)/g, (m, c) => ": " + c.toUpperCase()).replace(/·\s*(\w)/g, (m, c) => "· " + c.toUpperCase());
export const thumbUrl = (g) => (g.thumb ? "thumb/" + encodeURIComponent(g.id) : null);
const isFeatured = (g) => !!g.feature || (g.scorecard?.overall || 0) >= FEATURE_MIN;
export const featured = (games) => games.filter(isFeatured);
const stageBadge = (g) => (g.status === "indev" ? "In development" : g.status === "alpha" ? "Early access" : "");

function playState(g, isStatic) {
  if (g.url) return { text: "Play", live: true, note: "Plays in your browser" };
  if (!isStatic) return { text: g.kind === "native" ? "Launch" : g.kind === "none" ? "Open project" : "Play", live: true, note: "Runs on this PC" };
  return { text: "Plays on Sage's PC", live: false, note: "Not hosted online yet" };
}

export class ArcadeUI {
  constructor(root, games, { isStatic, onPlay, onCue, onExit, onFocus, music, fullscreen }) {
    this.root = root; this.isStatic = isStatic;
    this.onPlay = onPlay; this.onCue = onCue || (() => {}); this.onExit = onExit; this.onFocus = onFocus || (() => {});
    this.music = music; this.fullscreen = fullscreen;
    const score = (g) => g.scorecard?.overall || 0;
    const rank = (g) => (g.url ? 0 : g.status === "playable" ? 1 : g.status === "alpha" ? 2 : 3);
    // hosted build: the shelf only carries games that actually play online; the rest move to the Archive with project details
    this.feat = featured(games).filter((g) => !isStatic || !!g.url).sort((a, b) => rank(a) - rank(b) || score(b) - score(a));
    const onShelf = new Set(this.feat);
    this.archive = games.filter((g) => !onShelf.has(g)).sort((a, b) => displayTitle(a).localeCompare(displayTitle(b)));
    this.view = "featured"; this.sel = 0;
    this.build();
    this.focus(0, { instant: true });
  }
  get current() { return this.feat[this.sel] || null; }

  build() {
    this.root.innerHTML = `
      <div class="amb" aria-hidden="true"><div class="amb-img a"></div><div class="amb-img b"></div><i class="orb o1"></i><i class="orb o2"></i><i class="orb o3"></i></div>
      <header class="bar">
        <button class="brand" data-exit type="button" aria-label="Back to the cabinet"><span class="brand-dot"></span>Sage Arcade</button>
        <nav class="seg" role="tablist" aria-label="Sections">
          <span class="seg-pill" aria-hidden="true"></span>
          <button role="tab" type="button" data-view="featured" aria-selected="true">Featured</button>
          <button role="tab" type="button" data-view="archive" aria-selected="false">Archive</button>
        </nav>
        <div class="tools">
          <button type="button" class="tool" data-music aria-pressed="false" aria-label="Music"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg></button>
          <button type="button" class="tool" data-fs aria-label="Full screen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
          <button type="button" class="tool" data-exit aria-label="Exit to the cabinet"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        </div>
      </header>

      <section class="v-featured" aria-label="Featured games">
        <main class="hero">
          <div class="hero-text">
            <div class="badges"></div>
            <h1 class="title"></h1>
            <div class="actions">
              <button type="button" class="btn primary" data-play><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg><span>Play</span></button>
              <button type="button" class="btn ghost" data-scores><span>Scores</span></button>
              <span class="note"></span>
            </div>
            <p class="hero-top" aria-live="polite"></p>
          </div>
        </main>
        <div class="rail" role="listbox" aria-orientation="horizontal" aria-label="Featured games">
          ${this.feat.map((g, i) => {
            const t = thumbUrl(g);
            return `<button type="button" class="card" role="option" aria-selected="false" data-i="${i}" style="--d:${i * 40}ms" aria-label="${esc(displayTitle(g))}">
              <span class="card-art">${t ? `<img src="${t}" alt="" decoding="async" ${i > 5 ? 'loading="lazy"' : ""}>` : ""}</span>
              <span class="card-badges">${g.url ? '<i class="b-live">Online</i>' : ""}${stageBadge(g) ? `<i class="b-dev">${stageBadge(g)}</i>` : ""}${isMature(g) ? '<i class="b-17">17+</i>' : ""}</span>
              <span class="card-name">${esc(displayTitle(g))}</span>
            </button>`;
          }).join("")}
        </div>
        <footer class="keys" aria-hidden="true"><span><kbd>←</kbd><kbd>→</kbd> Browse</span><span><kbd>Enter</kbd> Play</span><span><kbd>Tab</kbd> Archive</span><span><kbd>Esc</kbd> Cabinet</span></footer>
      </section>

      <section class="v-archive" aria-label="Archive" hidden>
        <div class="arch-head">
          <h1>The Archive</h1>
          <p>Prototypes, jam builds, native projects and early experiments — ${this.archive.length} in all. Select any name for its project details.</p>
        </div>
        <ol class="arch-list">${this.archive.map((g, i) => `<li style="--d:${Math.min(i, 30) * 18}ms"><button type="button" class="arch-item" data-arch="${i}">${esc(displayTitle(g))}${g.url ? '<i class="b-live">Online</i>' : ""}</button></li>`).join("")}</ol>
      </section>

      <aside class="detail" hidden aria-label="Project details"></aside>
      <div class="island" role="status" aria-live="polite"></div>`;
    const $ = (s) => this.root.querySelector(s);
    this.el = { rail: $(".rail"), title: $(".title"), badges: $(".badges"), play: $("[data-play]"), note: $(".note"), top: $(".hero-top"), heroText: $(".hero-text"),
      seg: $(".seg"), pill: $(".seg-pill"), island: $(".island"), ambA: $(".amb-img.a"), ambB: $(".amb-img.b"), music: $("[data-music]"),
      vf: $(".v-featured"), va: $(".v-archive"), detail: $(".detail") };
    this.ambFlip = false;
    this.scoreCache = new Map();
    this.root.addEventListener("click", (e) => {
      const t = e.target.closest("button"); if (!t) return;
      if (t.dataset.view) this.setView(t.dataset.view);
      else if (t.dataset.arch !== undefined) this.openDetail(this.archive[+t.dataset.arch]);
      else if (t.hasAttribute("data-dplay")) this.onPlay?.(this.detailGame);
      else if (t.hasAttribute("data-dclose")) this.closeDetail();
      else if (t.hasAttribute("data-scores")) this.openScores(this.current);
      else if (t.hasAttribute("data-play")) this.play();
      else if (t.hasAttribute("data-exit")) this.onExit?.();
      else if (t.hasAttribute("data-music")) { this.music?.toggle(); this.paintTools(); }
      else if (t.hasAttribute("data-fs")) this.fullscreen?.();
      else if (t.classList.contains("card")) {
        const i = +t.dataset.i;
        if (i === this.sel) this.play(); else { this.focus(i); this.onCue("blip"); }
      }
    });
    addEventListener("resize", () => { this.paintPill(); this.centerCard(true); });
    this.paintTools();
  }
  paintTools() { const on = !!this.music?.on; this.el.music.setAttribute("aria-pressed", String(on)); this.el.music.classList.toggle("on", on); }
  paintPill() {
    const b = this.root.querySelector(`[data-view="${this.view}"]`); if (!b || !b.offsetWidth) return;
    const r = b.getBoundingClientRect(), p = this.el.seg.getBoundingClientRect();
    this.el.pill.style.transform = `translateX(${r.left - p.left}px)`; this.el.pill.style.width = r.width + "px";
  }
  setView(v) {
    if (v === this.view) return;
    this.view = v; this.onCue("blip");
    this.root.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.view === v)));
    this.el.vf.hidden = v !== "featured"; this.el.va.hidden = v !== "archive";
    this.root.classList.toggle("is-archive", v === "archive");
    this.paintPill();
    if (v === "featured") this.focus(this.sel, { instant: true }); else this.el.va.scrollTop = 0;
  }
  shown() { requestAnimationFrame(() => { this.paintPill(); this.centerCard(true); }); }

  focus(i, { instant = false, fromKey = false } = {}) {
    if (!this.feat.length) return;
    this.sel = Math.max(0, Math.min(this.feat.length - 1, i));
    const cards = this.el.rail.children;
    for (const c of cards) c.setAttribute("aria-selected", "false");
    const card = cards[this.sel]; card?.setAttribute("aria-selected", "true");
    if (fromKey) card?.focus({ preventScroll: true });
    this.centerCard(instant);
    this.paintHero(instant);
  }
  centerCard(instant) {
    const card = this.el.rail.children[this.sel]; if (!card) return;
    const rail = this.el.rail, x = card.offsetLeft - (rail.clientWidth - card.offsetWidth) / 2;
    rail.scrollTo({ left: x, behavior: instant || REDUCED ? "auto" : "smooth" });
  }
  paintHero(instant) {
    const g = this.current; if (!g) return;
    const e = this.el, ps = playState(g, this.isStatic);
    e.title.textContent = displayTitle(g);
    e.badges.innerHTML = `${g.url ? '<span class="badge live">Online</span>' : ""}${stageBadge(g) ? `<span class="badge dev">${stageBadge(g)}</span>` : ""}${isMature(g) ? '<span class="badge mature">Rated 17+</span>' : ""}`;
    e.play.querySelector("span").textContent = ps.text; e.play.disabled = !ps.live; e.play.classList.toggle("muted", !ps.live);
    e.note.textContent = ps.note;
    const t = thumbUrl(g), next = this.ambFlip ? e.ambA : e.ambB, prev = this.ambFlip ? e.ambB : e.ambA;
    next.style.backgroundImage = t ? `url("${t}")` : "none";
    next.classList.add("on"); prev.classList.remove("on"); this.ambFlip = !this.ambFlip;
    if (!instant && !REDUCED) e.heroText.animate([{ opacity: 0, transform: "translateY(18px) scale(.98)" }, { opacity: 1, transform: "none" }], { duration: 560, easing: "cubic-bezier(.2,1.25,.3,1)" });
    this.paintTop(g);
    this.onFocus(g);
  }
  play() { const g = this.current; if (g && this.view === "featured") this.onPlay(g); }

  // ---- project details drawer (Archive entries link here instead of a dead Play button) ----
  openDetail(g) {
    if (!g) return;
    this.detailGame = g;
    const t = thumbUrl(g), a = g.assets || {};
    const size = g.size_bytes ? (g.size_bytes > 1073741824 ? (g.size_bytes / 1073741824).toFixed(1) + " GB" : Math.max(1, Math.round(g.size_bytes / 1048576)) + " MB") : "";
    const counts = [a.models3d ? a.models3d + " 3D models" : "", a.images ? a.images + " images" : "", a.audio ? a.audio + " audio" : ""].filter(Boolean).join(" · ");
    const models = Array.isArray(g.models_detected) ? g.models_detected.filter((m) => typeof m === "string" && m.length > 2 && !/^[\d,.\s]+$/.test(m)).join(", ") : "";
    this.el.detail.innerHTML = `
      <div class="d-sheet" role="dialog" aria-modal="true" aria-label="${esc(displayTitle(g))} details">
        <button type="button" class="d-close" data-dclose aria-label="Close details"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        ${t ? `<div class="d-art"><img src="${t}" alt="" decoding="async"></div>` : ""}
        <div class="d-badges">${g.url ? '<span class="badge live">Online</span>' : '<span class="badge off">Not hosted online</span>'}${stageBadge(g) ? `<span class="badge dev">${stageBadge(g)}</span>` : ""}${isMature(g) ? '<span class="badge mature">Rated 17+</span>' : ""}</div>
        <h2 class="d-title">${esc(displayTitle(g))}</h2>
        ${g.subtitle ? `<p class="d-sub">${esc(g.subtitle)}</p>` : ""}
        ${g.desc ? `<p class="d-desc">${esc(g.desc)}</p>` : ""}
        <dl class="d-meta">
          ${g.engine ? `<div><dt>Engine</dt><dd>${esc(g.engine)}</dd></div>` : ""}
          ${g.year ? `<div><dt>Year</dt><dd>${esc(String(g.year))}</dd></div>` : ""}
          ${size ? `<div><dt>Project size</dt><dd>${size}</dd></div>` : ""}
          ${counts ? `<div><dt>Assets</dt><dd>${counts}</dd></div>` : ""}
          ${models ? `<div><dt>Built with</dt><dd>${esc(models)}</dd></div>` : ""}
          <div><dt>Status</dt><dd>${g.status === "indev" ? "In development" : g.status === "alpha" ? "Early access" : g.status === "archived" ? "Archived" : g.status === "playable" ? "Playable" : esc(g.status || "—")}</dd></div>
        </dl>
        <div class="d-actions">
          ${g.url || !this.isStatic ? '<button type="button" class="btn primary" data-dplay><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg><span>' + (g.url ? "Play" : this.isStatic ? "" : "Open") + '</span></button>' : '<span class="d-note">This project runs on Sage\'s PC — it is not hosted online.</span>'}
        </div>
      </div>`;
    this.el.detail.hidden = false;
    requestAnimationFrame(() => this.el.detail.classList.add("open"));
    this.onCue("blip");
    this.el.detail.querySelector(".d-close")?.focus();
    this.el.detail.querySelector("[data-dclose]")?.addEventListener("keydown", (e) => { if (e.key === "Escape") this.closeDetail(); });
  }
  closeDetail() {
    const d = this.el.detail; if (d.hidden) return;
    d.classList.remove("open");
    setTimeout(() => { d.hidden = true; d.innerHTML = ""; }, REDUCED ? 0 : 220);
    this.onCue("blip");
  }

  // ---- live score boards (arcade-scores Worker). Absent on the local arcade.py server: the boards then say so. ----
  fetchTop(g) {
    if (!this.scoreCache.has(g.id)) {
      this.scoreCache.set(g.id, fetch("/api/scores/" + encodeURIComponent(g.id), { cache: "no-store" })
        .then((res) => { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
        .then((data) => data.top || [])
        .catch(() => null));
    }
    return this.scoreCache.get(g.id);
  }
  paintTop(g) {
    this.el.top.textContent = "";
    this.fetchTop(g).then((top) => {
      if (this.current !== g || !top || !top.length) return;
      this.el.top.textContent = "Top score " + Number(top[0].score).toLocaleString() + " · " + top[0].name;
    });
  }
  async openScores(g) {
    if (!g) return;
    this.detailGame = g;
    const rows = (top) => top.length
      ? `<ol class="s-list">${top.map((r, i) => `<li><span class="s-rank">${i + 1}</span><span class="s-name">${esc(r.name)}</span><span class="s-score">${Number(r.score).toLocaleString()}</span></li>`).join("")}</ol>`
      : '<p class="d-note">No scores yet. Be the first on the board.</p>';
    const remembered = esc(localStorage.getItem("sage-arcade-name") || "");
    this.el.detail.innerHTML = `
      <div class="d-sheet" role="dialog" aria-modal="true" aria-label="${esc(displayTitle(g))} high scores">
        <button type="button" class="d-close" data-dclose aria-label="Close high scores"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        <div class="d-badges"><span class="badge live">High scores</span></div>
        <h2 class="d-title">${esc(displayTitle(g))}</h2>
        <div class="s-body"><p class="d-note">Loading the board…</p></div>
        <form class="s-form" autocomplete="off">
          <input name="name" maxlength="12" placeholder="Your name" value="${remembered}" aria-label="Your name" required>
          <input name="score" type="number" inputmode="numeric" min="0" max="1000000000" step="1" placeholder="Score" aria-label="Score" required>
          <button type="submit" class="btn primary"><span>Submit score</span></button>
        </form>
        <p class="s-status" role="status" aria-live="polite"></p>
        <div class="d-actions">${g.url || !this.isStatic ? '<button type="button" class="btn" data-dplay><span>Play</span></button>' : ""}</div>
      </div>`;
    this.el.detail.onkeydown = (e) => { if (e.key === "Escape") this.closeDetail(); };
    this.el.detail.hidden = false;
    requestAnimationFrame(() => this.el.detail.classList.add("open"));
    this.onCue("blip");
    this.el.detail.querySelector(".d-close")?.focus();

    const body = this.el.detail.querySelector(".s-body"), form = this.el.detail.querySelector(".s-form");
    const status = this.el.detail.querySelector(".s-status");
    const top = await this.fetchTop(g);
    if (!this.el.detail.querySelector(".s-form") || this.detailGame !== g) return;
    if (top === null) {
      body.innerHTML = '<p class="d-note">Score boards are online only. This copy of the arcade is not connected to them.</p>';
      form.querySelectorAll("input, button").forEach((el) => { el.disabled = true; });
      return;
    }
    body.innerHTML = rows(top);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (form.dataset.busy) return;
      const fd = new FormData(form), nm = String(fd.get("name") || "").trim(), score = Number(fd.get("score"));
      if (!Number.isSafeInteger(score) || score < 0 || score > 1000000000) { status.textContent = "Enter a whole number from 0 to 1,000,000,000."; return; }
      // busy flag, not a disabled button: disabling drops focus, and the Escape key then stops reaching the sheet
      form.dataset.busy = "1"; status.textContent = "Saving…";
      try {
        const res = await fetch("/api/scores/" + encodeURIComponent(g.id), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: nm, score }) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Submit failed");
        localStorage.setItem("sage-arcade-name", nm);
        this.scoreCache.set(g.id, Promise.resolve(data.top));
        body.innerHTML = rows(data.top);
        form.querySelector('input[name="score"]').value = "";
        status.textContent = data.rank ? `Ranked #${data.rank}!` : "Not on the top 10 this time.";
        this.onCue("coin");
        this.paintTop(g);
      } catch (err) { status.textContent = String(err.message || "Submit failed"); }
      finally { delete form.dataset.busy; }
    });
  }

  toast(msg) {
    const isl = this.el.island; isl.textContent = msg; isl.classList.remove("show"); void isl.offsetWidth; isl.classList.add("show");
    clearTimeout(this.toastT); this.toastT = setTimeout(() => isl.classList.remove("show"), 2600);
  }

  // controller / keyboard verbs
  act(a) {
    if (!this.el.detail.hidden) {
      if (a === "B") { this.closeDetail(); return true; }
      if (a === "A") { this.onPlay?.(this.detailGame); return true; }
      return true;
    }
    if (this.view === "archive") {
      if (a === "B" || a === "left" || a === "up" && this.el.va.scrollTop <= 0) { this.setView("featured"); return true; }
      if (a === "down") { this.el.va.scrollBy({ top: 160, behavior: "smooth" }); return true; }
      if (a === "up") { this.el.va.scrollBy({ top: -160, behavior: "smooth" }); return true; }
      if (a === "A" || a === "START") {   // open details for the first entry in view
        const btn = [...this.el.va.querySelectorAll(".arch-item")].find((b) => b.getBoundingClientRect().bottom > 80);
        if (btn) this.openDetail(this.archive[+btn.dataset.arch]);
        return true;
      }
      return true;
    }
    switch (a) {
      case "left": if (this.sel > 0) { this.focus(this.sel - 1, { fromKey: true }); this.onCue("blip"); } return true;
      case "right": if (this.sel < this.feat.length - 1) { this.focus(this.sel + 1, { fromKey: true }); this.onCue("blip"); } return true;
      case "down": this.setView("archive"); return true;
      case "up": return true;
      case "A": case "coin": case "START": this.play(); return true;
      case "B": this.onExit?.(); return true;
    }
    return false;
  }
}
