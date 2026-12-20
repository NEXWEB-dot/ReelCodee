import * as THREE from "three";
import type { CastMember } from "@/lib/film";
import { clamp, lerp, shade } from "./math";

const INK = "#231a17";
const HEAD = "#fbfbf9";
const HEAD_SHADE = "rgba(216,217,226,0.92)";
export const CW = 896, CH = 1280;
export const PW = 1.12, PH = 1.6;
export const PPM = CH / PH; // canvas pixels per world metre
const HU = 0.34 * PPM; // head diameter in canvas px
const FEET_PX = 70;

/* ---------------- poses ---------------- */
export type PoseVals = {
  lcx: number; lcy: number; lex: number; ley: number; rcx: number; rcy: number; rex: number; rey: number;
  tilt: number; squash: number; headTilt: number; headDX: number; headDY: number; bodyDY: number; walk: number; sit: number;
};
const BASE: PoseVals = {
  lcx: -0.28, lcy: 0.38, lex: -0.34, ley: 0.72, rcx: 0.28, rcy: 0.38, rex: 0.34, rey: 0.72,
  tilt: 0, squash: 1, headTilt: 0, headDX: 0, headDY: 0, bodyDY: 0, walk: 0, sit: 0,
};
type PoseDef = Partial<PoseVals> & { hold?: string };
const POSE_TABLE: Record<string, PoseDef> = {
  stand: {},
  hip: { rcx: 0.62, rcy: 0.26, rex: 0.3, rey: 0.52 },
  crossed: { lcx: -0.05, lcy: 0.55, lex: 0.4, ley: 0.3, rcx: 0.05, rcy: 0.62, rex: -0.4, rey: 0.42 },
  point: { rcx: 0.42, rcy: 0.12, rex: 0.82, rey: -0.04, headTilt: -0.04 },
  shrug: { lcx: -0.55, lcy: 0.42, lex: -0.64, ley: 0.12, rcx: 0.55, rcy: 0.42, rex: 0.64, rey: 0.12, squash: 0.96, headDY: -0.04, headTilt: 0.06 },
  wave: { rcx: 0.5, rcy: 0.1, rex: 0.56, rey: -0.72 },
  facepalm: { rcx: 0.5, rcy: 0.0, rex: 0.16, rey: -0.5, headTilt: 0.1, tilt: 0.03 },
  shout: { rcx: 0.52, rcy: -0.1, rex: 0.46, rey: -0.8, squash: 1.04, headDY: 0.03, headTilt: -0.05 },
  lean: { tilt: 0.12, rcx: 0.55, rcy: 0.2, rex: 0.62, rey: 0.55, lcx: -0.2, lcy: 0.3, lex: -0.1, ley: 0.6 },
  sit: { sit: 1, lcx: -0.3, lcy: 0.4, lex: -0.28, ley: 0.55, rcx: 0.3, rcy: 0.4, rex: 0.28, rey: 0.55 },
  carry: { rcx: 0.3, rcy: 0.5, rex: 0.34, rey: 0.86, tilt: -0.04, hold: "bag" },
  phone: { lcx: -0.2, lcy: 0.45, lex: 0.1, ley: 0.34, rcx: 0.22, rcy: 0.42, rex: 0.24, rey: 0.26, headDY: -0.03, hold: "phone" },
  dig: { rcx: 0.45, rcy: 0.4, rex: 0.4, rey: 0.55, lcx: 0.0, lcy: 0.3, lex: 0.15, ley: 0.4, tilt: 0.08, hold: "shovel" },
  sneak: { tilt: 0.16, bodyDY: -0.08, walk: 0.5, lcx: -0.4, lcy: 0.35, lex: -0.28, ley: 0.4, rcx: 0.4, rcy: 0.35, rex: 0.28, rey: 0.4, headDY: -0.04 },
  walk: { walk: 1 },
  jump: { bodyDY: 0.45, squash: 1.15, lcx: -0.4, lcy: 0.0, lex: -0.36, ley: -0.55, rcx: 0.4, rcy: 0.0, rex: 0.36, rey: -0.55 },
  float: { bodyDY: 0.55, lcx: -0.4, lcy: 0.2, lex: -0.5, ley: 0.4, rcx: 0.4, rcy: 0.2, rex: 0.5, rey: 0.4 },
};
const POSE_KEYS = Object.keys(BASE) as (keyof PoseVals)[];

export function resolvePose(name: string, frame: number): PoseVals & { hold?: string } {
  let def = POSE_TABLE[name] ?? POSE_TABLE.stand;
  if (name === "dig") {
    const b = Math.floor(frame / 12) % 2 === 1;
    def = b ? { ...def, rcx: 0.5, rcy: 0.05, rex: 0.44, rey: 0.1, lex: 0.22, ley: 0.05, lcy: 0.0, tilt: 0.02 } : def;
  }
  const p = { ...BASE, ...def } as PoseVals & { hold?: string };
  if (name === "wave") p.rex += Math.sin(frame * 0.55) * 0.14;
  if (name === "walk" || name === "sneak") {
    const ph = (frame / 12) * Math.PI * 2;
    p.lex += Math.sin(ph) * 0.26; p.rex -= Math.sin(ph) * 0.26;
    p.bodyDY += Math.abs(Math.sin(ph)) * 0.04;
  }
  if (name === "float") { p.tilt += Math.sin(frame / 25) * 0.1; p.bodyDY += Math.sin(frame / 31) * 0.06; p.lex += Math.sin((frame - 6) / 20) * 0.12; p.rex -= Math.sin((frame - 6) / 20) * 0.12; }
  if (name === "shout") p.headDX = Math.sin(frame * 1.6) * 0.012;
  return p;
}
export function blendPose(a: PoseVals, b: PoseVals, t: number): PoseVals {
  const o = { ...b } as PoseVals;
  for (const k of POSE_KEYS) o[k] = lerp(a[k], b[k], t);
  return o;
}

/* ---------------- faces ---------------- */
export type FaceSpec = { eyes: string; brows: string; mouth: string; extras: string[] };
export const FACES: Record<string, FaceSpec> = {
  neutral: { eyes: "dot", brows: "flat", mouth: "line", extras: [] },
  smug: { eyes: "smug", brows: "flat", mouth: "smirk", extras: [] },
  happy: { eyes: "happy", brows: "raised", mouth: "grin", extras: [] },
  shock: { eyes: "wide", brows: "raised", mouth: "o", extras: [] },
  angry: { eyes: "dot", brows: "angry", mouth: "grimace", extras: [] },
  worried: { eyes: "dot", brows: "worried", mouth: "line", extras: ["sweat"] },
  skeptic: { eyes: "side", brows: "oneup", mouth: "line", extras: [] },
  sleepy: { eyes: "sleep", brows: "flat", mouth: "line", extras: [] },
  side: { eyes: "side", brows: "flat", mouth: "smirk", extras: [] },
  shout: { eyes: "squint", brows: "angry", mouth: "shout", extras: [] },
  grin: { eyes: "happy", brows: "flat", mouth: "grin", extras: [] },
  grimace: { eyes: "wide", brows: "worried", mouth: "grimace", extras: ["sweat"] },
};
const TALK = ["talk-a", "talk-e", "talk-o", "talk-closed"];

/* ---------------- drawing ---------------- */
type Ctx = CanvasRenderingContext2D;

function crescent(ctx: Ctx, clip: () => void, cx: number, cy: number, rx: number, ry: number, lightX: number, fill: string) {
  const lx = Math.abs(lightX) < 0.3 ? (lightX < 0 ? -0.3 : 0.3) : lightX;
  ctx.save(); clip(); ctx.clip();
  ctx.fillStyle = fill; ctx.beginPath(); ctx.rect(cx - rx * 3, cy - ry * 3, rx * 6, ry * 6);
  ctx.ellipse(cx + lx * rx * 0.3, cy - ry * 0.02, rx * 1.02, ry * 1.03, 0, 0, Math.PI * 2);
  ctx.fill("evenodd"); ctx.restore();
}

function drawEyes(ctx: Ctx, kind: string, lw: number) {
  const H = HU, ex = 0.2 * H, ey = -0.02 * H;
  ctx.fillStyle = INK; ctx.strokeStyle = INK; ctx.lineCap = "round"; ctx.lineWidth = lw * 0.75;
  for (const s of [-1, 1]) {
    const x = s * ex;
    switch (kind) {
      case "dot": ctx.beginPath(); ctx.ellipse(x, ey, 0.035 * H, 0.058 * H, 0, 0, 7); ctx.fill(); break;
      case "smug":
        ctx.beginPath(); ctx.ellipse(x, ey + 0.012 * H, 0.04 * H, 0.04 * H, 0, 0, Math.PI); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x - 0.07 * H, ey - 0.012 * H); ctx.lineTo(x + 0.07 * H, ey - 0.012 * H); ctx.stroke(); break;
      case "wide":
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, ey, 0.105 * H, 0, 7); ctx.fill(); ctx.lineWidth = lw * 0.6; ctx.stroke();
        ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, ey, 0.03 * H, 0, 7); ctx.fill(); break;
      case "happy": ctx.beginPath(); ctx.arc(x, ey + 0.035 * H, 0.07 * H, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); break;
      case "squint":
        ctx.beginPath(); ctx.moveTo(x - s * 0.07 * H, ey - 0.06 * H); ctx.lineTo(x + s * 0.05 * H, ey); ctx.lineTo(x - s * 0.07 * H, ey + 0.06 * H); ctx.stroke(); break;
      case "side":
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, ey, 0.085 * H, 0, 7); ctx.fill(); ctx.lineWidth = lw * 0.55; ctx.stroke();
        ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x + 0.045 * H, ey, 0.03 * H, 0, 7); ctx.fill(); break;
      case "sleep": ctx.beginPath(); ctx.arc(x, ey - 0.03 * H, 0.07 * H, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke(); break;
    }
  }
}
function drawBrows(ctx: Ctx, kind: string, lw: number) {
  const H = HU; ctx.strokeStyle = INK; ctx.lineCap = "round"; ctx.lineWidth = lw * 1.05;
  const seg = (x1: number, y1: number, x2: number, y2: number) => { ctx.beginPath(); ctx.moveTo(x1 * H, y1 * H); ctx.lineTo(x2 * H, y2 * H); ctx.stroke(); };
  switch (kind) {
    case "flat": seg(-0.29, -0.16, -0.12, -0.16); seg(0.12, -0.16, 0.29, -0.16); break;
    case "raised": seg(-0.29, -0.24, -0.12, -0.25); seg(0.12, -0.25, 0.29, -0.24); break;
    case "angry": seg(-0.3, -0.22, -0.1, -0.12); seg(0.1, -0.12, 0.3, -0.22); break;
    case "worried": seg(-0.3, -0.13, -0.1, -0.23); seg(0.1, -0.23, 0.3, -0.13); break;
    case "oneup": seg(-0.29, -0.16, -0.12, -0.16); seg(0.12, -0.2, 0.29, -0.29); break;
  }
}
function drawMouth(ctx: Ctx, kind: string, lw: number) {
  const H = HU, y = 0.24 * H; ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = lw * 0.8;
  const teeth = (w: number, h: number, down: number) => {
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.roundRect(-w, y - h / 2 + down, w * 2, h, 0.02 * H); ctx.fill(); ctx.lineWidth = lw * 0.6; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-w, y + down); ctx.lineTo(w, y + down);
    for (let i = 1; i < 5; i++) { const x = -w + (w * 2 * i) / 5; ctx.moveTo(x, y - h / 2 + down); ctx.lineTo(x, y + h / 2 + down); }
    ctx.stroke();
  };
  switch (kind) {
    case "line": case "talk-closed": ctx.beginPath(); ctx.moveTo(-0.12 * H, y); ctx.lineTo(0.12 * H, y); ctx.stroke(); break;
    case "smirk": ctx.beginPath(); ctx.moveTo(-0.11 * H, y + 0.01 * H); ctx.quadraticCurveTo(0.03 * H, y + 0.03 * H, 0.14 * H, y - 0.05 * H); ctx.stroke(); break;
    case "o": case "talk-o": ctx.beginPath(); ctx.ellipse(0, y, 0.05 * H, 0.06 * H, 0, 0, 7); ctx.stroke(); break;
    case "talk-a": ctx.beginPath(); ctx.ellipse(0, y, 0.085 * H, 0.07 * H, 0, 0, 7); ctx.fill(); break;
    case "talk-e": ctx.beginPath(); ctx.ellipse(0, y, 0.115 * H, 0.032 * H, 0, 0, 7); ctx.fill(); break;
    case "shout":
      ctx.beginPath(); ctx.moveTo(-0.17 * H, y - 0.05 * H); ctx.lineTo(0.17 * H, y - 0.05 * H); ctx.quadraticCurveTo(0.16 * H, y + 0.22 * H, 0, y + 0.22 * H); ctx.quadraticCurveTo(-0.16 * H, y + 0.22 * H, -0.17 * H, y - 0.05 * H); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#d9342b"; ctx.beginPath(); ctx.ellipse(0, y + 0.16 * H, 0.09 * H, 0.05 * H, 0, 0, 7); ctx.fill(); break;
    case "grin": teeth(0.15 * H, 0.1 * H, 0); break;
    case "grimace": teeth(0.15 * H, 0.09 * H, 0.01 * H);
      ctx.beginPath(); ctx.moveTo(-0.15 * H, y); ctx.lineTo(-0.19 * H, y + 0.04 * H); ctx.moveTo(0.15 * H, y); ctx.lineTo(0.19 * H, y + 0.04 * H); ctx.stroke(); break;
  }
}
function drawFaceExtras(ctx: Ctx, extras: string[], frame: number, lw: number) {
  const H = HU;
  for (const e of extras) {
    ctx.save();
    if (e === "sweat") {
      const slide = (frame % 22) * 0.004 * H * 4;
      ctx.fillStyle = "#a9d6ff"; ctx.strokeStyle = INK; ctx.lineWidth = lw * 0.55;
      ctx.beginPath(); ctx.moveTo(0.36 * H, -0.2 * H + slide); ctx.quadraticCurveTo(0.43 * H, -0.08 * H + slide, 0.36 * H, -0.04 * H + slide); ctx.quadraticCurveTo(0.29 * H, -0.08 * H + slide, 0.36 * H, -0.2 * H + slide); ctx.fill(); ctx.stroke();
    } else if (e === "glasses") {
      ctx.strokeStyle = INK; ctx.lineWidth = lw * 0.7; ctx.fillStyle = "rgba(190,225,255,.35)";
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 0.2 * H, -0.02 * H, 0.125 * H, 0.1 * H, 0, 0, 7); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(-0.075 * H, -0.03 * H); ctx.lineTo(0.075 * H, -0.03 * H); ctx.stroke();
    } else if (e === "sunglasses") {
      for (const s of [-1, 1]) {
        const g = ctx.createLinearGradient(0, -0.1 * H, 0, 0.08 * H); g.addColorStop(0, "#ff9a3c"); g.addColorStop(0.5, "#e86a4a"); g.addColorStop(1, "#2f4fb0");
        ctx.fillStyle = g; ctx.strokeStyle = INK; ctx.lineWidth = lw * 0.9; ctx.beginPath(); ctx.roundRect(s * 0.2 * H - 0.13 * H, -0.1 * H, 0.26 * H, 0.17 * H, 0.05 * H); ctx.fill(); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(-0.07 * H, -0.06 * H); ctx.lineTo(0.07 * H, -0.06 * H); ctx.stroke();
    } else if (e === "mustache") {
      ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(0, 0.13 * H);
      ctx.quadraticCurveTo(0.12 * H, 0.08 * H, 0.2 * H, 0.15 * H); ctx.quadraticCurveTo(0.1 * H, 0.18 * H, 0, 0.16 * H);
      ctx.quadraticCurveTo(-0.1 * H, 0.18 * H, -0.2 * H, 0.15 * H); ctx.quadraticCurveTo(-0.12 * H, 0.08 * H, 0, 0.13 * H); ctx.fill();
    } else if (e === "stubble") {
      ctx.fillStyle = "rgba(35,26,23,.7)";
      for (let i = 0; i < 26; i++) { const a = (i * 2.4) % 3.14, r = 0.28 + ((i * 7) % 5) * 0.03; ctx.beginPath(); ctx.arc(Math.cos(a) * r * H * 1.1, 0.12 * H + Math.sin(a) * r * H * 0.6, lw * 0.2, 0, 7); ctx.fill(); }
    } else if (e === "headset") {
      ctx.strokeStyle = INK; ctx.lineWidth = lw * 0.8; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(0.48 * H, -0.05 * H); ctx.quadraticCurveTo(0.5 * H, 0.3 * H, 0.2 * H, 0.32 * H); ctx.stroke();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(0.18 * H, 0.32 * H, 0.04 * H, 0, 7); ctx.fill();
    } else if (e === "blush") {
      ctx.fillStyle = "rgba(239,143,179,.6)"; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 0.32 * H, 0.1 * H, 0.07 * H, 0.04 * H, 0, 0, 7); ctx.fill(); }
    } else if (e === "stress") {
      ctx.strokeStyle = INK; ctx.lineWidth = lw * 0.6; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-0.5 * H - i * 0.04 * H, -0.3 * H + i * 0.07 * H); ctx.lineTo(-0.66 * H - i * 0.04 * H, -0.36 * H + i * 0.07 * H); ctx.stroke(); }
    }
    ctx.restore();
  }
}

function drawHair(ctx: Ctx, kind: string, color: string, lw: number) {
  if (kind === "none") return;
  const H = HU;
  const fringe: Record<string, number> = { tuft: -0.26, "side-part": -0.17, bun: -0.3, buzz: -0.28 };
  const fy = (fringe[kind] ?? -0.25) * H;
  ctx.save();
  ctx.beginPath(); ctx.ellipse(0, 0, 0.5 * H, 0.46 * H, 0, 0, 7); ctx.clip();
  ctx.fillStyle = kind === "buzz" ? "rgba(35,26,23,.35)" : color;
  ctx.beginPath(); ctx.moveTo(-0.6 * H, -0.7 * H); ctx.lineTo(-0.6 * H, fy + 0.04 * H);
  ctx.quadraticCurveTo(-0.1 * H, fy - 0.09 * H, 0.6 * H, fy + 0.05 * H); ctx.lineTo(0.6 * H, -0.7 * H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = lw * 0.8; ctx.stroke();
  if (kind === "side-part") { ctx.beginPath(); ctx.moveTo(-0.08 * H, -0.46 * H); ctx.quadraticCurveTo(-0.02 * H, -0.3 * H, 0.12 * H, fy - 0.02 * H); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = INK; ctx.fillStyle = color; ctx.lineWidth = lw;
  if (kind === "tuft") {
    for (const [x, r, y] of [[-0.12, 0.085, -0.47], [0.02, 0.1, -0.5], [0.15, 0.075, -0.45]] as const) { ctx.beginPath(); ctx.arc(x * H, y * H, r * H, Math.PI * 0.95, Math.PI * 2.05); ctx.fill(); ctx.stroke(); }
  } else if (kind === "bun") {
    ctx.beginPath(); ctx.arc(0.02 * H, -0.58 * H, 0.14 * H, 0, 7); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#f2c14e"; ctx.lineWidth = lw * 1.1; ctx.beginPath(); ctx.moveTo(-0.14 * H, -0.7 * H); ctx.lineTo(0.2 * H, -0.5 * H); ctx.stroke();
  }
}

function drawHat(ctx: Ctx, kind: string, color: string, lw: number) {
  if (kind === "none") return;
  const H = HU; ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.lineJoin = "round";
  const dome = (fill: string, y: number, rx: number, ry: number) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(0, y, rx, ry, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); };
  const brim = (fill: string, y: number, w: number, h: number) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(-w / 2, y, w, h, h / 2); ctx.fill(); ctx.stroke(); };
  if (kind === "police") {
    dome("#232d4a", -0.34 * H, 0.52 * H, 0.3 * H); brim("#151c33", -0.35 * H, 0.82 * H, 0.1 * H);
    ctx.fillStyle = "#f5c518"; ctx.beginPath(); ctx.arc(0, -0.5 * H, 0.05 * H, 0, 7); ctx.fill(); ctx.lineWidth = lw * 0.6; ctx.stroke();
  } else if (kind === "cap") {
    dome("#ffffff", -0.34 * H, 0.52 * H, 0.3 * H); brim("#2b3a67", -0.36 * H, 0.84 * H, 0.1 * H);
    ctx.fillStyle = "#f5c518"; ctx.fillRect(-0.5 * H, -0.42 * H, H, 0.05 * H); ctx.strokeRect(-0.5 * H, -0.42 * H, H, 0.05 * H);
  } else if (kind === "beanie") {
    dome(color, -0.3 * H, 0.5 * H, 0.34 * H); brim(shade("#888888", 1.2), -0.33 * H, 0.98 * H, 0.1 * H);
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(0, -0.66 * H, 0.08 * H, 0, 7); ctx.fill(); ctx.stroke();
  } else if (kind === "hardhat") {
    dome("#f5c518", -0.3 * H, 0.52 * H, 0.32 * H); brim("#e0b010", -0.32 * H, 0.9 * H, 0.09 * H);
    ctx.fillStyle = "#e0b010"; ctx.fillRect(-0.05 * H, -0.62 * H, 0.1 * H, 0.3 * H); ctx.strokeRect(-0.05 * H, -0.62 * H, 0.1 * H, 0.3 * H);
  } else if (kind === "crown") {
    ctx.fillStyle = "#f5c518"; ctx.beginPath(); ctx.moveTo(-0.3 * H, -0.36 * H); ctx.lineTo(-0.32 * H, -0.68 * H); ctx.lineTo(-0.15 * H, -0.52 * H);
    ctx.lineTo(0, -0.74 * H); ctx.lineTo(0.15 * H, -0.52 * H); ctx.lineTo(0.32 * H, -0.68 * H); ctx.lineTo(0.3 * H, -0.36 * H); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}

function drawHeld(ctx: Ctx, kind: string, x: number, y: number, frame: number, lw: number) {
  const H = HU; ctx.save(); ctx.translate(x, y); ctx.strokeStyle = INK; ctx.lineWidth = lw * 0.9; ctx.lineJoin = "round";
  if (kind === "bag") {
    ctx.fillStyle = "#b8372e"; ctx.beginPath(); ctx.roundRect(-0.2 * H, 0.0, 0.4 * H, 0.32 * H, 0.04 * H); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "rgba(35,26,23,.5)"; ctx.lineWidth = lw * 0.4; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-0.2 * H + i * 0.1 * H, 0); ctx.lineTo(-0.2 * H + i * 0.1 * H, 0.32 * H); ctx.moveTo(-0.2 * H, i * 0.08 * H); ctx.lineTo(0.2 * H, i * 0.08 * H); ctx.stroke(); }
    ctx.strokeStyle = INK; ctx.lineWidth = lw * 0.8; ctx.beginPath(); ctx.arc(0, 0, 0.1 * H, Math.PI, 0); ctx.stroke();
  } else if (kind === "phone") {
    ctx.fillStyle = "#1a1a22"; ctx.beginPath(); ctx.roundRect(-0.08 * H, -0.26 * H, 0.16 * H, 0.3 * H, 0.025 * H); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#6fd3ff"; ctx.fillRect(-0.06 * H, -0.23 * H, 0.12 * H, 0.22 * H);
  } else if (kind === "shovel") {
    ctx.beginPath(); ctx.moveTo(-0.05 * H, -0.62 * H); ctx.lineTo(0.05 * H, 0.52 * H); ctx.stroke();
    ctx.fillStyle = "#8f979e"; ctx.beginPath(); ctx.moveTo(-0.03 * H, 0.48 * H); ctx.lineTo(0.16 * H, 0.48 * H); ctx.lineTo(0.12 * H, 0.76 * H); ctx.lineTo(0.0 * H, 0.76 * H); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

export type DrawArgs = {
  frame: number; pose: PoseVals; hold?: string; face: FaceSpec; lw: number; lightX: number; dir: number;
};

export function drawCharacter(ctx: Ctx, cast: CastMember, a: DrawArgs) {
  const H = HU, lw = a.lw, p = a.pose;
  ctx.clearRect(0, 0, CW, CH);
  ctx.save();
  ctx.translate(CW / 2, CH - FEET_PX);
  ctx.rotate(p.tilt);
  const s = clamp(p.squash, 0.7, 1.3); ctx.scale(1 / Math.sqrt(s), s);
  ctx.lineJoin = "round"; ctx.lineCap = "round";

  const dims = { bean: [0.92, 1.0], capsule: [0.82, 1.2], egg: [1.0, 0.85], tall: [0.78, 1.3] }[cast.body] ?? [0.92, 1.0];
  const bw = dims[0] * H, bh = dims[1] * H;
  const legLen = (1.05 - p.sit * 0.62 + p.bodyDY) * H;
  const bottom = -legLen, top = bottom - bh;

  /* legs */
  ctx.strokeStyle = INK; ctx.lineWidth = lw * 0.88;
  const ph = (a.frame / 12) * Math.PI * 2;
  for (const side of [-1, 1]) {
    const rootX = side * bw * 0.2, rootY = bottom + 0.02 * H;
    let ex = side * 0.26 * H, ey = 0, cx = side * 0.31 * H, cy = bottom * 0.5;
    if (p.walk > 0) {
      const sw = Math.sin(ph + (side > 0 ? Math.PI : 0)), lift = Math.max(0, -Math.cos(ph + (side > 0 ? Math.PI : 0))) * 0.2 * H;
      ex = lerp(ex, sw * 0.42 * H, p.walk); ey = -lift * p.walk; cx = lerp(cx, (ex + rootX) / 2 + side * 0.06 * H, p.walk); cy = lerp(cy, (ey + rootY) / 2, p.walk);
    }
    if (p.sit > 0) { ex = lerp(ex, side * 0.8 * H, p.sit); ey = lerp(ey, -0.06 * H, p.sit); cx = lerp(cx, side * 0.46 * H, p.sit); cy = lerp(cy, rootY + 0.12 * H, p.sit); }
    ctx.beginPath(); ctx.moveTo(rootX, rootY); ctx.quadraticCurveTo(cx, cy, ex, ey); ctx.stroke();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(ex + side * 0.07 * H, ey - 0.012 * H, 0.1 * H, 0.042 * H, 0, 0, 7); ctx.fill();
  }

  /* body */
  const rt = bw * 0.42, rb = Math.min(bw * 0.5, bh * 0.5);
  const bodyPath = () => { ctx.beginPath(); ctx.roundRect(-bw / 2, top, bw, bh, [rt, rt, rb, rb]); };
  const g = ctx.createLinearGradient(0, top, 0, bottom); g.addColorStop(0, cast.color); g.addColorStop(1, shade(cast.color, 0.9));
  bodyPath(); ctx.fillStyle = g; ctx.fill();
  crescent(ctx, bodyPath, 0, top + bh / 2, bw / 2, bh / 2, a.lightX, "rgba(0,0,0,0.16)");
  bodyPath(); ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.stroke();

  /* outfit details */
  ctx.strokeStyle = INK; ctx.lineWidth = lw * 0.6;
  ctx.beginPath(); ctx.moveTo(-0.13 * H, top + 0.015 * H); ctx.lineTo(0, top + 0.17 * H); ctx.lineTo(0.13 * H, top + 0.015 * H); ctx.stroke();
  ctx.fillStyle = INK; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, top + (0.3 + i * 0.17) * H, lw * 0.34, 0, 7); ctx.fill(); }
  ctx.beginPath(); ctx.roundRect(0.1 * H, top + 0.3 * H, 0.2 * H, 0.2 * H, 0.015 * H); ctx.stroke();
  if (cast.extras.includes("tie")) { ctx.fillStyle = "#d9342b"; ctx.beginPath(); ctx.moveTo(-0.05 * H, top + 0.16 * H); ctx.lineTo(0.05 * H, top + 0.16 * H); ctx.lineTo(0.08 * H, top + 0.55 * H); ctx.lineTo(0, top + 0.62 * H); ctx.lineTo(-0.08 * H, top + 0.55 * H); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  if (cast.extras.includes("belt")) { ctx.fillStyle = "#2b2420"; ctx.fillRect(-bw / 2 + lw * 0.5, bottom - 0.3 * H, bw - lw, 0.08 * H); ctx.fillStyle = "#f5c518"; ctx.fillRect(-0.04 * H, bottom - 0.31 * H, 0.08 * H, 0.1 * H); }
  if (cast.extras.includes("nametag")) {
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.roundRect(-0.3 * H, top + 0.5 * H, 0.3 * H, 0.14 * H, 0.01 * H); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; ctx.font = `800 ${Math.round(0.075 * H)}px "Arial Black", Arial, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(cast.name.slice(0, 5), -0.15 * H, top + 0.575 * H);
  }
  if (cast.extras.includes("badge")) { ctx.fillStyle = "#f5c518"; ctx.beginPath(); ctx.arc(-0.2 * H, top + 0.42 * H, 0.06 * H, 0, 7); ctx.fill(); ctx.stroke(); }

  /* arms */
  const shY = top + bh * 0.3, shX = bw * 0.46;
  ctx.strokeStyle = INK; ctx.lineWidth = lw * 0.88;
  const arm = (side: number, cx: number, cy: number, ex: number, ey: number) => {
    const sx = side * shX;
    ctx.strokeStyle = INK; ctx.lineWidth = lw * 0.88; ctx.beginPath(); ctx.moveTo(sx, shY); ctx.quadraticCurveTo(sx + cx * H, shY + cy * H, sx + ex * H, shY + ey * H); ctx.stroke();
    const hx = sx + ex * H, hy = shY + ey * H;
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(hx, hy, 0.062 * H, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(hx - 0.018 * H, hy - 0.02 * H, Math.max(1.5, lw * 0.18), 0, 7); ctx.fill();
    return [hx, hy] as const;
  };
  arm(-1, p.lcx, p.lcy, p.lex, p.ley);
  const [rhx, rhy] = arm(1, p.rcx, p.rcy, p.rex, p.rey);
  if (a.hold) drawHeld(ctx, a.hold, rhx, rhy, a.frame, lw);

  /* head */
  ctx.save();
  ctx.translate(p.headDX * H, top - 0.4 * H - p.headDY * H); ctx.rotate(p.headTilt);
  const headPath = () => { ctx.beginPath(); ctx.ellipse(0, 0, 0.5 * H, 0.46 * H, 0, 0, 7); };
  headPath(); ctx.fillStyle = HEAD; ctx.fill();
  crescent(ctx, headPath, 0, 0, 0.5 * H, 0.46 * H, a.lightX, HEAD_SHADE);
  // tiny highlight on the lit side
  ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.beginPath(); ctx.ellipse(-Math.sign(a.lightX || 1) * 0.3 * H, -0.22 * H, 0.05 * H, 0.025 * H, -0.6 * Math.sign(a.lightX || 1), 0, 7); ctx.fill();
  drawHair(ctx, cast.hair, cast.hairColor, lw);
  headPath(); ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.stroke();
  drawEyes(ctx, a.face.eyes, lw); drawBrows(ctx, a.face.brows, lw); drawMouth(ctx, a.face.mouth, lw);
  drawFaceExtras(ctx, [...a.face.extras, ...cast.extras.filter((e) => ["glasses", "sunglasses", "mustache", "stubble", "headset"].includes(e))], a.frame, lw);
  drawHat(ctx, cast.hat, cast.color, lw);
  ctx.restore();
  ctx.restore();
}

/* ---------------- mesh wrapper ---------------- */
let blobTex: THREE.CanvasTexture | null = null;
function getBlobTex() {
  if (blobTex) return blobTex;
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!; const r = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  r.addColorStop(0, "rgba(0,0,0,.55)"); r.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  blobTex = new THREE.CanvasTexture(c); return blobTex;
}

export class Character {
  group = new THREE.Group();
  mesh: THREE.Mesh;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private mat: THREE.MeshBasicMaterial;
  constructor(public id: string, public cast: CastMember, public seed: number) {
    this.canvas = document.createElement("canvas"); this.canvas.width = CW; this.canvas.height = CH;
    this.ctx = this.canvas.getContext("2d")!;
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.generateMipmaps = false; this.tex.minFilter = THREE.LinearFilter; this.tex.magFilter = THREE.LinearFilter;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), this.mat);
    this.mesh.position.y = PH / 2 - FEET_PX / PPM;
    this.mesh.castShadow = true;
    this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.tex, alphaTest: 0.5 });
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.5), new THREE.MeshBasicMaterial({ map: getBlobTex(), transparent: true, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.014;
    this.group.add(blob, this.mesh);
  }
  update(args: DrawArgs & { tint: THREE.Color }) {
    this.mat.color.copy(args.tint);
    drawCharacter(this.ctx, this.cast, args);
    this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); this.mat.dispose(); }
}

export function faceFor(name: string, mouthOverride: string | undefined, frame: number, seed: number, blink: boolean): FaceSpec {
  const f = { ...(FACES[name] ?? FACES.neutral) };
  f.extras = [...f.extras];
  if (mouthOverride === "talk") f.mouth = TALK[(Math.floor(frame / 3) * 7 + seed) % 4];
  else if (mouthOverride) f.mouth = mouthOverride;
  if (blink && f.eyes !== "squint" && f.eyes !== "sleep") f.eyes = "sleep";
  return f;
}
