import * as THREE from "three";
import { mulberry32 } from "./math";

export type Preset = {
  key: { color: number; int: number; pos: [number, number, number] };
  hemi: { sky: number; ground: number; int: number };
  bg: number; fog?: { color: number; near: number; far: number };
  bloom: { strength: number; threshold: number; radius: number };
  grade: { sat: number; contrast: number; lift: [number, number, number]; gain: [number, number, number]; vignette: number };
  tint: number;       // multiplies the flat ink characters so they feel lit by the set
  shaft?: boolean; dust?: boolean;
};

export const PRESETS: Record<string, Preset> = {
  "day-interior-window": { key: { color: 0xfff1dc, int: 3.0, pos: [-3, 5, 3] }, hemi: { sky: 0xcfe0ff, ground: 0x5a3a40, int: 0.9 }, bg: 0x1a1a1f, bloom: { strength: 0.35, threshold: 0.9, radius: 0.5 }, grade: { sat: 1.08, contrast: 1.06, lift: [0.0, 0.0, 0.015], gain: [1.04, 1.0, 0.96], vignette: 0.3 }, tint: 0xfff0e0, shaft: true, dust: true },
  "night-cell-moon": { key: { color: 0x6f86ff, int: 1.2, pos: [3, 5, 2] }, hemi: { sky: 0x1b1f4a, ground: 0x0c0c1e, int: 0.8 }, bg: 0x070818, bloom: { strength: 0.6, threshold: 0.9, radius: 0.6 }, grade: { sat: 1.1, contrast: 1.12, lift: [0.01, 0.0, 0.03], gain: [0.95, 0.98, 1.12], vignette: 0.38 }, tint: 0xb8c4ff, dust: true },
  "vault-gold": { key: { color: 0xffe2a8, int: 3.4, pos: [-2, 6, 4] }, hemi: { sky: 0x8a7242, ground: 0x4a3820, int: 1.2 }, bg: 0x141210, bloom: { strength: 0.55, threshold: 0.9, radius: 0.55 }, grade: { sat: 1.18, contrast: 1.08, lift: [0.01, 0.005, 0.0], gain: [1.08, 1.0, 0.9], vignette: 0.32 }, tint: 0xffefcf, dust: true },
  "red-alert": { key: { color: 0xff5a40, int: 2.6, pos: [2, 5, 4] }, hemi: { sky: 0x8a2a24, ground: 0x2a0c10, int: 1.1 }, bg: 0x1a0606, bloom: { strength: 0.8, threshold: 0.9, radius: 0.6 }, grade: { sat: 1.2, contrast: 1.15, lift: [0.03, 0.0, 0.0], gain: [1.12, 0.92, 0.92], vignette: 0.4 }, tint: 0xffa890, dust: true },
  "control-room-blue": { key: { color: 0x8aa6ff, int: 1.4, pos: [0, 5, 4] }, hemi: { sky: 0x1a2a6a, ground: 0x0a1030, int: 1.0 }, bg: 0x050818, bloom: { strength: 0.75, threshold: 0.9, radius: 0.6 }, grade: { sat: 1.15, contrast: 1.12, lift: [0.0, 0.01, 0.04], gain: [0.94, 1.0, 1.12], vignette: 0.36 }, tint: 0xc4d4ff },
  "exterior-sunny": { key: { color: 0xffe9c4, int: 3.5, pos: [-5, 6, 4] }, hemi: { sky: 0x9fd0ff, ground: 0x8a7a5a, int: 1.1 }, bg: 0xbfe3ff, fog: { color: 0xdcecf8, near: 14, far: 60 }, bloom: { strength: 0.35, threshold: 0.9, radius: 0.5 }, grade: { sat: 1.1, contrast: 1.04, lift: [0, 0, 0], gain: [1.04, 1.02, 0.98], vignette: 0.25 }, tint: 0xfff2e0 },
  "space-sun": { key: { color: 0xffffff, int: 2.8, pos: [6, 3, 3] }, hemi: { sky: 0x05060c, ground: 0x05060c, int: 0.12 }, bg: 0x000004, bloom: { strength: 0.9, threshold: 0.9, radius: 0.6 }, grade: { sat: 1.05, contrast: 1.2, lift: [0, 0, 0.005], gain: [1.0, 1.0, 1.04], vignette: 0.3 }, tint: 0xe6ebff },
  fluorescent: { key: { color: 0xeef4ff, int: 2.4, pos: [0, 6, 4] }, hemi: { sky: 0xe3ecff, ground: 0x8a9096, int: 1.3 }, bg: 0x1a1d22, bloom: { strength: 0.3, threshold: 0.9, radius: 0.5 }, grade: { sat: 1.02, contrast: 1.04, lift: [0, 0, 0.005], gain: [0.99, 1.0, 1.03], vignette: 0.28 }, tint: 0xf2f6ff },
};

export class LightRig {
  key = new THREE.DirectionalLight(0xffffff, 1);
  hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  shaft: THREE.Mesh;
  dust: THREE.Points;
  private dustPos: Float32Array; private dustBase: Float32Array;
  constructor(scene: THREE.Scene) {
    this.key.castShadow = true; this.key.shadow.mapSize.set(2048, 2048);
    const c = this.key.shadow.camera; c.left = -5; c.right = 5; c.top = 5; c.bottom = -4; c.near = 0.5; c.far = 22;
    this.key.shadow.bias = -0.0006; this.key.shadow.normalBias = 0.02;
    scene.add(this.key, this.key.target, this.hemi);
    const shaftTex = (() => { const cv = document.createElement("canvas"); cv.width = 4; cv.height = 128; const g = cv.getContext("2d")!; const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, "rgba(255,244,214,.85)"); gr.addColorStop(1, "rgba(255,244,214,0)"); g.fillStyle = gr; g.fillRect(0, 0, 4, 128); return new THREE.CanvasTexture(cv); })();
    this.shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.3, 5.5, 24, 1, true), new THREE.MeshBasicMaterial({ map: shaftTex, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.shaft.position.set(-0.9, 2.6, -1.4); this.shaft.rotation.z = -0.32; scene.add(this.shaft);
    const n = 70, r = mulberry32(5); this.dustBase = new Float32Array(n * 3); this.dustPos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { this.dustBase[i * 3] = (r() - 0.5) * 6; this.dustBase[i * 3 + 1] = r() * 3.2; this.dustBase[i * 3 + 2] = (r() - 0.5) * 3 - 0.8; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(this.dustPos, 3));
    this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xfff1cc, size: 0.03, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })); this.dust.frustumCulled = false; scene.add(this.dust);
  }
  apply(p: Preset, frame: number) {
    this.key.color.setHex(p.key.color); this.key.intensity = p.key.int; this.key.position.set(...p.key.pos);
    this.hemi.color.setHex(p.hemi.sky); this.hemi.groundColor.setHex(p.hemi.ground); this.hemi.intensity = p.hemi.int;
    this.shaft.visible = !!p.shaft; (this.shaft.material as THREE.MeshBasicMaterial).opacity = 0.14 + Math.sin(frame / 40) * 0.02;
    this.dust.visible = !!p.dust;
    const t = frame / 30;
    for (let i = 0; i < this.dustBase.length / 3; i++) {
      this.dustPos[i * 3] = this.dustBase[i * 3] + Math.sin(t * 0.4 + i) * 0.15;
      this.dustPos[i * 3 + 1] = (this.dustBase[i * 3 + 1] + t * 0.03 * ((i % 3) + 1)) % 3.4;
      this.dustPos[i * 3 + 2] = this.dustBase[i * 3 + 2] + Math.cos(t * 0.3 + i) * 0.1;
    }
    this.dust.geometry.attributes.position.needsUpdate = true;
  }
}
