import * as THREE from "three";
import { mulberry32 } from "./math";

let soft: THREE.CanvasTexture | null = null, square: THREE.CanvasTexture | null = null, star: THREE.CanvasTexture | null = null;
function tex(kind: "soft" | "square" | "star") {
  if (kind === "soft" && soft) return soft; if (kind === "square" && square) return square; if (kind === "star" && star) return star;
  const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!;
  if (kind === "soft") { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }
  else if (kind === "square") { g.fillStyle = "#fff"; g.fillRect(8, 16, 48, 32); g.strokeStyle = "rgba(0,0,0,.5)"; g.lineWidth = 4; g.strokeRect(8, 16, 48, 32); }
  else { g.fillStyle = "#fff"; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? 6 : 30; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } g.fill(); }
  const t = new THREE.CanvasTexture(c);
  if (kind === "soft") soft = t; else if (kind === "square") square = t; else star = t;
  return t;
}

export type Fx = { obj: THREE.Points; update: (t: number) => void };

/** Deterministic particles: every position is a pure function of time t (seconds). */
export function makeFx(kind: string, seed: number): Fx {
  const rnd = mulberry32(seed * 977 + kind.length);
  const N = kind === "dust" ? 90 : kind === "leaves" ? 40 : kind === "money" ? 26 : kind === "glints" ? 30 : kind === "smoke" ? 30 : 60;
  const base = new Float32Array(N * 3), vel = new Float32Array(N * 3), pos = new Float32Array(N * 3);
  const span = { x: 7, y: kind === "sparks" ? 2.6 : 3.6, z: 5 };
  for (let i = 0; i < N; i++) {
    base[i * 3] = (rnd() - 0.5) * span.x; base[i * 3 + 1] = rnd() * span.y; base[i * 3 + 2] = (rnd() - 0.5) * span.z - 0.5;
    const up = kind === "sparks" ? 0.5 + rnd() * 0.8 : kind === "smoke" ? 0.3 : kind === "leaves" || kind === "money" ? -(0.25 + rnd() * 0.35) : 0.03 * (rnd() - 0.5);
    vel[i * 3] = (rnd() - 0.5) * (kind === "leaves" ? 0.5 : 0.08); vel[i * 3 + 1] = up; vel[i * 3 + 2] = (rnd() - 0.5) * 0.06;
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const color = { dust: 0xfff1cc, sparks: 0xffa23a, leaves: 0xd9822b, money: 0x6fbf5a, glints: 0xffffff, smoke: 0xcfcfd6 }[kind] ?? 0xffffff;
  const additive = kind === "dust" || kind === "sparks" || kind === "glints";
  const mat = new THREE.PointsMaterial({
    map: tex(kind === "money" ? "square" : kind === "glints" ? "star" : "soft"), color, size: { dust: 0.035, sparks: 0.05, leaves: 0.16, money: 0.2, glints: 0.13, smoke: 0.5 }[kind] ?? 0.05,
    transparent: true, opacity: kind === "dust" ? 0.55 : kind === "smoke" ? 0.2 : 0.95, depthWrite: false, sizeAttenuation: true,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, alphaTest: kind === "money" ? 0.1 : 0,
  });
  const obj = new THREE.Points(geo, mat); obj.frustumCulled = false;
  const wrap = (v: number, s: number) => ((v % s) + s) % s;
  return {
    obj,
    update(t: number) {
      for (let i = 0; i < N; i++) {
        const b = i * 3, ph = i * 1.7;
        const sway = kind === "leaves" || kind === "money" ? Math.sin(t * 1.6 + ph) * 0.25 : kind === "dust" ? Math.sin(t * 0.5 + ph) * 0.08 : 0;
        pos[b] = wrap(base[b] + vel[b] * t + sway + span.x / 2, span.x) - span.x / 2;
        pos[b + 1] = wrap(base[b + 1] + vel[b + 1] * t, span.y);
        pos[b + 2] = wrap(base[b + 2] + vel[b + 2] * t + span.z / 2, span.z) - span.z / 2;
      }
      geo.attributes.position.needsUpdate = true;
      if (kind === "glints") mat.opacity = 0.5 + 0.5 * Math.sin(t * 9);
    },
  };
}
