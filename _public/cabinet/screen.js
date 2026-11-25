// SAGE ARCADE — the game-select UI that runs on the cabinet's CRT.
// Drawn into a 1024x768 2D canvas every frame; main.js maps it onto the curved screen mesh.
"use strict";

export const W = 1024, H = 768;
const GOLD = "#d8b46a", GOLD_HI = "#f6e3a8", GOLD_LO = "#8c6a2c", IVORY = "#f2eee1", FAINT = "rgba(242,238,225,.46)", CRIMSON = "#d4484a";
const SERIF = '"Marcellus SC", "Cinzel", Georgia, serif';
const SANS = '"Josefin Sans", "Futura", "Century Gothic", system-ui, sans-serif';
const STATUS = { playable: "PLAYABLE", alpha: "ALPHA", indev: "IN DEV", archived: "ARCHIVED" };
const STATUS_RANK = { playable: 0, alpha: 1, indev: 2, archived: 3 };
export const FILTERS = [
  ["ALL", () => true],
  ["ONLINE", (g) => !!g.url],
  ["WEB", (g) => g.kind === "web" || g.kind === "web-single"],
  ["NATIVE", (g) => g.kind === "native"],
  ["IN DEV", (g) => g.status === "indev" || g.status === "archived"],
];
const ROW_H = 64, LIST_Y = 104, LIST_H = 580, LIST_X = 32, LIST_W = 392;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pad2 = (n) => String(n).padStart(2, "0");
const fmtSize = (b) => (!b ? "—" : b >= 1e9 ? (b / 1e9).toFixed(1) + " GB" : (b / 1e6).toFixed(1) + " MB");
const isMature = (g) => (g.tags || []).includes("17+");

export class ScreenUI {
  constructor(games, { isStatic }) {
    this.isStatic = isStatic;
    this.canvas = document.createElement("canvas");
    this.canvas.width = W; this.canvas.height = H;
    this.ctx = this.canvas.getContext("2d");
    this.all = [...games].sort((a, b) =>
      (!!b.url - !!a.url) || ((STATUS_RANK[a.status] ?? 4) - (STATUS_RANK[b.status] ?? 4)) ||
      ((b.scorecard?.overall || 0) - (a.scorecard?.overall || 0)));
    this.state = "attract";
    this.filter = 0;
    this.sel = 0;
    this.scroll = 0;
    this.detailScroll = 0;
    this.hits = [];
    this.thumbs = new Map();
    this.toastMsg = null; this.toastAt = 0;
    this.hover = null;
    this.attractIdx = 0;
    this.listCache = null;
    this.compact = false;
  }

  get list() {
    if (!this.listCache) this.listCache = this.all.filter(FILTERS[this.filter][1]);
    return this.listCache;
  }
  get current() { return this.list[this.sel] || null; }
  get playable() { return this.all.filter((g) => g.url).length; }

  thumb(g) {
    if (!g || !g.thumb) return null;
    let t = this.thumbs.get(g.id);
    if (!t) {
      t = { img: new Image(), ok: false };
      t.img.decoding = "async";
      t.img.onload = () => { t.ok = true; };
      t.img.src = "thumb/" + encodeURIComponent(g.id);
      this.thumbs.set(g.id, t);
    }
    return t.ok ? t.img : null;
  }
  prefetch() { const l = this.list; for (let i = -2; i <= 3; i++) this.thumb(l[this.sel + i]); }

  toast(msg) { this.toastMsg = msg; this.toastAt = performance.now(); }

  // ---------- input (returns a sound cue name, or null) ----------
  start() {
    if (this.state === "attract") { this.state = "select"; this.prefetch(); return "power"; }
    if (this.state === "select") { this.state = "detail"; this.detailScroll = 0; return "select"; }
    return null;
  }
  move(d) {
    if (this.state === "attract") return this.start();
    const n = this.list.length; if (!n) return null;
    if (this.state === "detail") { this.detailScroll = clamp(this.detailScroll + d, 0, 6); return "blip"; }
    const next = clamp(this.sel + d, 0, n - 1);
    if (next === this.sel) return null;
    this.sel = next; this.prefetch(); return "blip";
  }
  shelf(d) {
    if (this.state === "attract") return this.start();
    if (this.state === "detail") {
      const n = this.list.length; if (n < 2) return null;
      this.sel = (this.sel + d + n) % n; this.detailScroll = 0; this.prefetch(); return "blip";
    }
    const f = (this.filter + d + FILTERS.length) % FILTERS.length;
    return this.setFilter(f);
  }
  setFilter(f) {
    if (f === this.filter) return null;
    const keep = this.current?.id;
    this.filter = f; this.listCache = null;
    const i = this.list.findIndex((g) => g.id === keep);
    this.sel = i >= 0 ? i : 0;
    this.scroll = this.targetScroll();
    this.prefetch();
    return "blip";
  }
  a() {
    if (this.state === "attract" || this.state === "select") return this.start();
    return "play"; // detail: A launches (play() explains when a game is not hosted)
  }
  b() {
    if (this.state === "detail") { this.state = "select"; return "back"; }
    if (this.state === "select") { this.state = "attract"; return "back"; }
    return null;
  }
  // canvas-space click; returns { cue, action }
  click(x, y) {
    if (this.state === "attract") return { cue: this.start() };
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h.fn() || {};
    }
    return {};
  }
  hoverAt(x, y) {
    let found = null;
    if (this.state !== "attract") for (const h of this.hits) if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) found = h;
    this.hover = found ? found.key : null;
    return !!found || this.state === "attract";
  }
  wheel(d) { return this.move(d > 0 ? 1 : -1); }

  get L() {
    return this.compact
      ? { x: 32, y: 392, w: 944, h: 288, row: 72, fTitle: 32, fSub: 18, fNum: 20, fTag: 18, indent: 66 }
      : { x: LIST_X, y: LIST_Y, w: LIST_W, h: LIST_H, row: ROW_H, fTitle: 21, fSub: 13, fNum: 14, fTag: 12, indent: 52 };
  }
  targetScroll() {
    const L = this.L, maxS = Math.max(0, this.list.length * L.row - L.h);
    return clamp(this.sel * L.row - L.h / 2 + L.row / 2, 0, maxS);
  }

  // ---------- drawing ----------
  draw(t) {
    const c = this.ctx;
    this.hits = [];
    c.save();
    c.clearRect(0, 0, W, H);
    const bg = c.createRadialGradient(W / 2, H * 0.42, 40, W / 2, H / 2, W * 0.75);
    bg.addColorStop(0, "#15120c"); bg.addColorStop(1, "#030303");
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    if (this.state === "attract") this.drawAttract(t);
    else if (this.state === "select") this.compact ? this.drawSelectCompact(t) : this.drawSelect(t);
    else this.compact ? this.drawDetailCompact(t) : this.drawDetail(t);
    this.drawCorners();
    this.drawToast(t);
    c.restore();
  }

  goldGrad(y0, y1) {
    const g = this.ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, GOLD_HI); g.addColorStop(0.45, GOLD); g.addColorStop(0.55, GOLD_LO); g.addColorStop(1, "#ecd28f");
    return g;
  }
  text(s, x, y, { font = `400 18px ${SANS}`, color = IVORY, align = "left", spacing = 0, maxW } = {}) {
    const c = this.ctx;
    c.font = font; c.fillStyle = color; c.textAlign = align; c.textBaseline = "alphabetic";
    if ("letterSpacing" in c) c.letterSpacing = spacing + "px";
    if (maxW) c.fillText(s, x, y, maxW); else c.fillText(s, x, y);
    if ("letterSpacing" in c) c.letterSpacing = "0px";
  }
  fitFont(s, weight, family, size, maxW, min = 18) {
    const c = this.ctx;
    for (let px = size; px >= min; px -= 2) { c.font = `${weight} ${px}px ${family}`; if (c.measureText(s).width <= maxW) return c.font; }
    return `${weight} ${min}px ${family}`;
  }
  rule(x0, x1, y, alpha = 0.7) {
    const c = this.ctx, g = c.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, "rgba(216,180,106,0)"); g.addColorStop(0.5, `rgba(216,180,106,${alpha})`); g.addColorStop(1, "rgba(216,180,106,0)");
    c.fillStyle = g; c.fillRect(x0, y, x1 - x0, 1);
  }
  diamond(x, y, r, color = GOLD) {
    const c = this.ctx; c.fillStyle = color; c.beginPath();
    c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.fill();
  }
  drawCorners() {
    // stepped art-deco corner brackets
    const c = this.ctx; c.strokeStyle = "rgba(216,180,106,.55)"; c.lineWidth = 1.5;
    const m = 14, s = 26;
    for (const [x, y, sx, sy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]]) {
      c.beginPath();
      c.moveTo(x, y + sy * s); c.lineTo(x, y); c.lineTo(x + sx * s, y);
      c.moveTo(x + sx * 6, y + sy * (s - 8)); c.lineTo(x + sx * 6, y + sy * 6); c.lineTo(x + sx * (s - 8), y + sy * 6);
      c.stroke();
    }
  }

  drawAttract(t) {
    const c = this.ctx;
    // drifting backdrop from the library
    const pool = this.all.filter((g) => g.thumb);
    if (pool.length) {
      const period = 4.5, k = Math.floor(t / period), f = (t % period) / period;
      const g = pool[k % pool.length]; this.thumb(pool[(k + 1) % pool.length]);
      const img = this.thumb(g);
      if (img) {
        const s = 1.08 + f * 0.08, w = W * s, h = (W * s) * img.height / img.width;
        c.save(); c.globalAlpha = 0.16 * Math.min(1, f * 4, (1 - f) * 4);
        if ("filter" in c) c.filter = "grayscale(.7) sepia(.35)";
        c.drawImage(img, (W - w) / 2 - f * 30, (H - h) / 2, w, h); c.restore();
      }
    }
    // sunburst
    c.save(); c.translate(W / 2, H * 0.95); c.rotate(t * 0.03);
    for (let i = 0; i < 28; i++) {
      c.rotate(Math.PI * 2 / 28);
      c.fillStyle = i % 2 ? "rgba(216,180,106,.045)" : "rgba(216,180,106,.015)";
      c.beginPath(); c.moveTo(0, 0); c.lineTo(-40, -900); c.lineTo(40, -900); c.closePath(); c.fill();
    }
    c.restore();
    this.text("SAGE", W / 2, 300, { font: `400 150px ${SERIF}`, color: this.goldGrad(190, 300), align: "center", spacing: 18 });
    this.text("ARCADE", W / 2, 420, { font: `400 96px ${SERIF}`, color: this.goldGrad(345, 420), align: "center", spacing: 22 });
    this.rule(250, 774, 456, 0.9); this.diamond(W / 2, 456, 6);
    this.text(`${this.all.length} CARTRIDGES · ${this.playable} PLAY ONLINE · WEB · UNREAL · UNITY · RUST`, W / 2, 500,
      { font: `400 18px ${SANS}`, color: FAINT, align: "center", spacing: 3 });
    if (Math.floor(t * 1.6) % 2 === 0)
      this.text("PRESS START", W / 2, 600, { font: `600 34px ${SANS}`, color: IVORY, align: "center", spacing: 10 });
    this.text("JOYSTICK · ARROW KEYS · OR TOUCH THE GLASS", W / 2, 645, { font: `400 14px ${SANS}`, color: "rgba(216,180,106,.7)", align: "center", spacing: 4 });
    this.text("MMXXVI · ALCYONE INDUSTRIES", W / 2, 728, { font: `400 13px ${SANS}`, color: "rgba(242,238,225,.3)", align: "center", spacing: 5 });
  }

  drawHeader(title, right) {
    this.text(title, 40, 58, { font: `400 30px ${SERIF}`, color: this.goldGrad(32, 60), spacing: 4 });
    if (right) right();
    this.rule(24, W - 24, 84, 0.75);
  }

  drawTabs() {
    const c = this.ctx; let x = W - 40;
    const items = FILTERS.map(([name], i) => ({ name, i, n: this.all.filter(FILTERS[i][1]).length })).reverse();
    for (const it of items) {
      const label = `${it.name} ${it.n}`;
      c.font = `600 15px ${SANS}`; if ("letterSpacing" in c) c.letterSpacing = "3px";
      const w = c.measureText(label).width; if ("letterSpacing" in c) c.letterSpacing = "0px";
      x -= w;
      const active = it.i === this.filter, hov = this.hover === "tab" + it.i;
      this.text(label, x, 56, { font: `600 15px ${SANS}`, color: active ? GOLD : hov ? IVORY : "rgba(242,238,225,.42)", spacing: 3 });
      if (active) { c.fillStyle = GOLD; c.fillRect(x, 64, w - 3, 2); }
      const i = it.i;
      this.hits.push({ key: "tab" + i, x: x - 8, y: 26, w: w + 16, h: 50, fn: () => ({ cue: this.setFilter(i) }) });
      x -= 30;
    }
  }

  drawList(t) {
    const c = this.ctx, list = this.list, L = this.L;
    this.scroll += (this.targetScroll() - this.scroll) * 0.22;
    c.save(); c.beginPath(); c.rect(L.x, L.y, L.w, L.h); c.clip();
    if (!list.length) this.text("NO CARTRIDGES ON THIS SHELF", L.x + 16, L.y + 40, { font: `400 ${L.fSub + 4}px ${SANS}`, color: FAINT, spacing: 2 });
    const first = Math.max(0, Math.floor(this.scroll / L.row) - 1), last = Math.min(list.length, first + Math.ceil(L.h / L.row) + 3);
    for (let i = first; i < last; i++) {
      const g = list[i], y = L.y + i * L.row - this.scroll, on = i === this.sel, hov = this.hover === "row" + i;
      if (on) {
        const gr = c.createLinearGradient(L.x, 0, L.x + L.w, 0);
        gr.addColorStop(0, "rgba(216,180,106,.26)"); gr.addColorStop(1, "rgba(216,180,106,0)");
        c.fillStyle = gr; c.fillRect(L.x, y + 4, L.w, L.row - 8);
        c.fillStyle = GOLD; c.fillRect(L.x, y + 4, 3, L.row - 8);
      } else if (hov) { c.fillStyle = "rgba(242,238,225,.05)"; c.fillRect(L.x, y + 4, L.w, L.row - 8); }
      this.text(pad2(i + 1), L.x + 16, y + L.row * 0.62, { font: `600 ${L.fNum}px ${SANS}`, color: on ? GOLD : "rgba(216,180,106,.55)", spacing: 1 });
      this.text(g.title, L.x + L.indent, y + L.row * 0.5, { font: `${on ? 700 : 600} ${L.fTitle}px ${SANS}`, color: on ? GOLD_HI : IVORY, maxW: L.w - L.indent - 90, spacing: 1 });
      this.text(`${(g.engine || "").toUpperCase()} · ${g.year || ""}`, L.x + L.indent, y + L.row * 0.81, { font: `400 ${L.fSub}px ${SANS}`, color: "rgba(242,238,225,.4)", maxW: L.w - L.indent - 90, spacing: 1.5 });
      const tag = g.url ? "ONLINE" : STATUS[g.status] || "";
      this.text(tag, L.x + L.w - 12, y + L.row * 0.62, { font: `600 ${L.fTag}px ${SANS}`, color: g.url ? GOLD : "rgba(242,238,225,.38)", align: "right", spacing: 2 });
      const idx = i;
      if (y + L.row > L.y && y < L.y + L.h)
        this.hits.push({ key: "row" + idx, x: L.x, y: Math.max(L.y, y), w: L.w, h: L.row, fn: () => {
          if (this.sel === idx) { this.state = "detail"; this.detailScroll = 0; return { cue: "select" }; }
          this.sel = idx; this.prefetch(); return { cue: "blip" };
        } });
    }
    c.restore();
    // fade edges + scrollbar
    for (const [y, dir] of [[L.y, 1], [L.y + L.h, -1]]) {
      const g = c.createLinearGradient(0, y, 0, y + dir * 26); g.addColorStop(0, "rgba(5,5,4,.9)"); g.addColorStop(1, "rgba(5,5,4,0)");
      c.fillStyle = g; c.fillRect(L.x, dir > 0 ? y : y - 26, L.w, 26);
    }
    if (list.length * L.row > L.h) {
      const h = L.h * L.h / (list.length * L.row), y = L.y + (L.h - h) * (this.scroll / (list.length * L.row - L.h));
      c.fillStyle = "rgba(242,238,225,.08)"; c.fillRect(L.x + L.w + 8, L.y, 2, L.h);
      c.fillStyle = GOLD; c.fillRect(L.x + L.w + 8, y, 2, h);
    }
  }

  drawSelect(t) {
    const c = this.ctx, list = this.list;
    this.drawHeader("SELECT CARTRIDGE", () => this.drawTabs());
    this.drawList(t);
    const g = this.current;
    if (g) this.drawPreview(g, t);
    this.drawHints([["▲▼", "BROWSE"], ["◀▶", "SHELF"], ["A", "DETAILS"], ["B", "BACK"], ["COIN", g?.url ? "PLAY ONLINE" : "PLAY"]]);
  }

  drawThumb(g, x, y, w, h, t) {
    const c = this.ctx, img = this.thumb(g);
    c.fillStyle = "#0d0c0a"; c.fillRect(x, y, w, h);
    if (img) {
      const s = Math.max(w / img.width, h / img.height), iw = img.width * s, ih = img.height * s;
      c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
      c.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); c.restore();
    } else {
      this.text(g.title.split(/[\s:/]+/).filter(Boolean).slice(0, 2).map((s) => s[0]).join(""), x + w / 2, y + h / 2 + 30,
        { font: `400 90px ${SERIF}`, color: "rgba(216,180,106,.25)", align: "center", spacing: 8 });
    }
    c.strokeStyle = "rgba(216,180,106,.8)"; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    c.strokeStyle = "rgba(216,180,106,.3)"; c.strokeRect(x - 5.5, y - 5.5, w + 11, h + 11);
    // badges
    let bx = x + 12;
    const badge = (label, fill, ink) => {
      c.font = `700 12px ${SANS}`; if ("letterSpacing" in c) c.letterSpacing = "2px";
      const bw = c.measureText(label).width + 18; if ("letterSpacing" in c) c.letterSpacing = "0px";
      c.fillStyle = fill; c.fillRect(bx, y + 12, bw, 24);
      this.text(label, bx + 9, y + 29, { font: `700 12px ${SANS}`, color: ink, spacing: 2 });
      bx += bw + 8;
    };
    if (g.url) badge("▶ PLAY ONLINE", GOLD, "#0b0a08");
    if (isMature(g)) badge("17+ MATURE", CRIMSON, "#fff");
    if (g.status === "archived") badge("ARCHIVED", "rgba(0,0,0,.7)", IVORY);
  }

  drawScore(g, x, y, barW) {
    const sc = g.scorecard || {};
    [["PLAYABILITY", "playability"], ["SYSTEMS", "systems"], ["CONTENT", "content"], ["POLISH", "polish"], ["TOOLING", "tooling"]].forEach(([label, k], i) => {
      const yy = y + i * 21, v = sc[k] || 0;
      this.text(label, x, yy + 9, { font: `600 11px ${SANS}`, color: "rgba(242,238,225,.5)", spacing: 2 });
      this.ctx.fillStyle = "rgba(242,238,225,.08)"; this.ctx.fillRect(x + 112, yy + 2, barW, 6);
      this.ctx.fillStyle = GOLD; this.ctx.fillRect(x + 112, yy + 2, barW * v / 100, 6);
      this.text(String(v), x + 122 + barW, yy + 10, { font: `600 12px ${SANS}`, color: IVORY });
    });
  }

  drawPreview(g, t) {
    const x = 452, w = 540;
    this.drawThumb(g, x, 104, w, 304, t);
    this.hits.push({ key: "thumb", x, y: 104, w, h: 304, fn: () => { this.state = "detail"; this.detailScroll = 0; return { cue: "select" }; } });
    this.text(g.title, x, 458, { font: this.fitFont(g.title, 400, SERIF, 40, w), color: this.goldGrad(424, 460), spacing: 2 });
    this.text(g.subtitle || "", x, 488, { font: `400 17px ${SANS}`, color: "rgba(242,238,225,.72)", maxW: w, spacing: 1 });
    this.text(`${(g.engine || "").toUpperCase()}  ·  ${g.year || ""}  ·  ${STATUS[g.status] || ""}`, x, 516, { font: `600 13px ${SANS}`, color: GOLD, maxW: w, spacing: 2.5 });
    this.drawScore(g, x, 540, 250);
    const ov = g.scorecard?.overall ?? "—";
    this.text(String(ov), x + w, 612, { font: `400 74px ${SERIF}`, color: this.goldGrad(556, 612), align: "right" });
    this.text("SCORECARD", x + w, 640, { font: `600 11px ${SANS}`, color: "rgba(242,238,225,.45)", align: "right", spacing: 3 });
    this.text(`${pad2(this.sel + 1)} / ${pad2(this.list.length)}`, x + w, 670, { font: `600 12px ${SANS}`, color: "rgba(216,180,106,.6)", align: "right", spacing: 3 });
  }

  wrap(s, maxW, font) {
    const c = this.ctx; c.font = font; const out = []; let line = "";
    for (const word of String(s || "").split(/\s+/)) {
      const test = line ? line + " " + word : word;
      if (c.measureText(test).width > maxW && line) { out.push(line); line = word; } else line = test;
    }
    if (line) out.push(line);
    return out;
  }

  drawDetail(t) {
    const g = this.current; if (!g) { this.state = "select"; return; }
    this.drawHeader("CARTRIDGE " + pad2(this.sel + 1), () =>
      this.text("◀ ▶  PREV / NEXT", W - 40, 56, { font: `600 14px ${SANS}`, color: "rgba(242,238,225,.45)", align: "right", spacing: 3 }));
    this.drawThumb(g, 40, 108, 432, 243, t);
    // facts
    const facts = [
      ["ENGINE", g.engine], ["YEAR", g.year], ["STATUS", STATUS[g.status]], ["ON DISK", fmtSize(g.size_bytes)],
      ["ASSETS", g.assets ? `${g.assets.models3d} 3D · ${g.assets.images} IMG · ${g.assets.audio} AUDIO` : "—"],
      ["EST. ASSET API", g.api_cost_est ? `$${Math.round(g.api_cost_est.low)}–$${Math.round(g.api_cost_est.high)}` : "—"],
    ];
    facts.forEach(([k, v], i) => {
      const y = 392 + i * 34;
      this.text(k, 40, y, { font: `600 11px ${SANS}`, color: "rgba(216,180,106,.75)", spacing: 2.5 });
      this.text(String(v ?? "—"), 472, y, { font: `400 15px ${SANS}`, color: IVORY, align: "right", maxW: 300 });
      this.ctx.fillStyle = "rgba(242,238,225,.07)"; this.ctx.fillRect(40, y + 12, 432, 1);
    });
    const x = 512, w = 480;
    this.text(g.title, x, 142, { font: this.fitFont(g.title, 400, SERIF, 42, w), color: this.goldGrad(106, 144), spacing: 2 });
    this.text(g.subtitle || "", x, 172, { font: `400 17px ${SANS}`, color: "rgba(242,238,225,.72)", maxW: w, spacing: 1 });
    // tags
    let tx = x; const c = this.ctx;
    for (const tag of (g.tags || []).slice(0, 5)) {
      c.font = `600 11px ${SANS}`; if ("letterSpacing" in c) c.letterSpacing = "2px";
      const tw = c.measureText(tag.toUpperCase()).width + 16; if ("letterSpacing" in c) c.letterSpacing = "0px";
      if (tx + tw > x + w) break;
      const mature = tag === "17+";
      c.strokeStyle = mature ? CRIMSON : "rgba(216,180,106,.6)"; c.strokeRect(tx + 0.5, 192.5, tw, 22);
      this.text(tag.toUpperCase(), tx + 8, 208, { font: `600 11px ${SANS}`, color: mature ? "#ff8f8f" : GOLD, spacing: 2 });
      tx += tw + 8;
    }
    const font = `400 17px ${SANS}`, lines = this.wrap(g.desc, w, font), maxLines = 8;
    const off = clamp(this.detailScroll, 0, Math.max(0, lines.length - maxLines));
    lines.slice(off, off + maxLines).forEach((ln, i) => this.text(ln, x, 252 + i * 27, { font, color: "rgba(242,238,225,.86)" }));
    if (lines.length > maxLines) this.text("▼ MORE", x + w, 252 + maxLines * 27, { font: `600 11px ${SANS}`, color: GOLD, align: "right", spacing: 2 });
    this.drawScore(g, x, 494, 240);
    this.text(String(g.scorecard?.overall ?? "—"), x + w, 576, { font: `400 64px ${SERIF}`, color: this.goldGrad(526, 576), align: "right" });
    // call to action
    let label, live = true;
    if (g.url) label = "INSERT COIN  ·  PLAY ONLINE  ▸";
    else if (!this.isStatic && g.kind !== "none") label = g.kind === "native" ? "PRESS A  ·  LAUNCH ON THIS PC  ▸" : "PRESS A  ·  PLAY ON THIS PC  ▸";
    else if (!this.isStatic) label = "PRESS A  ·  OPEN THE PROJECT FOLDER";
    else { label = g.status === "indev" ? "IN DEVELOPMENT  ·  NOT PUBLIC YET" : "PLAYS ON SAGE'S PC  ·  NOT HOSTED YET"; live = false; }
    const by = 612, bh = 56, hov = this.hover === "cta";
    if (live) {
      c.fillStyle = hov ? GOLD_HI : GOLD; c.fillRect(x, by, w, bh);
      const pulse = 0.5 + 0.5 * Math.sin(t * 4);
      c.strokeStyle = `rgba(246,227,168,${0.25 + 0.45 * pulse})`; c.lineWidth = 1; c.strokeRect(x - 5.5, by - 5.5, w + 11, bh + 11);
      this.text(label, x + w / 2, by + 36, { font: `700 17px ${SANS}`, color: "#0b0a08", align: "center", spacing: 3, maxW: w - 30 });
      this.hits.push({ key: "cta", x, y: by, w, h: bh, fn: () => ({ action: "play" }) });
    } else {
      c.strokeStyle = "rgba(242,238,225,.25)"; c.strokeRect(x + 0.5, by + 0.5, w - 1, bh - 1);
      this.text(label, x + w / 2, by + 35, { font: `600 14px ${SANS}`, color: "rgba(242,238,225,.55)", align: "center", spacing: 3, maxW: w - 30 });
    }
    const canPlay = !!g.url || !this.isStatic;
    this.drawHints([["◀▶", "PREV/NEXT"], ["▲▼", "SCROLL"], ...(canPlay ? [["A", g.url ? "PLAY" : "LAUNCH"]] : []), ["B", "BACK"], ...(canPlay ? [["COIN", "PLAY"]] : [])]);
  }

  // ---------- compact layouts (phones: the tube is small, so type is big and there is one column) ----------
  drawShelfSwitcher(label) {
    this.text(label, W / 2, 60, { font: `600 30px ${SANS}`, color: GOLD, align: "center", spacing: 6 });
    for (const [x, d, glyph] of [[60, -1, "◀"], [W - 60, 1, "▶"]]) {
      this.text(glyph, x, 60, { font: `600 32px ${SANS}`, color: this.hover === "arrow" + d ? GOLD_HI : "rgba(216,180,106,.7)", align: "center" });
      this.hits.push({ key: "arrow" + d, x: x - 60, y: 10, w: 120, h: 74, fn: () => ({ cue: this.shelf(d) }) });
    }
    this.rule(24, W - 24, 84, 0.75);
  }
  drawSelectCompact(t) {
    const [name] = FILTERS[this.filter];
    this.drawShelfSwitcher(`${name} · ${this.list.length}`);
    const g = this.current;
    if (g) {
      this.drawThumb(g, 32, 104, 420, 236, t);
      this.hits.push({ key: "thumb", x: 32, y: 104, w: 420, h: 236, fn: () => { this.state = "detail"; this.detailScroll = 0; return { cue: "select" }; } });
      const x = 480, w = 512;
      this.text(g.title, x, 150, { font: this.fitFont(g.title, 400, SERIF, 46, w, 26), color: this.goldGrad(112, 152), spacing: 1 });
      this.text(g.subtitle || "", x, 192, { font: `400 24px ${SANS}`, color: "rgba(242,238,225,.78)", maxW: w });
      this.text(`${(g.engine || "").toUpperCase()} · ${g.year || ""}`, x, 230, { font: `600 20px ${SANS}`, color: GOLD, maxW: w, spacing: 2 });
      this.text(String(g.scorecard?.overall ?? "—"), x, 322, { font: `400 80px ${SERIF}`, color: this.goldGrad(262, 322) });
      this.text("SCORE", x + 110, 316, { font: `600 18px ${SANS}`, color: "rgba(242,238,225,.5)", spacing: 3 });
    }
    this.rule(24, W - 24, 372, 0.4);
    this.drawList(t);
    this.drawHints([["▲▼", "BROWSE"], ["A", "DETAILS"], ["COIN", "PLAY"]]);
  }
  drawDetailCompact(t) {
    const g = this.current; if (!g) { this.state = "select"; return; }
    this.drawShelfSwitcher(`${pad2(this.sel + 1)} / ${pad2(this.list.length)}`);
    this.drawThumb(g, 32, 104, 400, 225, t);
    const x = 460, w = 532;
    this.text(g.title, x, 150, { font: this.fitFont(g.title, 400, SERIF, 44, w, 26), color: this.goldGrad(112, 152), spacing: 1 });
    this.text(g.subtitle || "", x, 190, { font: `400 23px ${SANS}`, color: "rgba(242,238,225,.78)", maxW: w });
    this.text(`${(g.engine || "").toUpperCase()} · ${g.year || ""} · ${STATUS[g.status] || ""}`, x, 228, { font: `600 18px ${SANS}`, color: GOLD, maxW: w, spacing: 2 });
    this.text(`SCORE ${g.scorecard?.overall ?? "—"}  ·  ${fmtSize(g.size_bytes)}`, x, 266, { font: `600 18px ${SANS}`, color: "rgba(242,238,225,.6)", maxW: w, spacing: 2 });
    if (isMature(g)) this.text("RATED 17+", x, 302, { font: `700 18px ${SANS}`, color: "#ff8f8f", spacing: 3 });
    const font = `400 26px ${SANS}`, lines = this.wrap(g.desc, W - 64, font), maxLines = 6;
    const off = clamp(this.detailScroll, 0, Math.max(0, lines.length - maxLines));
    lines.slice(off, off + maxLines).forEach((ln, i) => this.text(ln, 32, 384 + i * 36, { font, color: "rgba(242,238,225,.88)" }));
    const playable = !!g.url || !this.isStatic, c = this.ctx, by = 604, bh = 70;
    if (playable) {
      c.fillStyle = this.hover === "cta" ? GOLD_HI : GOLD; c.fillRect(32, by, W - 64, bh);
      this.text(g.url ? "INSERT COIN · PLAY ONLINE ▸" : "PRESS A · PLAY ON THIS PC ▸", W / 2, by + 46, { font: `700 26px ${SANS}`, color: "#0b0a08", align: "center", spacing: 3 });
      this.hits.push({ key: "cta", x: 32, y: by, w: W - 64, h: bh, fn: () => ({ action: "play" }) });
    } else {
      c.strokeStyle = "rgba(242,238,225,.3)"; c.strokeRect(32.5, by + 0.5, W - 65, bh - 1);
      this.text(g.status === "indev" ? "IN DEVELOPMENT · NOT PUBLIC YET" : "PLAYS ON SAGE'S PC · NOT HOSTED YET", W / 2, by + 44, { font: `600 22px ${SANS}`, color: "rgba(242,238,225,.6)", align: "center", spacing: 3 });
    }
    this.drawHints(playable ? [["◀▶", "NEXT"], ["A", "PLAY"], ["B", "BACK"]] : [["◀▶", "NEXT"], ["▲▼", "SCROLL"], ["B", "BACK"]]);
  }

  drawHints(items) {
    const c = this.ctx, fs = this.compact ? 20 : 13, bh = this.compact ? 34 : 24, y = this.compact ? 705 : 712;
    c.fillStyle = "rgba(0,0,0,.55)"; c.fillRect(0, 690, W, H - 690);
    this.rule(24, W - 24, 690, 0.45);
    c.font = `600 ${fs}px ${SANS}`;
    const parts = items.map(([k, v]) => ({ k, v, w: 0 }));
    let total = 0;
    for (const p of parts) {
      if ("letterSpacing" in c) c.letterSpacing = "2px";
      p.kw = c.measureText(p.k).width + (this.compact ? 20 : 14); p.vw = c.measureText(p.v).width;
      if ("letterSpacing" in c) c.letterSpacing = "0px";
      p.w = p.kw + 10 + p.vw; total += p.w;
    }
    const gap = 34; let x = (W - total - gap * (parts.length - 1)) / 2;
    for (const p of parts) {
      c.strokeStyle = "rgba(216,180,106,.7)"; c.strokeRect(x + 0.5, y + 0.5, p.kw, bh);
      this.text(p.k, x + (this.compact ? 10 : 7), y + bh * 0.71, { font: `600 ${fs}px ${SANS}`, color: GOLD, spacing: 2 });
      this.text(p.v, x + p.kw + 10, y + bh * 0.71, { font: `600 ${fs}px ${SANS}`, color: "rgba(242,238,225,.62)", spacing: 2 });
      if (p.k === "COIN") this.hits.push({ key: "hintcoin", x, y: y - 4, w: p.w, h: 32, fn: () => ({ action: "play" }) });
      x += p.w + gap;
    }
  }

  drawToast(t) {
    if (!this.toastMsg) return;
    const age = (performance.now() - this.toastAt) / 1000;
    if (age > 2.8) { this.toastMsg = null; return; }
    const c = this.ctx, a = Math.min(1, age * 6, (2.8 - age) * 3);
    c.save(); c.globalAlpha = a;
    c.font = `700 16px ${SANS}`; if ("letterSpacing" in c) c.letterSpacing = "3px";
    const w = Math.min(W - 120, c.measureText(this.toastMsg).width + 60); if ("letterSpacing" in c) c.letterSpacing = "0px";
    const x = (W - w) / 2, y = 618;
    c.fillStyle = "rgba(8,7,5,.94)"; c.fillRect(x, y, w, 52);
    c.strokeStyle = GOLD; c.lineWidth = 1.5; c.strokeRect(x + 0.5, y + 0.5, w - 1, 51);
    this.text(this.toastMsg, W / 2, y + 33, { font: `700 16px ${SANS}`, color: GOLD_HI, align: "center", spacing: 3, maxW: w - 30 });
    c.restore();
  }
}
