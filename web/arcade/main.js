// NU LAUNCH — landing: a futuristic cabinet in a dark studio. Enter flies the camera into the screen,
// and the arcade opens full screen (ui.js). Three.js loads after the UI is ready, so the page is usable fast.
import { ArcadeUI, featured, thumbUrl, displayTitle } from "./ui.js";
import { Music } from "./music.js";
import { Sfx } from "./sfx.js";

const STATIC = /[?&]static\b/.test(location.search) || !/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const PLAYED_KEY = "sage-arcade-played-v1";
const $ = (s) => document.querySelector(s);

async function loadCatalog() {
  const res = await fetch(STATIC ? "games.json" : "/api/games");
  if (!res.ok) throw new Error("catalog " + res.status);
  const all = (await res.json()).games || [];
  // NU Launch showcase rule (deployed): Three.js + in-browser only.
  // Local dev via arcade.py keeps the full library for testing.
  return STATIC ? all.filter((g) => /three\.js/i.test(g.engine || g.kind || "") && g.url) : all;
}
function markPlayed(id) { try { const p = JSON.parse(localStorage.getItem(PLAYED_KEY) || "{}"); p[id] = new Date().toISOString(); localStorage.setItem(PLAYED_KEY, JSON.stringify(p)); } catch {} }

// ------------------------------------------------------------------ app state
const music = new Music();
const sfx = new Sfx(); sfx.on = music.on;
let ui = null, scene3d = null, mode = "landing"; // landing | entering | arcade | exiting
const cue = (n) => { sfx.on = music.on; if (n) sfx.play(n); };

async function play(g) {
  if (!g) return;
  if (STATIC) {
    if (g.url) { markPlayed(g.id); cue("coin"); ui.toast("Launching " + displayTitle(g)); window.open(g.url, "_blank", "noopener"); }
    else { cue("deny"); ui.toast("Plays on Sage's PC — not hosted yet"); }
    return;
  }
  if (g.url) { markPlayed(g.id); cue("coin"); ui.toast("Launching " + displayTitle(g)); window.open(g.url, "_blank", "noopener"); return; }
  const isWeb = g.kind === "web" || g.kind === "web-single";
  const win = isWeb ? window.open("about:blank", "_blank") : null;
  cue("coin");
  try {
    const res = await fetch("/api/launch/" + encodeURIComponent(g.id), { method: "POST" });
    const data = await res.json();
    if (!data.ok) { win?.close(); cue("deny"); ui.toast(data.error || "Launch failed"); return; }
    markPlayed(g.id);
    if (data.kind === "web" && win) { win.location = data.url; ui.toast("Now playing " + displayTitle(g)); }
    else if (g.kind === "native") ui.toast("Launching — watch your taskbar");
    else ui.toast("Opening the project folder");
  } catch { win?.close(); ui.toast("Launch failed"); }
}

function toggleFullscreen() {
  try {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.({ navigationUI: "hide" });
  } catch {}
}

// ------------------------------------------------------------------ enter / exit
function enter() {
  if (mode !== "landing") return;
  music.start(); cue("power");
  $("#landing").classList.add("gone");
  if (!scene3d || REDUCED) return showArcade();
  mode = "entering";
  scene3d.flyIn(() => showArcade());
}
function showArcade() {
  mode = "arcade";
  document.body.classList.add("in-arcade");
  $("#app").hidden = false;
  requestAnimationFrame(() => { $("#app").classList.add("in"); ui.shown(); ui.el.rail.children[ui.sel]?.focus({ preventScroll: true }); });
  scene3d?.pause(true);
  history.replaceState(null, "", "#arcade");
}
function exit() {
  if (mode !== "arcade" || !scene3d) return;
  mode = "exiting";
  $("#app").classList.remove("in");
  document.body.classList.remove("in-arcade");
  scene3d.pause(false);
  history.replaceState(null, "", location.pathname + location.search);
  scene3d.flyOut(() => { $("#app").hidden = true; mode = "landing"; $("#landing").classList.remove("gone"); $("#enter")?.focus(); });
}

// ------------------------------------------------------------------ input
const KEYMAP = { ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right", ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down",
  Enter: "A", " ": "A", Escape: "B", Backspace: "B", p: "coin", P: "coin", c: "coin", C: "coin", "5": "coin", "1": "START", Tab: "tab" };
function act(a) {
  if (mode === "landing") {
    if (["A", "START", "coin"].includes(a)) { scene3d?.press(a); enter(); }
    else if (["left", "right", "up", "down"].includes(a)) scene3d?.nudge(a);
    return;
  }
  if (mode !== "arcade") return;
  if (a === "tab") { ui.setView(ui.view === "featured" ? "archive" : "featured"); return; }
  ui.act(a);
}
addEventListener("keydown", (e) => {
  const a = KEYMAP[e.key]; if (!a) return;
  if (e.target.closest?.("input, textarea")) return;
  // let real buttons handle Enter/Space themselves on the landing page and in the arcade toolbar
  if ((e.key === "Enter" || e.key === " ") && e.target.closest?.("button:not(.card), a")) return;
  if (a === "tab" && mode !== "arcade") return;
  e.preventDefault(); act(a);
});
// gamepad
const padPrev = {}; let padDir = { dir: null, at: 0 };
function pollPad(now) {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gp of pads) {
    if (!gp) continue;
    for (const [i, a] of [[0, "A"], [1, "B"], [9, "START"], [3, "coin"], [4, "tab"], [5, "tab"]]) {
      const k = gp.index + ":" + i, on = !!gp.buttons[i]?.pressed;
      if (on && !padPrev[k]) act(a);
      padPrev[k] = on;
    }
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0, b = (i) => !!gp.buttons[i]?.pressed;
    const dir = b(14) || ax < -0.55 ? "left" : b(15) || ax > 0.55 ? "right" : b(12) || ay < -0.55 ? "up" : b(13) || ay > 0.55 ? "down" : null;
    if (dir !== padDir.dir) { padDir = { dir, at: now + 380 }; if (dir) act(dir); }
    else if (dir && now > padDir.at && (dir === "left" || dir === "right")) { padDir.at = now + 120; act(dir); }
    return;
  }
}
(function padLoop(t) { pollPad(t || 0); requestAnimationFrame(padLoop); })();

// ------------------------------------------------------------------ boot
async function main() {
  let games;
  try { games = await loadCatalog(); }
  catch { $("#landing .ld-text").textContent = "Catalog failed to load" + (STATIC ? "" : " — is arcade.py running?"); return; }

  ui = new ArcadeUI($("#app"), games, { isStatic: STATIC, onPlay: play, onCue: cue, onExit: exit, music: { get on() { return music.on; }, toggle: () => { music.toggle(); sfx.on = music.on; paintMusic(); } }, fullscreen: toggleFullscreen });
  const lib = $("#lib-list");
  if (lib) lib.innerHTML = games.map((g) => `<li>${displayTitle(g).replace(/[<>&]/g, "")}${g.url ? ` — <a href="${g.url}" target="_blank" rel="noopener">play online</a>` : ""}</li>`).join("");

  const paintMusic = () => { const b = $("#music"); b.setAttribute("aria-pressed", String(music.on)); b.classList.toggle("on", music.on); ui.paintTools(); };
  $("#music").addEventListener("click", () => { music.toggle(); sfx.on = music.on; paintMusic(); });
  paintMusic();
  $("#enter").addEventListener("click", enter);
  $("#landing").classList.add("ready");

  // 3D cabinet (optional)
  try {
    const mod = await import("./scene.js");
    scene3d = await mod.createScene($("#stage"), { featured: STATIC ? featured(games).filter((g) => g.url) : featured(games), thumbUrl, displayTitle, music, onEnter: enter, onAct: act, reduced: REDUCED });
  } catch (e) {
    console.warn("3D cabinet unavailable:", e);
    document.body.classList.add("no-3d");
  }
  $("#landing").classList.add("loaded");
  if (location.hash === "#arcade") enter();
}
main();
