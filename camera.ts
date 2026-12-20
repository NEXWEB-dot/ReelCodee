import * as THREE from "three";
import { clamp, easeInOutSine, easeOutExpo, lerp, noise1 } from "./math";

export type CamInput = {
  size: string; move: string; t: number; local: number; frames: number; seed: number;
  focus: THREE.Vector3; subjectY: number; trackDX: number;
};
const SIZE: Record<string, { dist: number; fov: number }> = {
  closeup: { dist: 1.45, fov: 42 }, medium: { dist: 2.35, fov: 42 }, wide: { dist: 5.2, fov: 46 },
  insert: { dist: 1.7, fov: 40 }, macro: { dist: 0.95, fov: 32 },
};
const rad = (d: number) => (d * Math.PI) / 180;

/** Every shot moves. Positions come from the shot size plus the named move, never from raw coordinates. */
export function computeCamera(c: CamInput) {
  const s = SIZE[c.size] ?? SIZE.medium;
  const e = easeInOutSine(c.t);
  let dist = s.dist, az = rad((c.seed % 2 ? 1 : -1) * (5 + (c.seed % 5))), el = rad(-2), yaw = 0, dy = 0, dx = 0, shakeA = 0;
  switch (c.move) {
    case "pushIn": dist *= lerp(1.0, 0.86, e); break;
    case "pullOut": dist *= lerp(0.88, 1.02, e); break;
    case "arcLeft": az += lerp(rad(-7), rad(7), e); dist *= lerp(1, 0.96, e); break;
    case "arcRight": az += lerp(rad(7), rad(-7), e); dist *= lerp(1, 0.96, e); break;
    case "craneUp": el = lerp(rad(-4), rad(7), e); dy = lerp(-0.05, 0.12, e); break;
    case "craneDown": el = lerp(rad(8), rad(-3), e); dy = lerp(0.14, -0.04, e); break;
    case "trackWith": dx = lerp(-0.3, 0.3, e) + c.trackDX; dist *= 0.96; break;
    case "handheld": shakeA = 1; dist *= lerp(1, 0.94, e); break;
    case "snapZoom": { const at = Math.floor(c.frames * 0.4); dist *= lerp(1, 0.92, e) * (1 - 0.18 * easeOutExpo(clamp((c.local - at) / 4))); break; }
    case "whipPan": yaw = rad(40) * (1 - easeOutExpo(clamp(c.local / 6))); dist *= lerp(1, 0.94, e); break;
    case "revealPullback": dist *= lerp(0.55, 1.15, e); break;
    default: break;
  }
  const visH = 2 * dist * Math.tan(rad(s.fov) / 2);
  // keep the subject's face in the upper-middle third of a 9:16 frame
  const lookY = c.subjectY - 0.1 * visH + dy;
  const look = new THREE.Vector3(c.focus.x + dx, lookY, c.focus.z);
  if (shakeA) { look.x += noise1(c.local * 0.18, 1) * 0.012 * dist; look.y += noise1(c.local * 0.2, 2) * 0.012 * dist; az += noise1(c.local * 0.15, 3) * rad(0.5); }
  const pos = new THREE.Vector3(
    look.x + Math.sin(az + yaw) * dist * Math.cos(el),
    look.y + Math.sin(el) * dist + 0.02,
    look.z + Math.cos(az + yaw) * dist * Math.cos(el),
  );
  return { pos, look, fov: s.fov };
}
