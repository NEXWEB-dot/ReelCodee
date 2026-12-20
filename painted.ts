import * as THREE from "three";
import { mulberry32 } from "./math";

export type Pattern = "plain" | "bricks" | "tiles" | "checker" | "panels" | "planks" | "plates" | "strata";
export type PaintOpts = {
  base: string; accent?: string; pattern?: Pattern; seed?: number; size?: number;
  dabs?: number; cracks?: number; grime?: number; repeat?: [number, number];
  rough?: number; metal?: number; emissive?: string; emissiveIntensity?: number;
};
const INK = "#231a17";
const cache = new Map<string, THREE.CanvasTexture>();

/** Hand-painted look: base colour, pattern, brush dabs, grime and wobbly ink cracks, all from a seed. */
export function paintedTexture(o: PaintOpts): THREE.CanvasTexture {
  const size = o.size ?? 512;
  const key = JSON.stringify([o.base, o.accent, o.pattern, o.seed, size, o.dabs, o.cracks, o.grime]);
  const hit = cache.get(key);
  if (hit) return hit;
  const rnd = mulberry32(o.seed ?? 1);
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d")!;
  g.fillStyle = o.base; g.fillRect(0, 0, size, size);
  const accent = o.accent ?? "#00000040";
  const S = size;

  switch (o.pattern) {
    case "bricks": {
      const rows = 8, cols = 4, h = S / rows, w = S / cols;
      for (let r = 0; r < rows; r++) for (let q = -1; q < cols; q++) {
        const x = q * w + (r % 2 ? w / 2 : 0);
        g.fillStyle = `rgba(${rnd() < .5 ? "255,255,255" : "0,0,0"},${0.02 + rnd() * 0.07})`; g.fillRect(x, r * h, w, h);
        g.strokeStyle = accent; g.lineWidth = 5; g.strokeRect(x, r * h, w, h);
      }
      break;
    }
    case "tiles": case "checker": {
      const n = o.pattern === "checker" ? 8 : 4, t = S / n;
      for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) {
        if (o.pattern === "checker") { g.fillStyle = (r + q) % 2 ? accent : o.base; g.fillRect(q * t, r * t, t, t); }
        else { g.fillStyle = `rgba(${rnd() < .5 ? "255,255,255" : "0,0,0"},${0.02 + rnd() * 0.06})`; g.fillRect(q * t, r * t, t, t); }
      }
      if (o.pattern === "tiles") { g.strokeStyle = accent; g.lineWidth = 6; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * t, 0); g.lineTo(i * t, S); g.moveTo(0, i * t); g.lineTo(S, i * t); g.stroke(); } }
      break;
    }
    case "planks": {
      const n = 6, w = S / n;
      for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${rnd() < .5 ? "255,255,255" : "0,0,0"},${0.03 + rnd() * 0.08})`; g.fillRect(i * w, 0, w, S); g.strokeStyle = accent; g.lineWidth = 4; g.strokeRect(i * w, -4, w, S + 8); }
      break;
    }
    case "panels": case "plates": {
      const n = o.pattern === "plates" ? 4 : 2, p = S / n;
      for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) {
        g.fillStyle = `rgba(255,255,255,${0.04 + rnd() * 0.06})`; g.fillRect(q * p + 6, r * p + 6, p - 12, p - 12);
        g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 5; g.strokeRect(q * p + 3, r * p + 3, p - 6, p - 6);
        g.fillStyle = accent;
        for (const [dx, dy] of [[14, 14], [p - 14, 14], [14, p - 14], [p - 14, p - 14]]) {
          g.beginPath(); g.arc(q * p + dx, r * p + dy, o.pattern === "plates" ? 7 : 5, 0, 7); g.fill();
          g.strokeStyle = "rgba(0,0,0,.4)"; g.lineWidth = 2; g.stroke();
        }
      }
      break;
    }
    case "strata": {
      const bands = 6;
      for (let i = 0; i < bands; i++) {
        g.fillStyle = `rgba(${rnd() < .5 ? "255,255,255" : "0,0,0"},${0.05 + rnd() * 0.12})`;
        g.beginPath(); g.moveTo(0, (i * S) / bands);
        for (let x = 0; x <= S; x += 32) g.lineTo(x, (i * S) / bands + Math.sin(x / 60 + i) * 8);
        g.lineTo(S, ((i + 1) * S) / bands); g.lineTo(0, ((i + 1) * S) / bands); g.fill();
      }
      break;
    }
    default: break;
  }

  // brush dabs: soft mottling
  const dabs = o.dabs ?? 700;
  for (let i = 0; i < dabs; i++) {
    const x = rnd() * S, y = rnd() * S, rx = 6 + rnd() * 26, ry = 3 + rnd() * 12;
    g.save(); g.translate(x, y); g.rotate(rnd() * Math.PI);
    g.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${0.02 + rnd() * 0.06})` : `rgba(0,0,0,${0.02 + rnd() * 0.06})`;
    g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 7); g.fill(); g.restore();
  }
  // grime near the bottom and edges
  const gr = o.grime ?? 0.22;
  const lg = g.createLinearGradient(0, S * 0.55, 0, S); lg.addColorStop(0, "rgba(0,0,0,0)"); lg.addColorStop(1, `rgba(0,0,0,${gr})`);
  g.fillStyle = lg; g.fillRect(0, 0, S, S);
  // wobbly ink cracks
  for (let i = 0; i < (o.cracks ?? 0); i++) {
    let x = rnd() * S, y = rnd() * S, a = rnd() * 6.28;
    g.strokeStyle = INK; g.globalAlpha = 0.55; g.lineWidth = 2 + rnd() * 1.5; g.lineJoin = "round";
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 8; k++) { a += (rnd() - 0.5) * 1.2; x += Math.cos(a) * (14 + rnd() * 18); y += Math.sin(a) * (14 + rnd() * 18); g.lineTo(x, y); }
    g.stroke(); g.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export function painted(o: PaintOpts): THREE.MeshStandardMaterial {
  const map = paintedTexture(o).clone();
  map.needsUpdate = true;
  if (o.repeat) map.repeat.set(o.repeat[0], o.repeat[1]);
  return new THREE.MeshStandardMaterial({
    map, roughness: o.rough ?? 0.78, metalness: o.metal ?? 0.05,
    ...(o.emissive ? { emissive: new THREE.Color(o.emissive), emissiveIntensity: o.emissiveIntensity ?? 0 } : {}),
  });
}

/** Readable sign: big short text on a coloured board. Emissive enough to read in dim light. */
export function signMaterial(lines: { t: string; color?: string; size?: number }[], bg: string, border = INK, w = 512, h = 192) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d")!;
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = border; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12);
  g.textAlign = "center"; g.textBaseline = "middle";
  const total = lines.reduce((a, l) => a + (l.size ?? 56) * 1.1, 0);
  let y = (h - total) / 2;
  for (const l of lines) {
    const s = l.size ?? 56; y += (s * 1.1) / 2;
    g.font = `800 ${s}px "Arial Black", Arial, sans-serif`; g.fillStyle = l.color ?? "#fff"; g.fillText(l.t, w / 2, y, w - 40);
    y += (s * 1.1) / 2;
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.45, roughness: 0.7 });
}

export function hazardMaterial(repeat = 4) {
  const c = document.createElement("canvas"); c.width = 128; c.height = 32;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f5c518"; g.fillRect(0, 0, 128, 32);
  g.fillStyle = "#231a17";
  for (let x = -32; x < 160; x += 32) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 16, 32); g.lineTo(x + 48, 0); g.lineTo(x + 32, 0); g.fill(); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeat, 1);
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
}
