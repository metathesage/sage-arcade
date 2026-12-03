// SAGE ARCADE — the futuristic cabinet: graphite unibody, black glass, flowing LED edge light, holographic
// marquee, bloom. The screen runs an attract loop of the featured games. flyIn/flyOut move the camera into the glass.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const SANS = 'Inter, -apple-system, "SF Pro Display", "Segoe UI", system-ui, sans-serif';
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const CYAN = new THREE.Color(0x5ee7ff), VIOLET = new THREE.Color(0x8b7bff), PINK = new THREE.Color(0xff5fd2);

function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const brandGrad = (c, x0, x1) => { const g = c.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, "#5ee7ff"); g.addColorStop(0.5, "#8b7bff"); g.addColorStop(1, "#ff5fd2"); return g; };

function marqueeTex() {
  return canvasTex(2048, 560, (c, w, h) => {
    c.fillStyle = "#020205"; c.fillRect(0, 0, w, h);
    const glow = c.createRadialGradient(w / 2, h * 0.55, 10, w / 2, h * 0.55, w * 0.5);
    glow.addColorStop(0, "rgba(139,123,255,.35)"); glow.addColorStop(1, "rgba(139,123,255,0)");
    c.fillStyle = glow; c.fillRect(0, 0, w, h);
    c.textAlign = "center"; c.textBaseline = "middle";
    c.font = `800 200px ${SANS}`; if ("letterSpacing" in c) c.letterSpacing = "-4px";
    c.shadowColor = "rgba(139,123,255,.9)"; c.shadowBlur = 50;
    c.fillStyle = brandGrad(c, w * 0.18, w * 0.82); c.fillText("SAGE ARCADE", w / 2, h * 0.47);
    c.shadowBlur = 0;
    c.font = `500 40px ${SANS}`; if ("letterSpacing" in c) c.letterSpacing = "18px";
    c.fillStyle = "rgba(235,235,245,.62)"; c.fillText("PRESS START", w / 2 + 9, h * 0.82);
  });
}
function deckTex() {
  return canvasTex(1600, 600, (c, w, h) => {
    c.fillStyle = "#0b0b0e"; c.fillRect(0, 0, w, h);
    const X = (x) => (x / 0.8 + 0.5) * w, Y = (z) => (z / 0.3 + 0.5) * h;
    c.textAlign = "center"; c.fillStyle = "rgba(235,235,245,.5)";
    c.font = `600 26px ${SANS}`; if ("letterSpacing" in c) c.letterSpacing = "6px";
    c.fillText("MOVE", X(-0.22), Y(0.115)); c.fillText("SELECT", X(0.06), Y(0.08)); c.fillText("BACK", X(0.18), Y(0.08));
    c.font = `600 20px ${SANS}`; c.fillText("START", X(0.3), Y(-0.045));
    c.strokeStyle = "rgba(94,231,255,.35)"; c.lineWidth = 3;
    c.beginPath(); c.arc(X(-0.22), Y(-0.005), 96, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = "rgba(255,255,255,.06)"; c.lineWidth = 2; c.strokeRect(30, 30, w - 60, h - 60);
  });
}
function grilleTex() {
  return canvasTex(256, 256, (c, w) => {
    c.fillStyle = "#0a0a0d"; c.fillRect(0, 0, w, w);
    c.fillStyle = "#000";
    for (let y = 10; y < w; y += 14) for (let x = 10 + ((y / 14) % 2) * 7; x < w; x += 14) { const d = Math.hypot(x - w / 2, y - w / 2); if (d < w / 2 - 8) { c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.fill(); } }
  });
}
function floorTex() {
  const t = canvasTex(1024, 1024, (c, w) => {
    c.fillStyle = "#000"; c.fillRect(0, 0, w, w);
    c.strokeStyle = "rgba(139,123,255,.55)"; c.lineWidth = 1.5;
    for (let i = 0; i <= 32; i++) { const p = (i / 32) * w; c.beginPath(); c.moveTo(p, 0); c.lineTo(p, w); c.moveTo(0, p); c.lineTo(w, p); c.stroke(); }
    const fade = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    fade.addColorStop(0, "rgba(0,0,0,0)"); fade.addColorStop(0.55, "rgba(0,0,0,.55)"); fade.addColorStop(1, "rgba(0,0,0,1)");
    c.fillStyle = fade; c.fillRect(0, 0, w, w);
  });
  return t;
}
function orbTex() {
  return canvasTex(256, 256, (c, w) => {
    const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.4, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g; c.fillRect(0, 0, w, w);
  });
}

// LED strip shader: brand gradient flowing along the strip, brighter with the music
function ledMaterial(uniforms, phase = 0) {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, phase: { value: phase } }, toneMapped: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float time, level, phase; varying vec2 vUv;
      vec3 brand(float t){ t = fract(t); vec3 a = vec3(.37,.91,1.), b = vec3(.55,.48,1.), c = vec3(1.,.37,.82);
        return t < .5 ? mix(a, b, t * 2.) : mix(b, c, (t - .5) * 2.); }
      void main(){ float t = vUv.x * 1.6 - time * .12 + phase; vec3 col = brand(t < 0. ? -t : t);
        float pulse = .5 + .5 * sin(vUv.x * 40. - time * 6.); col *= 1.25 + level * 1.4 + pulse * .25 * level;
        gl_FragColor = vec4(col, 1.); }`,
  });
}

// --------------------------------------------------------------- attract screen
function makeAttract(featuredGames, thumbUrl, displayTitle) {
  const W = 1024, H = 768, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const c = cv.getContext("2d"), imgs = [];
  for (const g of featuredGames) { const u = thumbUrl(g); if (!u) continue; const im = new Image(); im.decoding = "async"; im.src = u; imgs.push({ im, g }); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  function draw(t) {
    c.fillStyle = "#04040a"; c.fillRect(0, 0, W, H);
    if (imgs.length) {
      const period = 4, k = Math.floor(t / period), f = (t % period) / period, it = imgs[k % imgs.length];
      if (it.im.complete && it.im.naturalWidth) {
        const s = 1.1 + f * 0.08, iw = W * s, ih = iw * it.im.naturalHeight / it.im.naturalWidth;
        c.globalAlpha = Math.min(1, f * 5, (1 - f) * 5) * 0.85;
        c.drawImage(it.im, (W - iw) / 2 - f * 40, (H - ih) / 2, iw, Math.max(ih, H * s));
        c.globalAlpha = 1;
      }
      const v = c.createLinearGradient(0, H * 0.35, 0, H); v.addColorStop(0, "rgba(4,4,10,0)"); v.addColorStop(1, "rgba(4,4,10,.95)");
      c.fillStyle = v; c.fillRect(0, 0, W, H);
      c.textAlign = "left"; c.fillStyle = "rgba(235,235,245,.7)"; c.font = `600 22px ${SANS}`; if ("letterSpacing" in c) c.letterSpacing = "4px";
      c.fillText("FEATURED", 56, H - 170);
      c.fillStyle = "#fff"; c.font = `700 56px ${SANS}`; if ("letterSpacing" in c) c.letterSpacing = "-1px";
      c.fillText(displayTitle(it.g), 56, H - 112, W - 112);
    }
    // press start pill
    const a = 0.55 + 0.45 * Math.sin(t * 3.2);
    c.globalAlpha = a; c.fillStyle = brandGrad(c, W / 2 - 170, W / 2 + 170);
    const pw = 340, ph = 62, px = (W - pw) / 2, py = H - 76;
    c.beginPath(); c.roundRect(px, py - ph / 2, pw, ph, 31); c.fill();
    c.globalAlpha = 1; c.fillStyle = "#06060c"; c.textAlign = "center"; c.font = `700 24px ${SANS}`; if ("letterSpacing" in c) c.letterSpacing = "6px";
    c.fillText("PRESS START", W / 2 + 3, py + 9);
    tex.needsUpdate = true;
  }
  return { tex, draw };
}

// --------------------------------------------------------------- cabinet
const PROFILE = [[-0.40, 0], [0.36, 0], [0.36, 0.78], [0.44, 0.84], [0.46, 0.90], [0.22, 0.99], [0.12, 1.50], [0.20, 1.56], [0.22, 1.82], [0.14, 1.90], [-0.40, 1.90]];
const HW = 0.34, SIDE_T = 0.04;

function buildCabinet(m, tex, uniforms, interactive) {
  const root = new THREE.Group();
  const add = (mesh, parent = root) => { mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  const shape = new THREE.Shape(PROFILE.map(([z, y]) => new THREE.Vector2(z, y)));
  const sideGeo = new THREE.ExtrudeGeometry(shape, { depth: SIDE_T, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 4, curveSegments: 4 });
  sideGeo.rotateY(-Math.PI / 2);
  for (const sx of [1, -1]) {
    const side = add(new THREE.Mesh(sideGeo, m.body)); side.position.x = sx > 0 ? HW + SIDE_T : -HW;
    // LED: front contour of each side, inset on the outer face
    const pts = PROFILE.slice(1, 10).map(([z, y]) => new THREE.Vector3(sx * (HW + SIDE_T + 0.0095), y + 0.0, z - 0.03));
    const path = new THREE.CurvePath(); for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
    root.add(new THREE.Mesh(new THREE.TubeGeometry(path, 400, 0.0042, 8, false), ledMaterial(uniforms, sx > 0 ? 0 : 0.5)));
  }
  const box = (w, h, d, x, y, z, mat = m.body, r = 0.008) => { const b = add(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat)); b.position.set(x, y, z); return b; };
  box(HW * 2, 0.84, 0.76, 0, 0.42, -0.02);
  box(HW * 2, 0.72, 0.52, 0, 1.2, -0.14);
  box(HW * 2, 0.34, 0.62, 0, 1.72, -0.09);
  box(HW * 2 - 0.02, 0.6, 0.012, 0, 0.42, 0.355, m.glass, 0.004); // lower glass
  // kick light
  const kick = new THREE.Mesh(new THREE.BoxGeometry(HW * 2 - 0.04, 0.006, 0.006), ledMaterial(uniforms, 0.25)); kick.position.set(0, 0.012, 0.37); root.add(kick);

  // holographic marquee
  const mq = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.18), new THREE.MeshBasicMaterial({ map: tex.marquee, toneMapped: false, color: new THREE.Color(1.05, 1.05, 1.05) }));
  mq.position.set(0, 1.69, 0.226); root.add(mq);
  box(HW * 2 - 0.02, 0.22, 0.01, 0, 1.69, 0.218, m.glass, 0.004);
  const under = new THREE.Mesh(new THREE.BoxGeometry(HW * 2 - 0.06, 0.004, 0.004), ledMaterial(uniforms, 0.6)); under.position.set(0, 1.585, 0.215); root.add(under);

  // deck
  const deckAngle = Math.atan2(0.09, 0.24), deckLen = Math.hypot(0.24, 0.09) + 0.03;
  const deck = new THREE.Group(); deck.position.set(0, 0.95, 0.34); deck.rotation.x = deckAngle; root.add(deck);
  deck.add(box(0.8, 0.03, deckLen, 0, -0.015, 0, m.body, 0.01));
  const top = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.29), new THREE.MeshStandardMaterial({ map: tex.deck, roughness: 0.75, metalness: 0.1 }));
  top.rotation.x = -Math.PI / 2; top.position.y = 0.0006; top.receiveShadow = true; deck.add(top);
  box(0.8, 0.06, 0.03, 0, 0.87, 0.452);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.004, 0.004), ledMaterial(uniforms, 0.4)); lip.position.set(0, 0.86, 0.468); root.add(lip);

  // joystick
  const stick = new THREE.Group(); stick.position.set(-0.22, 0, -0.005); deck.add(stick);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.01, 48), m.metal), stick).position.y = 0.005;
  const ringLed = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0022, 8, 64), ledMaterial(uniforms, 0.1)); ringLed.rotation.x = Math.PI / 2; ringLed.position.y = 0.011; stick.add(ringLed);
  const pivot = new THREE.Group(); pivot.position.y = 0.01; stick.add(pivot);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.07, 16), m.chrome), pivot).position.y = 0.035;
  add(new THREE.Mesh(new THREE.SphereGeometry(0.023, 40, 28), m.glossBlack), pivot).position.y = 0.078;
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.11, 12), m.hit); sh.position.y = 0.055; stick.add(sh);
  interactive.push({ mesh: sh, action: "stick" });

  const buttons = {};
  const mkButton = (name, x, z, r, capMat, ringPhase) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); deck.add(g);
    add(new THREE.Mesh(new THREE.CylinderGeometry(r + 0.006, r + 0.008, 0.008, 48), m.metal), g).position.y = 0.004;
    const led = new THREE.Mesh(new THREE.TorusGeometry(r + 0.005, 0.0016, 8, 48), ledMaterial(uniforms, ringPhase)); led.rotation.x = Math.PI / 2; led.position.y = 0.0085; g.add(led);
    const cap = add(new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.96, 0.016, 48), capMat), g); cap.position.y = 0.012;
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.012, r + 0.012, 0.05, 12), m.hit); hit.position.y = 0.02; g.add(hit);
    buttons[name] = { cap, press: 0 };
    interactive.push({ mesh: hit, action: name });
  };
  mkButton("A", 0.06, -0.012, 0.025, m.capA, 0.55);
  mkButton("B", 0.18, -0.012, 0.025, m.capB, 0.8);
  mkButton("START", 0.30, -0.085, 0.014, m.capS, 0.3);

  // screen
  const tilt = Math.atan2(0.08, 0.51);
  const scr = new THREE.Group(); scr.position.set(0, 1.245, 0.17); scr.rotation.x = -tilt; root.add(scr);
  add(new THREE.Mesh(new RoundedBoxGeometry(HW * 2 - 0.01, 0.5, 0.02, 3, 0.006), m.glass), scr).position.z = -0.01;
  const SW = 0.6, SH = SW * 0.75;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: tex.attract, toneMapped: false, color: new THREE.Color(0.62, 0.62, 0.66) }));
  screen.position.z = 0.0015; scr.add(screen);
  interactive.push({ mesh: screen, action: "screen" });

  // lower front: speakers + insert-coin slot
  for (const x of [-0.2, 0.2]) {
    const sp = add(new THREE.Mesh(new THREE.CircleGeometry(0.075, 48), new THREE.MeshStandardMaterial({ map: tex.grille, roughness: 0.8 })));
    sp.position.set(x, 0.56, 0.362);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.077, 0.0018, 8, 64), m.metal); ring.position.set(x, 0.56, 0.362); root.add(ring);
  }
  const slot = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.032, 0.01, 3, 0.012), ledMaterial(uniforms, 0.2));
  slot.position.set(0, 0.56, 0.365); root.add(slot);
  const slotHit = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.04), m.hit); slotHit.position.set(0, 0.56, 0.37); root.add(slotHit);
  interactive.push({ mesh: slotHit, action: "coin" });

  return { root, pivot, buttons, screen, scr, SW, SH };
}

// --------------------------------------------------------------- scene
export async function createScene(container, { featured, thumbUrl, displayTitle, music, onEnter, onAct, reduced }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  if (!renderer.getContext()) throw new Error("no webgl");
  try { await Promise.race([document.fonts.load(`800 80px Inter`), new Promise((r) => setTimeout(r, 2000))]); } catch {}
  const mobile = matchMedia("(pointer: coarse)").matches || innerWidth < 760;
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = !mobile; renderer.shadowMap.type = THREE.PCFShadowMap;
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030308);
  scene.fog = new THREE.Fog(0x030308, 4, 12);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;
  const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.02, 40);

  const uniforms = { time: { value: 0 }, level: { value: 0 } };
  const attract = makeAttract(featured, thumbUrl, displayTitle);
  const m = {
    body: new THREE.MeshPhysicalMaterial({ color: 0x24252b, metalness: 0.9, roughness: 0.36, clearcoat: 0.5, clearcoatRoughness: 0.2, envMapIntensity: 0.9 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x020204, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.55 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x9aa0aa, metalness: 1, roughness: 0.25 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xeeeeee, metalness: 1, roughness: 0.1 }),
    glossBlack: new THREE.MeshPhysicalMaterial({ color: 0x050506, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03 }),
    capA: new THREE.MeshPhysicalMaterial({ color: 0x8b7bff, roughness: 0.2, clearcoat: 1, emissive: 0x3a2aa8, emissiveIntensity: 0.8 }),
    capB: new THREE.MeshPhysicalMaterial({ color: 0x1b1b22, roughness: 0.18, clearcoat: 1 }),
    capS: new THREE.MeshPhysicalMaterial({ color: 0xf2f2f7, roughness: 0.25, clearcoat: 1 }),
    hit: new THREE.MeshBasicMaterial({ visible: false }),
  };
  const tex = { marquee: marqueeTex(), deck: deckTex(), grille: grilleTex(), attract: attract.tex };
  const interactive = [];
  const cab = buildCabinet(m, tex, uniforms, interactive);
  scene.add(cab.root);

  // studio
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ color: 0x050508, roughness: 0.22, metalness: 0.6, emissive: 0xffffff, emissiveMap: floorTex(), emissiveIntensity: 0.18 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1.1, 64), new THREE.MeshBasicMaterial({ map: orbTex(), color: 0x6e5cff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2; pool.position.y = 0.003; scene.add(pool);
  const orbs = [[CYAN, -2.6, 2.6, -3.2, 3.6], [VIOLET, 0.2, 3.4, -3.8, 4.6], [PINK, 2.7, 2.2, -3.1, 3.2]].map(([col, x, y, z, s]) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: orbTex(), color: col, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    sp.position.set(x, y, z); sp.scale.setScalar(s); sp.userData.base = sp.position.clone(); scene.add(sp); return sp;
  });
  scene.add(new THREE.HemisphereLight(0xc8d0ff, 0x050508, 0.25));
  const key = new THREE.SpotLight(0xffffff, 38, 12, 0.45, 0.85, 2);
  key.position.set(1.4, 3.8, 2.6); key.target.position.set(0, 1.0, 0); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const rimL = new THREE.PointLight(0x5ee7ff, 6, 4, 2); rimL.position.set(-1.0, 1.6, -0.6);
  const rimR = new THREE.PointLight(0xff5fd2, 6, 4, 2); rimR.position.set(1.0, 1.6, -0.6);
  const glow = new THREE.PointLight(0x8b7bff, 1.2, 1.6, 2); glow.position.set(0, 1.2, 0.6);
  scene.add(rimL, rimR, glow);

  // bloom
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), mobile ? 0.45 : 0.6, 0.5, 0.9);
  composer.addPass(bloom); composer.addPass(new OutputPass());

  // camera framing
  const home = new THREE.Vector3(), look = new THREE.Vector3();
  function frame() {
    const aspect = innerWidth / innerHeight, portrait = aspect < 0.8;
    camera.fov = portrait ? 40 : 30; camera.aspect = aspect;
    const w = portrait ? 0.82 : 1.0, y0 = portrait ? 0.45 : 0.12, y1 = 2.0, h = y1 - y0;
    const v = THREE.MathUtils.degToRad(camera.fov), hf = 2 * Math.atan(Math.tan(v / 2) * aspect);
    const d = Math.max((h / 2) / Math.tan(v / 2), (w / 2) / Math.tan(hf / 2)) * 1.06;
    const cy = (y0 + y1) / 2 + (portrait ? 0.05 : 0);
    look.set(0, cy - 0.05, 0.1); home.set(0.0, cy + 0.12, 0.2 + d);
    camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  }
  frame(); addEventListener("resize", frame);

  // screen-fill pose (for the fly-in)
  function screenPose() {
    cab.scr.updateWorldMatrix(true, false);
    const center = new THREE.Vector3(0, 0, 0.0015).applyMatrix4(cab.scr.matrixWorld);
    const normal = new THREE.Vector3(0, 0, 1).transformDirection(cab.scr.matrixWorld);
    const v = THREE.MathUtils.degToRad(camera.fov), aspect = innerWidth / innerHeight;
    const dH = (cab.SH / 2) / Math.tan(v / 2), dW = (cab.SW / 2) / (Math.tan(v / 2) * aspect);
    const d = Math.min(dH, dW) * 0.92; // slightly inside so the glass fills the view
    return { pos: center.clone().addScaledVector(normal, d), look: center };
  }

  // pointer
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), targets = interactive.map((i) => i.mesh);
  const pointer = { x: 0, y: 0 };
  let stickT = { x: 0, y: 0 }, stickV = { x: 0, y: 0 }, drag = null, hoverAct = null;
  const pick = (ev) => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(targets, false)[0];
    return hit ? interactive.find((i) => i.mesh === hit.object) : null;
  };
  const el = renderer.domElement;
  addEventListener("pointermove", (ev) => {
    pointer.x = (ev.clientX / innerWidth) * 2 - 1; pointer.y = (ev.clientY / innerHeight) * 2 - 1;
    if (drag) { const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y; stickT = { x: Math.max(-1, Math.min(1, dx / 40)), y: Math.max(-1, Math.min(1, dy / 40)) }; return; }
    if (ev.target !== el) return;
    const p = pick(ev); hoverAct = p?.action || null; el.style.cursor = p ? "pointer" : "default";
  });
  el.addEventListener("pointerdown", (ev) => {
    const p = pick(ev); if (!p) return;
    if (p.action === "stick") { drag = { x: ev.clientX, y: ev.clientY }; el.setPointerCapture(ev.pointerId); return; }
    if (p.action === "screen") { onEnter(); return; }
    api.press(p.action); onAct(p.action);
  });
  const endDrag = () => { if (drag) { const moved = Math.hypot(stickT.x, stickT.y) > 0.5; drag = null; stickT = { x: 0, y: 0 }; if (moved) onEnter(); } };
  el.addEventListener("pointerup", endDrag); el.addEventListener("pointercancel", endDrag);

  // loop
  let paused = false, fly = null, last = performance.now();
  const t0 = performance.now(), INTRO = reduced ? 0 : 2200, introFrom = new THREE.Vector3(2.2, 2.4, 6.4);
  const camPos = (reduced ? home : introFrom).clone(), lookCur = look.clone(), tmp = new THREE.Vector3();
  camera.position.copy(camPos); camera.lookAt(lookCur);

  function tick() {
    if (paused) return;
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000), el0 = now - t0, t = el0 / 1000; last = now;
    const lvl = music.tick(dt);
    uniforms.time.value = t; uniforms.level.value += (lvl - uniforms.level.value) * 0.25;
    if (fly) {
      const k = Math.min(1, (now - fly.start) / fly.dur), e = ease(k);
      camPos.lerpVectors(fly.fromPos, fly.toPos, e); lookCur.lerpVectors(fly.fromLook, fly.toLook, e);
      if (k >= 1) { const done = fly.done; fly = null; done?.(); }
    } else if (el0 < INTRO) {
      tmp.lerpVectors(introFrom, home, ease(el0 / INTRO)); camPos.copy(tmp); lookCur.copy(look);
    } else {
      tmp.copy(home);
      if (!reduced) { tmp.x += pointer.x * 0.12 + Math.sin(t * 0.2) * 0.03; tmp.y += -pointer.y * 0.06; }
      camPos.lerp(tmp, 1 - Math.pow(0.003, dt)); lookCur.lerp(look, 0.12);
    }
    camera.position.copy(camPos); camera.lookAt(lookCur);
    attract.draw(t);
    stickV.x += (stickT.x - stickV.x) * 0.3; stickV.y += (stickT.y - stickV.y) * 0.3;
    cab.pivot.rotation.z = -stickV.x * 0.32; cab.pivot.rotation.x = stickV.y * 0.32;
    for (const b of Object.values(cab.buttons)) { b.press = Math.max(0, b.press - dt * 7); b.cap.position.y = 0.012 - 0.006 * Math.min(1, b.press * 1.6); }
    if (!reduced) orbs.forEach((o, i) => { o.position.x = o.userData.base.x + Math.sin(t * 0.13 + i * 2) * 0.5; o.position.y = o.userData.base.y + Math.cos(t * 0.17 + i) * 0.3; });
    glow.intensity = 1.1 + uniforms.level.value * 0.8;
    pool.material.opacity = 0.3 + uniforms.level.value * 0.2;
    composer.render();
  }
  renderer.setAnimationLoop(tick);
  document.addEventListener("visibilitychange", () => { last = performance.now(); });

  const api = {
    flyIn(done) {
      const p = screenPose();
      fly = { start: performance.now(), dur: 1150, fromPos: camPos.clone(), toPos: p.pos, fromLook: lookCur.clone(), toLook: p.look, done };
      document.body.classList.add("flying");
      setTimeout(() => document.body.classList.remove("flying"), 1300);
    },
    flyOut(done) {
      const p = screenPose(); camPos.copy(p.pos); lookCur.copy(p.look);
      fly = { start: performance.now(), dur: 1100, fromPos: p.pos, toPos: home.clone(), fromLook: p.look, toLook: look.clone(), done };
    },
    pause(v) { paused = v; renderer.setAnimationLoop(v ? null : tick); last = performance.now(); },
    press(a) { const b = cab.buttons[a]; if (b) b.press = 1; },
    nudge(dir) { stickT = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, up: { x: 0, y: -1 }, down: { x: 0, y: 1 } }[dir]; clearTimeout(api._n); api._n = setTimeout(() => { if (!drag) stickT = { x: 0, y: 0 }; }, 160); },
  };
  window.__arcade3d = { scene, camera, renderer };
  return api;
}
