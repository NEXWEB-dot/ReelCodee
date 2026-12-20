import * as THREE from "three";
import { FPS, shotFrames, wordsOf, type Film, type Shot } from "@/lib/film";
import { Character, PPM, blendPose, faceFor, resolvePose } from "./characters";
import { computeCamera } from "./camera";
import { drawCaption } from "./captions";
import { makeFx, type Fx } from "./fx";
import { LightRig, PRESETS } from "./lighting";
import { clamp, easeOutBack, hashStr, mulberry32 } from "./math";
import { Post } from "./post";
import { SET_BUILDERS, buildProp, type SetBuild } from "./sets";

const TAIL = 18; // 6 frame hold, then a 12 frame ink-circle iris closes
type CapWord = { w: string; f0: number; emph: boolean };
type ShotObjs = { group: THREE.Group; fx: Fx[]; props: THREE.Group; propPos: THREE.Vector3 | null };

/**
 * Deterministic: the whole film is a pure function of the frame index.
 * No Math.random, no Date.now, no real-time physics, so seeking anywhere gives the same image.
 */
export class Engine {
  readonly out: HTMLCanvasElement;
  readonly W: number; readonly H: number;
  film: Film | null = null;
  starts: number[] = []; frames: number[] = []; total = 1;
  private g: CanvasRenderingContext2D;
  private snap: HTMLCanvasElement; private sg: CanvasRenderingContext2D;
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera: THREE.PerspectiveCamera;
  private rig: LightRig; private post: Post;
  private chars = new Map<string, Character>();
  private sets = new Map<string, SetBuild>();
  private shotObjs = new Map<number, ShotObjs>();
  private caps: CapWord[][] = [];
  private lastShot = -1;

  constructor(out: HTMLCanvasElement, W = 720, H = 1280) {
    this.out = out; this.W = W; this.H = H; out.width = W; out.height = H;
    this.g = out.getContext("2d")!;
    this.snap = document.createElement("canvas"); this.snap.width = W; this.snap.height = H; this.sg = this.snap.getContext("2d")!;
    this.renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(1); this.renderer.setSize(W, H, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.camera = new THREE.PerspectiveCamera(42, W / H, 0.05, 200);
    this.rig = new LightRig(this.scene);
    this.post = new Post(this.renderer, this.scene, this.camera, W, H);
  }

  load(film: Film) {
    this.film = film;
    this.chars.forEach((c) => { this.scene.remove(c.group); c.dispose(); }); this.chars.clear();
    this.shotObjs.forEach((o) => this.scene.remove(o.group)); this.shotObjs.clear();
    for (const [id, cast] of Object.entries(film.cast)) {
      const c = new Character(id, cast, hashStr(id) % 97); c.group.visible = false; this.scene.add(c.group); this.chars.set(id, c);
    }
    this.starts = []; this.frames = []; let t = 0; let emphLeft = 3;
    this.caps = film.shots.map((s) => {
      const n = shotFrames(s.text); this.starts.push(t); this.frames.push(n); t += n;
      const ws = wordsOf(s.text); const per = (n - 4) / Math.max(1, ws.length); const out: CapWord[] = [];
      for (let i = 0; i < ws.length; i++) {
        let w = ws[i]; const clean = (x: string) => x.toLowerCase().replace(/[^a-z0-9']/g, "");
        let span = 1;
        if (clean(w).length <= 2 && i + 1 < ws.length && clean(ws[i + 1]).length <= 7) { w = w + " " + ws[i + 1]; span = 2; }
        const emph = emphLeft > 0 && s.emph.some((e) => clean(e) === clean(ws[i + span - 1])) && (emphLeft--, true);
        out.push({ w, f0: Math.round(2 + i * per), emph }); i += span - 1;
      }
      return out;
    });
    this.total = t + TAIL; this.lastShot = -1;
  }

  get fps() { return FPS; }
  shotIndexAt(f: number) {
    let lo = 0, hi = this.starts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.starts[mid] <= f) lo = mid; else hi = mid - 1; }
    return lo;
  }
  describe(f: number) {
    if (!this.film) return "";
    const i = this.shotIndexAt(Math.min(f, this.total - TAIL - 1)); const s = this.film.shots[i];
    return `${i + 1}/${this.film.shots.length} · ${s.set} · ${s.size} · ${s.move}`;
  }

  private getSet(name: string) {
    let s = this.sets.get(name);
    if (!s) { s = (SET_BUILDERS[name] ?? SET_BUILDERS.vault)(); s.group.visible = false; this.scene.add(s.group); this.sets.set(name, s); }
    return s;
  }
  private getShotObjs(i: number, shot: Shot, set: SetBuild): ShotObjs {
    let o = this.shotObjs.get(i);
    if (o) return o;
    const group = new THREE.Group(); const props = new THREE.Group(); group.add(props); let propPos: THREE.Vector3 | null = null;
    for (const p of shot.props) {
      const existing = set.props[p.type];
      if (existing) { propPos ??= existing.clone(); continue; }
      const obj = buildProp(p.type); obj.position.set(p.x, 0, p.z); props.add(obj); propPos ??= new THREE.Vector3(p.x, 0.5, p.z);
    }
    const fx = shot.fx.map((k, j) => { const f = makeFx(k, i * 7 + j + 1); group.add(f.obj); return f; });
    group.visible = false; this.scene.add(group);
    o = { group, fx, props, propPos }; this.shotObjs.set(i, o); return o;
  }

  /** Renders one shot at one local frame into the WebGL canvas. */
  private drawShot(si: number, local: number, globalFrame: number) {
    const film = this.film!; const shot = film.shots[si]; const n = this.frames[si];
    const set = this.getSet(shot.set);
    this.sets.forEach((s, k) => (s.group.visible = k === shot.set));
    this.shotObjs.forEach((o, k) => (o.group.visible = k === si));
    const objs = this.getShotObjs(si, shot, set); objs.group.visible = true;
    objs.props.rotation.z = (mulberry32(Math.floor(local / 3) + si * 31)() - 0.5) * 0.02; // 1-of-1 touch: ink boil on hero props

    const lightName = shot.lightingAt && local / FPS >= shot.lightingAt.at ? shot.lightingAt.preset : shot.lighting;
    const preset = PRESETS[lightName] ?? PRESETS.fluorescent;
    this.rig.apply(preset, globalFrame); this.post.setPreset(preset, globalFrame);
    this.scene.background = new THREE.Color(preset.bg);
    this.scene.fog = preset.fog ? new THREE.Fog(preset.fog.color, preset.fog.near, preset.fog.far) : null;
    this.rig.key.target.position.set(0, 0, -0.5);
    set.update(globalFrame, lightName);
    objs.fx.forEach((f) => f.update(local / FPS + si * 3.1));

    /* actors: position and focus */
    this.chars.forEach((c) => (c.group.visible = false));
    const walkShift = (a: Shot["actors"][number]) => (a.poses.some((p) => p.pose === "walk" || p.pose === "sneak") ? (a.x > 0 ? -1 : 1) * (local / FPS) * 0.55 : 0);
    const insertLike = (shot.size === "insert" || shot.size === "macro") && !!objs.propPos;
    // on insert shots the first actor leans into the edge of frame so a reaction is still on screen
    const placed = shot.actors.map((a, i) => ({ a, x: insertLike && i === 0 ? objs.propPos!.x - 0.62 : a.x + walkShift(a), z: insertLike && i === 0 ? objs.propPos!.z + 0.35 : a.z }));
    const cx = placed.reduce((s, p) => s + p.x, 0) / placed.length, cz = placed.reduce((s, p) => s + p.z, 0) / placed.length;
    const floaty = placed.some((p) => p.a.poses.some((q) => q.pose === "float"));
    let focus = new THREE.Vector3(cx, 0, cz), subjectY = floaty ? 1.3 : 0.85;
    if ((shot.size === "insert" || shot.size === "macro") && objs.propPos) { focus = objs.propPos.clone(); subjectY = focus.y + 0.1; }
    else if (shot.size === "wide") { focus = new THREE.Vector3(cx * 0.4 + set.anchor.x * 0.6, 0, cz * 0.4 + set.anchor.z * 0.6); subjectY = Math.max(1.25, set.anchor.y * 0.75); }

    const cam = computeCamera({
      size: shot.size, move: shot.move, t: n > 1 ? local / (n - 1) : 0, local, frames: n, seed: hashStr(shot.text) % 97 + si,
      focus, subjectY, trackDX: placed.length ? walkShift(shot.actors[0]) * 0.6 : 0,
    });
    this.camera.fov = cam.fov; this.camera.position.copy(cam.pos); this.camera.lookAt(cam.look); this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const lightX = clamp(this.rig.key.position.clone().normalize().dot(right), -1, 1);
    const tint = new THREE.Color(preset.tint).multiplyScalar(0.8); // flat ink must not bloom

    for (const { a, x, z } of placed) {
      const ch = this.chars.get(a.id); if (!ch) continue;
      ch.group.visible = true; ch.group.position.set(x, 0, z);
      ch.group.rotation.y = Math.atan2(this.camera.position.x - x, this.camera.position.z - z);
      const blob = ch.group.children[0] as THREE.Object3D; blob.visible = !set.floating;
      const poses = [...a.poses].sort((p, q) => p.at - q.at);
      let k = 0; for (let i = 0; i < poses.length; i++) if (poses[i].at * FPS <= local) k = i;
      const cur = resolvePose(poses[k].pose, local);
      const prev = k > 0 ? resolvePose(poses[k - 1].pose, local) : cur;
      const since = local - poses[k].at * FPS;
      const pose = blendPose(prev, cur, k > 0 ? easeOutBack(clamp(since / 4)) : 1);
      if (k > 0 || local < 3) { if (since < 2) pose.squash *= 0.86; else if (since < 6) pose.squash *= 1 + 0.07 * (1 - (since - 2) / 4); }
      const ph = ch.seed * 0.7;
      pose.squash *= 1 + 0.015 * Math.sin((local / FPS) * Math.PI * 2 * 0.4 + ph); pose.headDY += Math.sin(local / 9 + ph) * 0.01;
      const faces = [...a.faces].sort((p, q) => p.at - q.at);
      let fi = 0; for (let i = 0; i < faces.length; i++) if (faces[i].at * FPS <= local) fi = i;
      const blinkPeriod = 80 + (ch.seed % 30);
      const blink = (globalFrame + ch.seed * 7) % blinkPeriod < 2;
      const mouth = faces[fi].mouth ?? (shot.speaker === a.id ? "talk" : undefined);
      const dist = this.camera.position.distanceTo(new THREE.Vector3(x, 0.8, z));
      const screenPPM = this.H / (2 * Math.tan((cam.fov * Math.PI) / 360) * dist);
      const lw = clamp((7 * this.W) / 1080, 5 * (this.W / 1080), 9 * (this.W / 1080)) * (PPM / screenPPM);
      ch.update({ frame: local, pose, hold: cur.hold, face: faceFor(faces[fi].face, mouth, local, ch.seed, blink), lw, lightX, dir: x > 0 ? -1 : 1, tint });
    }
    this.post.render();
  }

  /** Pure function of the frame index. */
  renderFrame(frame: number) {
    if (!this.film) return;
    const f = clamp(Math.round(frame), 0, this.total - 1);
    const body = this.total - TAIL;
    const fb = Math.min(f, body - 1);
    const si = this.shotIndexAt(fb); const local = fb - this.starts[si];
    const shot = this.film.shots[si];
    const g = this.g, W = this.W, H = this.H;

    const dissolve = shot.transition === "dissolve" && si > 0 && local < 10;
    if (dissolve) {
      this.drawShot(si - 1, this.frames[si - 1] - 1, this.starts[si] - 1);
      this.sg.drawImage(this.renderer.domElement, 0, 0);
    }
    this.drawShot(si, local, fb);
    g.globalAlpha = 1; g.drawImage(this.renderer.domElement, 0, 0, W, H);
    if (dissolve) { g.globalAlpha = 1 - (local + 1) / 11; g.drawImage(this.snap, 0, 0); g.globalAlpha = 1; }
    if (shot.transition === "flashCut" && local < 3) { g.fillStyle = `rgba(255,${local === 0 ? 255 : 120},${local === 0 ? 255 : 100},${0.9 - local * 0.3})`; g.fillRect(0, 0, W, H); }

    if (f < body) {
      const words = this.caps[si]; let wi = -1; for (let i = 0; i < words.length; i++) if (words[i].f0 <= local) wi = i;
      if (wi >= 0) drawCaption(g, W, H, words[wi].w, local - words[wi].f0, words[wi].emph);
    } else {
      // stamp: hold 6 frames, then an ink iris closes around the hero
      const t = f - body - 6;
      if (t >= 0) {
        const r = Math.max(0, 1 - (t + 1) / 12) * Math.hypot(W, H) * 0.6;
        g.save(); g.fillStyle = "#231a17"; g.beginPath(); g.rect(0, 0, W, H); g.arc(W / 2, H * 0.45, r, 0, Math.PI * 2); g.fill("evenodd");
        g.strokeStyle = "#000"; g.lineWidth = 8 * (W / 1080); g.beginPath(); g.arc(W / 2, H * 0.45, r, 0, Math.PI * 2); g.stroke(); g.restore();
      }
    }
  }

  dispose() {
    this.chars.forEach((c) => c.dispose()); this.post.dispose(); this.renderer.dispose();
  }
}
