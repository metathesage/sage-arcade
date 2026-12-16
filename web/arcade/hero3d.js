// SAGE ARCADE hero core — an original machined lens-stack in Three.js.
// Five brushed-steel rings + glass elements start exploded along the view
// axis and GSAP-assembles them into a lens on load; it then idles with a
// slow roll and follows the pointer. Alpha canvas, one env map, paused
// when hidden or once the cabinet takes over.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const canvas = document.getElementById("hero-3d");
if (canvas) initHero3d(canvas);

function initHero3d(canvas) {
  const host = canvas.parentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches && !/[?&]motion=force/.test(location.search);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch { return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
  camera.position.set(0, 0, 6.6);
  camera.lookAt(0, 0, 0);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const key = new THREE.DirectionalLight(0xffffff, 2.0);
  key.position.set(3.5, 4.0, 5.5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x8f7bff, 1.0);
  rim.position.set(-4.5, 1.5, 2.5);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0x36e2ff, 0.45);
  fill.position.set(-3, -4, 4);
  scene.add(fill);

  const steel = (rough, color) => new THREE.MeshStandardMaterial({
    color, metalness: 1.0, roughness: rough, envMapIntensity: 1.25,
  });
  const group = new THREE.Group();
  scene.add(group);

  // barrel behind the rings
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.3, 1.5, 72, 1, true), steel(0.42, 0x6d727b));
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = -0.85;
  group.add(barrel);
  const backCap = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.16, 72), steel(0.3, 0x8b9097));
  backCap.rotation.x = Math.PI / 2;
  backCap.position.z = -1.62;
  group.add(backCap);

  // lens elements: [radius, tube, zExploded, zAssembled, rough, color]
  const ringDefs = [
    { r: 1.52, tube: 0.075, z0: 2.6, z1: 0.78, rough: 0.22, color: 0xe2e4e8 },
    { r: 1.3, tube: 0.06, z0: 1.7, z1: 0.46, rough: 0.36, color: 0x9aa0a8 },
    { r: 1.08, tube: 0.05, z0: 0.85, z1: 0.18, rough: 0.18, color: 0xeceef1 },
    { r: 0.86, tube: 0.044, z0: 0.1, z1: -0.1, rough: 0.34, color: 0xa6abb3 },
    { r: 0.62, tube: 0.04, z0: -0.55, z1: -0.38, rough: 0.2, color: 0xd8dbe0 },
  ];
  const rings = ringDefs.map((d) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(d.r, d.tube, 26, 180), steel(d.rough, d.color));
    m.position.z = reduced ? d.z1 : d.z0;
    m.userData = d;
    group.add(m);
    return m;
  });

  // fake glass: clearcoat disc just inside the front ring + inner element
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.06, transparent: true, opacity: 0.16,
    clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.6, side: THREE.DoubleSide,
  });
  const glass = new THREE.Mesh(new THREE.CircleGeometry(1.44, 72), glassMat);
  glass.position.z = reduced ? 0.72 : 2.45;
  glass.userData = { z0: 2.45, z1: 0.72 };
  group.add(glass);
  const inner = new THREE.Mesh(new THREE.SphereGeometry(0.52, 48, 32), glassMat.clone());
  inner.material.opacity = 0.3;
  inner.scale.z = 0.45;
  inner.position.z = reduced ? -0.2 : -1.1;
  inner.userData = { z0: -1.1, z1: -0.2 };
  group.add(inner);

  // rivets around the front ring
  const rivetGeo = new THREE.SphereGeometry(0.055, 18, 12);
  const rivetMat = steel(0.14, 0xf2f3f6);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rv = new THREE.Mesh(rivetGeo, rivetMat);
    rv.position.set(Math.cos(a) * ringDefs[0].r, Math.sin(a) * ringDefs[0].r, 0.07);
    rings[0].add(rv);
  }

  const BASE = { x: 0.14, y: -0.22 };
  group.rotation.set(BASE.x, BASE.y, 0);

  function assemble() {
    const g = window.gsap;
    const parts = [...rings, glass, inner];
    parts.forEach((m, i) => {
      const { z0, z1 } = m.userData;
      if (g && !reduced) {
        g.to(m.position, { z: z1, duration: 1.8, delay: 0.25 + i * 0.08, ease: "power3.inOut" });
        if (m === rings[0]) g.fromTo(m.rotation, { z: -0.7 }, { z: 0, duration: 1.8, delay: 0.25, ease: "power3.inOut" });
      } else {
        m.position.z = z1;
      }
    });
  }
  assemble();

  function resize() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const halfW = Math.tan(THREE.MathUtils.degToRad(19)) * 6.6 * camera.aspect;
    group.position.x = Math.min(2.55, halfW * 0.6);
  }
  resize();
  new ResizeObserver(resize).observe(host);

  const target = { x: 0, y: 0 };
  if (!reduced && matchMedia("(pointer: fine)").matches) {
    host.addEventListener("pointermove", (e) => {
      const r = host.getBoundingClientRect();
      target.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
      target.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
    });
    host.addEventListener("pointerleave", () => { target.x = 0; target.y = 0; });
  }

  const landing = document.getElementById("landing");
  const clock = new THREE.Clock();
  function tick() {
    requestAnimationFrame(tick);
    if (document.hidden || landing?.classList.contains("gone")) return;
    const t = clock.getElapsedTime();
    if (!reduced) {
      group.rotation.z += 0.0009;
      group.position.y = Math.sin(t * 0.6) * 0.05;
      group.rotation.x += (BASE.x + target.y * 0.16 - group.rotation.x) * 0.045;
      group.rotation.y += (BASE.y + target.x * 0.24 - group.rotation.y) * 0.045;
    }
    renderer.render(scene, camera);
  }
  tick();
}
