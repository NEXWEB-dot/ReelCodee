import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { hazardMaterial, painted, signMaterial } from "./painted";
import { mulberry32 } from "./math";

export type SetBuild = {
  group: THREE.Group;
  anchor: THREE.Vector3;           // where wides and inserts look when no actor is on screen
  props: Record<string, THREE.Vector3>;
  update: (frame: number, lighting: string) => void;
  floating?: boolean;              // zero-g set: no floor shadow blobs
};
type M = THREE.Material;
const INK = 0x231a17;

const rbox = (w: number, h: number, d: number, m: M, r = 0.03) => {
  const e = Math.max(0.004, Math.min(r, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002));
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, e), m); mesh.castShadow = mesh.receiveShadow = true; return mesh;
};
const cyl = (rt: number, rb: number, h: number, m: M, seg = 24) => { const x = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); x.castShadow = x.receiveShadow = true; return x; };
const torus = (R: number, r: number, m: M) => { const x = new THREE.Mesh(new THREE.TorusGeometry(R, r, 16, 64), m); x.castShadow = true; return x; };
const plane = (w: number, h: number, m: M) => { const x = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); x.receiveShadow = true; return x; };
const floorOf = (m: THREE.Mesh) => { m.rotation.x = -Math.PI / 2; return m; };
const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); return o; };
/** Inverted-hull ink outline, only for hero props and story objects. */
function ink<T extends THREE.Mesh>(m: T, s = 1.045) {
  const o = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, transparent: true, opacity: 0.85 }));
  o.scale.setScalar(s); m.add(o); return m;
}
const glow = (hex: number, i = 1.2) => new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: i });
const flat = (hex: number, rough = 0.7, metal = 0.05) => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal });

function screenTex(w = 256, h = 160) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return { c, g: c.getContext("2d")!, t, mat: new THREE.MeshBasicMaterial({ map: t, toneMapped: false }) };
}

/* ================= VAULT ================= */
export function buildVault(): SetBuild {
  const g = new THREE.Group(); const anim: ((f: number, l: string) => void)[] = [];
  g.add(floorOf(at(plane(16, 16, painted({ base: "#e8d6a8", accent: "rgba(120,90,40,.5)", pattern: "tiles", seed: 3, repeat: [6, 6], rough: 0.32, metal: 0.12, cracks: 3 })), 0, 0, 0)));
  const wallMat = () => painted({ base: "#34383a", accent: "rgba(0,0,0,.55)", pattern: "bricks", seed: 5, repeat: [5, 2], cracks: 5 });
  g.add(at(plane(16, 6, wallMat()), 0, 3, -2.7));
  const lw = at(plane(10, 6, wallMat()), -5, 3, -0.5); lw.rotation.y = Math.PI / 2; g.add(lw);
  const rw = at(plane(10, 6, wallMat()), 5, 3, -0.5); rw.rotation.y = -Math.PI / 2; g.add(rw);
  const ceil = at(plane(16, 10, flat(0x24272a)), 0, 5.4, -0.5); ceil.rotation.x = Math.PI / 2; g.add(ceil);

  // vault door
  const ring = ink(torus(1.62, 0.2, painted({ base: "#b8ab94", pattern: "plain", seed: 11, dabs: 600, rough: 0.6, metal: 0.3 })), 1.03); g.add(at(ring, 0, 1.95, -2.5));
  const disc = cyl(1.5, 1.5, 0.3, painted({ base: "#d79a1c", accent: "#f6c453", pattern: "plates", seed: 9, repeat: [2, 2], rough: 0.4, metal: 0.55, cracks: 3 }), 64); disc.rotation.x = Math.PI / 2; g.add(at(disc, 0, 1.95, -2.45));
  g.add(at(torus(1.3, 0.05, flat(0x9c7413, 0.5, 0.6)), 0, 1.95, -2.28));
  g.add(at(ink(torus(0.36, 0.07, flat(0xb8ab94, 0.5, 0.3)), 1.06), 0, 2.55, -2.2));
  const spokes = new THREE.Group(); for (let i = 0; i < 4; i++) { const s = rbox(2.5, 0.07, 0.07, flat(0xb8ab94, 0.5, 0.3), 0.02); s.rotation.z = (i * Math.PI) / 4; spokes.add(s); } g.add(at(spokes, 0, 1.95, -2.25));
  g.add(at(plane(2.0, 0.76, signMaterial([{ t: "VAULT 7", color: "#fff", size: 60 }, { t: "DO NOT PRESS", color: "#ffd84a", size: 54 }], "#c92d25")), 0, 4.35, -2.66));
  const lamp = ink(new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), glow(0xff3322, 1.6)), 1.12); g.add(at(lamp, 0, 5.0, -2.45));
  const lampLight = new THREE.PointLight(0xff3322, 0, 5, 2); lamp.add(lampLight);
  anim.push((f, l) => { const on = l === "red-alert"; lampLight.intensity = on ? 18 + Math.sin(f * 0.35) * 10 : 2; (lamp.material as THREE.MeshStandardMaterial).emissiveIntensity = on ? 1.4 + Math.sin(f * 0.35) : 0.5; });

  // button + pedestal
  const ped = ink(rbox(0.46, 0.95, 0.46, painted({ base: "#232426", accent: "rgba(255,255,255,.1)", pattern: "panels", seed: 21, rough: 0.5, metal: 0.4 }), 0.03), 1.05); g.add(at(ped, 1.05, 0.475, -0.8));
  g.add(at(rbox(0.56, 0.06, 0.56, flat(0x3a3b3d, 0.4, 0.5), 0.02), 1.05, 0.98, -0.8));
  const btn = ink(cyl(0.17, 0.19, 0.09, glow(0xff4a1c, 1.4)), 1.08); g.add(at(btn, 1.05, 1.06, -0.8));
  const pad = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.04, 1.0), hazardMaterial(5)); pad.receiveShadow = true; g.add(at(pad, 1.05, 0.02, -0.8));
  anim.push((f, l) => { (btn.material as THREE.MeshStandardMaterial).emissiveIntensity = l === "red-alert" ? 2.2 : 1.2 + Math.sin(f * 0.15) * 0.3; });

  // wall dressing
  g.add(at(plane(0.9, 0.5, signMaterial([{ t: "EXCEPTIONS", color: "#fff", size: 46 }], "#c92d25")), -3.4, 3.0, -2.66));
  g.add(at(plane(0.9, 0.34, signMaterial([{ t: "STAFF ONLY", color: "#231a17", size: 42 }], "#f5c518")), 3.4, 1.0, -2.66));
  const scr = screenTex(); g.add(at(plane(1.0, 0.62, scr.mat), 3.4, 3.1, -2.66));
  anim.push((f, l) => {
    const { g: c, t } = scr; c.fillStyle = l === "red-alert" ? "#3a0a0a" : "#0b2a2c"; c.fillRect(0, 0, 256, 160);
    c.strokeStyle = l === "red-alert" ? "#ff4a3a" : "#4be0d0"; c.lineWidth = 4; c.beginPath();
    for (let x = 0; x <= 256; x += 8) { const y = 80 + Math.sin((x + f * 4) / 18) * (l === "red-alert" ? 46 : 22); x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
    c.fillStyle = "#fff"; c.font = "700 20px monospace"; c.fillText("CAM 07", 10, 24); c.fillText(l === "red-alert" ? "ALERT" : "STATUS OK", 10, 150); t.needsUpdate = true;
  });
  const clock = new THREE.Group(); clock.add(cyl(0.3, 0.3, 0.05, flat(0xf4f4ee)), at(cyl(0.02, 0.02, 0.07, flat(INK)), 0, 0.02, 0));
  clock.rotation.x = Math.PI / 2; g.add(at(clock, -1.9, 4.0, -2.62));
  const hand = rbox(0.03, 0.03, 0.2, flat(INK), 0.01); hand.position.set(0, 0.04, -0.09); clock.add(hand);

  // pipes, lockers, gold, crates
  for (const y of [4.95, 4.6]) { const p = cyl(0.11, 0.11, 14, flat(0x6e7378, 0.5, 0.5)); p.rotation.z = Math.PI / 2; g.add(at(p, 0, y, -2.5)); }
  for (const x of [-3.9, 3.9]) g.add(at(cyl(0.12, 0.12, 5.4, flat(0x6e7378, 0.5, 0.5)), x, 2.7, -2.55));
  for (let i = 0; i < 5; i++) { const l = rbox(0.62, 2.2, 0.5, painted({ base: i % 2 ? "#4a5560" : "#56626e", pattern: "panels", seed: 30 + i, rough: 0.5, metal: 0.4 }), 0.03); g.add(at(l, 2.4 + i * 0.66, 1.1, -2.35)); g.add(at(rbox(0.06, 0.2, 0.04, flat(0xcfd4d8, 0.3, 0.6), 0.01), 2.4 + i * 0.66 + 0.18, 1.1, -2.07)); }
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf2b92c, roughness: 0.25, metalness: 0.9 });
  const stack = (x: number, z: number) => { for (let r = 0; r < 3; r++) for (let c = 0; c < 3 - r; c++) g.add(at(ink(rbox(0.5, 0.16, 0.26, goldMat, 0.03), 1.05), x + (c - (2 - r) / 2) * 0.54, 0.09 + r * 0.17, z)); };
  stack(-3.0, -1.7); stack(-2.2, -2.1); stack(-3.5, -0.8);
  for (let i = 0; i < 4; i++) g.add(at(rbox(0.5, 0.22, 0.3, flat(0x4c9a4a, 0.8), 0.02), -2.5 + i * 0.01, 0.12 + i * 0.23, -1.0));
  g.add(at(rbox(0.9, 0.5, 0.7, painted({ base: "#8a5b34", pattern: "planks", seed: 44, rough: 0.9 }), 0.03), -3.7, 0.25, 0.2));
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.22), hazardMaterial(30)); strip.rotation.x = -Math.PI / 2; g.add(at(strip, 0, 0.012, -1.75));
  g.add(at(rbox(0.4, 0.28, 0.06, flat(0x2a2d30, 0.5, 0.4), 0.02), -0.9, 4.9, -2.3)); // camera
  g.add(at(plane(0.5, 0.34, signMaterial([{ t: "EXIT", color: "#fff", size: 60 }], "#2f9a4a")), -4.0, 4.1, -2.66));

  return {
    group: g, anchor: new THREE.Vector3(0, 1.8, -1.5),
    props: { button: new THREE.Vector3(1.05, 1.1, -0.8), gold: new THREE.Vector3(-3.0, 0.3, -1.7), crate: new THREE.Vector3(-3.7, 0.5, 0.2) },
    update: (f, l) => { anim.forEach((a) => a(f, l)); hand.rotation.y = -(f / 30) * 0.05; },
  };
}

/* ================= CELL ================= */
export function buildCell(): SetBuild {
  const g = new THREE.Group(); const anim: ((f: number, l: string) => void)[] = [];
  const wall = () => painted({ base: "#d4e4de", accent: "rgba(60,90,85,.5)", pattern: "bricks", seed: 61, repeat: [3, 2], cracks: 4, grime: 0.3 });
  g.add(floorOf(at(plane(14, 14, painted({ base: "#a9aeaa", accent: "rgba(0,0,0,.35)", pattern: "tiles", seed: 62, repeat: [5, 5], rough: 0.7, cracks: 5 })), 0, 0, 0)));
  g.add(at(plane(14, 5, wall()), 0, 2.5, -2.7));
  const lw = at(plane(10, 5, wall()), -4, 2.5, -0.5); lw.rotation.y = Math.PI / 2; g.add(lw);
  const rw = at(plane(10, 5, wall()), 4, 2.5, -0.5); rw.rotation.y = -Math.PI / 2; g.add(rw);
  const ceil = at(plane(14, 10, flat(0x9aa7a2)), 0, 4.8, -0.5); ceil.rotation.x = Math.PI / 2; g.add(ceil);

  // window with bars and sky
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.95), new THREE.MeshBasicMaterial({ color: 0xbfe3ff, toneMapped: false })); g.add(at(sky, 0.4, 3.3, -2.66));
  g.add(at(rbox(1.8, 1.25, 0.12, flat(0x3b4a48, 0.7), 0.03), 0.4, 3.3, -2.72));
  for (let i = 0; i < 5; i++) g.add(at(cyl(0.025, 0.025, 1.0, flat(0x222a29, 0.4, 0.6)), -0.1 + i * 0.25, 3.3, -2.6));
  anim.push((f, l) => { (sky.material as THREE.MeshBasicMaterial).color.set(l === "night-cell-moon" ? 0x121a44 : 0xbfe3ff); });

  // bunk bed
  const post = flat(0x56606a, 0.5, 0.5);
  for (const [x, z] of [[-3.3, -2.1], [-1.3, -2.1], [-3.3, -0.9], [-1.3, -0.9]]) g.add(at(cyl(0.05, 0.05, 2.1, post), x, 1.05, z));
  for (const y of [0.55, 1.45]) { g.add(at(rbox(2.1, 0.12, 1.3, flat(0x56606a, 0.5, 0.5), 0.02), -2.3, y, -1.5)); g.add(at(rbox(2.0, 0.16, 1.2, painted({ base: "#e58a2d", accent: "rgba(0,0,0,.3)", pattern: "planks", seed: 71, rough: 0.95 }), 0.05), -2.3, y + 0.13, -1.5)); g.add(at(rbox(0.5, 0.12, 0.8, flat(0xf2efe6, 0.9), 0.05), -3.0, y + 0.27, -1.5)); }
  g.add(at(rbox(0.38, 0.26, 0.2, painted({ base: "#d94d3a", pattern: "panels", seed: 73, rough: 0.5 }), 0.03), -1.9, 0.82, -1.3)); // lunchbox on bunk

  // toilet and sink
  const por = flat(0xf3f2ec, 0.25);
  const toilet = new THREE.Group();
  toilet.add(at(ink(cyl(0.2, 0.24, 0.4, por), 1.05), 0, 0.2, 0.05), at(ink(rbox(0.5, 0.16, 0.44, por, 0.06), 1.04), 0, 0.46, 0.08), at(ink(rbox(0.5, 0.45, 0.2, por, 0.04), 1.04), 0, 0.68, -0.18));
  g.add(at(toilet, 2.3, 0, -2.1));
  g.add(at(rbox(0.7, 0.14, 0.45, por, 0.04), 3.2, 1.0, -2.4), at(cyl(0.03, 0.03, 0.2, flat(0xb0b6bb, 0.3, 0.8)), 3.2, 1.15, -2.55));
  g.add(at(rbox(0.12, 0.7, 0.12, flat(0xb0b6bb, 0.4, 0.6), 0.02), 3.2, 0.6, -2.45));

  // hole with amber glow
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.55, 40), new THREE.MeshBasicMaterial({ color: 0x120a08 })); hole.rotation.x = -Math.PI / 2; g.add(at(hole, 0.95, 0.011, -0.9));
  const rim = ink(torus(0.58, 0.08, painted({ base: "#8a7f72", pattern: "strata", seed: 75, rough: 0.9 })), 1.08); rim.rotation.x = -Math.PI / 2; g.add(at(rim, 0.95, 0.04, -0.9));
  const glowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.5, 40), new THREE.MeshBasicMaterial({ color: 0xffa13a, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false })); glowDisc.rotation.x = -Math.PI / 2; g.add(at(glowDisc, 0.95, 0.02, -0.9));
  const holeLight = new THREE.PointLight(0xffb347, 0, 4, 2); g.add(at(holeLight, 0.95, 0.35, -0.9));
  anim.push((f, l) => { const on = l === "night-cell-moon"; holeLight.intensity = on ? 22 + Math.sin(f * 0.4) * 5 : 1.5; (glowDisc.material as THREE.MeshBasicMaterial).opacity = on ? 0.55 + Math.sin(f * 0.4) * 0.15 : 0.12; });

  // shovel, signs, clock, vent, shelf, cups, papers, wires
  const shovel = new THREE.Group(); shovel.add(at(cyl(0.025, 0.025, 1.3, flat(0x7a5a3a, 0.9)), 0, 0.65, 0), at(rbox(0.22, 0.3, 0.03, flat(0x8f979e, 0.4, 0.7), 0.01), 0, 0.05, 0.02)); ink(shovel.children[0] as THREE.Mesh, 1.2); shovel.rotation.z = 0.22; g.add(at(shovel, 3.3, 0, -2.2));
  g.add(at(plane(0.95, 0.6, signMaterial([{ t: "LIGHTS", color: "#231a17", size: 52 }, { t: "OUT 9PM", color: "#d9342b", size: 52 }], "#f5ecd0")), -0.9, 2.8, -2.68));
  g.add(at(plane(0.6, 0.3, signMaterial([{ t: "DAY 412", color: "#231a17", size: 46 }], "#f5ecd0")), 1.9, 2.5, -2.68));
  const clock = cyl(0.26, 0.26, 0.05, flat(0xf4f4ee)); clock.rotation.x = Math.PI / 2; g.add(at(clock, -2.4, 3.6, -2.66));
  g.add(at(rbox(0.7, 0.5, 0.06, flat(0x6d7873, 0.5, 0.4), 0.02), 2.6, 3.7, -2.68));
  for (let i = 0; i < 5; i++) g.add(at(rbox(0.6, 0.03, 0.02, flat(0x2d3532), 0.01), 2.6, 3.52 + i * 0.09, -2.64));
  g.add(at(rbox(1.2, 0.07, 0.3, painted({ base: "#8a5b34", pattern: "planks", seed: 77 }), 0.02), 1.9, 1.7, -2.5));
  for (let i = 0; i < 3; i++) g.add(at(cyl(0.05, 0.04, 0.12, flat(i % 2 ? 0xe9e6dc : 0xe58a2d, 0.6)), 1.5 + i * 0.25, 1.81, -2.5));
  for (let i = 0; i < 3; i++) { const p = rbox(0.3, 0.01, 0.4, flat(0xf2efe6, 0.9), 0.003); p.rotation.y = i * 0.7; g.add(at(p, 0.2 + i * 0.35, 0.011, 0.3 - i * 0.2)); }
  for (let i = 0; i < 3; i++) { const w = cyl(0.012, 0.012, 3.2, flat(INK, 0.6)); w.rotation.z = Math.PI / 2 + i * 0.05; g.add(at(w, 0, 4.4 - i * 0.09, -2.6)); }
  g.add(at(rbox(0.9, 0.05, 0.9, painted({ base: "#6b4a2e", pattern: "planks", seed: 79, rough: 0.9 }), 0.01), -0.3, 0.025, 0.6)); // rug
  const door = rbox(1.1, 2.6, 0.12, painted({ base: "#5d6a72", pattern: "panels", seed: 81, rough: 0.5, metal: 0.5 }), 0.03); const dr = at(door, 3.97, 1.3, -0.2); dr.rotation.y = -Math.PI / 2; g.add(dr);

  return {
    group: g, anchor: new THREE.Vector3(0, 1.5, -1.2),
    props: { hole: new THREE.Vector3(0.95, 0.1, -0.9), toilet: new THREE.Vector3(2.3, 0.5, -2.0), lunchbox: new THREE.Vector3(-1.9, 0.9, -1.3), shovel: new THREE.Vector3(3.3, 0.6, -2.2) },
    update: (f, l) => anim.forEach((a) => a(f, l)),
  };
}

/* ================= CONTROL ROOM ================= */
export function buildControl(): SetBuild {
  const g = new THREE.Group(); const anim: ((f: number, l: string) => void)[] = [];
  g.add(floorOf(at(plane(16, 16, painted({ base: "#1a2240", accent: "rgba(90,140,255,.35)", pattern: "tiles", seed: 91, repeat: [6, 6], rough: 0.3, metal: 0.3 })), 0, 0, 0)));
  const wm = () => painted({ base: "#222b52", accent: "#6f86d6", pattern: "panels", seed: 92, repeat: [6, 3], rough: 0.5, metal: 0.4 });
  g.add(at(plane(16, 6, wm()), 0, 3, -2.8));
  const lw = at(plane(10, 6, wm()), -5, 3, -0.5); lw.rotation.y = Math.PI / 2; g.add(lw);
  const rw = at(plane(10, 6, wm()), 5, 3, -0.5); rw.rotation.y = -Math.PI / 2; g.add(rw);
  const ceil = at(plane(16, 10, flat(0x141a33)), 0, 5, -0.5); ceil.rotation.x = Math.PI / 2; g.add(ceil);
  for (const [r, c] of [[1.4, 0x38d6ff], [2.1, 0x38d6ff], [0.8, 0xff4a4a]] as const) { const t = torus(r, 0.03, glow(c, 1.4)); t.rotation.x = -Math.PI / 2; g.add(at(t, 0, 0.02, -0.4)); }

  // monitor wall
  const screens: { c: CanvasRenderingContext2D; t: THREE.CanvasTexture; kind: number }[] = [];
  for (let r = 0; r < 2; r++) for (let q = 0; q < 4; q++) {
    const s = screenTex(); screens.push({ c: s.g, t: s.t, kind: (r * 4 + q) % 4 });
    g.add(at(rbox(1.5, 0.95, 0.1, flat(0x0d1126, 0.4, 0.5), 0.03), -2.4 + q * 1.6, 2.2 + r * 1.05, -2.74));
    g.add(at(plane(1.38, 0.83, s.mat), -2.4 + q * 1.6, 2.2 + r * 1.05, -2.68));
  }
  anim.push((f, l) => screens.forEach((s, i) => {
    const { c, t } = s, alert = l === "red-alert";
    c.fillStyle = alert ? "#2a0a0a" : "#08142c"; c.fillRect(0, 0, 256, 160);
    c.strokeStyle = alert ? "#ff4a3a" : ["#38d6ff", "#6fe08a", "#ffd84a", "#c58bff"][s.kind]; c.fillStyle = c.strokeStyle; c.lineWidth = 3;
    if (s.kind === 0) { c.beginPath(); for (let x = 0; x <= 256; x += 6) { const y = 80 + Math.sin((x + f * 3 + i * 20) / 16) * 40; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
    else if (s.kind === 1) for (let b = 0; b < 12; b++) { const h = 20 + ((Math.sin(f / 9 + b * 1.7 + i) + 1) / 2) * 100; c.fillRect(10 + b * 20, 150 - h, 14, h); }
    else if (s.kind === 2) { c.font = "700 54px monospace"; c.fillText(String(1000 + Math.floor(f / 2) * 7 % 9000), 20, 95); c.font = "700 18px monospace"; c.fillText(alert ? "ALERT" : "COUNT", 20, 30); }
    else { c.beginPath(); c.arc(128, 80, 50 + (f % 30), 0, 7); c.stroke(); c.beginPath(); c.arc(128, 80, 22, 0, 7); c.stroke(); }
    t.needsUpdate = true;
  }));
  g.add(at(plane(2.6, 0.4, signMaterial([{ t: "MISSION CONTROL", color: "#38d6ff", size: 46 }], "#0d1126", "#38d6ff", 512, 96)), 0, 4.6, -2.7));
  // consoles and chairs
  for (const x of [-2.2, 2.2]) {
    g.add(at(ink(rbox(1.7, 0.8, 0.8, painted({ base: "#2b3563", accent: "#8da2ff", pattern: "panels", seed: 95, rough: 0.5, metal: 0.4 }), 0.05), 1.03), x, 0.4, -1.5));
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) g.add(at(rbox(0.1, 0.03, 0.1, glow([0x38d6ff, 0xff4a4a, 0x6fe08a][(i + j) % 3], 0.9), 0.01), x - 0.5 + i * 0.25, 0.83, -1.3 + j * 0.15));
  }
  for (const x of [-0.9, 0.9]) { g.add(at(cyl(0.22, 0.22, 0.1, flat(0x333a66, 0.6)), x, 0.5, -1.0), at(cyl(0.04, 0.04, 0.4, flat(0x888fa8, 0.4, 0.6)), x, 0.25, -1.0), at(rbox(0.4, 0.5, 0.08, flat(0x333a66, 0.6), 0.04), x, 0.85, -1.2)); }
  for (let i = 0; i < 4; i++) g.add(at(rbox(0.5, 0.04, 0.3, glow(0xe8f1ff, 0.8), 0.01), -2.4 + i * 1.6, 4.95, -1.0));
  const alarm = glow(0xff3322, 1.4); const al = at(new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), alarm), 3.8, 4.4, -2.6); g.add(al);
  const alarmLight = new THREE.PointLight(0xff3322, 0, 6, 2); al.add(alarmLight);
  anim.push((f, l) => { const on = l === "red-alert"; alarmLight.intensity = on ? 20 + Math.sin(f * 0.4) * 10 : 0; alarm.emissiveIntensity = on ? 1.6 + Math.sin(f * 0.4) : 0.3; });
  const wallLight = new THREE.PointLight(0x38d6ff, 8, 7, 2); g.add(at(wallLight, 0, 2.6, -1.4));

  return { group: g, anchor: new THREE.Vector3(0, 2.0, -1.8), props: { tv: new THREE.Vector3(0.8, 2.6, -2.6), crate: new THREE.Vector3(0, 0.5, -1.5) }, update: (f, l) => anim.forEach((a) => a(f, l)) };
}

/* ================= STREET ================= */
export function buildStreet(): SetBuild {
  const g = new THREE.Group(); const rnd = mulberry32(131);
  const c = document.createElement("canvas"); c.width = 8; c.height = 256; const cg = c.getContext("2d")!;
  const grd = cg.createLinearGradient(0, 0, 0, 256); grd.addColorStop(0, "#5fa6ea"); grd.addColorStop(0.7, "#cfe8fb"); grd.addColorStop(1, "#fff3d6"); cg.fillStyle = grd; cg.fillRect(0, 0, 8, 256);
  const skyTex = new THREE.CanvasTexture(c); skyTex.colorSpace = THREE.SRGBColorSpace;
  g.add(new THREE.Mesh(new THREE.SphereGeometry(60, 24, 16), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })));
  g.add(floorOf(at(plane(80, 80, painted({ base: "#3a3d42", pattern: "tiles", accent: "rgba(0,0,0,.25)", seed: 132, repeat: [14, 14], cracks: 5 })), 0, 0, -10)));
  const sw = at(plane(30, 3, painted({ base: "#c9c4b8", pattern: "tiles", accent: "rgba(0,0,0,.3)", seed: 133, repeat: [10, 1], cracks: 3 })), 0, 0.02, -3.4); sw.rotation.x = -Math.PI / 2; g.add(sw);
  const line = at(plane(30, 0.12, flat(0xf5c518)), 0, 0.012, 1.8); line.rotation.x = -Math.PI / 2; g.add(line);
  const cols = ["#c9a27a", "#9fb4c7", "#d6c7a3", "#b88f8f", "#a6bfa0", "#d3a05e"];
  for (let i = 0; i < 9; i++) {
    const h = 3 + rnd() * 4, w = 2.2 + rnd() * 1.4; const x = -9 + i * 2.5;
    g.add(at(rbox(w, h, 2.2, painted({ base: cols[i % cols.length], accent: "#6f93b3", pattern: "panels", seed: 140 + i, repeat: [Math.round(w), Math.round(h / 1.2)], rough: 0.8 }), 0.04), x, h / 2, -6 - rnd()));
  }
  // church
  g.add(at(rbox(2.6, 3.2, 2.4, painted({ base: "#e4dccb", pattern: "bricks", accent: "rgba(0,0,0,.25)", seed: 150, repeat: [3, 3], cracks: 3 }), 0.05), 5.5, 1.6, -5.2));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.5, 4), flat(0x7a3b2e, 0.85)); roof.rotation.y = Math.PI / 4; roof.castShadow = true; g.add(at(roof, 5.5, 3.95, -5.2));
  g.add(at(rbox(0.9, 2.2, 0.9, flat(0xe4dccb, 0.8), 0.04), 5.5, 4.4, -5.2));
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.8, 4), flat(0x7a3b2e, 0.85)); spire.rotation.y = Math.PI / 4; g.add(at(spire, 5.5, 6.4, -5.2));
  g.add(at(rbox(0.05, 0.5, 0.05, flat(0xf5c518, 0.3, 0.8), 0.01), 5.5, 7.5, -5.2), at(rbox(0.3, 0.05, 0.05, flat(0xf5c518, 0.3, 0.8), 0.01), 5.5, 7.6, -5.2));
  // bare trees
  const bark = painted({ base: "#4a3626", pattern: "planks", seed: 160, rough: 0.95, dabs: 200 });
  for (const x of [-4, -1.5, 3, 7.5]) {
    const t = cyl(0.1, 0.16, 2.4, bark, 10); g.add(at(t, x, 1.2, -4)); const tr = mulberry32(Math.round(x * 100));
    for (let i = 0; i < 6; i++) { const b = cyl(0.025, 0.05, 1.0 + tr(), bark, 6); b.rotation.z = (tr() - 0.5) * 2.0; b.rotation.x = (tr() - 0.5) * 1.0; g.add(at(b, x + (tr() - 0.5) * 0.3, 2.1 + tr() * 0.8, -4 + (tr() - 0.5) * 0.3)); }
  }
  for (const x of [-3, 2, 6]) { g.add(at(cyl(0.04, 0.05, 3.2, flat(0x30363a, 0.5, 0.5)), x, 1.6, -3.1)); g.add(at(ink(new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), glow(0xfff2c0, 0.9)), 1.1), x, 3.3, -3.1)); }
  g.add(at(rbox(1.5, 0.12, 0.45, painted({ base: "#8a5b34", pattern: "planks", seed: 170 }), 0.03), -1.5, 0.5, -2.7), at(rbox(1.5, 0.45, 0.08, painted({ base: "#8a5b34", pattern: "planks", seed: 171 }), 0.03), -1.5, 0.78, -2.92));
  g.add(at(ink(rbox(0.4, 0.8, 0.4, flat(0x2f5fd0, 0.5, 0.3), 0.06), 1.05), 2.8, 0.4, -2.8));
  const car = new THREE.Group(); car.add(at(rbox(2.4, 0.6, 1.1, flat(0xd9342b, 0.35, 0.4), 0.15), 0, 0.5, 0), at(rbox(1.3, 0.5, 1.0, flat(0xd9342b, 0.35, 0.4), 0.15), -0.1, 1.0, 0), at(rbox(1.1, 0.34, 1.02, flat(0xbfe3ff, 0.1, 0.1), 0.1), -0.1, 1.02, 0));
  for (const [x, z] of [[-0.8, 0.55], [0.8, 0.55], [-0.8, -0.55], [0.8, -0.55]]) { const w = cyl(0.28, 0.28, 0.18, flat(0x1b1b1d, 0.8), 20); w.rotation.x = Math.PI / 2; car.add(at(w, x, 0.28, z)); }
  g.add(at(car, -5.5, 0, 0.6));
  for (let i = 0; i < 6; i++) { const cl = new THREE.Group(); for (let k = 0; k < 4; k++) cl.add(at(new THREE.Mesh(new THREE.SphereGeometry(1 + rnd() * 0.6, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false })), k * 1.2, rnd() * 0.4, 0)); g.add(at(cl, -25 + i * 10, 14 + rnd() * 4, -35)); }

  const shrub = buildProp("plant"); shrub.position.set(0.9, 0, -2.6); shrub.scale.setScalar(1.6); g.add(shrub);
  return { group: g, anchor: new THREE.Vector3(0, 1.6, -4), props: { plant: new THREE.Vector3(0.9, 0.7, -2.6), crate: new THREE.Vector3(2.8, 0.5, -2.8) }, update: () => {} };
}

/* ================= SPACE ================= */
export function buildSpace(): SetBuild {
  const g = new THREE.Group(); const rnd = mulberry32(201); const layers: THREE.Points[] = [];
  for (const [n, size, depth] of [[500, 0.05, 40], [300, 0.09, 30], [120, 0.16, 22]] as const) {
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const th = rnd() * 6.28, ph = Math.acos(2 * rnd() - 1); p[i * 3] = Math.sin(ph) * Math.cos(th) * depth; p[i * 3 + 1] = Math.sin(ph) * Math.sin(th) * depth + 6; p[i * 3 + 2] = Math.sin(ph) * Math.sin(th - 1) * depth - 10; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(p, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size, sizeAttenuation: true, transparent: true, fog: false })); pts.frustumCulled = false; layers.push(pts); g.add(pts);
  }
  const ec = document.createElement("canvas"); ec.width = 512; ec.height = 256; const eg = ec.getContext("2d")!;
  eg.fillStyle = "#1c5fb4"; eg.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 22; i++) { eg.fillStyle = `rgba(${70 + rnd() * 40},${140 + rnd() * 40},${70},.95)`; eg.beginPath(); eg.ellipse(rnd() * 512, 40 + rnd() * 176, 18 + rnd() * 48, 12 + rnd() * 28, rnd() * 3, 0, 7); eg.fill(); }
  const et = new THREE.CanvasTexture(ec); et.colorSpace = THREE.SRGBColorSpace;
  const earth = new THREE.Mesh(new THREE.SphereGeometry(6, 48, 32), new THREE.MeshStandardMaterial({ map: et, roughness: 0.9 })); g.add(at(earth, -4.5, -5.2, -16));
  const cc = document.createElement("canvas"); cc.width = 512; cc.height = 256; const cg = cc.getContext("2d")!;
  for (let i = 0; i < 90; i++) { cg.fillStyle = `rgba(255,255,255,${0.1 + rnd() * 0.25})`; cg.beginPath(); cg.ellipse(rnd() * 512, rnd() * 256, 16 + rnd() * 50, 4 + rnd() * 9, 0, 0, 7); cg.fill(); }
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(6.08, 48, 32), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(cc), transparent: true, roughness: 1 })); clouds.position.copy(earth.position); g.add(clouds);
  g.add(at(new THREE.Mesh(new THREE.SphereGeometry(6.5, 40, 28), new THREE.MeshBasicMaterial({ color: 0x6fb2ff, transparent: true, opacity: 0.2, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })), -4.5, -5.2, -16));
  const sc = document.createElement("canvas"); sc.width = sc.height = 128; const sg = sc.getContext("2d")!; const rg = sg.createRadialGradient(64, 64, 2, 64, 64, 64); rg.addColorStop(0, "#fff"); rg.addColorStop(0.25, "rgba(255,240,200,.9)"); rg.addColorStop(1, "rgba(255,200,120,0)"); sg.fillStyle = rg; sg.fillRect(0, 0, 128, 128);
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(sc), blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sun.scale.set(7, 7, 1); g.add(at(sun, 8, 5, -22));
  const ship = new THREE.Group();
  const hull = painted({ base: "#b9bcc2", accent: "#8f939b", pattern: "panels", seed: 211, repeat: [3, 1], rough: 0.75, metal: 0.1 });
  const body = cyl(0.75, 0.75, 3.4, hull, 32); body.rotation.z = Math.PI / 2; ship.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.1, 32), flat(0xb9bcc2, 0.75, 0.1)); nose.rotation.z = -Math.PI / 2; ship.add(at(nose, 2.25, 0, 0));
  const stripe = cyl(0.77, 0.77, 0.3, flat(0xf28a2e, 0.5), 32); stripe.rotation.z = Math.PI / 2; ship.add(at(stripe, 0.4, 0, 0));
  for (const s of [-1, 1]) { ship.add(at(rbox(0.12, 0.03, 2.2, painted({ base: "#1a2a6a", accent: "#6f86d6", pattern: "panels", seed: 212, rough: 0.3, metal: 0.5 }), 0.01), -0.6, 0, s * 1.9)); }
  for (let i = 0; i < 4; i++) ship.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), glow(0xbfe3ff, 0.8)), -0.9 + i * 0.5, 0.2, 0.72));
  ship.scale.setScalar(0.8); g.add(at(ship, 2.4, 1.9, -7.5));

  return { group: g, floating: true, anchor: new THREE.Vector3(1.2, 1.2, -5), props: { crate: new THREE.Vector3(2.4, 1.9, -7.5) },
    update: (f) => { ship.rotation.y = -0.5 + f * 0.0025; ship.rotation.x = Math.sin(f / 80) * 0.05; earth.rotation.y = f * 0.0006; layers.forEach((l, i) => (l.rotation.y = f * 0.00025 * (i + 1))); (layers[0].material as THREE.PointsMaterial).opacity = 0.7 + 0.3 * Math.sin(f / 20); } };
}

export const SET_BUILDERS: Record<string, () => SetBuild> = { vault: buildVault, cell: buildCell, control: buildControl, street: buildStreet, space: buildSpace };

/* ================= HERO PROPS (placed per shot) ================= */
export function buildProp(type: string): THREE.Object3D {
  const g = new THREE.Group();
  switch (type) {
    case "bag": g.add(ink(rbox(0.5, 0.36, 0.3, painted({ base: "#b8372e", accent: "rgba(35,26,23,.5)", pattern: "panels", seed: 301, rough: 0.8 }), 0.06), 1.06)); g.children[0].position.y = 0.18; break;
    case "shovel": { const s = cyl(0.025, 0.025, 1.3, flat(0x7a5a3a, 0.9)); s.position.y = 0.65; ink(s, 1.3); const b = rbox(0.24, 0.3, 0.03, flat(0x8f979e, 0.35, 0.7), 0.01); b.position.y = 0.1; g.add(s, b); g.rotation.z = 0.25; break; }
    case "lunchbox": g.add(ink(rbox(0.4, 0.26, 0.2, painted({ base: "#d94d3a", pattern: "panels", seed: 302, rough: 0.5 }), 0.04), 1.06)); g.children[0].position.y = 0.13; break;
    case "cash": for (let i = 0; i < 4; i++) { const b = ink(rbox(0.3, 0.1, 0.16, flat(0x4c9a4a, 0.8), 0.015), 1.08); b.position.set(0, 0.06 + i * 0.105, 0); b.rotation.y = i * 0.25; g.add(b); } break;
    case "toilet": { const p = flat(0xf3f2ec, 0.25); const a = ink(cyl(0.2, 0.24, 0.4, p), 1.05); a.position.y = 0.2; const b = ink(rbox(0.5, 0.16, 0.44, p, 0.06), 1.04); b.position.y = 0.46; const c = ink(rbox(0.5, 0.45, 0.2, p, 0.04), 1.04); c.position.set(0, 0.68, -0.2); g.add(a, b, c); break; }
    case "button": { const p = ink(rbox(0.4, 0.8, 0.4, flat(0x232426, 0.5, 0.4), 0.03), 1.05); p.position.y = 0.4; const b = ink(cyl(0.15, 0.17, 0.08, glow(0xff4a1c, 1.4)), 1.08); b.position.y = 0.84; g.add(p, b); break; }
    case "hole": { const h = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32), new THREE.MeshBasicMaterial({ color: 0x120a08 })); h.rotation.x = -Math.PI / 2; h.position.y = 0.02; const r = ink(torus(0.53, 0.07, flat(0x8a7f72, 0.9)), 1.08); r.rotation.x = -Math.PI / 2; r.position.y = 0.04; g.add(h, r); break; }
    case "plant": { const pot = ink(cyl(0.2, 0.15, 0.3, flat(0xc9663a, 0.8)), 1.06); pot.position.y = 0.15; g.add(pot); for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), flat(0x4caf50, 0.7)); l.scale.set(0.5, 1.4, 0.2); l.position.set(Math.cos(i) * 0.12, 0.5, Math.sin(i) * 0.12); l.rotation.z = Math.cos(i) * 0.5; g.add(l); } break; }
    case "tv": { const f = ink(rbox(0.9, 0.58, 0.1, flat(0x16181d, 0.4, 0.4), 0.03), 1.04); f.position.y = 0.9; const s = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.48), new THREE.MeshBasicMaterial({ color: 0x38d6ff, toneMapped: false })); s.position.set(0, 0.9, 0.06); const st = cyl(0.04, 0.04, 0.6, flat(0x16181d)); st.position.y = 0.3; g.add(f, s, st); break; }
    case "gold": { for (let r = 0; r < 3; r++) for (let c = 0; c < 3 - r; c++) { const b = ink(rbox(0.46, 0.15, 0.24, new THREE.MeshStandardMaterial({ color: 0xf2b92c, roughness: 0.25, metalness: 0.9 }), 0.03), 1.05); b.position.set((c - (2 - r) / 2) * 0.5, 0.08 + r * 0.16, 0); g.add(b); } break; }
    default: { const c = ink(rbox(0.5, 0.5, 0.5, painted({ base: "#8a5b34", pattern: "planks", seed: 303, rough: 0.9 }), 0.03), 1.05); c.position.y = 0.25; g.add(c); }
  }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { (o as THREE.Mesh).castShadow = true; } });
  return g;
}
