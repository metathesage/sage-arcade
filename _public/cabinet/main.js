// SAGE ARCADE — the cabinet. A procedural art-deco upright in a dark gallery; the game library runs on its CRT.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { ScreenUI, W as SW, H as SH } from "./screen.js";
import { Sfx } from "./sfx.js";

const STATIC = !/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const PLAYED_KEY = "sage-arcade-played-v1";
const $ = (s) => document.querySelector(s);
const live = (msg) => { const el = $("#live"); if (el) el.textContent = msg; };

// ---------------------------------------------------------------- data
async function loadCatalog() {
  const res = await fetch(STATIC ? "games.json" : "/api/games");
  if (!res.ok) throw new Error("catalog " + res.status);
  const data = await res.json();
  return data.games || [];
}

function renderLibrary(games) {
  const ol = $("#lib-list"); if (!ol) return;
  ol.innerHTML = "";
  for (const g of games) {
    const li = document.createElement("li");
    const h = document.createElement("h2"); h.textContent = g.title; li.append(h);
    const meta = document.createElement("p"); meta.className = "lib-meta";
    meta.textContent = [g.subtitle, g.engine, g.year].filter(Boolean).join(" · "); li.append(meta);
    const p = document.createElement("p"); p.textContent = g.desc || ""; li.append(p);
    if (g.url) { const a = document.createElement("a"); a.href = g.url; a.target = "_blank"; a.rel = "noopener"; a.textContent = `Play ${g.title} online`; li.append(a); }
    ol.append(li);
  }
}

function markPlayed(id) {
  try { const p = JSON.parse(localStorage.getItem(PLAYED_KEY) || "{}"); p[id] = new Date().toISOString(); localStorage.setItem(PLAYED_KEY, JSON.stringify(p)); } catch {}
}

// ---------------------------------------------------------------- textures
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const goldGrad = (ctx, y0, y1) => {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, "#fff0bf"); g.addColorStop(0.42, "#e0be72"); g.addColorStop(0.55, "#8c6a2c"); g.addColorStop(1, "#f0d48e");
  return g;
};

function marqueeTex() {
  return canvasTex(2048, 640, (c, w, h) => {
    c.fillStyle = "#050403"; c.fillRect(0, 0, w, h);
    // sunburst from the bottom centre
    c.save(); c.translate(w / 2, h * 1.05);
    for (let i = 0; i < 44; i++) {
      const a = -Math.PI + (i + 0.5) * (Math.PI / 44);
      c.fillStyle = i % 2 ? "rgba(224,190,114,.16)" : "rgba(224,190,114,.04)";
      c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a - 0.03) * 2000, Math.sin(a - 0.03) * 2000); c.lineTo(Math.cos(a + 0.03) * 2000, Math.sin(a + 0.03) * 2000); c.fill();
    }
    c.restore();
    // stepped frame
    c.strokeStyle = "#d8b46a"; c.lineWidth = 6; c.strokeRect(30, 30, w - 60, h - 60);
    c.lineWidth = 2; c.strokeRect(52, 52, w - 104, h - 104);
    for (const [x, sx] of [[52, 1], [w - 52, -1]]) for (const [y, sy] of [[52, 1], [h - 52, -1]]) {
      c.beginPath(); c.moveTo(x, y + sy * 60); c.lineTo(x + sx * 24, y + sy * 60); c.lineTo(x + sx * 24, y + sy * 24); c.lineTo(x + sx * 60, y + sy * 24); c.lineTo(x + sx * 60, y); c.stroke();
    }
    c.font = '400 196px "Marcellus SC", Georgia, serif'; c.textAlign = "center"; c.textBaseline = "alphabetic";
    if ("letterSpacing" in c) c.letterSpacing = "26px";
    c.shadowColor = "rgba(255,214,140,.4)"; c.shadowBlur = 22;
    c.fillStyle = goldGrad(c, 200, 420); c.fillText("SAGE ARCADE", w / 2 + 13, 400);
    c.shadowBlur = 0;
    if ("letterSpacing" in c) c.letterSpacing = "18px";
    c.font = '600 46px "Josefin Sans", system-ui, sans-serif'; c.fillStyle = "rgba(242,238,225,.78)";
    c.fillText("EVERY GAME · ONE CABINET", w / 2 + 9, 530);
    for (const x of [w / 2 - 560, w / 2 + 560]) { c.fillStyle = "#d8b46a"; c.beginPath(); c.moveTo(x, 498); c.lineTo(x + 14, 512); c.lineTo(x, 526); c.lineTo(x - 14, 512); c.fill(); }
  });
}

function deckTex() {
  // Lies on the control deck: canvas x = deck x (-0.40..0.40), canvas y = deck z (back..front).
  return canvasTex(1600, 600, (c, w, h) => {
    const bg = c.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, "#0d0c0a"); bg.addColorStop(1, "#060605");
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.strokeStyle = "rgba(216,180,106,.55)"; c.lineWidth = 3; c.strokeRect(24, 24, w - 48, h - 48);
    c.lineWidth = 1.5; c.strokeStyle = "rgba(216,180,106,.25)";
    for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(w / 2, h + 40, 120 + i * 26, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); }
    const X = (x) => (x / 0.8 + 0.5) * w, Y = (z) => (z / 0.3 + 0.5) * h;
    c.textAlign = "center"; c.fillStyle = "rgba(216,180,106,.85)";
    if ("letterSpacing" in c) c.letterSpacing = "8px";
    c.font = '600 30px "Josefin Sans", system-ui, sans-serif';
    c.fillText("BROWSE", X(-0.22), Y(0.105));
    c.fillText("SELECT", X(0.06), Y(0.075)); c.fillText("BACK", X(0.18), Y(0.075));
    c.font = '600 22px "Josefin Sans", system-ui, sans-serif';
    c.fillText("START", X(0.3), Y(-0.05));
    c.font = '400 54px "Marcellus SC", Georgia, serif'; c.fillStyle = "rgba(216,180,106,.18)";
        c.strokeStyle = "rgba(216,180,106,.4)"; c.lineWidth = 2;
    c.beginPath(); c.arc(X(-0.22), Y(-0.005), 92, 0, Math.PI * 2); c.stroke();
  });
}

function doorTex() {
  return canvasTex(512, 640, (c, w, h) => {
    c.fillStyle = "#080706"; c.fillRect(0, 0, w, h);
    c.strokeStyle = "#d8b46a"; c.lineWidth = 6; c.strokeRect(14, 14, w - 28, h - 28);
    c.lineWidth = 1.5; c.strokeStyle = "rgba(216,180,106,.5)"; c.strokeRect(34, 34, w - 68, h - 68);
    c.save(); c.translate(w / 2, h - 40);
    for (let i = 0; i < 15; i++) { const a = -Math.PI + (i + 0.5) * Math.PI / 15; c.strokeStyle = "rgba(216,180,106,.22)"; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 240, Math.sin(a) * 240); c.stroke(); }
    c.restore();
    c.textAlign = "center"; c.fillStyle = "#e0be72";
    if ("letterSpacing" in c) c.letterSpacing = "10px";
    c.font = '600 34px "Josefin Sans", system-ui, sans-serif'; c.fillText("INSERT COIN", w / 2 + 5, 118);
    c.font = '400 26px "Marcellus SC", Georgia, serif'; c.fillStyle = "rgba(242,238,225,.7)";
    c.fillText("25¢", w / 2 - 80, 350); c.fillText("PLAY", w / 2 + 80, 350);
  });
}

function wallTex() {
  return canvasTex(2048, 1024, (c, w, h) => {
    c.fillStyle = "#070605"; c.fillRect(0, 0, w, h);
    c.save(); c.translate(w / 2, h);
    for (let i = 0; i < 60; i++) {
      const a = -Math.PI + (i + 0.5) * (Math.PI / 60);
      c.strokeStyle = i % 2 ? "rgba(216,180,106,.11)" : "rgba(216,180,106,.05)"; c.lineWidth = 2;
      c.beginPath(); c.moveTo(Math.cos(a) * 300, Math.sin(a) * 300); c.lineTo(Math.cos(a) * 1400, Math.sin(a) * 1400); c.stroke();
    }
    c.strokeStyle = "rgba(216,180,106,.14)"; c.lineWidth = 3;
    for (const r of [300, 330, 900]) { c.beginPath(); c.arc(0, 0, r, Math.PI, Math.PI * 2); c.stroke(); }
    c.restore();
    // stepped arches either side
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) {
      const x = w / 2 + sx * (620 + i * 90); c.strokeStyle = `rgba(216,180,106,${0.1 - i * 0.02})`; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x - 30, h); c.lineTo(x - 30, 380 + i * 60); c.arc(x, 380 + i * 60, 30, Math.PI, 0); c.lineTo(x + 30, h); c.stroke();
    }
  });
}

function dotTex() {
  return canvasTex(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,226,160,1)"); g.addColorStop(0.35, "rgba(255,214,140,.5)"); g.addColorStop(1, "rgba(255,214,140,0)");
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  });
}

// ---------------------------------------------------------------- CRT
const BARREL = 0.045;
const barrel = (u, v) => { let x = u * 2 - 1, y = v * 2 - 1; const k = 1 + BARREL * (x * x + y * y); return [(x * k) * 0.5 + 0.5, (y * k) * 0.5 + 0.5]; };

function crtMaterial(map) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, time: { value: 0 }, power: { value: 0 }, flash: { value: 0 } },
    toneMapped: false,
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform float time, power, flash; varying vec2 vUv;
      vec2 barrel(vec2 uv){ vec2 c = uv*2.0-1.0; c *= 1.0 + ${BARREL.toFixed(3)}*dot(c,c); return c*0.5+0.5; }
      void main(){
        vec2 uv = barrel(vUv);
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) { gl_FragColor = vec4(0.0,0.0,0.0,1.0); return; }
        // power-on: the picture opens from a bright horizontal line
        float open = smoothstep(0.0, 1.0, power);
        float band = abs(uv.y - 0.5) * 2.0;
        if (band > open + 0.004) { gl_FragColor = vec4(vec3(0.0),1.0); return; }
        float ca = 0.0011;
        vec3 col = vec3(texture2D(map, uv + vec2(ca,0.0)).r, texture2D(map, uv).g, texture2D(map, uv - vec2(ca,0.0)).b);
        col *= 0.93 + 0.07 * sin(uv.y * 384.0 * 6.2831853);
        col *= 0.97 + 0.03 * sin(gl_FragCoord.x * 2.0944);
        vec2 v = uv - 0.5;
        col *= mix(0.5, 1.0, smoothstep(0.82, 0.22, length(v * vec2(1.05, 1.22))));
        col *= 0.985 + 0.015 * sin(time * 50.0);
        col += vec3(1.0, 0.96, 0.86) * (flash + (1.0 - open) * 0.6 * smoothstep(0.02, 0.0, abs(band - open)));
        float glare = smoothstep(0.42, 0.0, length((vUv - vec2(0.27, 0.8)) * vec2(1.0, 1.7))) * 0.07;
        col += glare;
        gl_FragColor = vec4(col * 1.12, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

// ---------------------------------------------------------------- cabinet
const PROFILE = [[-0.40, 0], [0.38, 0], [0.38, 0.80], [0.46, 0.86], [0.46, 0.92], [0.20, 1.00], [0.12, 1.48], [0.24, 1.56], [0.24, 1.80], [0.18, 1.86], [-0.40, 1.86]];
const HW = 0.34, SIDE_T = 0.035;

function buildCabinet(mats, tex, interactive) {
  const root = new THREE.Group();
  const add = (mesh, parent = root) => { mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; };

  // side panels + gold T-molding around their edge
  const shape = new THREE.Shape(PROFILE.map(([z, y]) => new THREE.Vector2(z, y)));
  const sideGeo = new THREE.ExtrudeGeometry(shape, { depth: SIDE_T, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 });
  sideGeo.rotateY(-Math.PI / 2);
  for (const sx of [1, -1]) {
    const side = add(new THREE.Mesh(sideGeo, mats.lacquer));
    side.position.x = sx > 0 ? HW + SIDE_T : -HW;
    const path = new THREE.CurvePath();
    const pts = PROFILE.map(([z, y]) => new THREE.Vector3(sx * (HW + SIDE_T / 2), y, z));
    for (let i = 0; i < pts.length; i++) path.add(new THREE.LineCurve3(pts[i], pts[(i + 1) % pts.length]));
    add(new THREE.Mesh(new THREE.TubeGeometry(path, 900, 0.0195, 10, true), mats.gold));
    // deco inlay on the outer face: three gold chevrons
    for (let i = 0; i < 3; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.006, 0.42 - i * 0.08), mats.gold);
      bar.position.set(sx * (HW + SIDE_T + 0.004), 0.55 + i * 0.05, 0.02);
      add(bar);
    }
  }

  // body volumes
  const box = (w, h, d, x, y, z, m = mats.lacquer, r = 0.006) => { const b = add(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), m)); b.position.set(x, y, z); return b; };
  box(HW * 2, 0.86, 0.78, 0, 0.43, -0.01);
  box(HW * 2, 0.70, 0.52, 0, 1.21, -0.14);
  box(HW * 2, 0.30, 0.635, 0, 1.71, -0.0825);
  box(HW * 2 + 0.002, 0.06, 0.02, 0, 0.03, 0.385, mats.gold, 0.004); // kick plate

  // marquee
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.206), new THREE.MeshStandardMaterial({ map: tex.marquee, emissive: 0xffffff, emissiveMap: tex.marquee, emissiveIntensity: 0.8, roughness: 0.4 }));
  marquee.position.set(0, 1.68, 0.2365); root.add(marquee);
  box(HW * 2 + 0.01, 0.014, 0.03, 0, 1.567, 0.23, mats.gold, 0.004);
  box(HW * 2 + 0.01, 0.014, 0.03, 0, 1.793, 0.23, mats.gold, 0.004);

  // control deck
  const deckAngle = Math.atan2(0.08, 0.26), deckLen = Math.hypot(0.26, 0.08) + 0.03;
  const deck = new THREE.Group(); deck.position.set(0, 0.96, 0.33); deck.rotation.x = deckAngle; root.add(deck);
  const slab = box(0.80, 0.03, deckLen, 0, -0.015, 0, mats.lacquer, 0.008); deck.add(slab);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.29), new THREE.MeshStandardMaterial({ map: tex.deck, roughness: 0.32, metalness: 0.1 }));
  top.rotation.x = -Math.PI / 2; top.position.y = 0.0006; top.receiveShadow = true; deck.add(top);
  box(0.80, 0.07, 0.03, 0, 0.885, 0.452);
  box(0.81, 0.008, 0.034, 0, 0.922, 0.452, mats.gold, 0.003);

  // joystick
  const stick = new THREE.Group(); stick.position.set(-0.22, 0, -0.005); deck.add(stick);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.044, 0.01, 40), mats.gold), stick).position.y = 0.005;
  const pivot = new THREE.Group(); pivot.position.y = 0.01; stick.add(pivot);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.004, 32), mats.onyx), pivot).position.y = 0.002;
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.07, 16), mats.chrome), pivot).position.y = 0.037;
  const ball = add(new THREE.Mesh(new THREE.SphereGeometry(0.022, 32, 24), mats.onyx), pivot); ball.position.y = 0.078;
  const ring = add(new THREE.Mesh(new THREE.TorusGeometry(0.0225, 0.0025, 10, 40), mats.gold), pivot); ring.position.y = 0.078; ring.rotation.x = Math.PI / 2;
  const stickHit = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.11, 16), mats.hit); stickHit.position.y = 0.055; stick.add(stickHit);
  interactive.push({ mesh: stickHit, action: "stick", label: "Joystick" });

  // buttons
  const buttons = {};
  const mkButton = (name, x, z, r, capMat, label) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); deck.add(g);
    add(new THREE.Mesh(new THREE.CylinderGeometry(r + 0.006, r + 0.008, 0.008, 40), mats.gold), g).position.y = 0.004;
    const cap = add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.016, 40), capMat), g); cap.position.y = 0.012;
    const crown = add(new THREE.Mesh(new THREE.SphereGeometry(r, 32, 12, 0, Math.PI * 2, 0, Math.PI / 5), capMat), g); crown.position.y = 0.020 - r * Math.cos(Math.PI / 5);
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.01, r + 0.01, 0.05, 16), mats.hit); hit.position.y = 0.02; g.add(hit);
    buttons[name] = { cap, crown, base: 0.012, press: 0 };
    interactive.push({ mesh: hit, action: name, label });
  };
  mkButton("A", 0.06, -0.012, 0.024, mats.goldCap, "A — select");
  mkButton("B", 0.18, -0.012, 0.024, mats.ivoryCap, "B — back");
  mkButton("START", 0.30, -0.085, 0.014, mats.ivoryCap, "Start");

  // screen
  const tilt = Math.atan2(0.08, 0.48);
  const scr = new THREE.Group(); scr.position.set(0, 1.24, 0.16); scr.rotation.x = -tilt; root.add(scr);
  const bezel = add(new THREE.Mesh(new RoundedBoxGeometry(HW * 2, 0.49, 0.02, 2, 0.004), mats.glass), scr); bezel.position.z = -0.01;
  const sw = 0.548, sh = sw * 0.75;
  const sgeo = new THREE.PlaneGeometry(sw, sh, 48, 36);
  const pa = sgeo.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i) / (sw / 2), y = pa.getY(i) / (sh / 2);
    pa.setZ(i, 0.016 * (1 - x * x * 0.55) * (1 - y * y * 0.55));
  }
  sgeo.computeVertexNormals();
  const screen = new THREE.Mesh(sgeo, tex.crt); screen.position.z = 0.001; scr.add(screen);
  interactive.push({ mesh: screen, action: "screen", label: "Screen" });
  // gold frame around the tube
  const frame = (w, h, r, z) => {
    const p = new THREE.CurvePath(), c = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => new THREE.Vector3(x, y, z));
    for (let i = 0; i < 4; i++) p.add(new THREE.LineCurve3(c[i], c[(i + 1) % 4]));
    return add(new THREE.Mesh(new THREE.TubeGeometry(p, 200, r, 8, true), mats.gold), scr);
  };
  frame(sw + 0.012, sh + 0.012, 0.0035, 0.004);
  frame(HW * 2 - 0.03, 0.46, 0.0022, 0.001);

  // coin door
  const door = new THREE.Group(); door.position.set(0, 0.47, 0.381); root.add(door);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.30), new THREE.MeshStandardMaterial({ map: tex.door, roughness: 0.45, metalness: 0.2 }));
  plate.position.z = 0.001; plate.receiveShadow = true; door.add(plate);
  const slots = [];
  for (const x of [-0.055, 0.055]) {
    const housing = add(new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.07, 0.016, 2, 0.004), mats.gold), door); housing.position.set(x, 0.035, 0.008);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.034, 0.004), mats.coinGlow.clone()); slot.position.set(x, 0.035, 0.0165); door.add(slot);
    slots.push(slot);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.04), mats.hit); hit.position.set(x, 0.035, 0.02); door.add(hit);
    interactive.push({ mesh: hit, action: "coin", label: "Coin slot — play" });
  }
  return { root, pivot, buttons, screen, scr, slots, door, marquee };
}

// ---------------------------------------------------------------- app
async function main() {
  let games = [];
  try { games = await loadCatalog(); } catch (e) {
    $("#loader .ld-text").textContent = "Catalog failed to load" + (STATIC ? "" : " — is arcade.py running?");
    return;
  }
  renderLibrary(games);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    if (!renderer.getContext()) throw new Error("no webgl");
  } catch {
    document.body.classList.add("no-webgl"); $("#loader").remove(); return;
  }
  try { await Promise.race([Promise.all([document.fonts.load('80px "Marcellus SC"'), document.fonts.load('600 20px "Josefin Sans"'), document.fonts.load('700 20px "Josefin Sans"')]), new Promise((r) => setTimeout(r, 2500))]); } catch {}

  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  $("#stage").append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050403);
  scene.fog = new THREE.Fog(0x050403, 4.5, 11);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.32;

  const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 40);

  const ui = new ScreenUI(games, { isStatic: STATIC });
  const screenTex = new THREE.CanvasTexture(ui.canvas);
  screenTex.colorSpace = THREE.SRGBColorSpace; screenTex.anisotropy = 4;
  screenTex.minFilter = THREE.LinearFilter; screenTex.generateMipmaps = false;
  const crt = crtMaterial(screenTex);

  const mats = {
    lacquer: new THREE.MeshPhysicalMaterial({ color: 0x070606, roughness: 0.5, metalness: 0.0, clearcoat: 0.8, clearcoatRoughness: 0.12, envMapIntensity: 0.35 }),
    onyx: new THREE.MeshPhysicalMaterial({ color: 0x070707, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.03 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd9b25e, metalness: 1, roughness: 0.24, envMapIntensity: 2.4 }),
    goldCap: new THREE.MeshPhysicalMaterial({ color: 0xd8a84a, metalness: 0.6, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0x3a2508, envMapIntensity: 2 }),
    ivoryCap: new THREE.MeshPhysicalMaterial({ color: 0xeee8d6, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe8e8e8, metalness: 1, roughness: 0.12, envMapIntensity: 2.5 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x010101, roughness: 0.62, clearcoat: 0, envMapIntensity: 0.08, specularIntensity: 0.25 }),
    coinGlow: new THREE.MeshStandardMaterial({ color: 0x220e00, emissive: 0xffa030, emissiveIntensity: 2.2 }),
    hit: new THREE.MeshBasicMaterial({ visible: false }),
  };
  const tex = { marquee: marqueeTex(), deck: deckTex(), door: doorTex(), crt };
  const interactive = [];
  const cab = buildCabinet(mats, tex, interactive);
  scene.add(cab.root);

  // gallery
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: 0x0a0908, roughness: 0.3, metalness: 0.35 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  for (const [r0, r1] of [[1.18, 1.19], [1.24, 1.245]]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 128), new THREE.MeshStandardMaterial({ color: 0xd8b46a, metalness: 1, roughness: 0.3, emissive: 0x2a1c06 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.001; scene.add(ring);
  }
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(14, 7), new THREE.MeshStandardMaterial({ map: wallTex(), roughness: 0.85, emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0 }));
  wall.position.set(0, 3.2, -2.6); wall.receiveShadow = true; scene.add(wall);

  scene.add(new THREE.HemisphereLight(0xfff1d8, 0x060504, 0.18));
  const key = new THREE.SpotLight(0xffe2b4, 46, 12, 0.42, 0.65, 2);
  key.position.set(1.1, 3.8, 2.4); key.target.position.set(0, 1.05, 0); key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const back = new THREE.SpotLight(0xd8a85a, 26, 8, 0.7, 0.9, 2); back.position.set(0, 0.2, -1.6); back.target.position.set(0, 3.4, -2.6);
  scene.add(back, back.target);
  for (const sx of [-1, 1]) { const rim = new THREE.PointLight(0xd8b46a, 5.5, 3.5, 2); rim.position.set(sx * 0.95, 1.55, -0.65); scene.add(rim); }
  const screenGlow = new THREE.PointLight(0xbfd6ff, 0, 1.6, 2); screenGlow.position.set(0, 1.18, 0.55); scene.add(screenGlow);
  const marqueeGlow = new THREE.PointLight(0xffd79a, 1.1, 1.2, 2); marqueeGlow.position.set(0, 1.6, 0.48); scene.add(marqueeGlow);

  // gold dust
  const DUST = REDUCED ? 0 : 260;
  const dustGeo = new THREE.BufferGeometry(), dustPos = new Float32Array(DUST * 3), dustVel = new Float32Array(DUST);
  for (let i = 0; i < DUST; i++) { dustPos[i * 3] = (Math.random() - 0.5) * 5; dustPos[i * 3 + 1] = Math.random() * 3.2; dustPos[i * 3 + 2] = -1.8 + Math.random() * 3.6; dustVel[i] = 0.02 + Math.random() * 0.05; }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.014, map: dotTex(), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe0a0 }));
  scene.add(dust);

  // ---------------- camera framing
  const look = new THREE.Vector3(), home = new THREE.Vector3();
  function frame() {
    const aspect = innerWidth / innerHeight, portrait = aspect < 0.8, touchPad = matchMedia("(pointer: coarse)").matches || innerWidth < 760;
    camera.fov = portrait ? 38 : 30; camera.aspect = aspect;
    ui.compact = portrait || innerWidth < 600;
    const w = portrait ? 0.6 : 0.9, y0 = portrait ? 1.0 : 0.9, y1 = 1.88, h = y1 - y0;
    const v = THREE.MathUtils.degToRad(camera.fov), hf = 2 * Math.atan(Math.tan(v / 2) * aspect);
    const d = Math.max((h / 2) / Math.tan(v / 2), (w / 2) / Math.tan(hf / 2)) * (portrait ? 1.05 : 1.05);
    const cy = (y0 + y1) / 2 - (touchPad ? h * 0.2 : 0);
    look.set(0, cy - 0.04, 0.16); home.set(0, cy + 0.1, 0.18 + d);
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }
  frame(); addEventListener("resize", frame);
  const introFrom = new THREE.Vector3(1.9, 2.1, 6.2);
  camera.position.copy(REDUCED ? home : introFrom); camera.lookAt(look);

  // ---------------- state + actions
  const sfx = new Sfx();
  const soundBtn = $("#sound");
  const paintSound = () => { soundBtn.setAttribute("aria-pressed", String(sfx.on)); soundBtn.textContent = sfx.on ? "Sound on" : "Sound off"; };
  paintSound(); soundBtn.addEventListener("click", () => { sfx.toggle(); paintSound(); });
  let flash = 0, coinAnim = null, lastInput = performance.now();
  const cue = (name) => { if (!name) return; if (name === "play") return play(); sfx.play(name); if (name === "power" || name === "select") flash = name === "power" ? 0.5 : 0.18; };
  const announce = () => { const g = ui.current; if (g && ui.state !== "attract") live(`${g.title}. ${g.subtitle || ""}. ${ui.state === "detail" ? g.desc || "" : ""}`); };
  const pressVisual = (name) => { const b = cab.buttons[name]; if (b) b.press = 1; };

  function act(action) {
    lastInput = performance.now(); hideHint();
    switch (action) {
      case "up": cue(ui.move(-1)); break;
      case "down": cue(ui.move(1)); break;
      case "left": cue(ui.shelf(-1)); break;
      case "right": cue(ui.shelf(1)); break;
      case "A": pressVisual("A"); cue(ui.a()); break;
      case "B": pressVisual("B"); cue(ui.b()); break;
      case "START": pressVisual("START"); cue(ui.state === "attract" ? ui.start() : ui.state === "select" ? ui.start() : null); break;
      case "coin": coin(); break;
    }
    announce();
  }

  function coin() {
    if (ui.state === "attract") { cue(ui.start()); return; }
    coinAnim = { t: 0, slot: cab.slots[1] };
    sfx.play("coin");
    setTimeout(play, 260);
  }

  async function play() {
    const g = ui.current; if (!g) return;
    if (STATIC) {
      if (g.url) { markPlayed(g.id); ui.toast("NOW LOADING · " + g.title); live("Opening " + g.title + " in a new tab"); window.open(g.url, "_blank", "noopener"); }
      else { sfx.play("deny"); ui.toast(g.status === "indev" ? "IN DEVELOPMENT · NOT PUBLIC YET" : "PLAYS ON SAGE'S PC · NOT HOSTED YET"); }
      return;
    }
    const isWeb = g.kind === "web" || g.kind === "web-single";
    const win = isWeb && !g.url ? window.open("about:blank", "_blank") : null;
    if (g.url) { markPlayed(g.id); ui.toast("NOW LOADING · " + g.title); window.open(g.url, "_blank", "noopener"); return; }
    try {
      const res = await fetch("/api/launch/" + encodeURIComponent(g.id), { method: "POST" });
      const data = await res.json();
      if (!data.ok) { win?.close(); sfx.play("deny"); ui.toast((data.error || "LAUNCH FAILED").toUpperCase()); return; }
      markPlayed(g.id);
      if (data.kind === "web" && win) { win.location = data.url; ui.toast("NOW PLAYING · " + g.title); }
      else if (g.kind === "native") ui.toast("LAUNCHING · WATCH YOUR TASKBAR");
      else ui.toast("OPENING THE PROJECT FOLDER");
    } catch (e) { win?.close(); ui.toast("LAUNCH FAILED"); }
  }

  // ---------------- keyboard
  addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("button, a, input")) { if (e.key !== "Escape") return; }
    const map = { ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down", ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right",
      Enter: "A", " ": "A", Escape: "B", Backspace: "B", "1": "START", c: "coin", C: "coin", "5": "coin", p: "coin", P: "coin" };
    const act0 = map[e.key]; if (!act0) return;
    e.preventDefault();
    if (["up", "down", "left", "right"].includes(act0)) stickNudge(act0);
    act(act0);
  });

  // ---------------- pointer: raycast the cabinet
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const targets = interactive.map((i) => i.mesh);
  const pick = (ev) => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(targets, false)[0];
    if (!hit) return null;
    const info = interactive.find((i) => i.mesh === hit.object);
    return { ...info, uv: hit.uv };
  };
  const toCanvas = (uv) => { const [u, v] = barrel(uv.x, uv.y); return [u * SW, (1 - v) * SH]; };
  const pointer = { x: 0, y: 0 };
  let drag = null, stickDir = { x: 0, y: 0 }, stickTarget = { x: 0, y: 0 }, repeatAt = 0, repeatGap = 0;

  function stickNudge(dir) {
    stickTarget = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }[dir];
    clearTimeout(stickNudge.t); stickNudge.t = setTimeout(() => { if (!drag) stickTarget = { x: 0, y: 0 }; }, 140);
  }

  const el = renderer.domElement;
  el.addEventListener("pointermove", (ev) => {
    pointer.x = (ev.clientX / innerWidth) * 2 - 1; pointer.y = (ev.clientY / innerHeight) * 2 - 1;
    if (drag) {
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y, m = Math.hypot(dx, dy);
      stickTarget = m < 6 ? { x: 0, y: 0 } : { x: Math.max(-1, Math.min(1, dx / 40)), y: Math.max(-1, Math.min(1, dy / 40)) };
      const dir = m < 18 ? null : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up");
      if (dir !== drag.dir) { drag.dir = dir; if (dir) { act(dir); repeatGap = 380; repeatAt = performance.now() + repeatGap; } }
      return;
    }
    const p = pick(ev);
    let pointerish = false;
    if (p?.action === "screen") { const [x, y] = toCanvas(p.uv); pointerish = ui.hoverAt(x, y); }
    else { ui.hover = null; pointerish = !!p; }
    el.style.cursor = pointerish ? "pointer" : "default";
  });
  el.addEventListener("pointerdown", (ev) => {
    const p = pick(ev); if (!p) return;
    lastInput = performance.now(); hideHint();
    if (p.action === "stick") { drag = { x: ev.clientX, y: ev.clientY, dir: null }; el.setPointerCapture(ev.pointerId); sfx.play("click"); return; }
    if (p.action === "screen") {
      const [x, y] = toCanvas(p.uv); const r = ui.click(x, y);
      if (r.action === "play") { if (ui.current?.url) coin(); else play(); } else cue(r.cue);
      announce(); return;
    }
    act(p.action);
  });
  const endDrag = () => { if (drag) { drag = null; stickTarget = { x: 0, y: 0 }; } };
  el.addEventListener("pointerup", endDrag); el.addEventListener("pointercancel", endDrag);
  el.addEventListener("wheel", (ev) => { const p = pick(ev); if (p?.action === "screen") { ev.preventDefault(); cue(ui.wheel(ev.deltaY)); } }, { passive: false });

  // ---------------- touch pad (phones)
  document.querySelectorAll("#pad [data-act]").forEach((b) => {
    b.addEventListener("pointerdown", (ev) => {
      ev.preventDefault(); const a = b.dataset.act;
      if (["up", "down", "left", "right"].includes(a)) { stickNudge(a); b._rep = setInterval(() => { stickNudge(a); act(a); }, 180); }
      act(a);
    });
    const stop = () => clearInterval(b._rep);
    b.addEventListener("pointerup", stop); b.addEventListener("pointerleave", stop); b.addEventListener("pointercancel", stop);
  });

  // ---------------- gamepad
  const padPrev = {};
  let padRepeat = { dir: null, at: 0 };
  function pollPad(now) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp) continue;
      const btn = (i) => !!gp.buttons[i]?.pressed;
      for (const [i, a] of [[0, "A"], [1, "B"], [9, "START"], [3, "coin"], [2, "coin"]]) {
        const k = gp.index + ":" + i;
        if (btn(i) && !padPrev[k]) act(a);
        padPrev[k] = btn(i);
      }
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      const dir = btn(12) || ay < -0.55 ? "up" : btn(13) || ay > 0.55 ? "down" : btn(14) || ax < -0.55 ? "left" : btn(15) || ax > 0.55 ? "right" : null;
      if (dir !== padRepeat.dir) { padRepeat = { dir, at: now + 380 }; if (dir) { stickNudge(dir); act(dir); } }
      else if (dir && now > padRepeat.at) { padRepeat.at = now + 110; stickNudge(dir); act(dir); }
      return;
    }
  }

  // ---------------- hint
  const hint = $("#hint");
  function hideHint() { hint?.classList.add("gone"); }
  setTimeout(hideHint, 14000);

  // ---------------- loop
  $("#loader").classList.add("done");
  setTimeout(() => $("#loader")?.remove(), 900);
  const t0 = performance.now(), INTRO = REDUCED ? 0 : 2600;
  let powerT = 0, poweredAt = REDUCED ? 0 : INTRO - 300, last = t0;
  const camPos = camera.position.clone(), lookCur = look.clone(), tmp = new THREE.Vector3();
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  let hidden = false; document.addEventListener("visibilitychange", () => { hidden = document.hidden; if (!hidden) last = performance.now(); });

  renderer.setAnimationLoop(() => {
    if (hidden) return;
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000), el0 = now - t0; last = now;
    const t = el0 / 1000;
    pollPad(now);
    if (drag && drag.dir && now > repeatAt) { repeatGap = Math.max(90, repeatGap * 0.72); repeatAt = now + repeatGap; act(drag.dir); }
    // idle: back to attract after 90 s
    if (ui.state !== "attract" && now - lastInput > 90000) { ui.state = "attract"; lastInput = now; }

    // camera
    if (el0 < INTRO) { tmp.lerpVectors(introFrom, home, ease(el0 / INTRO)); camPos.copy(tmp); }
    else {
      tmp.copy(home);
      if (!REDUCED) { tmp.x += pointer.x * 0.09; tmp.y += -pointer.y * 0.05; tmp.x += Math.sin(t * 0.25) * 0.012; }
      camPos.lerp(tmp, 1 - Math.pow(0.002, dt));
    }
    camera.position.copy(camPos); lookCur.lerp(look, 0.2); camera.lookAt(lookCur);

    // power on
    if (el0 > poweredAt && powerT < 1) { if (powerT === 0) { sfx.play("power"); flash = 0.35; } powerT = Math.min(1, powerT + dt * 1.6); }
    crt.uniforms.power.value = powerT; crt.uniforms.time.value = t;
    flash = Math.max(0, flash - dt * 2.2); crt.uniforms.flash.value = flash;
    screenGlow.intensity = 0.9 * powerT * (0.95 + 0.05 * Math.sin(t * 9));

    ui.draw(t); screenTex.needsUpdate = true;
    cab.marquee.material.emissiveIntensity = 0.78 + 0.05 * Math.sin(t * 1.3) + (Math.random() < 0.004 ? -0.4 : 0);

    // joystick + buttons
    stickDir.x += (stickTarget.x - stickDir.x) * 0.35; stickDir.y += (stickTarget.y - stickDir.y) * 0.35;
    cab.pivot.rotation.z = -stickDir.x * 0.32; cab.pivot.rotation.x = stickDir.y * 0.32;
    for (const b of Object.values(cab.buttons)) {
      b.press = Math.max(0, b.press - dt * 7);
      const y = b.base - 0.006 * Math.min(1, b.press * 1.6); b.cap.position.y = y; b.crown.position.y = y + 0.008 - b.cap.geometry.parameters.radiusTop * Math.cos(Math.PI / 5);
    }
    // coin slots breathe; coin drop
    for (const s of cab.slots) s.material.emissiveIntensity = 1.6 + 0.8 * (0.5 + 0.5 * Math.sin(t * 2.4));
    if (coinAnim) { coinAnim.t += dt * 4; coinAnim.slot.material.emissiveIntensity = 6 * Math.max(0, 1 - coinAnim.t); if (coinAnim.t > 1) coinAnim = null; }

    // dust
    if (DUST) {
      for (let i = 0; i < DUST; i++) {
        dustPos[i * 3 + 1] += dustVel[i] * dt; dustPos[i * 3] += Math.sin(t * 0.3 + i) * 0.0006;
        if (dustPos[i * 3 + 1] > 3.2) dustPos[i * 3 + 1] = 0;
      }
      dustGeo.attributes.position.needsUpdate = true;
    }
    renderer.render(scene, camera);
  });

  window.__arcade = { ui, act, renderer, scene, camera }; // diagnostics for headless QA
}

main().catch((e) => {
  console.error(e);
  document.body.classList.add("no-webgl");
  $("#loader")?.remove();
});
